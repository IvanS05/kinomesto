// Команда: npm run db:prepare — подготовка базы при запуске в Docker.
// Создаёт недостающие таблицы и, если база пустая (нет ни одного пользователя),
// заполняет её тестовыми данными. Существующие данные не изменяются.
import { pool, query } from '../src/db.js';
import { createSchema } from './schema.js';
import { seedDatabase } from './testData.js';

try {
  await createSchema({ reset: false });
  const { rows } = await query('SELECT count(*)::int AS n FROM users');
  if (rows[0].n === 0) {
    const summary = await seedDatabase();
    console.log('База пустая — добавлены тестовые данные:', summary);
  } else {
    console.log('База данных готова, данные сохранены');
  }
} catch (err) {
  console.error('Ошибка при подготовке базы данных:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
