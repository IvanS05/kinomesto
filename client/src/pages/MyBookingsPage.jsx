// «Мои брони»: брони и билеты клиента (ФТ-10, ФТ-11).
// Подтверждённый билет можно открыть с QR-кодом и отменить не позднее чем за 1 ч до начала.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, toQuery } from '../api.js';
import { useToast } from '../context/ToastContext.jsx';
import Modal from '../components/Modal.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import TicketCard from '../components/TicketCard.jsx';
import { Empty, Loader, StatusBadge } from '../components/Ui.jsx';
import { formatDate, formatPrice, formatTime } from '../format.js';

const HOUR = 60 * 60 * 1000;

export default function MyBookingsPage() {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [items, setItems] = useState(null);
  const [ticket, setTicket] = useState(null);       // билет, открытый в окне
  const [toCancel, setToCancel] = useState(null);   // бронь, ожидающая подтверждения отмены

  const load = useCallback(() => {
    api
      .get(`/api/bookings${toQuery({ status, sort: 'starts_at', order: 'desc' })}`)
      .then((data) => setItems(data.items))
      .catch((err) => toast.error(err.message));
  }, [status, toast]);

  useEffect(load, [load]);

  async function cancel(booking) {
    try {
      await api.post(`/api/bookings/${booking.id}/cancel`);
      toast.success('Бронь отменена');
      load();
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  }

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="page-title page-title--xl">Мои брони</h1>
        <p className="page-lead">Билеты с QR-кодами для прохода в зал</p>
      </div>

      <div className="toolbar">
        <select aria-label="Статус брони" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Все брони</option>
          <option value="confirmed">Оплаченные</option>
          <option value="locked">Ожидают оплаты</option>
          <option value="cancelled">Отменённые</option>
        </select>
      </div>

      {!items && <Loader />}
      {items?.length === 0 && (
        <Empty title="Броней нет">
          Выберите сеанс на <Link to="/">афише</Link>.
        </Empty>
      )}

      {items?.length > 0 && (
        <div className="booking-list">
          {items.map((b) => {
            const msLeft = new Date(b.startsAt).getTime() - Date.now();
            const past = msLeft <= 0;
            const canCancel = b.status === 'confirmed' && msLeft >= HOUR;
            const lockActive = b.status === 'locked' && new Date(b.lockedUntil) > new Date();
            return (
              <article className="booking-row" key={b.id}>
                <div className="booking-row__when">
                  {formatTime(b.startsAt)}
                  <small>{formatDate(b.startsAt)}</small>
                </div>
                <div>
                  <div className="booking-row__title">{b.movieTitle}</div>
                  <div className="muted">
                    {b.hallName} · ряд {b.row}, место {b.seat} · {formatPrice(b.price)}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <StatusBadge status={b.status} />
                    {past && b.status === 'confirmed' && <span className="muted" style={{ marginLeft: 8, fontSize: 13 }}>Сеанс прошёл</span>}
                  </div>
                </div>
                <div className="booking-row__actions">
                  {b.status === 'confirmed' && (
                    <button type="button" className="btn btn--sm" onClick={() => setTicket(b)}>Билет</button>
                  )}
                  {canCancel && (
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setToCancel(b)}>Отменить</button>
                  )}
                  {lockActive && (
                    <Link to={`/sessions/${b.sessionId}`} className="btn btn--sm">Оплатить</Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {ticket && (
        <Modal title="Электронный билет" onClose={() => setTicket(null)}>
          <TicketCard ticket={ticket} />
          <p className="muted" style={{ marginTop: 16, fontSize: 13 }}>Покажите QR-код на входе в зал.</p>
        </Modal>
      )}

      {toCancel && (
        <ConfirmDialog
          title="Отмена брони"
          text={`Отменить билет на «${toCancel.movieTitle}», ряд ${toCancel.row}, место ${toCancel.seat}? Место станет доступно другим покупателям.`}
          confirmLabel="Отменить бронь"
          danger
          onConfirm={() => cancel(toCancel)}
          onClose={() => setToCancel(null)}
        />
      )}
    </div>
  );
}
