// Сеансы: поиск с сортировкой и проверка расписания.
//
// Правила расписания (ФТ-6, раздел 2.2):
//   - время начала не в прошлом и не дальше недели: день сеанса — с сегодняшнего
//     по (сегодня + 6) по времени кинотеатра, как дни на афише;
//   - сеансы одного зала не пересекаются с учётом длительности фильма
//     и 15 минут на подготовку зала;
//   - у сеанса, на который уже есть брони, нельзя менять фильм, зал и время (цену — можно);
//   - сеанс с проданными (подтверждёнными) билетами удалить нельзя.
import { query, transaction, containsPattern } from '../db.js';
import { config, rules } from '../config.js';
import { HttpError } from '../errors.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

// Дата ГГГГ-ММ-ДД в часовом поясе кинотеатра (по ней определяется день сеанса).
const cinemaDate = (date) => date.toLocaleDateString('sv-SE', { timeZone: config.timeZone });

// Поля сеанса для клиента: фильм и зал вложенными объектами,
// freeSeats — сколько мест ещё можно купить, bookedSeats — сколько действующих броней
// (по нему форма администратора блокирует изменение фильма, зала и времени).
const SESSION_FIELDS = `
  s.id, s.starts_at AS "startsAt", s.ends_at AS "endsAt", s.price,
  json_build_object(
    'id', m.id, 'title', m.title, 'genre', m.genre, 'durationMin', m.duration_min,
    'ageRating', m.age_rating, 'description', m.description, 'posterUrl', m.poster_url
  ) AS movie,
  json_build_object('id', h.id, 'name', h.name) AS hall,
  (SELECT count(*)::int FROM seats st WHERE st.hall_id = s.hall_id AND st.is_active)
    - (SELECT count(*)::int FROM bookings b WHERE b.session_id = s.id AND b.status <> 'cancelled')
    AS "freeSeats",
  (SELECT count(*)::int FROM bookings b WHERE b.session_id = s.id AND b.status <> 'cancelled')
    AS "bookedSeats"`;

const SESSION_FROM = `
  FROM sessions s
  JOIN movies m ON m.id = s.movie_id
  JOIN halls h ON h.id = s.hall_id`;

// Допустимые поля сортировки. В текст SQL подставляется значение из этого списка,
// а не то, что прислал пользователь, — так исключается внедрение SQL-кода.
const SORT_COLUMNS = { starts_at: 's.starts_at', price: 's.price' };

// Список сеансов, которые ещё не начались.
// filters: { q, genre, date, hallId, sort, order } — уже проверены схемой sessionFiltersSchema.
export async function listSessions({ q, genre, date, hallId, sort, order }) {
  const orderBy = `${SORT_COLUMNS[sort]} ${order === 'desc' ? 'DESC' : 'ASC'}, s.starts_at, s.id`;
  const { rows } = await query(
    `SELECT ${SESSION_FIELDS} ${SESSION_FROM}
     WHERE s.starts_at > now()
       AND ($1::text IS NULL OR m.title ILIKE $1)
       AND ($2::text IS NULL OR m.genre = $2)
       AND ($3::date IS NULL OR (s.starts_at AT TIME ZONE $4::text)::date = $3)
       AND ($5::int IS NULL OR s.hall_id = $5)
     ORDER BY ${orderBy}`,
    [q ? containsPattern(q) : null, genre ?? null, date ?? null, config.timeZone, hallId ?? null],
  );
  return rows;
}

export async function getSession(id) {
  const { rows } = await query(`SELECT ${SESSION_FIELDS} ${SESSION_FROM} WHERE s.id = $1`, [id]);
  if (!rows[0]) throw new HttpError(404, 'Сеанс не найден');
  return rows[0];
}

// data: { movieId, hallId, startsAt, price }
export async function createSession(data) {
  const id = await transaction(async (client) => {
    const endsAt = await checkSchedule(client, data);
    const { rows } = await client.query(
      `INSERT INTO sessions (movie_id, hall_id, starts_at, ends_at, price)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [data.movieId, data.hallId, data.startsAt, endsAt, data.price],
    );
    return rows[0].id;
  });
  return getSession(id);
}

export async function updateSession(id, data) {
  await transaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM sessions WHERE id = $1 FOR UPDATE', [id]);
    const current = rows[0];
    if (!current) throw new HttpError(404, 'Сеанс не найден');

    const scheduleChanged =
      current.movie_id !== data.movieId ||
      current.hall_id !== data.hallId ||
      current.starts_at.getTime() !== new Date(data.startsAt).getTime();

    if (scheduleChanged && (await hasActiveBookings(client, id))) {
      throw new HttpError(409, 'Нельзя изменить фильм, зал или время сеанса, на который уже есть брони');
    }

    const endsAt = await checkSchedule(client, { ...data, excludeId: id });
    await client.query(
      `UPDATE sessions SET movie_id = $2, hall_id = $3, starts_at = $4, ends_at = $5, price = $6
       WHERE id = $1`,
      [id, data.movieId, data.hallId, data.startsAt, endsAt, data.price],
    );
  });
  return getSession(id);
}

// Удаление сеанса. Незавершённые и отменённые брони удаляются вместе с ним (ON DELETE CASCADE).
export async function deleteSession(id) {
  await transaction(async (client) => {
    const { rowCount } = await client.query('SELECT 1 FROM sessions WHERE id = $1 FOR UPDATE', [id]);
    if (rowCount === 0) throw new HttpError(404, 'Сеанс не найден');

    // Удалять можно только сеанс без истории продаж. Если билет хоть раз был оплачен
    // (confirmed_at заполнено — даже если потом билет отменили), сеанс остаётся в базе:
    // иначе каскадное удаление стёрло бы оплаченные и возвращённые билеты.
    // Активная блокировка — кто-то прямо сейчас выбирает места на этот сеанс.
    const { rows } = await client.query(
      `SELECT bool_or(confirmed_at IS NOT NULL) AS "wasSold",
              bool_or(status = 'locked' AND locked_until > now()) AS "isLocked"
       FROM bookings WHERE session_id = $1`,
      [id],
    );
    if (rows[0].wasSold) {
      throw new HttpError(409, 'На сеанс продавались билеты — удалить его нельзя, история продаж сохраняется');
    }
    if (rows[0].isLocked) {
      throw new HttpError(409, 'Сейчас на сеанс выбирают места — попробуйте удалить его через несколько минут');
    }

    // Вместе с сеансом удаляются только брошенные выборы мест (никогда не оплаченные брони).
    await client.query('DELETE FROM sessions WHERE id = $1', [id]);
  });
}

// ---------- Проверка расписания ----------

// Проверяет фильм, зал, время начала и пересечение с другими сеансами зала.
// Возвращает время окончания сеанса (ends_at).
async function checkSchedule(client, { movieId, hallId, startsAt, excludeId = null }) {
  const { rows: movies } = await client.query('SELECT duration_min FROM movies WHERE id = $1', [movieId]);
  if (!movies[0]) throw new HttpError(400, 'Проверьте введённые данные', { movieId: 'Фильм не найден' });

  // Блокировка строки зала до конца транзакции: если два администратора одновременно
  // создают сеансы в одном зале, второй дождётся первого и увидит его сеанс при проверке.
  const { rowCount: hallFound } = await client.query('SELECT 1 FROM halls WHERE id = $1 FOR UPDATE', [hallId]);
  if (!hallFound) throw new HttpError(400, 'Проверьте введённые данные', { hallId: 'Зал не найден' });

  const start = new Date(startsAt);
  const now = Date.now();
  if (start.getTime() <= now) {
    throw new HttpError(400, 'Проверьте введённые данные', {
      startsAt: 'Время начала не может быть в прошлом',
    });
  }
  // Последний день расписания — сегодня + 6 дней (всего 7 дней, как на афише).
  // Даты в формате ГГГГ-ММ-ДД можно сравнивать как строки.
  const lastDay = new Date(now + (rules.scheduleDays - 1) * DAY);
  if (cinemaDate(start) > cinemaDate(lastDay)) {
    const [, month, day] = cinemaDate(lastDay).split('-');
    throw new HttpError(400, 'Проверьте введённые данные', {
      startsAt: `Расписание составляется на неделю вперёд: не позднее ${day}.${month}`,
    });
  }

  // Сеанс занимает зал на время фильма плюс подготовку зала.
  const end = new Date(start.getTime() + (movies[0].duration_min + rules.hallPrepMinutes) * MINUTE);

  // Два интервала пересекаются, если каждый начинается раньше, чем заканчивается другой.
  const { rows: overlaps } = await client.query(
    `SELECT s.starts_at, s.ends_at, m.title
     FROM sessions s JOIN movies m ON m.id = s.movie_id
     WHERE s.hall_id = $1
       AND s.starts_at < $3 AND s.ends_at > $2
       AND ($4::int IS NULL OR s.id <> $4)
     LIMIT 1`,
    [hallId, start, end, excludeId],
  );
  if (overlaps[0]) {
    const o = overlaps[0];
    throw new HttpError(
      409,
      `Зал занят: сеанс «${o.title}» ${formatTime(o.starts_at)}–${formatTime(o.ends_at, false)}. ` +
        `Между сеансами нужно ${rules.hallPrepMinutes} мин на подготовку зала`,
    );
  }
  return end;
}

async function hasActiveBookings(client, sessionId) {
  const { rowCount } = await client.query(
    "SELECT 1 FROM bookings WHERE session_id = $1 AND status <> 'cancelled' LIMIT 1",
    [sessionId],
  );
  return rowCount > 0;
}

// 20.12 18:30 (или только 18:30) в часовом поясе кинотеатра.
function formatTime(date, withDate = true) {
  const options = { timeZone: config.timeZone, hour: '2-digit', minute: '2-digit' };
  if (withDate) Object.assign(options, { day: '2-digit', month: '2-digit' });
  return date.toLocaleString('ru-RU', options);
}
