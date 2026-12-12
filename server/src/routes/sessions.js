// Маршруты /api/sessions: расписание сеансов.
// Просмотр и поиск доступны всем, изменение — только администратору. Логика — в services/sessions.js.
import { Router } from 'express';
import { validate, sessionSchema, sessionFiltersSchema, parseId } from '../validation.js';
import { requireAuth, requireRole, optionalAuth } from '../auth.js';
import * as sessions from '../services/sessions.js';
import { getSeatMap } from '../services/bookings.js';

const router = Router();
const adminOnly = [requireAuth, requireRole('admin')];

// GET /api/sessions?q=&genre=&hallId=&date=&sort=&order= — поиск сеансов, которые ещё не начались.
//   q     — часть названия фильма (без учёта регистра);
//   genre — жанр; date — дата ГГГГ-ММ-ДД;
//   sort  — starts_at (по умолчанию) или price; order — asc (по умолчанию) или desc.
router.get('/', validate(sessionFiltersSchema, 'query'), async (req, res) => {
  res.json({ items: await sessions.listSessions(req.filters) });
});

// GET /api/sessions/:id — один сеанс.
router.get('/:id', async (req, res) => {
  res.json({ session: await sessions.getSession(parseId(req.params.id)) });
});

// GET /api/sessions/:id/seats — схема зала сеанса с текущими статусами мест.
// Доступна всем; вошедшему пользователю дополнительно отмечаются его собственные места.
router.get('/:id/seats', optionalAuth, async (req, res) => {
  res.json(await getSeatMap(parseId(req.params.id), req.user));
});

// POST /api/sessions — создание сеанса. Тело: { movieId, hallId, startsAt, price }.
router.post('/', adminOnly, validate(sessionSchema), async (req, res) => {
  res.status(201).json({ session: await sessions.createSession(req.body) });
});

// PUT /api/sessions/:id — изменение сеанса.
router.put('/:id', adminOnly, validate(sessionSchema), async (req, res) => {
  res.json({ session: await sessions.updateSession(parseId(req.params.id), req.body) });
});

// DELETE /api/sessions/:id — удаление сеанса.
router.delete('/:id', adminOnly, async (req, res) => {
  await sessions.deleteSession(parseId(req.params.id));
  res.status(204).end();
});

export default router;
