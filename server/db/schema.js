// Создание таблиц базы данных по файлу schema.sql.
import { readFile } from 'node:fs/promises';
import { pool } from '../src/db.js';

// reset = true — сначала удалить все таблицы вместе с данными.
export async function createSchema({ reset = false } = {}) {
  if (reset) {
    await pool.query('DROP TABLE IF EXISTS bookings, sessions, seats, halls, movies, users CASCADE');
  }
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(schema);
}
