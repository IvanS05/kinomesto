// Касса: выбор сеанса для продажи билетов посетителю (ФТ-14).
// Кассир выбирает сеанс, затем места на схеме зала, указывает имя посетителя
// и после получения оплаты подтверждает бронь — билеты выводятся для печати.
import { useState } from 'react';
import { useList } from '../hooks/useList.js';
import { useNavigate } from 'react-router';
import { toQuery } from '../api.js';
import { Empty, Loader } from '../components/Ui.jsx';
import { formatPrice, formatTime, isoDate } from '../format.js';

export default function CashierPage() {
  const navigate = useNavigate();
  const [date, setDate] = useState(isoDate(new Date()));
  const [q, setQ] = useState('');

  const [sessions] = useList(`/api/sessions${toQuery({ date, q })}`);

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="page-title page-title--xl">Касса</h1>
        <p className="page-lead">Выберите сеанс, чтобы оформить продажу билетов посетителю</p>
      </div>

      <div className="toolbar">
        {/* Касса всегда показывает сеансы одного дня: если поле даты очистили — сегодняшнего */}
        <input
          type="date"
          aria-label="Дата"
          value={date}
          min={isoDate(new Date())}
          required
          onChange={(e) => setDate(e.target.value || isoDate(new Date()))}
        />
        <input
          className="toolbar__search"
          type="search"
          placeholder="Название фильма"
          aria-label="Поиск по названию фильма"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {!sessions && <Loader />}
      {sessions?.length === 0 && <Empty title="Сеансов нет">На выбранную дату нет сеансов, которые ещё не начались.</Empty>}
      {sessions?.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Начало</th>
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
                  <td data-label="Начало" className="table__main">{formatTime(s.startsAt)}</td>
                  <td data-label="Фильм">
                    <span>{s.movie.title} <span className="muted">· {s.movie.ageRating}</span></span>
                  </td>
                  <td data-label="Зал">{s.hall.name}</td>
                  <td data-label="Цена" className="nowrap">{formatPrice(s.price)}</td>
                  <td data-label="Свободно">{s.freeSeats}</td>
                  <td className="table__actions">
                    <button type="button" className="btn btn--sm" onClick={() => navigate(`/sessions/${s.id}`)} disabled={s.freeSeats <= 0}>
                      Продать
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
