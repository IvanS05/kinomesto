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
//
// Канал используется только для оповещения. Все изменения данных выполняются
// запросами REST, и событие отправляется уже после того, как изменение сохранено в базе.
// Поэтому потеря соединения не нарушает данные: при восстановлении страница заново
// загружает схему зала.
//
// Вход в систему для подключения не нужен: события содержат только номера мест
// и пользователей, без имён и адресов электронной почты.
import { Server } from 'socket.io';
import { config } from './config.js';

let io = null; // сервер Socket.IO; null, пока не запущен (например, в части автотестов)

const roomOf = (sessionId) => `session:${sessionId}`;

// Запуск Socket.IO поверх HTTP-сервера Express (один процесс, один порт).
export function initRealtime(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: config.clientUrl, credentials: true },
  });

  io.on('connection', (socket) => {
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
