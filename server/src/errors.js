// Ошибка, которую нужно вернуть клиенту с определённым кодом HTTP.
// Достаточно написать в любом обработчике:
//   throw new HttpError(404, 'Фильм не найден');
// и общий обработчик ошибок (errorHandler) отправит ответ { error: 'Фильм не найден' }.
//
// Используемые коды (раздел 2.4 пояснительной записки):
//   400 — некорректные данные, 401 — нужен вход в систему, 403 — недостаточно прав,
//   404 — запись не найдена, 409 — конфликт с текущим состоянием данных.
export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields; // ошибки по отдельным полям формы: { email: '...', password: '...' }
  }
}

// Общий обработчик ошибок Express. Подключается последним в app.js.
// Express отличает обработчик ошибок по четырём параметрам, поэтому next нужен, хотя не используется.
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    const body = { error: err.message };
    if (err.fields) body.fields = err.fields;
    return res.status(err.status).json(body);
  }

  // Express не смог разобрать тело запроса как JSON.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Тело запроса должно быть в формате JSON' });
  }

  // Непредвиденная ошибка: подробности пишем в журнал сервера, клиенту — общее сообщение.
  console.error(err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
}
