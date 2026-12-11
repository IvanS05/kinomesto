// Маршруты /api/halls: залы и конструктор схемы мест.
// Просмотр доступен всем, изменение — только администратору. Логика — в services/halls.js.
import { Router } from 'express';
import { validate, hallSchema, hallSeatsSchema, parseId } from '../validation.js';
import { requireAuth, requireRole } from '../auth.js';
import * as halls from '../services/halls.js';

const router = Router();
const adminOnly = [requireAuth, requireRole('admin')];

// GET /api/halls — список залов.
router.get('/', async (req, res) => {
  res.json({ items: await halls.listHalls() });
});

// GET /api/halls/:id — зал со схемой мест.
router.get('/:id', async (req, res) => {
  res.json({ hall: await halls.getHall(parseId(req.params.id)) });
});

// POST /api/halls — создание зала. Тело: { name, rowsCount, seatsPerRow }.
router.post('/', adminOnly, validate(hallSchema), async (req, res) => {
  res.status(201).json({ hall: await halls.createHall(req.body) });
});

// PUT /api/halls/:id — изменение названия и размера зала.
router.put('/:id', adminOnly, validate(hallSchema), async (req, res) => {
  res.json({ hall: await halls.updateHall(parseId(req.params.id), req.body) });
});

// PUT /api/halls/:id/seats — конструктор схемы. Тело: { disabledSeats: [{ row, seat }] }.
router.put('/:id/seats', adminOnly, validate(hallSeatsSchema), async (req, res) => {
  res.json({ hall: await halls.updateHallSeats(parseId(req.params.id), req.body.disabledSeats) });
});

// DELETE /api/halls/:id — удаление зала.
router.delete('/:id', adminOnly, async (req, res) => {
  await halls.deleteHall(parseId(req.params.id));
  res.status(204).end();
});

export default router;
