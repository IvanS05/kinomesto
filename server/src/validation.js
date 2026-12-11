// Проверка входящих данных по схемам библиотеки Zod.
// Схема описывает тип, длину и допустимый диапазон каждого поля.
// Проверка на клиенте нужна только для удобства — защищает именно эта проверка на сервере.
import { z } from 'zod';
import { HttpError } from './errors.js';

// ---------- Общие правила для полей ----------

// Строка с обрезкой пробелов по краям. Если поле не передано или не строка — «Заполните поле».
const text = () => z.string({ error: 'Заполните поле' }).trim();

const email = text()
  .toLowerCase()
  .max(254, 'Адрес электронной почты слишком длинный')
  .email('Некорректный адрес электронной почты');

// bcrypt учитывает только первые 72 байта пароля, поэтому длиннее не разрешаем.
const password = z
  .string({ error: 'Заполните поле' })
  .min(8, 'Пароль должен содержать не менее 8 символов')
  .max(72, 'Пароль должен содержать не более 72 символов');

const fullName = text()
  .min(2, 'Имя должно содержать не менее 2 символов')
  .max(100, 'Имя должно содержать не более 100 символов');

// ---------- Схемы запросов ----------

export const registerSchema = z.object({ fullName, email, password });

export const loginSchema = z.object({
  email,
  password: z.string({ error: 'Заполните поле' }).min(1, 'Заполните поле'),
});

// ---------- Промежуточный обработчик ----------

// validate(schema) проверяет тело запроса. Если данные некорректны — ответ 400
// со списком ошибок по полям, иначе в req.body остаются только проверенные
// и очищенные данные (лишние поля отбрасываются).
// validate(schema, 'query') проверяет параметры строки запроса и кладёт результат в req.filters.
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      throw new HttpError(400, 'Проверьте введённые данные', fieldErrors(result.error));
    }
    if (source === 'body') {
      req.body = result.data;
    } else {
      req.filters = result.data;
    }
    next();
  };
}

// Превращает ошибки Zod в объект { поле: 'сообщение' } — по первой ошибке на поле.
function fieldErrors(error) {
  const fields = {};
  for (const issue of error.issues) {
    const name = issue.path.join('.') || 'body';
    fields[name] ??= issue.message;
  }
  return fields;
}
