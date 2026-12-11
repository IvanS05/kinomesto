// Отправка электронных билетов с QR-кодом (ФТ-13) — интеграция со сторонним почтовым сервисом.
//
// Письмо отправляется по протоколу SMTP библиотекой Nodemailer, изображение QR-кода
// создаёт библиотека qrcode. QR-код содержит уникальный код билета (ticket_code),
// по которому билет проверяют на входе в зал.
//
// Какой почтовый сервер используется:
//   - задан SMTP_HOST в .env — настоящий сервер (например, smtp.gmail.com, порт 587, TLS);
//   - не задан — тестовый сервис Ethereal: письмо не доставляется, но ссылка
//     на его просмотр выводится в журнал сервера;
//   - при автотестах — письма не отправляются, а складываются в массив outbox.
import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import { config } from './config.js';

const isTest = process.env.NODE_ENV === 'test';
export const outbox = []; // письма, «отправленные» во время автотестов

let transport = null;

async function getTransport() {
  if (transport) return transport;

  if (isTest) {
    transport = nodemailer.createTransport({ jsonTransport: true });
  } else if (config.mail.host) {
    transport = nodemailer.createTransport({
      host: config.mail.host,
      port: config.mail.port,
      secure: config.mail.port === 465, // 465 — сразу TLS; 587 — STARTTLS
      requireTLS: config.mail.port !== 465,
      auth: { user: config.mail.user, pass: config.mail.pass },
    });
  } else {
    const account = await nodemailer.createTestAccount(); // временный ящик Ethereal
    transport = nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: { user: account.user, pass: account.pass },
    });
  }
  return transport;
}

// Для автотестов: подменить почтовый сервер (например, на неисправный).
export function setMailTransport(customTransport) {
  transport = customTransport;
}

// Отправить билеты после подтверждения брони.
// tickets — подтверждённые брони из services/bookings.js (могут быть разных владельцев).
// Письма получают только клиенты: при продаже в кассе билет печатается на месте.
export async function sendTickets(tickets) {
  const byEmail = new Map();
  for (const t of tickets) {
    if (t.user.role !== 'client') continue;
    if (!byEmail.has(t.user.email)) byEmail.set(t.user.email, []);
    byEmail.get(t.user.email).push(t);
  }

  for (const [email, userTickets] of byEmail) {
    await sendTicketLetter(email, userTickets);
  }
}

async function sendTicketLetter(email, tickets) {
  const first = tickets[0];

  // QR-коды прикладываются к письму как вложенные изображения: в тексте письма на них
  // ссылаются по cid. Почтовые сервисы (например, Gmail) не показывают картинки data:URL.
  const attachments = await Promise.all(
    tickets.map(async (t) => ({
      filename: `ticket-${t.id}.png`,
      content: await QRCode.toBuffer(t.ticketCode, { width: 220, margin: 1 }),
      contentType: 'image/png',
      cid: `ticket-${t.id}`,
    })),
  );

  const message = {
    from: config.mail.from,
    to: email,
    subject: `Билеты на «${first.movieTitle}» — ${formatDateTime(first.startsAt)}`,
    text: ticketsText(first.user.fullName, tickets),
    html: ticketsHtml(first.user.fullName, tickets),
    attachments,
  };

  const mailer = await getTransport();
  const info = await mailer.sendMail(message);
  if (isTest) {
    outbox.push(message);
    return;
  }

  const previewUrl = nodemailer.getTestMessageUrl(info); // есть только у Ethereal
  console.log(`Письмо с билетами отправлено: ${email}` + (previewUrl ? ` (просмотр: ${previewUrl})` : ''));
}

// ---------- Текст письма ----------

function formatDateTime(date) {
  return new Date(date).toLocaleString('ru-RU', {
    timeZone: config.timeZone,
    day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit',
  });
}

const formatPrice = (price) => `${price.toFixed(2)} руб.`;

// Экранирование текста, введённого пользователями (название фильма, имя),
// чтобы он не превратился в HTML-разметку письма.
function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// Текстовая версия письма — для почтовых программ, которые не показывают HTML.
function ticketsText(fullName, tickets) {
  const t = tickets[0];
  const lines = [
    `Здравствуйте, ${fullName}!`,
    '',
    `Ваша бронь подтверждена: «${t.movieTitle}» (${t.ageRating}), ${t.hallName}, ${formatDateTime(t.startsAt)}.`,
    '',
    ...tickets.map((x) => `Ряд ${x.row}, место ${x.seat} — ${formatPrice(x.price)}. Код билета: ${x.ticketCode}`),
    '',
    'Покажите QR-код билета на входе в зал. Билеты также доступны в разделе «Мои брони».',
  ];
  return lines.join('\n');
}

function ticketsHtml(fullName, tickets) {
  const t = tickets[0];
  const total = tickets.reduce((sum, x) => sum + x.price, 0);

  const rows = tickets
    .map(
      (x) => `
      <tr>
        <td style="padding:12px;border-bottom:1px solid #ddd">
          <img src="cid:ticket-${x.id}" width="160" height="160" alt="QR-код билета">
        </td>
        <td style="padding:12px;border-bottom:1px solid #ddd;font-size:16px">
          <b>Ряд ${x.row}, место ${x.seat}</b><br>
          Цена: ${formatPrice(x.price)}<br>
          <span style="color:#666;font-size:12px">Код билета: ${x.ticketCode}</span>
        </td>
      </tr>`,
    )
    .join('');

  return `
  <div style="font-family:Arial,sans-serif;max-width:600px;color:#222">
    <h2 style="margin-bottom:4px">КиноМесто</h2>
    <p>Здравствуйте, ${escapeHtml(fullName)}! Ваша бронь подтверждена.</p>
    <p style="font-size:16px">
      <b>«${escapeHtml(t.movieTitle)}»</b> (${t.ageRating})<br>
      ${escapeHtml(t.hallName)}, ${formatDateTime(t.startsAt)}
    </p>
    <table style="border-collapse:collapse;width:100%">${rows}</table>
    <p><b>Итого: ${formatPrice(total)}</b></p>
    <p style="color:#666">Покажите QR-код билета на входе в зал.
      Билеты также доступны в разделе «Мои брони».</p>
  </div>`;
}
