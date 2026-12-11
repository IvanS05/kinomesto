// Администрирование: фильмы афиши (ФТ-4).
// Создание и изменение — в модальном окне, удаление — после подтверждения.
import { useCallback, useEffect, useState } from 'react';
import { api, toQuery } from '../../api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useForm } from '../../hooks/useForm.js';
import Modal from '../../components/Modal.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { Empty, Field, Loader } from '../../components/Ui.jsx';

const EMPTY_MOVIE = { title: '', genre: '', durationMin: '', ageRating: '', description: '', posterUrl: '' };

export default function MoviesPage() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [movies, setMovies] = useState(null);
  const [options, setOptions] = useState({ genres: [], ageRatings: [] });
  const [editing, setEditing] = useState(null);  // фильм в форме ({} — новый)
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(() => {
    api.get(`/api/movies${toQuery({ q })}`).then((d) => setMovies(d.items)).catch((e) => toast.error(e.message));
  }, [q, toast]);

  useEffect(load, [load]);
  useEffect(() => {
    api.get('/api/movies/options').then(setOptions).catch(() => {});
  }, []);

  async function remove(movie) {
    try {
      await api.delete(`/api/movies/${movie.id}`);
      toast.success(`Фильм «${movie.title}» удалён`);
      load();
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  }

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="page-title page-title--xl">Фильмы</h1>
      </div>

      <div className="toolbar">
        <input className="toolbar__search" type="search" placeholder="Поиск по названию" aria-label="Поиск по названию" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="btn" onClick={() => setEditing({})}>Добавить фильм</button>
      </div>

      {!movies && <Loader />}
      {movies?.length === 0 && <Empty title="Фильмы не найдены" />}
      {movies?.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Название</th>
                <th>Жанр</th>
                <th>Длительность</th>
                <th>Возраст</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {movies.map((m) => (
                <tr key={m.id}>
                  <td data-label="Название" className="table__main">{m.title}</td>
                  <td data-label="Жанр">{m.genre}</td>
                  <td data-label="Длительность">{m.durationMin} мин</td>
                  <td data-label="Возраст">{m.ageRating}</td>
                  <td className="table__actions">
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(m)}>Изменить</button>
                    <button type="button" className="btn btn--danger btn--sm" onClick={() => setDeleting(m)}>Удалить</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <MovieForm
          movie={editing}
          options={options}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            toast.success(editing.id ? 'Изменения сохранены' : `Фильм «${saved.title}» добавлен`);
            setEditing(null);
            load();
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Удаление фильма"
          text={`Удалить фильм «${deleting.title}»? Фильм, по которому есть сеансы, удалить нельзя.`}
          confirmLabel="Удалить"
          danger
          onConfirm={() => remove(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function MovieForm({ movie, options, onClose, onSaved }) {
  const form = useForm({ ...EMPTY_MOVIE, ...movie, posterUrl: movie.posterUrl ?? '' });
  const { errors } = form;

  async function handleSubmit(e) {
    e.preventDefault();
    const body = {
      title: form.values.title,
      genre: form.values.genre,
      durationMin: form.values.durationMin === '' ? undefined : form.values.durationMin,
      ageRating: form.values.ageRating,
      description: form.values.description,
      posterUrl: form.values.posterUrl,
    };
    try {
      const data = await form.submit(() =>
        movie.id ? api.put(`/api/movies/${movie.id}`, body) : api.post('/api/movies', body),
      );
      onSaved(data.movie);
    } catch {
      // ошибки уже показаны под полями формы
    }
  }

  return (
    <Modal title={movie.id ? 'Изменение фильма' : 'Новый фильм'} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        {errors._form && <p className="form-error">{errors._form}</p>}
        <Field label="Название" error={errors.title}>
          <input {...form.field('title')} required maxLength={200} autoFocus />
        </Field>
        <div className="form-row">
          <Field label="Жанр" error={errors.genre}>
            <select {...form.field('genre')} required>
              <option value="">Выберите жанр</option>
              {options.genres.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Возрастное ограничение" error={errors.ageRating}>
            <select {...form.field('ageRating')} required>
              <option value="">Выберите</option>
              {options.ageRatings.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Продолжительность, мин" error={errors.durationMin} hint="От 30 до 300 минут">
          <input type="number" min={30} max={300} {...form.field('durationMin', { number: true })} required />
        </Field>
        <Field label="Описание" error={errors.description}>
          <textarea {...form.field('description')} maxLength={2000} />
        </Field>
        <Field label="Ссылка на постер" error={errors.posterUrl} hint="Необязательно. Без постера показывается название фильма">
          <input type="url" {...form.field('posterUrl')} placeholder="https://…" />
        </Field>
        <div className="form-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Отмена</button>
          <button className="btn" disabled={form.pending}>{form.pending ? 'Сохранение…' : 'Сохранить'}</button>
        </div>
      </form>
    </Modal>
  );
}
