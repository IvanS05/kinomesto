// Администрирование: залы и конструктор схемы мест (ФТ-5).
// При создании зала места создаются автоматически (ряды × места в ряду).
// В конструкторе щелчок по месту исключает его из продажи или возвращает обратно.
// Схему зала, по которому уже созданы сеансы, изменить нельзя.
import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useForm } from '../../hooks/useForm.js';
import { useList } from '../../hooks/useList.js';
import Modal from '../../components/Modal.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { Empty, Field, Loader } from '../../components/Ui.jsx';
import { plural } from '../../format.js';

export default function HallsPage() {
  const toast = useToast();
  const [editing, setEditing] = useState(null);   // зал в форме ({} — новый)
  const [building, setBuilding] = useState(null); // зал в конструкторе схемы
  const [deleting, setDeleting] = useState(null);

  const [halls, load] = useList('/api/halls');

  async function remove(hall) {
    try {
      await api.delete(`/api/halls/${hall.id}`);
      toast.success(`Зал «${hall.name}» удалён`);
      load();
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  }

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="page-title page-title--xl">Залы</h1>
      </div>
      <div className="toolbar">
        <span className="toolbar__spacer" />
        <button type="button" className="btn" onClick={() => setEditing({})}>Добавить зал</button>
      </div>

      {!halls && <Loader />}
      {halls?.length === 0 && <Empty title="Залов нет" />}
      {halls?.length > 0 && (
        <div className="hall-grid">
          {halls.map((h) => (
            <article className="hall-card" key={h.id}>
              <div className="hall-card__name">{h.name}</div>
              <div className="muted">
                {h.rowsCount} {plural(h.rowsCount, ['ряд', 'ряда', 'рядов'])} × {h.seatsPerRow}{' '}
                {plural(h.seatsPerRow, ['место', 'места', 'мест'])}
                <br />
                В продаже: {h.activeSeats} {plural(h.activeSeats, ['место', 'места', 'мест'])}
              </div>
              {h.hasSessions && <span className="badge">Есть сеансы</span>}
              <div className="hall-card__actions">
                <button type="button" className="btn btn--sm" onClick={() => setBuilding(h)}>Схема</button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(h)}>Изменить</button>
                <button type="button" className="btn btn--danger btn--sm" onClick={() => setDeleting(h)}>Удалить</button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <HallForm
          hall={editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            toast.success(editing.id ? 'Изменения сохранены' : `Зал «${saved.name}» создан`);
            setEditing(null);
            load();
          }}
        />
      )}

      {building && (
        <HallBuilder
          hallId={building.id}
          onClose={() => setBuilding(null)}
          onSaved={() => {
            toast.success('Схема зала сохранена');
            setBuilding(null);
            load();
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Удаление зала"
          text={`Удалить зал «${deleting.name}» вместе со схемой мест? Зал, по которому есть сеансы, удалить нельзя.`}
          confirmLabel="Удалить"
          danger
          onConfirm={() => remove(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function HallForm({ hall, onClose, onSaved }) {
  const form = useForm({ name: hall.name ?? '', rowsCount: hall.rowsCount ?? 8, seatsPerRow: hall.seatsPerRow ?? 12 });
  const { errors } = form;
  // По залу с сеансами размер изменить нельзя (сервер ответит 409) — только название.
  const locked = Boolean(hall.hasSessions);

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      const data = await form.submit(() =>
        hall.id ? api.put(`/api/halls/${hall.id}`, form.values) : api.post('/api/halls', form.values),
      );
      onSaved(data.hall);
    } catch {
      // ошибки уже показаны в форме
    }
  }

  return (
    <Modal title={hall.id ? 'Изменение зала' : 'Новый зал'} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        {errors._form && <p className="form-error">{errors._form}</p>}
        {locked && (
          <p className="form-note">По залу созданы сеансы, поэтому размер зала изменить нельзя — только название.</p>
        )}
        <Field label="Название" error={errors.name}>
          <input {...form.field('name')} required maxLength={50} autoFocus />
        </Field>
        <div className="form-row">
          <Field label="Рядов" error={errors.rowsCount} hint="От 1 до 30">
            <input type="number" min={1} max={30} disabled={locked} {...form.field('rowsCount', { number: true })} />
          </Field>
          <Field label="Мест в ряду" error={errors.seatsPerRow} hint="От 1 до 40">
            <input type="number" min={1} max={40} disabled={locked} {...form.field('seatsPerRow', { number: true })} />
          </Field>
        </div>
        {hall.id && !locked && (
          <p className="muted" style={{ fontSize: 13, marginBottom: 16 }}>
            При изменении размера схема мест создаётся заново.
          </p>
        )}
        <div className="form-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Отмена</button>
          <button className="btn" disabled={form.pending}>{form.pending ? 'Сохранение…' : 'Сохранить'}</button>
        </div>
      </form>
    </Modal>
  );
}

// Конструктор схемы: щелчок по месту переключает «в продаже» / «исключено».
function HallBuilder({ hallId, onClose, onSaved }) {
  const toast = useToast();
  const [hall, setHall] = useState(null);
  const [disabled, setDisabled] = useState(new Set()); // ключи «ряд-место» исключённых мест
  const [pending, setPending] = useState(false);

  useEffect(() => {
    api.get(`/api/halls/${hallId}`).then(({ hall: h }) => {
      setHall(h);
      setDisabled(new Set(h.seats.filter((s) => !s.isActive).map((s) => `${s.row}-${s.seat}`)));
    });
  }, [hallId]);

  function toggle(key) {
    setDisabled((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function save() {
    setPending(true);
    try {
      const disabledSeats = [...disabled].map((key) => {
        const [row, seat] = key.split('-').map(Number);
        return { row, seat };
      });
      await api.put(`/api/halls/${hallId}/seats`, { disabledSeats });
      onSaved();
    } catch (err) {
      toast.error(err.message);
      setPending(false);
    }
  }

  const rows = [];
  if (hall) {
    for (let r = 1; r <= hall.rowsCount; r++) {
      rows.push(hall.seats.filter((s) => s.row === r));
    }
  }
  const locked = hall?.hasSessions;

  return (
    <Modal title={hall ? `Схема зала «${hall.name}»` : 'Схема зала'} onClose={onClose} wide>
      {!hall && <Loader />}
      {hall && (
        <>
          <p className="muted" style={{ marginBottom: 16 }}>
            {locked
              ? 'По залу созданы сеансы, поэтому схему изменить нельзя.'
              : 'Нажмите на место, чтобы исключить его из продажи (например, для прохода). Повторное нажатие возвращает место.'}
          </p>
          <div className="scheme builder">
            <div className="scheme__viewport">
              <div className="scheme__canvas">
                <div className="screen">ЭКРАН</div>
                {rows.map((rowSeats, i) => (
                  <div className="seat-row" key={i}>
                    <span className="seat-row__label">{i + 1}</span>
                    {rowSeats.map((s) => {
                      const key = `${s.row}-${s.seat}`;
                      const off = disabled.has(key);
                      return (
                        <button
                          type="button"
                          key={key}
                          className={`seat${off ? ' seat--off' : ''}`}
                          disabled={locked}
                          aria-pressed={off}
                          aria-label={`Ряд ${s.row}, место ${s.seat}: ${off ? 'исключено' : 'в продаже'}`}
                          onClick={() => toggle(key)}
                        >
                          {off ? '×' : s.seat}
                        </button>
                      );
                    })}
                    <span className="seat-row__label">{i + 1}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="form-actions" style={{ marginTop: 20, alignItems: 'center' }}>
            <span className="muted" style={{ marginRight: 'auto', fontSize: 13 }}>
              В продаже: {hall.seats.length - disabled.size} из {hall.seats.length}
            </span>
            <button type="button" className="btn btn--ghost" onClick={onClose}>Отмена</button>
            {!locked && (
              <button type="button" className="btn" onClick={save} disabled={pending}>
                {pending ? 'Сохранение…' : 'Сохранить схему'}
              </button>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}
