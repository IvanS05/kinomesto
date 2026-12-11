// Панель выбранных мест: список, итоговая стоимость, таймер блокировки и кнопки.
// Таймер показывает время до снятия блокировки (минуты:секунды) и выделяется
// за минуту до окончания. Кассиру и администратору нужно указать имя посетителя.
import { formatCountdown, formatPrice, plural } from '../format.js';
import { Field } from './Ui.jsx';

export default function SelectionPanel({
  seats,
  secondsLeft,
  staff,
  customerName,
  onCustomerNameChange,
  customerNameError,
  pending,
  onConfirm,
  onCancelAll,
}) {
  const total = seats.reduce((sum, s) => sum + s.price, 0);
  const hasSeats = seats.length > 0;

  return (
    <aside className={`panel${hasSeats ? ' panel--active' : ''}`} aria-label="Выбранные места">
      <h2 className="panel__title">
        {hasSeats ? `${seats.length} ${plural(seats.length, ['место', 'места', 'мест'])}` : 'Выбранные места'}
      </h2>

      {!hasSeats && <p className="panel__empty">Нажмите на свободное место на схеме зала. Можно выбрать до 6 мест.</p>}

      {hasSeats && (
        <>
          <ul className="panel__list">
            {seats.map((s) => (
              <li key={s.id}>
                <span>Ряд {s.row}, место {s.seat}</span>
                <span>{formatPrice(s.price)}</span>
              </li>
            ))}
          </ul>

          <div className="panel__total">
            <span>Итого</span>
            <strong>{formatPrice(total)}</strong>
          </div>

          {secondsLeft !== null && (
            <div className="timer" data-urgent={secondsLeft <= 60} role="timer" aria-live="off">
              <span>Места удерживаются</span>
              <span className="timer__value">{formatCountdown(secondsLeft)}</span>
            </div>
          )}

          {staff && (
            <Field label="Имя посетителя" error={customerNameError}>
              <input
                value={customerName}
                onChange={(e) => onCustomerNameChange(e.target.value)}
                placeholder="Для продажи в кассе"
                maxLength={100}
              />
            </Field>
          )}

          <div className="panel__actions">
            <button type="button" className="btn btn--block" onClick={onConfirm} disabled={pending}>
              {pending ? 'Подтверждение…' : staff ? 'Оплата получена' : 'Подтвердить бронь'}
            </button>
            <button type="button" className="btn btn--ghost btn--block" onClick={onCancelAll} disabled={pending}>
              Отменить выбор
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
