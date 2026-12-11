// Аутентификация (кто пользователь) и авторизация (что ему разрешено).
//
// После входа сервер выдаёт токен JWT и кладёт его в cookie с атрибутом HttpOnly:
// браузер отправляет cookie с каждым запросом сам, а сценарии страницы прочитать её не могут,
// поэтому токен нельзя украсть через внедрённый JavaScript-код.
import jwt from 'jsonwebtoken';
import { config, rules } from './config.js';
import { query } from './db.js';
import { HttpError } from './errors.js';

export const COOKIE_NAME = 'token';

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax', // cookie не отправляется при запросах с чужих сайтов
  // secure: true не включаем: в учебном проекте сервер работает по HTTP без TLS.
};

// Данные пользователя, которые можно отдавать клиенту (без хеша пароля).
export function publicUser(row) {
  return { id: row.id, email: row.email, fullName: row.full_name, role: row.role };
}

// Выдать токен после входа или регистрации.
export function setAuthCookie(res, user) {
  // В токене храним только id. Роль каждый раз читаем из базы, чтобы её
  // изменение администратором действовало сразу, а не после повторного входа.
  const token = jwt.sign({ sub: String(user.id) }, config.jwtSecret, {
    expiresIn: `${rules.sessionHours}h`,
  });
  res.cookie(COOKIE_NAME, token, {
    ...cookieOptions,
    maxAge: rules.sessionHours * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions);
}

// Найти пользователя по токену. Если токен отсутствует, подделан, истёк
// или пользователь удалён — возвращает null.
export async function userFromToken(token) {
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret); // проверяет подпись и срок действия
  } catch {
    return null;
  }
  const { rows } = await query(
    'SELECT id, email, full_name, role FROM users WHERE id = $1',
    [Number(payload.sub)],
  );
  return rows[0] ? publicUser(rows[0]) : null;
}

// Промежуточный обработчик: пропускает дальше только вошедшего пользователя
// и кладёт его данные в req.user.
export async function requireAuth(req, res, next) {
  const user = await userFromToken(req.cookies[COOKIE_NAME]);
  if (!user) {
    throw new HttpError(401, 'Войдите в систему');
  }
  req.user = user;
  next();
}

// Промежуточный обработчик для страниц, доступных всем: если пользователь вошёл,
// его данные попадают в req.user, иначе req.user = null. Ошибку не возвращает.
export async function optionalAuth(req, res, next) {
  req.user = await userFromToken(req.cookies[COOKIE_NAME]);
  next();
}

// Промежуточный обработчик: пропускает только пользователей с одной из ролей.
// Используется после requireAuth, например:
//   router.post('/', requireAuth, requireRole('admin'), handler)
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      throw new HttpError(403, 'Недостаточно прав для выполнения операции');
    }
    next();
  };
}
