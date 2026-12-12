// Брони: схема зала со статусами мест, блокировка, подтверждение и отмена.
//
// Жизненный цикл брони:
//
//   [свободно] --блокировка--> locked (на 5 мин) --подтверждение--> confirmed (билет)
//                                  |                                    |
//                     отмена или истёк срок                   отмена (по правилам)
//                                  v                                    v
//                              cancelled                            cancelled
//
// Защита от двойной продажи — уникальный индекс ux_bookings_active_seat в базе данных
// (db/schema.sql): на место сеанса может быть только одна бронь со статусом locked или confirmed.
// Код ниже не проверяет «свободно ли место» отдельным запросом — он просто пытается
// вставить бронь, а СУБД отклоняет вторую вставку ошибкой 23505. Так не бывает ситуации,
// когда два запроса одновременно увидели место свободным и оба его заняли.
import { query, transaction, containsPattern, UNIQUE_VIOLATION } from '../db.js';
import { rules } from '../config.js';
import { HttpError } from '../errors.js';
import { getSession } from './sessions.js';

const HOUR = 60 * 60 * 1000;

// Поля брони для клиента: место, сеанс, фильм, зал и кто оформил бронь.
const BOOKING_SELECT = `
  SELECT b.id, b.status, b.price, b.session_id AS "sessionId", b.seat_id AS "seatId",
         st.row_number AS "row", st.seat_number AS "seat",
         b.locked_until AS "lockedUntil", b.ticket_code AS "ticketCode",
         b.customer_name AS "customerName", b.created_at AS "createdAt", b.confirmed_at AS "confirmedAt",
         se.starts_at AS "startsAt", m.title AS "movieTitle", m.age_rating AS "ageRating",
         h.name AS "hallName",
         json_build_object('id', u.id, 'fullName', u.full_name, 'email', u.email, 'role', u.role) AS "user"
  FROM bookings b
  JOIN seats st ON st.id = b.seat_id
  JOIN sessions se ON se.id = b.session_id
  JOIN movies m ON m.id = se.movie_id
  JOIN halls h ON h.id = se.hall_id
  JOIN users u ON u.id = b.user_id`;

async function getBookings(ids) {
  const { rows } = await query(`${BOOKING_SELECT} WHERE b.id = ANY($1::int[]) ORDER BY st.row_number, st.seat_number`, [ids]);
  return rows;
}

const isStaff = (user) => user.role === 'cashier' || user.role === 'admin';

// ---------- Схема зала ----------

// Схема зала сеанса с текущим статусом каждого места:
//   free — свободно, locked — заблокировано, sold — продано, disabled — исключено из продажи.
// Если пользователь вошёл, у его заблокированных мест mine = true и есть bookingId,
// чтобы страница могла подтвердить или отменить их (например, после перезагрузки).
export async function getSeatMap(sessionId, user) {
  const session = await getSession(sessionId);

  const { rows } = await query(
    `SELECT st.id, st.row_number AS "row", st.seat_number AS "seat", st.is_active,
            b.id AS booking_id, b.status, b.user_id, b.locked_until, b.price
     FROM sessions se
     JOIN seats st ON st.hall_id = se.hall_id
     LEFT JOIN bookings b ON b.seat_id = st.id AND b.session_id = se.id AND b.status <> 'cancelled'
     WHERE se.id = $1
     ORDER BY st.row_number, st.seat_number`,
    [sessionId],
  );

  const now = new Date();
  const seats = rows.map((r) => {
    const seat = { id: r.id, row: r.row, seat: r.seat, status: 'free' };
    if (!r.is_active) {
      seat.status = 'disabled';
    } else if (r.status === 'confirmed') {
      seat.status = 'sold';
    } else if (r.status === 'locked' && r.locked_until > now) {
      // Просроченная блокировка, которую фоновая задача ещё не сняла, считается свободной.
      seat.status = 'locked';
      seat.lockedUntil = r.locked_until;
      if (user && r.user_id === user.id) {
        seat.mine = true;
        seat.bookingId = r.booking_id;
        seat.price = r.price; // цена, зафиксированная при выборе места
      }
    }
    return seat;
  });

  const { rows: hallRows } = await query(
    'SELECT id, name, rows_count AS "rowsCount", seats_per_row AS "seatsPerRow" FROM halls WHERE id = $1',
    [session.hall.id],
  );

  // serverTime нужен клиенту, чтобы таймер блокировки не зависел от неточных часов компьютера.
  return { session, hall: hallRows[0], seats, serverTime: now };
}

// ---------- Блокировка места ----------

// Блокирует место на rules.lockMinutes минут. Возвращает созданную бронь.
export async function lockSeat(user, { sessionId, seatId }) {
  const bookingId = await transaction(async (client) => {
    const { rows: sessions } = await client.query(
      'SELECT id, hall_id, starts_at, price FROM sessions WHERE id = $1',
      [sessionId],
    );
    const session = sessions[0];
    if (!session) throw new HttpError(404, 'Сеанс не найден');
    if (session.starts_at <= new Date()) {
      throw new HttpError(409, 'Сеанс уже начался, бронирование закрыто');
    }

    // Место должно принадлежать залу этого сеанса и быть доступным для продажи.
    const { rows: seats } = await client.query('SELECT hall_id, is_active FROM seats WHERE id = $1', [seatId]);
    if (!seats[0] || seats[0].hall_id !== session.hall_id) {
      throw new HttpError(400, 'Место не относится к залу этого сеанса');
    }
    if (!seats[0].is_active) {
      throw new HttpError(409, 'Это место недоступно для продажи');
    }

    // Лимит мест на одного пользователя. Блокировка pg_advisory_xact_lock по паре
    // (пользователь, сеанс) выстраивает в очередь одновременные запросы одного пользователя,
    // иначе два параллельных запроса могли бы оба увидеть 5 мест и занять 7-е.
    await client.query('SELECT pg_advisory_xact_lock($1, $2)', [user.id, sessionId]);
    const { rows: counts } = await client.query(
      `SELECT count(*)::int AS n FROM bookings
       WHERE user_id = $1 AND session_id = $2 AND status = 'locked' AND locked_until > now()`,
      [user.id, sessionId],
    );
    if (counts[0].n >= rules.maxSeatsPerSession) {
      throw new HttpError(409, `Можно выбрать не более ${rules.maxSeatsPerSession} мест на сеанс`);
    }

    // Если на этом месте осталась просроченная блокировка (фоновая задача её ещё не сняла),
    // отменяем её, иначе уникальный индекс не даст занять место.
    await client.query(
      `UPDATE bookings SET status = 'cancelled'
       WHERE session_id = $1 AND seat_id = $2 AND status = 'locked' AND locked_until <= now()`,
      [sessionId, seatId],
    );

    // Главное действие: вставка брони. Если место уже занято (locked или confirmed),
    // СУБД вернёт ошибку 23505 по индексу ux_bookings_active_seat.
    try {
      const { rows } = await client.query(
        `INSERT INTO bookings (session_id, seat_id, user_id, status, price, locked_until)
         VALUES ($1, $2, $3, 'locked', $4, now() + make_interval(mins => $5))
         RETURNING id`,
        [sessionId, seatId, user.id, session.price, rules.lockMinutes],
      );
      return rows[0].id;
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) {
        throw new HttpError(409, 'Место уже занято другим пользователем');
      }
      throw err;
    }
  });

  const [booking] = await getBookings([bookingId]);
  return booking;
}

// ---------- Подтверждение ----------

// Подтверждает заблокированные места: статус confirmed и уникальный код билета.
// Клиент подтверждает только свои брони. Кассир и администратор — любые;
// при продаже в кассе (бронь оформлена самим кассиром) обязательно имя посетителя.
// Подтверждаются все брони или ни одной (одна транзакция).
export async function confirmBookings(user, { bookingIds, customerName }) {
  const ids = [...new Set(bookingIds)];

  await transaction(async (client) => {
    // FOR UPDATE блокирует строки броней до конца транзакции: фоновая задача
    // или параллельная отмена не изменят их, пока идёт подтверждение.
    const { rows } = await client.query(
      `SELECT b.id, b.user_id, b.status, b.locked_until, se.starts_at
       FROM bookings b JOIN sessions se ON se.id = b.session_id
       WHERE b.id = ANY($1::int[])
       FOR UPDATE OF b`,
      [ids],
    );

    // Чужие брони клиенту не видны — отвечаем так же, как на несуществующие.
    const visible = rows.filter((b) => isStaff(user) || b.user_id === user.id);
    if (visible.length !== ids.length) {
      throw new HttpError(404, 'Бронь не найдена');
    }

    const now = new Date();
    for (const b of visible) {
      if (b.status !== 'locked' || b.locked_until <= now) {
        throw new HttpError(409, 'Срок блокировки истёк или бронь уже обработана. Выберите места заново');
      }
      if (b.starts_at <= now) {
        throw new HttpError(409, 'Сеанс уже начался');
      }
    }

    const soldAtCashDesk = isStaff(user) && visible.some((b) => b.user_id === user.id);
    if (soldAtCashDesk && !customerName) {
      throw new HttpError(400, 'Проверьте введённые данные', { customerName: 'Укажите имя посетителя' });
    }

    // gen_random_uuid() — случайный уникальный код билета (его содержит QR-код).
    await client.query(
      `UPDATE bookings
       SET status = 'confirmed', ticket_code = gen_random_uuid(), confirmed_at = now(),
           locked_until = NULL, customer_name = COALESCE($2, customer_name)
       WHERE id = ANY($1::int[])`,
      [ids, isStaff(user) ? customerName ?? null : null],
    );
  });

  return getBookings(ids);
}

// ---------- Отмена ----------

// Отмена брони:
//   - заблокированную — в любой момент до начала сеанса;
//   - подтверждённую клиент отменяет не позднее чем за 1 ч до начала, кассир и администратор — до начала.
export async function cancelBooking(user, bookingId) {
  await transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT b.id, b.user_id, b.status, se.starts_at
       FROM bookings b JOIN sessions se ON se.id = b.session_id
       WHERE b.id = $1
       FOR UPDATE OF b`,
      [bookingId],
    );
    const b = rows[0];
    if (!b || (!isStaff(user) && b.user_id !== user.id)) {
      throw new HttpError(404, 'Бронь не найдена');
    }
    if (b.status === 'cancelled') {
      throw new HttpError(409, 'Бронь уже отменена');
    }

    const msLeft = b.starts_at.getTime() - Date.now();
    if (msLeft <= 0) {
      throw new HttpError(409, 'Сеанс уже начался, отмена невозможна');
    }
    if (b.status === 'confirmed' && !isStaff(user) && msLeft < rules.clientCancelHours * HOUR) {
      throw new HttpError(409, `Отменить билет можно не позднее чем за ${rules.clientCancelHours} ч до начала сеанса`);
    }

    await client.query(
      "UPDATE bookings SET status = 'cancelled', locked_until = NULL WHERE id = $1",
      [bookingId],
    );
  });

  const [booking] = await getBookings([bookingId]);
  return booking;
}

// ---------- Список броней ----------

// Клиент видит только свои брони, кассир и администратор — все.
// Поиск — по имени и адресу клиента, по имени посетителя, указанному кассиром,
// и по названию фильма (например, чтобы найти всех, кто купил билеты на фильм).
// Блокировки, которые сняли или которые истекли до оплаты (cancelled без confirmed_at),
// в список не попадают: это не брони, а брошенный выбор мест.
const BOOKING_SORT = { created_at: 'b.created_at', starts_at: 'se.starts_at' };

export async function listBookings(user, { q, status, sort, order }) {
  const orderBy = `${BOOKING_SORT[sort]} ${order === 'asc' ? 'ASC' : 'DESC'}, b.id DESC`;
  const { rows } = await query(
    `${BOOKING_SELECT}
     WHERE ($1::int IS NULL OR b.user_id = $1)
       AND NOT (b.status = 'cancelled' AND b.confirmed_at IS NULL)
       AND ($2::text IS NULL OR u.full_name ILIKE $2 OR u.email ILIKE $2 OR b.customer_name ILIKE $2 OR m.title ILIKE $2)
       AND ($3::text IS NULL OR b.status = $3)
     ORDER BY ${orderBy}
     LIMIT 500`,
    [isStaff(user) ? null : user.id, q ? containsPattern(q) : null, status ?? null],
  );
  return rows;
}
