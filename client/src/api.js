// Обращение к программному интерфейсу REST сервера.
// Все запросы идут на тот же адрес, с которого открыта страница, поэтому браузер
// сам прикладывает cookie с токеном входа.

// Ошибка ответа сервера: status — код HTTP, message — текст ошибки,
// fields — ошибки по полям формы, например { email: 'Некорректный адрес' }.
export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

async function request(method, url, body) {
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'Нет связи с сервером. Проверьте подключение к сети');
  }

  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(response.status, data.error || 'Ошибка сервера', data.fields);
  }
  return data;
}

// Строка запроса из объекта; пустые значения пропускаются.
// toQuery({ q: 'дюна', genre: '' }) → '?q=%D0%B4...'
export function toQuery(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const api = {
  get: (url) => request('GET', url),
  post: (url, body) => request('POST', url, body ?? {}),
  put: (url, body) => request('PUT', url, body),
  patch: (url, body) => request('PATCH', url, body),
  delete: (url) => request('DELETE', url),
};
