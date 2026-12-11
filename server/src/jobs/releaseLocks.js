// Фоновая задача: снятие просроченных блокировок (ФТ-9).
// Каждые 15 секунд брони со статусом locked, срок которых истёк, переводятся в cancelled,
// и места снова становятся свободными.
import { query } from '../db.js';
import { rules } from '../config.js';

// Один проход задачи. Возвращает снятые блокировки: [{ id, sessionId, seatId }].
export async function releaseExpiredLocks() {
  const { rows } = await query(
    `UPDATE bookings SET status = 'cancelled'
     WHERE status = 'locked' AND locked_until <= now()
     RETURNING id, session_id AS "sessionId", seat_id AS "seatId"`,
  );
  return rows;
}

// Запуск задачи по таймеру. onReleased вызывается со списком снятых блокировок.
export function startReleaseLocksJob(onReleased = () => {}) {
  const timer = setInterval(async () => {
    try {
      const released = await releaseExpiredLocks();
      if (released.length > 0) onReleased(released);
    } catch (err) {
      // Ошибка одного прохода (например, база временно недоступна) не останавливает задачу.
      console.error('Ошибка снятия просроченных блокировок:', err.message);
    }
  }, rules.releaseIntervalSeconds * 1000);

  return () => clearInterval(timer); // функция остановки задачи
}
