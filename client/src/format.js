// Форматирование дат, времени и цен для интерфейса.
// Время всегда показывается в часовом поясе кинотеатра, независимо от настроек компьютера.
const TIME_ZONE = 'Europe/Minsk';

const fmt = (options) => new Intl.DateTimeFormat('ru-RU', { timeZone: TIME_ZONE, ...options });

const timeFormat = fmt({ hour: '2-digit', minute: '2-digit' });
const dateFormat = fmt({ day: 'numeric', month: 'long' });
const weekdayFormat = fmt({ weekday: 'short' });
const shortDateFormat = fmt({ day: '2-digit', month: '2-digit', year: 'numeric' });

export const formatTime = (value) => timeFormat.format(new Date(value));           // 18:30
export const formatDate = (value) => dateFormat.format(new Date(value));           // 12 декабря
export const formatWeekday = (value) => weekdayFormat.format(new Date(value));     // пт
export const formatShortDate = (value) => shortDateFormat.format(new Date(value)); // 12.12.2026
export const formatDateTime = (value) => `${formatDate(value)}, ${formatTime(value)}`;

export const formatPrice = (value) =>
  `${Number(value).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} руб.`;

// Дата ГГГГ-ММ-ДД в часовом поясе кинотеатра (для фильтра по дате).
export const isoDate = (value) => new Date(value).toLocaleDateString('sv-SE', { timeZone: TIME_ZONE });

// Секунды → «мм:сс» для таймера блокировки.
export function formatCountdown(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// Значение для поля <input type="datetime-local"> из даты ISO и обратно.
export function toLocalInput(value) {
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : '');

// Склонение: plural(3, ['место', 'места', 'мест']) → 'места'.
export function plural(n, [one, few, many]) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export const ROLE_NAMES = { client: 'Клиент', cashier: 'Кассир', admin: 'Администратор' };

export const STATUS_NAMES = { locked: 'Заблокировано', confirmed: 'Подтверждено', cancelled: 'Отменено' };
