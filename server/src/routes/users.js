// Маршруты /api/users: учётные записи (только для администратора, ФТ-16).
import { Router } from 'express';
import { query, containsPattern } from '../db.js';
import { HttpError } from '../errors.js';
import { validate, userFiltersSchema, userRoleSchema, parseId } from '../validation.js';
import { requireAuth, requireRole } from '../auth.js';
import { userUpdated } from '../realtime.js';

const router = Router();
router.use(requireAuth, requireRole('admin')); // все маршруты файла — только для администратора

const USER_FIELDS = 'id, email, full_name AS "fullName", role, created_at AS "createdAt"';

// GET /api/users?q=... — список пользователей с поиском по имени и адресу электронной почты.
router.get('/', validate(userFiltersSchema, 'query'), async (req, res) => {
  const { q } = req.filters;
  const { rows } = await query(
    `SELECT ${USER_FIELDS} FROM users
     WHERE $1::text IS NULL OR full_name ILIKE $1 OR email ILIKE $1
     ORDER BY created_at DESC, id DESC`,
    [q ? containsPattern(q) : null],
  );
  res.json({ items: rows });
});

// PATCH /api/users/:id — назначение роли. Тело: { role: 'client' | 'cashier' | 'admin' }.
router.patch('/:id', validate(userRoleSchema), async (req, res) => {
  const id = parseId(req.params.id);

  // Администратор не может изменить собственную роль: иначе в системе
  // может не остаться ни одного администратора.
  if (id === req.user.id) {
    throw new HttpError(409, 'Нельзя изменить собственную роль');
  }

  const { rows } = await query(
    `UPDATE users SET role = $2 WHERE id = $1 RETURNING ${USER_FIELDS}`,
    [id, req.body.role],
  );
  if (!rows[0]) throw new HttpError(404, 'Пользователь не найден');
  userUpdated(rows[0]); // оповестить пользователя через Socket.IO
  res.json({ user: rows[0] });
});

export default router;
