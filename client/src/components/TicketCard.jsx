// Электронный билет с QR-кодом. QR-код содержит уникальный код билета.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { formatDateTime, formatPrice } from '../format.js';

export default function TicketCard({ ticket }) {
  const [qr, setQr] = useState('');

  useEffect(() => {
    QRCode.toDataURL(ticket.ticketCode, { width: 232, margin: 0 }).then(setQr);
  }, [ticket.ticketCode]);

  return (
    <article className="ticket">
      <div className="ticket__head">
        <div className="eyebrow" style={{ color: 'inherit', opacity: 0.7 }}>Билет · {ticket.ageRating}</div>
        <div className="ticket__movie">{ticket.movieTitle}</div>
      </div>
      <div className="ticket__body">
        {qr ? <img className="ticket__qr" src={qr} alt={`QR-код билета ${ticket.ticketCode}`} /> : <div className="ticket__qr" />}
        <div>
          <div className="ticket__seat">
            Ряд {ticket.row}
            <br />
            Место {ticket.seat}
          </div>
          <p className="muted" style={{ marginTop: 8, fontSize: 13 }}>
            {ticket.hallName}
            <br />
            {formatDateTime(ticket.startsAt)}
          </p>
          {ticket.customerName && (
            <p className="muted" style={{ marginTop: 8, fontSize: 13 }}>Посетитель: {ticket.customerName}</p>
          )}
        </div>
      </div>
      <div className="ticket__foot">
        <span>{ticket.ticketCode}</span>
        <strong style={{ color: 'var(--black)' }}>{formatPrice(ticket.price)}</strong>
      </div>
    </article>
  );
}
