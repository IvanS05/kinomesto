// Маршруты /api/bookings: блокировка, подтверждение, отмена и список броней.
// Доступны вошедшим пользователям (клиент, кассир, администратор). Логика — в services/bookings.js.
// После каждого изменения статуса места всем, кто смотрит схему зала, отправляется событие Socket.IO.
import { Router } from 'express';
import { validate, lockSchema, confirmSchema, bookingFiltersSchema, parseId } from '../validation.js';
import { requireAuth } from '../auth.js';
import * as bookings from '../services/bookings.js';
import * as realtime from '../realtime.js';
import { sendTickets } from '../mail.js';

const router = Router();
router.use(requireAuth);

// GET /api/bookings?q=&status=&sort=&order= — список броней.
// Клиенту — только собственные, кассиру и администратору — все.
router.get('/', validate(bookingFiltersSchema, 'query'), async (req, res) => {
  res.json({ items: await bookings.listBookings(req.user, req.filters) });
});

// POST /api/bookings — блокировка места. Тело: { sessionId, seatId }.
router.post('/', validate(lockSchema), async (req, res) => {
  const booking = await bookings.lockSeat(req.user, req.body);
  realtime.seatLocked(booking); // бронь уже сохранена — оповещаем остальных
  res.status(201).json({ booking });
});

// POST /api/bookings/confirm — подтверждение. Тело: { bookingIds: [...], customerName? }.
router.post('/confirm', validate(confirmSchema), async (req, res) => {
  const tickets = await bookings.confirmBookings(req.user, req.body);
  realtime.seatsConfirmed(tickets);
  res.json({ tickets });

  // Письмо отправляется после ответа и без ожидания: пользователь не ждёт почтовый сервер,
  // а ошибка отправки не отменяет подтверждённую бронь — билет остаётся в «Моих бронях».
  sendTickets(tickets).catch((err) => {
    console.error('Не удалось отправить письмо с билетами:', err.message);
  });
});

// POST /api/bookings/:id/cancel — отмена брони.
router.post('/:id/cancel', async (req, res) => {
  const booking = await bookings.cancelBooking(req.user, parseId(req.params.id));
  realtime.seatsReleased([booking]);
  res.json({ booking });
});

export default router;
