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
// Считаются именно байты: русская буква в кодировке UTF-8 занимает 2 байта.
const password = z
  .string({ error: 'Заполните поле' })
  .min(8, 'Пароль должен содержать не менее 8 символов')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Пароль слишком длинный: не более 72 латинских или 36 русских букв');

const fullName = text()
  .min(2, 'Имя должно содержать не менее 2 символов')
  .max(100, 'Имя должно содержать не более 100 символов');

// Целое число в диапазоне.
const integer = (min, max, label) =>
  z
    .number({ error: 'Укажите число' })
    .int('Укажите целое число')
    .min(min, `${label}: не меньше ${min}`)
    .max(max, `${label}: не больше ${max}`);

// Идентификатор записи (например, movieId в теле запроса).
const id = (message) => z.number({ error: message }).int(message).positive(message);

// Параметры строки запроса из пустого поля формы приходят как пустая строка —
// считаем такой параметр не заданным.
const optionalParam = (schema) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

// ---------- Справочники (значения для выпадающих списков) ----------

export const GENRES = [
  'боевик', 'детектив', 'документальный', 'драма', 'комедия', 'мелодрама',
  'мультфильм', 'приключения', 'триллер', 'ужасы', 'фантастика',
];
export const AGE_RATINGS = ['0+', '6+', '12+', '16+', '18+'];
export const ROLES = ['client', 'cashier', 'admin'];

// ---------- Схемы запросов: вход и регистрация ----------

export const registerSchema = z.object({ fullName, email, password });

export const loginSchema = z.object({
  email,
  password: z.string({ error: 'Заполните поле' }).min(1, 'Заполните поле'),
});

// ---------- Фильмы ----------

export const movieSchema = z.object({
  title: text().min(1, 'Заполните поле').max(200, 'Название не длиннее 200 символов'),
  genre: z.enum(GENRES, { error: 'Выберите жанр из списка' }),
  durationMin: integer(30, 300, 'Продолжительность, мин'),
  ageRating: z.enum(AGE_RATINGS, { error: 'Выберите возрастное ограничение из списка' }),
  description: text().max(2000, 'Описание не длиннее 2000 символов').default(''),
  // Ссылка на постер необязательна: пустая строка превращается в null.
  // Допускаются только адреса http и https: ссылки вида javascript: или data: отклоняются.
  posterUrl: z.preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    z
      .url({ protocol: /^https?$/, error: 'Укажите ссылку, начинающуюся с http:// или https://' })
      .max(500, 'Ссылка не длиннее 500 символов')
      .nullable(),
  ),
});

// ---------- Залы ----------

export const hallSchema = z.object({
  name: text().min(1, 'Заполните поле').max(50, 'Название не длиннее 50 символов'),
  rowsCount: integer(1, 30, 'Число рядов'),
  seatsPerRow: integer(1, 40, 'Число мест в ряду'),
});

// Конструктор схемы зала присылает список мест, исключённых из продажи.
export const hallSeatsSchema = z.object({
  disabledSeats: z.array(
    z.object({ row: integer(1, 30, 'Ряд'), seat: integer(1, 40, 'Место') }),
    { error: 'Ожидается список мест' },
  ),
});

// ---------- Сеансы ----------

export const sessionSchema = z.object({
  movieId: id('Выберите фильм'),
  hallId: id('Выберите зал'),
  // Дата и время в формате ISO 8601 с часовым поясом, например 2026-12-20T18:30:00.000Z.
  // Проверки «не в прошлом» и «не дальше недели» выполняет services/sessions.js,
  // так как они зависят от текущего момента.
  startsAt: z.iso.datetime({ offset: true, error: 'Укажите дату и время начала' }),
  price: z
    .number({ error: 'Укажите цену' })
    .min(1, 'Цена: не меньше 1 руб.')
    .max(100, 'Цена: не больше 100 руб.')
    // Копейки: value * 100 должно быть целым (с допуском на погрешность дробных чисел).
    .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, 'Не больше двух знаков после запятой'),
});

// Параметры поиска сеансов: GET /api/sessions?q=...&genre=...&date=...&sort=...&order=...
// Недопустимые sort и order не вызывают ошибку, а заменяются значениями по умолчанию.
export const sessionFiltersSchema = z.object({
  q: optionalParam(text().max(100)),
  genre: optionalParam(z.enum(GENRES, { error: 'Неизвестный жанр' })),
  date: optionalParam(z.iso.date({ error: 'Дата в формате ГГГГ-ММ-ДД' })),
  // Параметры строки запроса — строки, поэтому номер зала приводится к числу.
  hallId: optionalParam(z.coerce.number({ error: 'Неизвестный зал' }).int('Неизвестный зал').positive('Неизвестный зал')),
  sort: z.enum(['starts_at', 'price']).catch('starts_at'),
  order: z.enum(['asc', 'desc']).catch('asc'),
});

// ---------- Брони ----------

// POST /api/bookings — блокировка места.
export const lockSchema = z.object({
  sessionId: id('Укажите сеанс'),
  seatId: id('Укажите место'),
});

// POST /api/bookings/confirm — подтверждение одной или нескольких броней.
// customerName — имя посетителя, указывается кассиром при продаже в кассе.
export const confirmSchema = z.object({
  bookingIds: z
    .array(id('Некорректный номер брони'), { error: 'Ожидается список броней' })
    .min(1, 'Выберите хотя бы одно место')
    .max(50, 'Слишком много мест в одном подтверждении'),
  customerName: z.preprocess(
    (value) => (value === '' ? undefined : value),
    text().min(2, 'Имя посетителя: не менее 2 символов').max(100, 'Имя посетителя: не более 100 символов').optional(),
  ),
});

// GET /api/bookings?q=&status=&sort=&order= — список броней.
export const bookingFiltersSchema = z.object({
  q: optionalParam(text().max(100)),
  status: optionalParam(z.enum(['locked', 'confirmed', 'cancelled'], { error: 'Неизвестный статус' })),
  sort: z.enum(['created_at', 'starts_at']).catch('created_at'),
  order: z.enum(['asc', 'desc']).catch('desc'),
});

// ---------- Пользователи ----------

export const userFiltersSchema = z.object({
  q: optionalParam(text().max(100)),
});

export const userRoleSchema = z.object({
  role: z.enum(ROLES, { error: 'Выберите роль из списка' }),
});

// ---------- Идентификатор в пути (/api/movies/:id) ----------

// Возвращает число или отвечает 404, если в пути не число (например, /api/movies/abc).
export function parseId(value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new HttpError(404, 'Запись не найдена');
  }
  return number;
}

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
