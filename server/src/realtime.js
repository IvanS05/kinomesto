// Оповещения в реальном времени через Socket.IO (ФТ-12).
//
// Каждому сеансу соответствует отдельная «комната» Socket.IO. Страница сеанса
// подключается к комнате своего сеанса и получает события об изменении статусов мест:
//
//   от клиента к серверу:  session:join  (sessionId) — войти в комнату сеанса
//                          session:leave (sessionId) — выйти из комнаты
//   от сервера к клиентам: seat:locked    { sessionId, seatId, userId, lockedUntil } — место заблокировано
//                          seat:released  { sessionId, seatId } — место снова свободно
//                          seat:confirmed { sessionId, seatId } — место продано
//                          user:updated   { role } — администратор изменил роль пользователя
//
// Кроме комнат сеансов, у каждого вошедшего пользователя есть личная комната user:<id>.
// Пользователь определяется по той же cookie с токеном, что и в запросах REST:
// браузер отправляет её при подключении сокета. Если cookie нет, соединение
// работает без личной комнаты (гость видит только состояние мест).
//
// Канал используется только для оповещения. Все изменения данных выполняются
// запросами REST, и событие отправляется уже после того, как изменение сохранено в базе.
// Поэтому потеря соединения не нарушает данные: при восстановлении страница заново
// загружает схему зала.
//
// Вход в систему для подключения к комнатам сеансов не нужен: события мест содержат
// только номера мест и пользователей, без имён и адресов электронной почты.
import { Server } from 'socket.io';
import { config } from './config.js';
import { COOKIE_NAME, userFromToken } from './auth.js';

let io = null; // сервер Socket.IO; null, пока не запущен (например, в части автотестов)

const roomOf = (sessionId) => `session:${sessionId}`;
const userRoom = (userId) => `user:${userId}`;

// Достать токен из заголовка Cookie вида "a=1; token=...; b=2".
function tokenFromCookie(header = '') {
  const pair = header.split(';').map((s) => s.trim()).find((s) => s.startsWith(`${COOKIE_NAME}=`));
  return pair ? decodeURIComponent(pair.slice(COOKIE_NAME.length + 1)) : null;
}

// Запуск Socket.IO поверх HTTP-сервера Express (один процесс, один порт).
export function initRealtime(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: config.clientUrl, credentials: true },
  });

  // Перед подключением определить пользователя по cookie (null — гость).
  // Ошибку не возвращаем: гость тоже может следить за местами.
  io.use(async (socket, next) => {
    const token = tokenFromCookie(socket.handshake.headers.cookie);
    socket.data.user = await userFromToken(token).catch(() => null);
    next();
  });

  io.on('connection', (socket) => {
    // Вошедший пользователь попадает в свою личную комнату.
    if (socket.data.user) socket.join(userRoom(socket.data.user.id));

    // ack — необязательная функция ответа клиенту (подтверждение входа в комнату).
    socket.on('session:join', (sessionId, ack) => {
      const id = Number(sessionId);
      if (!Number.isInteger(id) || id <= 0) {
        return reply(ack, { ok: false, error: 'Некорректный номер сеанса' });
      }
      socket.join(roomOf(id));
      reply(ack, { ok: true });
    });

    socket.on('session:leave', (sessionId, ack) => {
      socket.leave(roomOf(Number(sessionId)));
      reply(ack, { ok: true });
    });
  });

  return io;
}

export function closeRealtime() {
  io?.close();
  io = null;
}

function reply(ack, data) {
  if (typeof ack === 'function') ack(data);
}

// Отправить событие всем, кто находится в комнате сеанса.
function emitToSession(sessionId, event, data) {
  io?.to(roomOf(sessionId)).emit(event, { sessionId, ...data });
}

// ---------- События, которые отправляют маршруты и фоновая задача ----------

// booking — бронь из services/bookings.js после блокировки.
export function seatLocked(booking) {
  emitToSession(booking.sessionId, 'seat:locked', {
    seatId: booking.seatId,
    userId: booking.user.id,
    lockedUntil: booking.lockedUntil,
  });
}

// bookings — список { sessionId, seatId } отменённых или просроченных броней.
export function seatsReleased(bookings) {
  for (const b of bookings) {
    emitToSession(b.sessionId, 'seat:released', { seatId: b.seatId });
  }
}

// tickets — подтверждённые брони.
export function seatsConfirmed(tickets) {
  for (const t of tickets) {
    emitToSession(t.sessionId, 'seat:confirmed', { seatId: t.seatId });
  }
}

// Роль пользователя изменена администратором: его открытые вкладки обновят меню и доступ к страницам.
export function userUpdated(user) {
  io?.to(userRoom(user.id)).emit('user:updated', { role: user.role });
}
