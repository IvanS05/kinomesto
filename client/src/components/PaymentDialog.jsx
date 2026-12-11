// Окно оплаты заказа для клиента.
//
// Реальная платёжная система в проекте не подключена: кнопка «Оплатить» имитирует
// успешную оплату и вызывает POST /api/bookings/confirm. Сервер переводит брони
// из статуса «ожидает оплаты» (locked) в «оплачено» (confirmed), выдаёт коды билетов
// и отправляет письмо с QR-кодами. Данные банковской карты не запрашиваются и не хранятся.
import Modal from './Modal.jsx';
import { formatCountdown, formatDate, formatPrice, formatTime } from '../format.js';

export default function PaymentDialog({ session, seats, secondsLeft, pending, onPay, onClose }) {
  const total = seats.reduce((sum, s) => sum + s.price, 0);

  return (
    <Modal title="Оплата заказа" onClose={pending ? () => {} : onClose}>
      <div className="payment">
        <div>
          <div className="payment__movie">{session.movie.title}</div>
          <div className="muted">
            {formatDate(session.startsAt)}, {formatTime(session.startsAt)} · {session.hall.name}
          </div>
        </div>

        <ul className="panel__list">
          {seats.map((s) => (
            <li key={s.id}>
              <span>Ряд {s.row}, место {s.seat}</span>
              <span>{formatPrice(s.price)}</span>
            </li>
          ))}
        </ul>

        <div className="panel__total">
          <span>К оплате</span>
          <strong>{formatPrice(total)}</strong>
        </div>

        {secondsLeft !== null && (
          <div className="timer" data-urgent={secondsLeft <= 60}>
            <span>Оплатите до снятия блокировки</span>
            <span className="timer__value">{formatCountdown(secondsLeft)}</span>
          </div>
        )}

        <p className="payment__note">
          Учебный режим: оплата имитируется, деньги не списываются. После оплаты билеты с QR-кодами
          придут на электронную почту и появятся в разделе «Мои брони».
        </p>

        <div className="form-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={pending}>
            Назад
          </button>
          <button type="button" className="btn" onClick={onPay} disabled={pending}>
            {pending ? 'Оплата…' : `Оплатить ${formatPrice(total)}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
