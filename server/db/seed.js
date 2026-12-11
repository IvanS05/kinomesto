// Команда: npm run db:seed — очистить таблицы и заполнить тестовыми данными.
// Сами данные описаны в testData.js.
import { pool } from '../src/db.js';
import { seedDatabase } from './testData.js';

try {
  const summary = await seedDatabase();
  console.log('Тестовые данные добавлены:', summary);
} catch (err) {
  console.error('Ошибка при заполнении базы данных:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
