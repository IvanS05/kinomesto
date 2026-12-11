// Точка входа: запуск HTTP-сервера с Express и Socket.IO на одном порту.
// npm start — обычный запуск, npm run dev — с перезапуском при изменении файлов.
import http from 'node:http';
import { config } from './config.js';
import { createApp } from './app.js';
import { initRealtime, seatsReleased } from './realtime.js';
import { startReleaseLocksJob } from './jobs/releaseLocks.js';

const app = createApp();
const server = http.createServer(app);
initRealtime(server);

server.listen(config.port, () => {
  console.log(`Сервер запущен: http://localhost:${config.port}`);
});

// Фоновая задача снятия просроченных блокировок: освобождённые места
// рассылаются всем, кто смотрит схему зала.
startReleaseLocksJob((released) => {
  console.log(`Снято просроченных блокировок: ${released.length}`);
  seatsReleased(released);
});
