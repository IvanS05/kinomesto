// Залы и схемы мест (конструктор зала).
//
// Правила (ФТ-5, раздел 2.2):
//   - при создании зала места создаются автоматически: rowsCount × seatsPerRow;
//   - в конструкторе отдельные места можно исключить из продажи (is_active = false);
//   - схему зала (размер и исключённые места), по которому уже созданы сеансы, менять нельзя,
//     иначе уже проданные билеты могут указывать на несуществующие места.
import { query, transaction, UNIQUE_VIOLATION, FOREIGN_KEY_VIOLATION } from '../db.js';
import { HttpError } from '../errors.js';

const HALL_FIELDS = `
  h.id, h.name, h.rows_count AS "rowsCount", h.seats_per_row AS "seatsPerRow",
  (SELECT count(*)::int FROM seats s WHERE s.hall_id = h.id AND s.is_active) AS "activeSeats",
  EXISTS (SELECT 1 FROM sessions se WHERE se.hall_id = h.id) AS "hasSessions"`;

export async function listHalls() {
  const { rows } = await query(`SELECT ${HALL_FIELDS} FROM halls h ORDER BY h.name`);
  return rows;
}

// Зал вместе со всеми местами (для конструктора и для схемы зала).
export async function getHall(id) {
  const { rows } = await query(`SELECT ${HALL_FIELDS} FROM halls h WHERE h.id = $1`, [id]);
  if (!rows[0]) throw new HttpError(404, 'Зал не найден');

  const { rows: seats } = await query(
    `SELECT id, row_number AS "row", seat_number AS "seat", is_active AS "isActive"
     FROM seats WHERE hall_id = $1
     ORDER BY row_number, seat_number`,
    [id],
  );
  return { ...rows[0], seats };
}

export async function createHall({ name, rowsCount, seatsPerRow }) {
  const id = await transaction(async (client) => {
    const { rows } = await insertOrConflict(() =>
      client.query(
        'INSERT INTO halls (name, rows_count, seats_per_row) VALUES ($1, $2, $3) RETURNING id',
        [name, rowsCount, seatsPerRow],
      ),
    );
    await generateSeats(client, rows[0].id, rowsCount, seatsPerRow);
    return rows[0].id;
  });
  return getHall(id);
}

// Изменение названия и размера зала. При изменении размера места создаются заново.
export async function updateHall(id, { name, rowsCount, seatsPerRow }) {
  await transaction(async (client) => {
    const hall = await lockHall(client, id);
    const sizeChanged = hall.rows_count !== rowsCount || hall.seats_per_row !== seatsPerRow;

    if (sizeChanged) {
      await ensureNoSessions(client, id);
      await client.query('DELETE FROM seats WHERE hall_id = $1', [id]);
      await generateSeats(client, id, rowsCount, seatsPerRow);
    }
    await insertOrConflict(() =>
      client.query(
        'UPDATE halls SET name = $2, rows_count = $3, seats_per_row = $4 WHERE id = $1',
        [id, name, rowsCount, seatsPerRow],
      ),
    );
  });
  return getHall(id);
}

// Конструктор схемы: disabledSeats — места, исключённые из продажи, например [{ row: 1, seat: 5 }].
// Все остальные места зала становятся доступными.
export async function updateHallSeats(id, disabledSeats) {
  await transaction(async (client) => {
    const hall = await lockHall(client, id);
    await ensureNoSessions(client, id);

    const outside = disabledSeats.find((s) => s.row > hall.rows_count || s.seat > hall.seats_per_row);
    if (outside) {
      throw new HttpError(400, `Места «ряд ${outside.row}, место ${outside.seat}» нет в зале`);
    }

    await client.query('UPDATE seats SET is_active = true WHERE hall_id = $1', [id]);
    // unnest превращает два массива (ряды и места) в набор пар (ряд, место).
    await client.query(
      `UPDATE seats SET is_active = false
       WHERE hall_id = $1
         AND (row_number, seat_number) IN (SELECT * FROM unnest($2::int[], $3::int[]))`,
      [id, disabledSeats.map((s) => s.row), disabledSeats.map((s) => s.seat)],
    );
  });
  return getHall(id);
}

// Удаление зала вместе с местами. Если по залу есть сеансы,
// удаление запрещает внешний ключ sessions.hall_id (ON DELETE RESTRICT).
export async function deleteHall(id) {
  try {
    const { rowCount } = await query('DELETE FROM halls WHERE id = $1', [id]);
    if (rowCount === 0) throw new HttpError(404, 'Зал не найден');
  } catch (err) {
    if (err.code === FOREIGN_KEY_VIOLATION) {
      throw new HttpError(409, 'Нельзя удалить зал, по которому есть сеансы');
    }
    throw err;
  }
}

// ---------- Вспомогательные функции ----------

// Создать все места зала одним запросом: generate_series перебирает ряды и места.
function generateSeats(client, hallId, rowsCount, seatsPerRow) {
  return client.query(
    `INSERT INTO seats (hall_id, row_number, seat_number)
     SELECT $1, r, s FROM generate_series(1, $2) AS r, generate_series(1, $3) AS s`,
    [hallId, rowsCount, seatsPerRow],
  );
}

// Прочитать зал и заблокировать его строку до конца транзакции (FOR UPDATE),
// чтобы два администратора не изменяли один зал одновременно.
async function lockHall(client, id) {
  const { rows } = await client.query('SELECT * FROM halls WHERE id = $1 FOR UPDATE', [id]);
  if (!rows[0]) throw new HttpError(404, 'Зал не найден');
  return rows[0];
}

async function ensureNoSessions(client, hallId) {
  const { rowCount } = await client.query('SELECT 1 FROM sessions WHERE hall_id = $1 LIMIT 1', [hallId]);
  if (rowCount > 0) {
    throw new HttpError(409, 'Нельзя изменить схему зала, по которому созданы сеансы');
  }
}

// Название зала уникально (UNIQUE в таблице halls).
async function insertOrConflict(run) {
  try {
    return await run();
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) {
      throw new HttpError(409, 'Зал с таким названием уже существует', {
        name: 'Это название уже используется',
      });
    }
    throw err;
  }
}
