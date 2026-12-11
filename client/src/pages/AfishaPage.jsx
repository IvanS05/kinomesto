// Афиша: сеансы с поиском по названию фильма, фильтрами по дню и жанру и сортировкой (ФТ-7).
// Параметры поиска хранятся в адресной строке, поэтому их сохраняют кнопка «Назад» и ссылка на страницу.
//
// Сортировка (параметры sort и order запроса GET /api/sessions):
//   «По времени»       — starts_at asc, сеансы сгруппированы по дням;
//   «Сначала дешёвые»  — price asc;
//   «Сначала дорогие»  — price desc.
// При сортировке по цене группы по дням нет, поэтому дата показывается в каждой карточке.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, toQuery } from '../api.js';
import Poster from '../components/Poster.jsx';
import { Empty, Loader } from '../components/Ui.jsx';
import { formatDate, formatPrice, formatTime, formatWeekday, isoDate, plural } from '../format.js';

const SORT_OPTIONS = [
  { value: 'starts_at:asc', label: 'По времени' },
  { value: 'price:asc', label: 'Сначала дешёвые' },
  { value: 'price:desc', label: 'Сначала дорогие' },
];

const DAY = 24 * 60 * 60 * 1000;

// Ближайшие 7 дней для быстрого выбора: «Сегодня», «Завтра», «пн, 14 дек.» …
function nextDays() {
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.now() + i * DAY);
    const label = i === 0 ? 'Сегодня' : i === 1 ? 'Завтра' : `${formatWeekday(date)}, ${formatDate(date)}`;
    return { value: isoDate(date), label };
  });
}

export default function AfishaPage() {
  const [params, setParams] = useSearchParams();
  const filters = {
    q: params.get('q') || '',
    genre: params.get('genre') || '',
    date: params.get('date') || '',
    sort: params.get('sort') || 'starts_at',
    order: params.get('order') || 'asc',
  };

  const [search, setSearch] = useState(filters.q); // текст в поле поиска до применения
  const [genres, setGenres] = useState([]);
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState('');

  // Изменение параметров в адресной строке; пустое значение убирает параметр.
  function updateFilters(changes) {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setParams(next, { replace: true });
  }

  // Поиск запускается через 300 мс после окончания ввода, а не на каждую букву.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (search.trim() !== filters.q) updateFilters({ q: search.trim() });
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // В списке жанров — только те, на которые есть сеансы: выбор пустого жанра бесполезен.
  useEffect(() => {
    api
      .get('/api/sessions')
      .then((data) => setGenres([...new Set(data.items.map((s) => s.movie.genre))].sort()))
      .catch(() => {});
  }, []);

  const queryString = toQuery(filters);
  useEffect(() => {
    let cancelled = false;
    setError('');
    api
      .get(`/api/sessions${queryString}`)
      .then((data) => !cancelled && setSessions(data.items))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true; // ответ на устаревший запрос не должен перезаписать новый
    };
  }, [queryString]);

  const sortValue = `${filters.sort}:${filters.order}`;
  const byTime = filters.sort === 'starts_at';
  const hasFilters = filters.q || filters.genre || filters.date || !byTime;

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="page-title page-title--xl">Афиша</h1>
        <p className="page-lead">Выберите сеанс и место в зале</p>
      </div>

      <div className="days" role="group" aria-label="День сеанса">
        <button type="button" className="chip" aria-pressed={!filters.date} onClick={() => updateFilters({ date: '' })}>
          Все дни
        </button>
        {nextDays().map((d) => (
          <button
            type="button"
            key={d.value}
            className="chip"
            aria-pressed={filters.date === d.value}
            onClick={() => updateFilters({ date: d.value })}
          >
            {d.label}
          </button>
        ))}
      </div>

      <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
        <input
          className="filters__search"
          type="search"
          placeholder="Название фильма"
          aria-label="Поиск по названию фильма"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select aria-label="Жанр" value={filters.genre} onChange={(e) => updateFilters({ genre: e.target.value })}>
          <option value="">Все жанры</option>
          {genres.map((g) => (
            <option key={g} value={g}>{g[0].toUpperCase() + g.slice(1)}</option>
          ))}
        </select>
        <select
          aria-label="Сортировка"
          value={sortValue}
          onChange={(e) => {
            const [sort, order] = e.target.value.split(':');
            // Сортировка по времени — значение по умолчанию, в адресе её не храним.
            updateFilters(sort === 'starts_at' ? { sort: '', order: '' } : { sort, order });
          }}
        >
          {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {hasFilters && (
          <button
            type="button"
            className="btn btn--link"
            onClick={() => {
              setSearch('');
              setParams({}, { replace: true });
            }}
          >
            Сбросить
          </button>
        )}
      </form>

      {error && <p className="form-error">{error}</p>}
      {!sessions && !error && <Loader />}
      {sessions && sessions.length === 0 && (
        <Empty title="Сеансы не найдены">Измените условия поиска или выберите другой день.</Empty>
      )}
      {sessions && sessions.length > 0 && <SessionList sessions={sessions} groupByDay={byTime} />}
    </div>
  );
}

// Список карточек; при сортировке по времени — с заголовками по дням.
function SessionList({ sessions, groupByDay }) {
  if (!groupByDay) {
    return (
      <div className="session-grid">
        {sessions.map((s) => <SessionCard key={s.id} session={s} showDate />)}
      </div>
    );
  }

  // Группы по дням в порядке первого появления дня в списке.
  const days = new Map();
  for (const s of sessions) {
    const day = isoDate(s.startsAt);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(s);
  }

  return [...days].map(([day, items]) => (
    <section key={day} className="day">
      <h2 className="day__title">
        {formatDate(items[0].startsAt)}
        <span>{formatWeekday(items[0].startsAt)}</span>
      </h2>
      <div className="session-grid">
        {items.map((s) => <SessionCard key={s.id} session={s} />)}
      </div>
    </section>
  ));
}

function SessionCard({ session, showDate = false }) {
  const { movie, hall } = session;
  const soldOut = session.freeSeats <= 0;
  return (
    <Link to={`/sessions/${session.id}`} className="session-card" data-soldout={soldOut}>
      <Poster movie={movie} size="sm" />
      <div className="session-card__body">
        {showDate && (
          <div className="session-card__date">
            {formatWeekday(session.startsAt)}, {formatDate(session.startsAt)}
          </div>
        )}
        <div className="session-card__time">{formatTime(session.startsAt)}</div>
        <h3 className="session-card__title">{movie.title}</h3>
        <p className="session-card__meta">
          {movie.genre} · {movie.ageRating} · {movie.durationMin} мин
        </p>
        <div className="session-card__foot">
          <span>{hall.name}</span>
          <span className="session-card__price">{formatPrice(session.price)}</span>
        </div>
        <p className="session-card__seats">
          {soldOut
            ? 'Мест нет'
            : `Свободно ${session.freeSeats} ${plural(session.freeSeats, ['место', 'места', 'мест'])}`}
        </p>
      </div>
    </Link>
  );
}
