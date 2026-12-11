// Доступ к базе данных PostgreSQL через пул соединений библиотеки node-postgres (pg).
import pg from 'pg';
import { config } from './config.js';

// Тип NUMERIC (цены) драйвер по умолчанию возвращает строкой, чтобы не терять точность.
// Цены у нас не больше 100 руб. с двумя знаками, поэтому их безопасно преобразовать в число.
const NUMERIC_TYPE_ID = 1700;
pg.types.setTypeParser(NUMERIC_TYPE_ID, (value) => Number(value));

// Пул держит несколько открытых соединений и выдаёт их запросам по очереди,
// чтобы не открывать новое соединение на каждый запрос.
export const pool = new pg.Pool({ connectionString: config.databaseUrl });

// Выполнение одного запроса. Значения передаются отдельно от текста запроса
// ($1, $2, ...), поэтому внедрение SQL-кода через них невозможно.
export function query(text, params) {
  return pool.query(text, params);
}

// Выполнение нескольких запросов в одной транзакции.
// Если внутри work возникла ошибка, все изменения отменяются (ROLLBACK).
// Пример:
//   await transaction(async (client) => {
//     await client.query('INSERT ...');
//     await client.query('UPDATE ...');
//   });
export async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Код ошибки PostgreSQL «нарушение уникальности».
// Его возвращает индекс ux_bookings_active_seat при попытке занять уже занятое место.
export const UNIQUE_VIOLATION = '23505';
