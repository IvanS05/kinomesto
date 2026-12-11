// Команды:
//   npm run db:init   — создать недостающие таблицы (данные не трогаются)
//   npm run db:reset  — удалить все таблицы, создать заново и заполнить тестовыми данными
import { pool } from '../src/db.js';
import { createSchema } from './schema.js';

const reset = process.argv.includes('--reset');

try {
  await createSchema({ reset });
  console.log(reset ? 'Таблицы пересозданы' : 'Схема базы данных создана');
} catch (err) {
  console.error('Ошибка при создании схемы:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
