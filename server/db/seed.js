// Заполнение базы данных тестовыми данными: npm run db:seed
// Перед заполнением все таблицы очищаются.
//
// Учётные записи для входа:
//   admin@kinomesto.by    / admin12345    — администратор
//   cashier@kinomesto.by  / cashier12345  — кассир
//   client@kinomesto.by   / client12345   — клиент
//   client2@kinomesto.by  / client12345   — второй клиент (для проверки работы в реальном времени)
import bcrypt from 'bcrypt';
import { pool, transaction } from '../src/db.js';
import { rules } from '../src/config.js';

// key — имя, под которым id пользователя доступен ниже в этом скрипте.
const users = [
  { key: 'admin', email: 'admin@kinomesto.by', password: 'admin12345', fullName: 'Администратор Кинотеатра', role: 'admin' },
  { key: 'cashier', email: 'cashier@kinomesto.by', password: 'cashier12345', fullName: 'Ольга Кассирова', role: 'cashier' },
  { key: 'client', email: 'client@kinomesto.by', password: 'client12345', fullName: 'Иван Петров', role: 'client' },
  { key: 'client2', email: 'client2@kinomesto.by', password: 'client12345', fullName: 'Анна Сидорова', role: 'client' },
];

const movies = [
  { title: 'Интерстеллар', genre: 'фантастика', duration: 169, age: '12+',
    description: 'Группа исследователей отправляется через червоточину в поисках нового дома для человечества.' },
  { title: 'Дюна: Часть вторая', genre: 'фантастика', duration: 166, age: '12+',
    description: 'Пол Атрейдес объединяется с фременами, чтобы отомстить заговорщикам, уничтожившим его семью.' },
  { title: 'Головоломка 2', genre: 'мультфильм', duration: 96, age: '6+',
    description: 'Райли становится подростком, и в штабе её эмоций появляются новые обитатели.' },
  { title: 'Оппенгеймер', genre: 'драма', duration: 180, age: '16+',
    description: 'История физика Роберта Оппенгеймера и создания атомной бомбы.' },
  { title: 'Джентльмены', genre: 'комедия', duration: 113, age: '18+',
    description: 'Американец, построивший в Лондоне прибыльный бизнес, решает его продать.' },
  { title: 'Начало', genre: 'триллер', duration: 148, age: '12+',
    description: 'Профессиональный вор похищает секреты из подсознания людей во время сна.' },
];

// Залы: название, число рядов, мест в ряду и места, исключённые из продажи [ряд, место].
const halls = [
  { name: 'Зал 1', rows: 10, perRow: 14, inactive: [[1, 1], [1, 2], [1, 13], [1, 14]] },
  { name: 'Зал 2', rows: 6, perRow: 10, inactive: [] },
  { name: 'VIP-зал', rows: 4, perRow: 6, inactive: [] },
];

// Время начала сеансов в течение дня и цена билета для каждого времени.
const slots = [
  { time: '10:00', price: 8 },
  { time: '13:30', price: 10 },
  { time: '17:00', price: 12 },
  { time: '20:30', price: 14 },
];
const VIP_EXTRA_PRICE = 10;
const DAYS = 7;

async function insertUsers(client) {
  const ids = {};
  for (const u of users) {
    const hash = await bcrypt.hash(u.password, rules.bcryptRounds);
    const { rows } = await client.query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [u.email, hash, u.fullName, u.role],
    );
    ids[u.key] = rows[0].id;
  }
  return ids;
}

async function insertMovies(client) {
  const result = [];
  for (const m of movies) {
    const { rows } = await client.query(
      `INSERT INTO movies (title, genre, duration_min, age_rating, description)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, duration_min`,
      [m.title, m.genre, m.duration, m.age, m.description],
    );
    result.push(rows[0]);
  }
  return result;
}

async function insertHalls(client) {
  const result = [];
  for (const h of halls) {
    const { rows } = await client.query(
      'INSERT INTO halls (name, rows_count, seats_per_row) VALUES ($1, $2, $3) RETURNING id',
      [h.name, h.rows, h.perRow],
    );
    const hallId = rows[0].id;

    // Все места зала создаются одним запросом: generate_series перебирает ряды и места.
    await client.query(
      `INSERT INTO seats (hall_id, row_number, seat_number)
       SELECT $1, r, s FROM generate_series(1, $2) AS r, generate_series(1, $3) AS s`,
      [hallId, h.rows, h.perRow],
    );
    for (const [row, seat] of h.inactive) {
      await client.query(
        'UPDATE seats SET is_active = false WHERE hall_id = $1 AND row_number = $2 AND seat_number = $3',
        [hallId, row, seat],
      );
    }
    result.push({ id: hallId, name: h.name });
  }
  return result;
}

async function insertSessions(client, movieList, hallList) {
  const now = new Date();
  const result = [];
  let movieIndex = 0;

  for (let day = 0; day < DAYS; day++) {
    for (const hall of hallList) {
      for (const slot of slots) {
        const [hours, minutes] = slot.time.split(':').map(Number);
        const startsAt = new Date(now);
        startsAt.setDate(now.getDate() + day);
        startsAt.setHours(hours, minutes, 0, 0);
        if (startsAt <= now) continue; // сеансы в прошлом не создаём

        // Фильмы чередуются, чтобы в разных залах шли разные фильмы.
        const movie = movieList[movieIndex % movieList.length];
        movieIndex++;

        const endsAt = new Date(startsAt.getTime() + (movie.duration_min + rules.hallPrepMinutes) * 60_000);
        const price = slot.price + (hall.name === 'VIP-зал' ? VIP_EXTRA_PRICE : 0);

        const { rows } = await client.query(
          `INSERT INTO sessions (movie_id, hall_id, starts_at, ends_at, price)
           VALUES ($1, $2, $3, $4, $5) RETURNING id, hall_id, price`,
          [movie.id, hall.id, startsAt, endsAt, price],
        );
        result.push(rows[0]);
      }
    }
  }
  return result;
}

// Несколько уже проданных мест на ближайших сеансах, чтобы схема зала не была пустой.
async function insertSampleBookings(client, sessionList, userIds) {
  const nearest = sessionList.slice(0, 3);
  let count = 0;
  for (const session of nearest) {
    const { rows: seats } = await client.query(
      `SELECT id FROM seats
       WHERE hall_id = $1 AND is_active AND row_number = 4
       ORDER BY seat_number LIMIT 5`,
      [session.hall_id],
    );
    for (const [i, seat] of seats.entries()) {
      const soldAtCashDesk = i === seats.length - 1; // последнее место продано в кассе
      await client.query(
        `INSERT INTO bookings (session_id, seat_id, user_id, customer_name, status, price,
                               ticket_code, confirmed_at)
         VALUES ($1, $2, $3, $4, 'confirmed', $5, gen_random_uuid(), now())`,
        [
          session.id,
          seat.id,
          soldAtCashDesk ? userIds.cashier : userIds.client,
          soldAtCashDesk ? 'Посетитель кассы' : null,
          session.price,
        ],
      );
      count++;
    }
  }
  return count;
}

try {
  const summary = await transaction(async (client) => {
    await client.query(
      'TRUNCATE bookings, sessions, seats, halls, movies, users RESTART IDENTITY CASCADE',
    );
    const userIds = await insertUsers(client);
    const movieList = await insertMovies(client);
    const hallList = await insertHalls(client);
    const sessionList = await insertSessions(client, movieList, hallList);
    const bookingCount = await insertSampleBookings(client, sessionList, userIds);
    return {
      users: users.length,
      movies: movieList.length,
      halls: hallList.length,
      sessions: sessionList.length,
      bookings: bookingCount,
    };
  });
  console.log('Тестовые данные добавлены:', summary);
} catch (err) {
  console.error('Ошибка при заполнении базы данных:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
