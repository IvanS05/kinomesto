// Афиша (ФТ-7): фильмы с кнопками сеансов — сначала выбирается фильм, затем время.
// Параметры поиска хранятся в адресной строке, поэтому их сохраняют кнопка «Назад» и ссылка на страницу.
//
// Данные — список сеансов GET /api/sessions (каждый сеанс содержит свой фильм).
// Поиск по названию, фильтры по дню и жанру и сортировку выполняет сервер,
// а страница лишь группирует полученные сеансы по фильмам.
//
// Порядок фильмов — порядок их первого сеанса в ответе сервера:
//   «Сначала ближайшие» (starts_at asc) — первым идёт фильм с самым ранним сеансом;
//   «Сначала дешёвые»   (price asc)     — фильм с самым дешёвым сеансом;
//   «Сначала дорогие»   (price desc)    — фильм с самым дорогим сеансом.
// Внутри карточки сеансы всегда идут по времени.
//
// День: без параметра date показывается ближайший день, на который есть сеансы;
// date=all — все дни (тогда сеансы в карточке разбиты по дням).
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, toQuery } from '../api.js';
import Poster from '../components/Poster.jsx';
import { Empty, Loader } from '../components/Ui.jsx';
import { formatDate, formatPrice, formatTime, formatWeekday, isoDate, plural } from '../format.js';

const SORT_OPTIONS = [
  { value: 'starts_at:asc', label: 'Сначала ближайшие' },
  { value: 'price:asc', label: 'Сначала дешёвые' },
  { value: 'price:desc', label: 'Сначала дорогие' },
];

const DAY = 24 * 60 * 60 * 1000;
const ALL_DAYS = 'all';

// Ближайшие 7 дней для выбора: «Сегодня», «Завтра», «вс, 13 декабря» …
function nextDays() {
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.now() + i * DAY);
    const label = i === 0 ? 'Сегодня' : i === 1 ? 'Завтра' : `${formatWeekday(date)}, ${formatDate(date)}`;
    return { value: isoDate(date), label };
  });
}

// Группировка: [{ key, items }] в порядке первого появления ключа в списке.
function groupBy(list, getKey) {
  const groups = new Map();
  for (const item of list) {
    const key = getKey(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups].map(([key, items]) => ({ key, items }));
}

export default function AfishaPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || ''); // текст в поле поиска до применения
  const [overview, setOverview] = useState(null); // все предстоящие сеансы: дни и жанры для фильтров
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState('');

  // Дни, на которые есть сеансы, и жанры фильмов, которые идут в прокате.
  useEffect(() => {
    api
      .get('/api/sessions')
      .then((data) =>
        setOverview({
          days: new Set(data.items.map((s) => isoDate(s.startsAt))),
          genres: [...new Set(data.items.map((s) => s.movie.genre))].sort(),
        }),
      )
      .catch((err) => setError(err.message));
  }, []);

  const dateParam = params.get('date') || '';
  const nearestDay = overview ? [...overview.days].sort()[0] || '' : '';
  const day = dateParam === ALL_DAYS ? '' : dateParam || nearestDay; // '' — все дни
  const filters = {
    q: params.get('q') || '',
    genre: params.get('genre') || '',
    sort: params.get('sort') || 'starts_at',
    order: params.get('order') || 'asc',
  };

  // Изменение параметров в адресной строке; пустое значение убирает параметр.
  // Новые параметры строятся от актуальных (paramsRef), а не от значения, сохранённого
  // при отрисовке: иначе отложенный поиск вернул бы фильтры, которые пользователь уже сбросил.
  const paramsRef = useRef(params);
  paramsRef.current = params;
  function updateParams(changes) {
    const next = new URLSearchParams(paramsRef.current);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    paramsRef.current = next;
    setParams(next, { replace: true });
  }

  // «Сбросить»: все параметры и текст поиска.
  function resetFilters() {
    setSearch('');
    paramsRef.current = new URLSearchParams();
    setParams({}, { replace: true });
  }

  // Поиск запускается через 300 мс после окончания ввода, а не на каждую букву.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (search.trim() !== (paramsRef.current.get('q') || '')) updateParams({ q: search.trim() });
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const queryString = toQuery({ ...filters, date: day });
  useEffect(() => {
    if (!overview) return; // ближайший день ещё не известен
    let cancelled = false;
    setError('');
    api
      .get(`/api/sessions${queryString}`)
      .then((data) => !cancelled && setSessions(data.items))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true; // ответ на устаревший запрос не должен перезаписать новый
    };
  }, [queryString, overview]);

  const movies = sessions ? groupBy(sessions, (s) => s.movie.id) : [];
  const hasFilters = filters.q || filters.genre || dateParam || filters.sort !== 'starts_at';

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="page-title page-title--xl">Афиша</h1>
        <p className="page-lead">Выберите фильм и время сеанса</p>
      </div>

      <div className="days" role="group" aria-label="День сеанса">
        {nextDays().map((d) => (
          <button
            type="button"
            key={d.value}
            className="chip"
            aria-pressed={day === d.value}
            onClick={() => updateParams({ date: d.value })}
          >
            {d.label}
          </button>
        ))}
        <button type="button" className="chip" aria-pressed={day === ''} onClick={() => updateParams({ date: ALL_DAYS })}>
          Все дни
        </button>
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
        <select aria-label="Жанр" value={filters.genre} onChange={(e) => updateParams({ genre: e.target.value })}>
          <option value="">Все жанры</option>
          {overview?.genres.map((g) => (
            <option key={g} value={g}>{g[0].toUpperCase() + g.slice(1)}</option>
          ))}
        </select>
        <select
          aria-label="Сортировка"
          value={`${filters.sort}:${filters.order}`}
          onChange={(e) => {
            const [sort, order] = e.target.value.split(':');
            // Сортировка по времени — значение по умолчанию, в адресе её не храним.
            updateParams(sort === 'starts_at' ? { sort: '', order: '' } : { sort, order });
          }}
        >
          {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {hasFilters && (
          <button
            type="button"
            className="btn btn--link"
            onClick={resetFilters}
          >
            Сбросить
          </button>
        )}
      </form>

      {error && <p className="form-error">{error}</p>}
      {!sessions && !error && <Loader />}
      {sessions && sessions.length === 0 && (
        <EmptyResult
          day={day}
          dayHasSessions={Boolean(day) && overview.days.has(day)}
          nearestDay={nearestDay}
          onShowDay={(value) => updateParams({ date: value })}
        />
      )}
      {sessions && sessions.length > 0 && (
        <>
          <p className="afisha-count">
            {movies.length} {plural(movies.length, ['фильм', 'фильма', 'фильмов'])} · {sessions.length}{' '}
            {plural(sessions.length, ['сеанс', 'сеанса', 'сеансов'])}
          </p>
          <div className="movie-list">
            {movies.map(({ key, items }) => (
              <MovieCard key={key} sessions={items} splitByDay={day === ''} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// Пустой результат. Если на выбранный день сеансов нет совсем (а не только по фильтрам),
// сообщает об этом и предлагает ближайший день, на который сеансы есть.
function EmptyResult({ day, dayHasSessions, nearestDay, onShowDay }) {
  if (day && !dayHasSessions) {
    return (
      <Empty title={`На ${formatDate(day)} сеансов нет`}>
        {nearestDay && nearestDay !== day ? (
          <>
            Ближайшие сеансы — {formatWeekday(nearestDay)}, {formatDate(nearestDay)}.{' '}
            <button type="button" className="btn btn--link" onClick={() => onShowDay(nearestDay)}>
              Показать
            </button>
          </>
        ) : (
          'Расписание пока не опубликовано.'
        )}
      </Empty>
    );
  }
  return <Empty title="Сеансы не найдены">Измените условия поиска или выберите другой день.</Empty>;
}

// Карточка фильма с кнопками его сеансов.
function MovieCard({ sessions, splitByDay }) {
  const { movie } = sessions[0];
  const byTime = [...sessions].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
  const days = splitByDay ? groupBy(byTime, (s) => isoDate(s.startsAt)) : [{ key: 'day', items: byTime }];

  return (
    <article className="movie-card">
      <Poster movie={movie} size="md" />
      <div className="movie-card__body">
        <p className="eyebrow">{movie.genre} · {movie.durationMin} мин · {movie.ageRating}</p>
        <h2 className="movie-card__title">{movie.title}</h2>
        {movie.description && <p className="movie-card__desc">{movie.description}</p>}

        {/* При «Все дни» блоки дней выстраиваются в колонки по ширине карточки */}
        <div className={splitByDay ? 'showtimes-grid' : undefined}>
          {days.map(({ key, items }) => (
            <div className="showtimes" key={key}>
              {splitByDay && (
                <div className="showtimes__day">
                  {formatWeekday(items[0].startsAt)}, {formatDate(items[0].startsAt)}
                </div>
              )}
              <div className="showtimes__list">
                {items.map((s) => <Showtime key={s.id} session={s} />)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}

// Кнопка сеанса: время, зал и цена. Если мест нет, кнопка неактивна.
function Showtime({ session }) {
  const soldOut = session.freeSeats <= 0;
  const content = (
    <>
      <span className="showtime__time">{formatTime(session.startsAt)}</span>
      <span className="showtime__info">
        {session.hall.name} · <span className="nowrap">{formatPrice(session.price)}</span>
      </span>
    </>
  );
  const seatsText = soldOut
    ? 'Мест нет'
    : `Свободно ${session.freeSeats} ${plural(session.freeSeats, ['место', 'места', 'мест'])}`;

  if (soldOut) {
    return (
      <span className="showtime" aria-disabled="true" title={seatsText}>
        {content}
      </span>
    );
  }
  return (
    <Link to={`/sessions/${session.id}`} className="showtime" title={seatsText}>
      {content}
    </Link>
  );
}
