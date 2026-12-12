// Страница сеанса: сведения о фильме, схема зала и панель выбранных мест (ФТ-8 – ФТ-12, ФТ-14).
//
// Щелчок по свободному месту → POST /api/bookings (блокировка на 5 минут).
// Щелчок по своему месту     → POST /api/bookings/:id/cancel (освобождение).
// «Перейти к оплате»         → окно оплаты → «Оплатить» → POST /api/bookings/confirm → билеты с QR-кодами.
// Кассир оплату принимает в кассе, поэтому у него сразу кнопка «Оплата получена».
// Изменения мест других покупателей приходят через Socket.IO (хук useSeatMap).
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { api } from '../api.js';
import { isStaff, useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useSeatMap } from '../hooks/useSeatMap.js';
import { useCountdown } from '../hooks/useCountdown.js';
import SeatMap from '../components/SeatMap.jsx';
import SelectionPanel from '../components/SelectionPanel.jsx';
import TicketCard from '../components/TicketCard.jsx';
import Modal from '../components/Modal.jsx';
import Poster from '../components/Poster.jsx';
import PaymentDialog from '../components/PaymentDialog.jsx';
import { Loader } from '../components/Ui.jsx';
import { formatDate, formatPrice, formatTime, formatWeekday } from '../format.js';

export default function SessionPage() {
  const sessionId = Number(useParams().id);
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const staff = isStaff(user);

  const { data, error, connected, clockOffset, reload, updateSeat } = useSeatMap(sessionId, user);
  const [pendingSeatIds, setPendingSeatIds] = useState([]);
  const [confirming, setConfirming] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerNameError, setCustomerNameError] = useState('');
  const [tickets, setTickets] = useState(null);
  const [paying, setPaying] = useState(false); // открыто окно оплаты

  const session = data?.session;
  const mySeats = useMemo(
    // Цена — та, что зафиксирована в брони при выборе места (её же спишет сервер при оплате),
    // даже если администратор потом изменил цену сеанса.
    () => (data ? data.seats.filter((s) => s.mine).map((s) => ({ ...s, price: s.price ?? session.price })) : []),
    [data, session],
  );

  // Таймер — до самого раннего окончания блокировки среди выбранных мест.
  const deadline = mySeats.length ? mySeats.map((s) => s.lockedUntil).sort()[0] : null;
  const secondsLeft = useCountdown(deadline, clockOffset);

  // Время вышло: сервер снимет блокировку, а страница сразу обновит схему.
  const expired = secondsLeft !== null && secondsLeft <= 0;
  useEffect(() => {
    if (expired) {
      setPaying(false);
      toast.info('Время удержания мест истекло. Выберите места заново');
      reload();
    }
  }, [expired, toast, reload]);

  const started = session && new Date(session.startsAt).getTime() <= Date.now() + clockOffset;

  async function handleSeatClick(seat) {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(location.pathname)}`);
      return;
    }
    setPendingSeatIds((ids) => [...ids, seat.id]);
    try {
      if (seat.mine) {
        await api.post(`/api/bookings/${seat.bookingId}/cancel`);
        updateSeat(seat.id, { status: 'free' });
      } else {
        const { booking } = await api.post('/api/bookings', { sessionId, seatId: seat.id });
        updateSeat(seat.id, {
          status: 'locked', mine: true, bookingId: booking.id, lockedUntil: booking.lockedUntil, price: booking.price,
        });
      }
    } catch (err) {
      toast.error(err.message);
      reload(); // схема могла устареть — например, место уже занял другой покупатель
    } finally {
      setPendingSeatIds((ids) => ids.filter((id) => id !== seat.id));
    }
  }

  // Клиент сначала видит окно оплаты, кассир подтверждает оплату сразу.
  function handleCheckout() {
    if (staff) handleConfirm();
    else setPaying(true);
  }

  async function handleConfirm() {
    if (staff && customerName.trim().length < 2) {
      setCustomerNameError('Укажите имя посетителя');
      return;
    }
    setCustomerNameError('');
    setConfirming(true);
    try {
      const result = await api.post('/api/bookings/confirm', {
        bookingIds: mySeats.map((s) => s.bookingId),
        customerName: staff ? customerName.trim() : undefined,
      });
      result.tickets.forEach((t) => updateSeat(t.seatId, { status: 'sold' }));
      setPaying(false);
      setTickets(result.tickets);
      setCustomerName('');
    } catch (err) {
      if (err.fields?.customerName) setCustomerNameError(err.fields.customerName);
      toast.error(err.message);
      setPaying(false);
      reload();
    } finally {
      setConfirming(false);
    }
  }

  async function handleCancelAll() {
    setConfirming(true);
    const results = await Promise.allSettled(mySeats.map((s) => api.post(`/api/bookings/${s.bookingId}/cancel`)));
    mySeats.forEach((s, i) => {
      if (results[i].status === 'fulfilled') updateSeat(s.id, { status: 'free' });
    });
    if (results.some((r) => r.status === 'rejected')) {
      toast.error('Не все места удалось освободить. Схема зала обновлена');
      reload();
    }
    setConfirming(false);
  }

  // «Сеанс не найден» — только если сервер ответил 404. Другая ошибка (нет связи, сервер
  // перезапускается) — временная: страница предлагает повторить и сама загрузит схему,
  // когда восстановится соединение Socket.IO.
  if (error && !data) {
    const notFound = error.status === 404;
    return (
      <div className="container page">
        <h1 className="page-title">{notFound ? 'Сеанс не найден' : 'Не удалось загрузить сеанс'}</h1>
        <p className="page-lead" style={{ marginBottom: 24 }}>
          {notFound
            ? 'Возможно, сеанс удалён или ссылка содержит ошибку.'
            : `${error.message}. Попробуйте ещё раз через несколько секунд.`}
        </p>
        <div className="form-actions" style={{ justifyContent: 'flex-start' }}>
          {!notFound && <button type="button" className="btn" onClick={reload}>Повторить</button>}
          <Link to="/" className={notFound ? 'btn' : 'btn btn--ghost'}>На афишу</Link>
        </div>
      </div>
    );
  }
  if (!data || authLoading) return <div className="container page"><Loader /></div>;

  const { movie, hall } = session;

  return (
    <div className={`container page session-page${mySeats.length ? ' session-page--active' : ''}`}>
      {/* Кассир приходит на страницу сеанса из кассы — туда и возвращается */}
      <Link to={staff ? '/cashier' : '/'} className="btn btn--link" style={{ marginBottom: 24 }}>
        ← {staff ? 'Касса' : 'Афиша'}
      </Link>

      <header className="session-head">
        <Poster movie={movie} size="md" />
        <div className="session-head__info">
          <p className="eyebrow">{movie.genre} · {movie.durationMin} мин · {movie.ageRating}</p>
          <h1 className="page-title page-title--xl">{movie.title}</h1>
          {movie.description && <p className="page-lead">{movie.description}</p>}
          <div className="session-head__facts">
            <Fact label="Дата" value={`${formatDate(session.startsAt)}, ${formatWeekday(session.startsAt)}`} />
            <Fact label="Начало" value={formatTime(session.startsAt)} />
            <Fact label="Зал" value={hall.name} />
            <Fact label="Цена" value={formatPrice(session.price)} />
          </div>
        </div>
      </header>

      {!connected && (
        <p className="offline" role="status">
          Нет соединения с сервером уведомлений. Схема обновится автоматически после восстановления связи.
        </p>
      )}
      {started && <p className="offline">Сеанс уже начался — бронирование закрыто.</p>}

      <div className="session-layout">
        <SeatMap
          hall={data.hall}
          seats={data.seats}
          pendingSeatIds={pendingSeatIds}
          disabled={started || confirming}
          onSeatClick={handleSeatClick}
        />
        <SelectionPanel
          seats={mySeats}
          secondsLeft={secondsLeft}
          staff={staff}
          customerName={customerName}
          onCustomerNameChange={setCustomerName}
          customerNameError={customerNameError}
          pending={confirming}
          onConfirm={handleCheckout}
          onCancelAll={handleCancelAll}
        />
      </div>

      {paying && mySeats.length > 0 && (
        <PaymentDialog
          session={session}
          seats={mySeats}
          secondsLeft={secondsLeft}
          pending={confirming}
          onPay={handleConfirm}
          onClose={() => setPaying(false)}
        />
      )}

      {tickets && (
        <Modal title={staff ? 'Билеты оформлены' : 'Оплата прошла'} onClose={() => setTickets(null)} wide>
          <p className="no-print" style={{ marginBottom: 20 }}>
            {staff
              ? 'Распечатайте билеты и передайте их посетителю.'
              : `Билеты отправлены на ${user.email}. Они также доступны в разделе «Мои брони».`}
          </p>
          <div className="tickets">
            {tickets.map((t) => <TicketCard key={t.id} ticket={t} />)}
          </div>
          <div className="form-actions no-print" style={{ marginTop: 24 }}>
            {staff ? (
              <button type="button" className="btn" onClick={() => window.print()}>Печать</button>
            ) : (
              <Link to="/my/bookings" className="btn">Мои брони</Link>
            )}
            <button type="button" className="btn btn--ghost" onClick={() => setTickets(null)}>Закрыть</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Fact({ label, value }) {
  return (
    <div className="fact">
      <div className="eyebrow">{label}</div>
      <div className="fact__value">{value}</div>
    </div>
  );
}
