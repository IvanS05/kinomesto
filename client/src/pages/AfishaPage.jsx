// Афиша: сеансы с поиском по названию фильма, фильтрами по жанру и дате и сортировкой (ФТ-7).
// Параметры поиска хранятся в адресной строке, поэтому их сохраняют кнопка «Назад» и ссылка на страницу.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, toQuery } from '../api.js';
import Poster from '../components/Poster.jsx';
import { Empty, Loader } from '../components/Ui.jsx';
import { formatDate, formatPrice, formatTime, formatWeekday, isoDate, plural } from '../format.js';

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

  function setFilter(name, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  }

  // Поиск запускается через 300 мс после окончания ввода, а не на каждую букву.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (search.trim() !== filters.q) setFilter('q', search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    api.get('/api/movies/options').then((data) => setGenres(data.genres)).catch(() => {});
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

  const hasFilters = filters.q || filters.genre || filters.date;

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="page-title page-title--xl">Афиша</h1>
        <p className="page-lead">Выберите сеанс и место в зале</p>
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
        <select aria-label="Жанр" value={filters.genre} onChange={(e) => setFilter('genre', e.target.value)}>
          <option value="">Все жанры</option>
          {genres.map((g) => (
            <option key={g} value={g}>{g[0].toUpperCase() + g.slice(1)}</option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Дата сеанса"
          min={isoDate(new Date())}
          value={filters.date}
          onChange={(e) => setFilter('date', e.target.value)}
        />
        <div className="filters__sort">
          <select aria-label="Сортировка" value={filters.sort} onChange={(e) => setFilter('sort', e.target.value)}>
            <option value="starts_at">По времени</option>
            <option value="price">По цене</option>
          </select>
          <button
            type="button"
            className="btn btn--ghost btn--icon"
            title={filters.order === 'asc' ? 'По возрастанию' : 'По убыванию'}
            aria-label={`Направление сортировки: ${filters.order === 'asc' ? 'по возрастанию' : 'по убыванию'}`}
            onClick={() => setFilter('order', filters.order === 'asc' ? 'desc' : 'asc')}
          >
            {filters.order === 'asc' ? '↑' : '↓'}
          </button>
        </div>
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
        <Empty title="Сеансы не найдены">Измените условия поиска или выберите другую дату.</Empty>
      )}
      {sessions && sessions.length > 0 && (
        <SessionList sessions={sessions} groupByDay={filters.sort === 'starts_at'} />
      )}
    </div>
  );
}

// Список карточек; при сортировке по времени — с заголовками по дням.
function SessionList({ sessions, groupByDay }) {
  if (!groupByDay) {
    return (
      <div className="session-grid">
        {sessions.map((s) => <SessionCard key={s.id} session={s} />)}
      </div>
    );
  }

  const days = [];
  for (const s of sessions) {
    const day = isoDate(s.startsAt);
    if (days.at(-1)?.day !== day) days.push({ day, items: [] });
    days.at(-1).items.push(s);
  }

  return days.map(({ day, items }) => (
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

function SessionCard({ session }) {
  const { movie, hall } = session;
  const soldOut = session.freeSeats <= 0;
  return (
    <Link to={`/sessions/${session.id}`} className="session-card" data-soldout={soldOut}>
      <Poster movie={movie} size="sm" />
      <div className="session-card__body">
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
