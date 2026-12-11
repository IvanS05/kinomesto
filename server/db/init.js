// Создание таблиц базы данных по файлу schema.sql.
//
//   npm run db:init   — создать недостающие таблицы (данные не трогаются)
//   npm run db:reset  — удалить все таблицы, создать заново и заполнить тестовыми данными
import { readFile } from 'node:fs/promises';
import { pool } from '../src/db.js';

const reset = process.argv.includes('--reset');

try {
  if (reset) {
    await pool.query('DROP TABLE IF EXISTS bookings, sessions, seats, halls, movies, users CASCADE');
    console.log('Все таблицы удалены');
  }

  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(schema);
  console.log('Схема базы данных создана');
} catch (err) {
  console.error('Ошибка при создании схемы:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
