// Точка входа: запуск HTTP-сервера.
// npm start — обычный запуск, npm run dev — с перезапуском при изменении файлов.
import http from 'node:http';
import { config } from './config.js';
import { createApp } from './app.js';

const app = createApp();
const server = http.createServer(app);

server.listen(config.port, () => {
  console.log(`Сервер запущен: http://localhost:${config.port}`);
});
