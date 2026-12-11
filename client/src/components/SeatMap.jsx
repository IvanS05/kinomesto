// Схема зала: экран, ряды с номерами и места (ФТ-8, ФТ-20).
//
// Состояния мест различаются формой обозначения, а не только цветом:
//   свободно — пустой квадрат, выбрано мной — залитый,
//   заблокировано другим — заштрихованный, продано — с крестом,
//   исключено из продажи — не изображается.
// На узких экранах схема прокручивается, а кнопки «−» и «+» меняют размер мест.
import { useState } from 'react';

const STATUS_TEXT = {
  free: 'свободно',
  mine: 'выбрано вами',
  locked: 'занято другим покупателем',
  sold: 'продано',
};

const ZOOM_STEPS = [18, 22, 26, 30, 36, 42]; // размер места в пикселях

export default function SeatMap({ hall, seats, pendingSeatIds = [], disabled = false, onSeatClick }) {
  const [zoom, setZoom] = useState(null); // null — размер по умолчанию из CSS

  // Места, сгруппированные по рядам: rows[номер ряда] = [места по порядку]
  const rows = new Map();
  for (const seat of seats) {
    if (!rows.has(seat.row)) rows.set(seat.row, []);
    rows.get(seat.row).push(seat);
  }

  const zoomIndex = zoom === null ? ZOOM_STEPS.indexOf(30) : ZOOM_STEPS.indexOf(zoom);
  const changeZoom = (delta) => {
    const next = ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, zoomIndex + delta))];
    setZoom(next);
  };

  return (
    <section className="scheme" aria-label={`Схема зала «${hall.name}»`}>
      <div className="scheme__tools">
        <span className="eyebrow">{hall.name}</span>
        <div className="scheme__zoom">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => changeZoom(-1)} aria-label="Уменьшить схему">
            −
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => changeZoom(1)} aria-label="Увеличить схему">
            +
          </button>
        </div>
      </div>

      <div className="scheme__viewport">
        <div className="scheme__canvas" style={zoom ? { '--seat': `${zoom}px` } : undefined}>
          <div className="screen">ЭКРАН</div>
          {[...rows.entries()].map(([row, rowSeats]) => (
            <div className="seat-row" key={row}>
              <span className="seat-row__label">{row}</span>
              {rowSeats.map((seat) => (
                <Seat
                  key={seat.id}
                  seat={seat}
                  pending={pendingSeatIds.includes(seat.id)}
                  disabled={disabled}
                  onClick={onSeatClick}
                />
              ))}
              <span className="seat-row__label">{row}</span>
            </div>
          ))}
        </div>
      </div>

      <Legend />
    </section>
  );
}

function Seat({ seat, pending, disabled, onClick }) {
  if (seat.status === 'disabled') {
    return <span className="seat seat--disabled" aria-hidden="true" />;
  }
  const state = seat.mine ? 'mine' : seat.status;
  const clickable = state === 'free' || state === 'mine';
  return (
    <button
      type="button"
      className={`seat seat--${state}${pending ? ' seat--pending' : ''}`}
      disabled={disabled || pending || !clickable}
      aria-pressed={state === 'mine'}
      aria-label={`Ряд ${seat.row}, место ${seat.seat}: ${STATUS_TEXT[state]}`}
      title={`Ряд ${seat.row}, место ${seat.seat}`}
      onClick={() => onClick(seat)}
    >
      {seat.seat}
    </button>
  );
}

function Legend() {
  const items = [
    ['free', 'Свободно'],
    ['mine', 'Ваш выбор'],
    ['locked', 'Выбирает другой покупатель'],
    ['sold', 'Продано'],
  ];
  return (
    <div className="legend">
      {items.map(([state, label]) => (
        <span className="legend__item" key={state}>
          <span className={`seat seat--${state}`} aria-hidden="true" />
          {label}
        </span>
      ))}
    </div>
  );
}
