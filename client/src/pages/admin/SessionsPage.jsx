// Администрирование: расписание сеансов (ФТ-6).
// Расписание составляется на неделю: день сеанса — с сегодняшнего по (сегодня + 6), как дни на афише.
// Сервер проверяет, что сеанс не в прошлом, укладывается в эту неделю и не пересекается
// с другими сеансами зала (с учётом 15 минут на подготовку); ошибки выводятся в форме.
import { useEffect, useState } from 'react';
import { api, toQuery } from '../../api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useForm } from '../../hooks/useForm.js';
import { useList } from '../../hooks/useList.js';
import Modal from '../../components/Modal.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { Empty, Field, Loader } from '../../components/Ui.jsx';
import { formatPrice, formatShortDate, formatTime, fromLocalInput, isoDate, toLocalInput } from '../../format.js';

const DAY = 24 * 60 * 60 * 1000;
const SCHEDULE_DAYS = 7; // как rules.scheduleDays на сервере

export default function SessionsPage() {
  const toast = useToast();
  const [filters, setFilters] = useState({ q: '', date: '' });
  const [movies, setMovies] = useState([]);
  const [halls, setHalls] = useState([]);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const [sessions, load] = useList(`/api/sessions${toQuery(filters)}`);

  useEffect(() => {
    api.get('/api/movies').then((d) => setMovies(d.items)).catch(() => {});
    api.get('/api/halls').then((d) => setHalls(d.items)).catch(() => {});
  }, []);

  async function remove(session) {
    try {
      await api.delete(`/api/sessions/${session.id}`);
      toast.success('Сеанс удалён');
      load();
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  }

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="page-title page-title--xl">Сеансы</h1>
        <p className="page-lead">Расписание сеансов, которые ещё не начались</p>
      </div>

      <div className="toolbar">
        <input
          className="toolbar__search"
          type="search"
          placeholder="Название фильма"
          aria-label="Поиск по названию фильма"
          value={filters.q}
          onChange={(e) => setFilters({ ...filters, q: e.target.value })}
        />
        <input type="date" aria-label="Дата" value={filters.date} onChange={(e) => setFilters({ ...filters, date: e.target.value })} />
        <button type="button" className="btn" onClick={() => setEditing({})}>Добавить сеанс</button>
      </div>

      {!sessions && <Loader />}
      {sessions?.length === 0 && <Empty title="Сеансов нет" />}
      {sessions?.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Дата</th>
                <th>Время</th>
                <th>Фильм</th>
                <th>Зал</th>
                <th>Цена</th>
                <th>Свободно</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td data-label="Дата">{formatShortDate(s.startsAt)}</td>
                  <td data-label="Время" className="table__main nowrap">{formatTime(s.startsAt)}–{formatTime(s.endsAt)}</td>
                  <td data-label="Фильм">{s.movie.title}</td>
                  <td data-label="Зал">{s.hall.name}</td>
                  <td data-label="Цена" className="nowrap">{formatPrice(s.price)}</td>
                  <td data-label="Свободно">{s.freeSeats}</td>
                  <td className="table__actions">
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(s)}>Изменить</button>
                    <button type="button" className="btn btn--danger btn--sm" onClick={() => setDeleting(s)}>Удалить</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <SessionForm
          session={editing}
          movies={movies}
          halls={halls}
          onClose={() => setEditing(null)}
          onSaved={() => {
            toast.success(editing.id ? 'Изменения сохранены' : 'Сеанс добавлен');
            setEditing(null);
            load();
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Удаление сеанса"
          text={`Удалить сеанс «${deleting.movie.title}» ${formatShortDate(deleting.startsAt)} в ${formatTime(deleting.startsAt)}? Сеанс с оплаченными билетами удалить нельзя — сначала отмените их в разделе «Брони».`}
          confirmLabel="Удалить"
          danger
          onConfirm={() => remove(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function SessionForm({ session, movies, halls, onClose, onSaved }) {
  const form = useForm({
    movieId: session.movie?.id ?? '',
    hallId: session.hall?.id ?? '',
    startsAt: session.startsAt ? toLocalInput(session.startsAt) : '',
    price: session.price ?? '',
  });
  const { errors } = form;
  // На сеанс уже есть брони: сервер разрешает менять только цену, поэтому остальные поля заблокированы.
  const hasBookings = session.bookedSeats > 0;

  // Допустимый диапазон для поля даты: от текущего момента до конца последнего дня недели.
  const lastDay = isoDate(new Date(Date.now() + (SCHEDULE_DAYS - 1) * DAY));
  const [, lastMonth, lastDate] = lastDay.split('-');

  async function handleSubmit(e) {
    e.preventDefault();
    const body = {
      movieId: form.values.movieId === '' ? undefined : Number(form.values.movieId),
      hallId: form.values.hallId === '' ? undefined : Number(form.values.hallId),
      startsAt: fromLocalInput(form.values.startsAt) || undefined,
      price: form.values.price === '' ? undefined : form.values.price,
    };
    try {
      await form.submit(() => (session.id ? api.put(`/api/sessions/${session.id}`, body) : api.post('/api/sessions', body)));
      onSaved();
    } catch {
      // ошибки уже показаны в форме
    }
  }

  return (
    <Modal title={session.id ? 'Изменение сеанса' : 'Новый сеанс'} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        {errors._form && <p className="form-error">{errors._form}</p>}
        {hasBookings && (
          <p className="form-note">
            На сеанс есть брони ({session.bookedSeats}), поэтому фильм, зал и время изменить нельзя — только цену.
          </p>
        )}
        <Field label="Фильм" error={errors.movieId}>
          <select {...form.field('movieId')} required disabled={hasBookings}>
            <option value="">Выберите фильм</option>
            {movies.map((m) => <option key={m.id} value={m.id}>{m.title} ({m.durationMin} мин)</option>)}
          </select>
        </Field>
        <Field label="Зал" error={errors.hallId}>
          <select {...form.field('hallId')} required disabled={hasBookings}>
            <option value="">Выберите зал</option>
            {halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        </Field>
        <div className="form-row">
          <Field label="Дата и время начала" error={errors.startsAt} hint={`Не позднее ${lastDate}.${lastMonth}`}>
            <input
              type="datetime-local"
              {...form.field('startsAt')}
              min={toLocalInput(new Date())}
              max={`${lastDay}T23:59`}
              required
              disabled={hasBookings}
            />
          </Field>
          <Field label="Цена, руб." error={errors.price} hint="От 1 до 100">
            <input type="number" min={1} max={100} step="0.01" {...form.field('price', { number: true })} required />
          </Field>
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Отмена</button>
          <button className="btn" disabled={form.pending}>{form.pending ? 'Сохранение…' : 'Сохранить'}</button>
        </div>
      </form>
    </Modal>
  );
}
