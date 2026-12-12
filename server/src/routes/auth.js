// Маршруты /api/auth: регистрация, вход, выход, текущий пользователь.
import { Router } from 'express';
import bcrypt from 'bcrypt';
import { query, UNIQUE_VIOLATION } from '../db.js';
import { rules } from '../config.js';
import { HttpError } from '../errors.js';
import { validate, registerSchema, loginSchema } from '../validation.js';
import { publicUser, setAuthCookie, clearAuthCookie, requireAuth, optionalAuth } from '../auth.js';

const router = Router();

// POST /api/auth/register — регистрация клиента.
// Тело: { fullName, email, password }. Ответ 201: { user } и cookie сессии.
router.post('/register', validate(registerSchema), async (req, res) => {
  const { fullName, email, password } = req.body;

  // В базе хранится только хеш пароля. bcrypt добавляет к паролю случайную «соль»,
  // поэтому у одинаковых паролей разные хеши.
  const passwordHash = await bcrypt.hash(password, rules.bcryptRounds);

  let row;
  try {
    const result = await query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, 'client')
       RETURNING id, email, full_name, role`,
      [email, passwordHash, fullName],
    );
    row = result.rows[0];
  } catch (err) {
    // Повторную регистрацию не даёт ограничение UNIQUE (email) в таблице users.
    if (err.code === UNIQUE_VIOLATION) {
      throw new HttpError(409, 'Пользователь с таким адресом уже зарегистрирован', {
        email: 'Этот адрес электронной почты уже занят',
      });
    }
    throw err;
  }

  const user = publicUser(row);
  setAuthCookie(res, user);
  res.status(201).json({ user });
});

// POST /api/auth/login — вход. Тело: { email, password }. Ответ: { user } и cookie сессии.
router.post('/login', validate(loginSchema), async (req, res) => {
  const { email, password } = req.body;

  const { rows } = await query(
    'SELECT id, email, full_name, role, password_hash FROM users WHERE email = $1',
    [email],
  );
  const row = rows[0];

  // bcrypt.compare хеширует введённый пароль с той же солью и сравнивает результат.
  const passwordOk = row ? await bcrypt.compare(password, row.password_hash) : false;

  // Одинаковое сообщение для неверного адреса и неверного пароля:
  // по ответу нельзя узнать, зарегистрирован ли адрес.
  if (!passwordOk) {
    throw new HttpError(401, 'Неверный адрес электронной почты или пароль');
  }

  const user = publicUser(row);
  setAuthCookie(res, user);
  res.json({ user });
});

// POST /api/auth/logout — выход: cookie сессии удаляется.
router.post('/logout', requireAuth, (req, res) => {
  clearAuthCookie(res);
  res.status(204).end();
});

// GET /api/auth/me — данные текущего пользователя или { user: null }, если вход не выполнен.
// Клиентская часть вызывает его при загрузке, чтобы узнать, выполнен ли вход.
// Гость — нормальное состояние, а не ошибка, поэтому ответ 200, а не 401.
router.get('/me', optionalAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
