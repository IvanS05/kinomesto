// Брони всех пользователей — для кассира и администратора (ФТ-15).
// Поиск по имени и адресу клиента или имени посетителя, фильтр по статусу,
// сортировка по дате создания брони или по времени сеанса.
// Кассир подтверждает бронь клиента после оплаты в кассе и может отменить бронь до начала сеанса.
import { useCallback, useEffect, useState } from 'react';
import { api, toQuery } from '../../api.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/Modal.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import TicketCard from '../../components/TicketCard.jsx';
import { Empty, Loader, StatusBadge } from '../../components/Ui.jsx';
import { formatDateTime, formatPrice, formatShortDate, formatTime } from '../../format.js';

export default function BookingsPage() {
  const toast = useToast();
  const [filters, setFilters] = useState({ q: '', status: '', sort: 'created_at', order: 'desc' });
  const [items, setItems] = useState(null);
  const [ticket, setTicket] = useState(null);
  const [action, setAction] = useState(null); // { type: 'confirm' | 'cancel', booking }

  const load = useCallback(() => {
    api.get(`/api/bookings${toQuery(filters)}`).then((d) => setItems(d.items)).catch((e) => toast.error(e.message));
  }, [filters, toast]);

  // Поиск запускается через 300 мс после окончания ввода.
  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load]);

  const set = (name) => (e) => setFilters({ ...filters, [name]: e.target.value });

  // Щелчок по заголовку столбца: сортировка по нему, повторный щелчок меняет направление.
  function sortBy(column) {
    setFilters((f) => ({
      ...f,
      sort: column,
      order: f.sort === column && f.order === 'desc' ? 'asc' : 'desc',
    }));
  }
  const arrow = (column) => (filters.sort === column ? (filters.order === 'asc' ? ' ↑' : ' ↓') : '');

  async function run({ type, booking }) {
    try {
      if (type === 'confirm') {
        await api.post('/api/bookings/confirm', { bookingIds: [booking.id] });
        toast.success('Оплата подтверждена, билет отправлен клиенту');
      } else {
        await api.post(`/api/bookings/${booking.id}/cancel`);
        toast.success('Бронь отменена');
      }
      load();
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  }

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="page-title page-title--xl">Брони</h1>
      </div>

      <div className="toolbar">
        <input
          className="toolbar__search"
          type="search"
          placeholder="Имя или адрес электронной почты клиента"
          aria-label="Поиск по клиенту"
          value={filters.q}
          onChange={set('q')}
        />
        <select aria-label="Статус" value={filters.status} onChange={set('status')}>
          <option value="">Все статусы</option>
          <option value="locked">Ожидают оплаты</option>
          <option value="confirmed">Оплачены</option>
          <option value="cancelled">Отменены</option>
        </select>
        {/* На телефоне заголовок таблицы скрыт, поэтому сортировка продублирована списком */}
        <select
          aria-label="Сортировка"
          value={`${filters.sort}:${filters.order}`}
          onChange={(e) => {
            const [sort, order] = e.target.value.split(':');
            setFilters({ ...filters, sort, order });
          }}
        >
          <option value="created_at:desc">Сначала новые</option>
          <option value="created_at:asc">Сначала старые</option>
          <option value="starts_at:asc">Ближайшие сеансы</option>
          <option value="starts_at:desc">Поздние сеансы</option>
        </select>
      </div>

      {!items && <Loader />}
      {items?.length === 0 && <Empty title="Брони не найдены" />}
      {items?.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>
                  <button type="button" className="th-sort" data-active={filters.sort === 'created_at'} onClick={() => sortBy('created_at')}>
                    Создана{arrow('created_at')}
                  </button>
                </th>
                <th>Клиент</th>
                <th>
                  <button type="button" className="th-sort" data-active={filters.sort === 'starts_at'} onClick={() => sortBy('starts_at')}>
                    Сеанс{arrow('starts_at')}
                  </button>
                </th>
                <th>Место</th>
                <th>Цена</th>
                <th>Статус</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((b) => {
                const notStarted = new Date(b.startsAt) > new Date();
                const lockActive = b.status === 'locked' && new Date(b.lockedUntil) > new Date();
                return (
                  <tr key={b.id}>
                    <td data-label="Создана">{formatShortDate(b.createdAt)} {formatTime(b.createdAt)}</td>
                    <td data-label="Клиент">
                      <div>
                        <div className="table__main">{b.customerName || b.user.fullName}</div>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {b.customerName ? `касса · ${b.user.fullName}` : b.user.email}
                        </div>
                      </div>
                    </td>
                    <td data-label="Сеанс">
                      <div>
                        <div className="table__main">{b.movieTitle}</div>
                        <div className="muted" style={{ fontSize: 12 }}>{formatDateTime(b.startsAt)} · {b.hallName}</div>
                      </div>
                    </td>
                    <td data-label="Место">ряд {b.row}, место {b.seat}</td>
                    <td data-label="Цена" className="nowrap">{formatPrice(b.price)}</td>
                    <td data-label="Статус"><StatusBadge status={b.status} /></td>
                    <td className="table__actions">
                      {lockActive && notStarted && (
                        <button type="button" className="btn btn--sm" onClick={() => setAction({ type: 'confirm', booking: b })}>Оплачено</button>
                      )}
                      {b.status === 'confirmed' && (
                        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setTicket(b)}>Билет</button>
                      )}
                      {b.status !== 'cancelled' && notStarted && (
                        <button type="button" className="btn btn--danger btn--sm" onClick={() => setAction({ type: 'cancel', booking: b })}>Отменить</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {ticket && (
        <Modal title="Билет" onClose={() => setTicket(null)}>
          <TicketCard ticket={ticket} />
          <div className="form-actions no-print" style={{ marginTop: 20 }}>
            <button type="button" className="btn" onClick={() => window.print()}>Печать</button>
          </div>
        </Modal>
      )}

      {action && (
        <ConfirmDialog
          title={action.type === 'confirm' ? 'Подтверждение оплаты' : 'Отмена брони'}
          text={
            action.type === 'confirm'
              ? `Подтвердить оплату брони: «${action.booking.movieTitle}», ряд ${action.booking.row}, место ${action.booking.seat}, ${formatPrice(action.booking.price)}?`
              : `Отменить бронь: «${action.booking.movieTitle}», ряд ${action.booking.row}, место ${action.booking.seat}? Место станет свободным.`
          }
          confirmLabel={action.type === 'confirm' ? 'Оплата получена' : 'Отменить бронь'}
          danger={action.type === 'cancel'}
          onConfirm={() => run(action)}
          onClose={() => setAction(null)}
        />
      )}
    </div>
  );
}
