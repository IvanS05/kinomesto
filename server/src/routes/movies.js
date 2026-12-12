// Маршруты /api/movies: фильмы афиши.
// Просмотр доступен всем, изменение — только администратору.
import { Router } from 'express';
import { query, containsPattern, FOREIGN_KEY_VIOLATION, UNIQUE_VIOLATION } from '../db.js';
import { HttpError } from '../errors.js';
import { validate, movieSchema, parseId, GENRES, AGE_RATINGS } from '../validation.js';
import { requireAuth, requireRole } from '../auth.js';

const router = Router();

// Поля фильма в том виде, в котором их получает клиент.
const MOVIE_FIELDS = `
  id, title, genre, duration_min AS "durationMin", age_rating AS "ageRating",
  description, poster_url AS "posterUrl"`;

// Название фильма уникально (индекс ux_movies_title): повтор — ошибка 409 у поля «Название».
async function saveOrConflict(run) {
  try {
    return await run();
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) {
      throw new HttpError(409, 'Фильм с таким названием уже есть', { title: 'Это название уже используется' });
    }
    throw err;
  }
}

// GET /api/movies?q=... — список фильмов (поиск по названию без учёта регистра).
router.get('/', async (req, res) => {
  const q = typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim() : null;
  const { rows } = await query(
    `SELECT ${MOVIE_FIELDS} FROM movies
     WHERE $1::text IS NULL OR title ILIKE $1
     ORDER BY title`,
    [q && containsPattern(q)],
  );
  res.json({ items: rows });
});

// GET /api/movies/options — значения выпадающих списков формы фильма.
router.get('/options', (req, res) => {
  res.json({ genres: GENRES, ageRatings: AGE_RATINGS });
});

// GET /api/movies/:id — один фильм.
router.get('/:id', async (req, res) => {
  const { rows } = await query(`SELECT ${MOVIE_FIELDS} FROM movies WHERE id = $1`, [parseId(req.params.id)]);
  if (!rows[0]) throw new HttpError(404, 'Фильм не найден');
  res.json({ movie: rows[0] });
});

// POST /api/movies — создание фильма.
router.post('/', requireAuth, requireRole('admin'), validate(movieSchema), async (req, res) => {
  const m = req.body;
  const { rows } = await saveOrConflict(() => query(
    `INSERT INTO movies (title, genre, duration_min, age_rating, description, poster_url)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${MOVIE_FIELDS}`,
    [m.title, m.genre, m.durationMin, m.ageRating, m.description, m.posterUrl],
  ));
  res.status(201).json({ movie: rows[0] });
});

// PUT /api/movies/:id — изменение фильма.
router.put('/:id', requireAuth, requireRole('admin'), validate(movieSchema), async (req, res) => {
  const m = req.body;
  const id = parseId(req.params.id);

  // Время окончания сеанса (ends_at) рассчитано по длительности фильма. Если у фильма есть
  // сеансы, новая длительность нарушила бы расписание (сеансы могли бы пересечься),
  // поэтому её изменение запрещено — остальные поля менять можно.
  const { rows: current } = await query(
    `SELECT duration_min, EXISTS (SELECT 1 FROM sessions WHERE movie_id = $1) AS "hasSessions"
     FROM movies WHERE id = $1`,
    [id],
  );
  if (!current[0]) throw new HttpError(404, 'Фильм не найден');
  if (current[0].hasSessions && current[0].duration_min !== m.durationMin) {
    throw new HttpError(409, 'У фильма есть сеансы — длительность изменить нельзя', {
      durationMin: 'По фильму созданы сеансы, длительность изменить нельзя',
    });
  }

  const { rows } = await saveOrConflict(() => query(
    `UPDATE movies
     SET title = $2, genre = $3, duration_min = $4, age_rating = $5, description = $6, poster_url = $7
     WHERE id = $1
     RETURNING ${MOVIE_FIELDS}`,
    [id, m.title, m.genre, m.durationMin, m.ageRating, m.description, m.posterUrl],
  ));
  if (!rows[0]) throw new HttpError(404, 'Фильм не найден');
  res.json({ movie: rows[0] });
});

// DELETE /api/movies/:id — удаление фильма.
// Если по фильму есть сеансы, удаление запрещает внешний ключ sessions.movie_id (ON DELETE RESTRICT).
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { rowCount } = await query('DELETE FROM movies WHERE id = $1', [parseId(req.params.id)]);
    if (rowCount === 0) throw new HttpError(404, 'Фильм не найден');
  } catch (err) {
    if (err.code === FOREIGN_KEY_VIOLATION) {
      throw new HttpError(409, 'Нельзя удалить фильм, по которому есть сеансы');
    }
    throw err;
  }
  res.status(204).end();
});

export default router;
