// Создание приложения Express: промежуточные обработчики, маршруты и обработка ошибок.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { HttpError, errorHandler } from './errors.js';
import authRoutes from './routes/auth.js';
import movieRoutes from './routes/movies.js';
import hallRoutes from './routes/halls.js';
import sessionRoutes from './routes/sessions.js';
import userRoutes from './routes/users.js';
import bookingRoutes from './routes/bookings.js';

// Собранная клиентская часть (npm run build в папке client). В Docker сервер отдаёт её сам,
// и всё приложение работает на одном порту. При разработке клиент запускает Vite (порт 5173).
const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));

export function createApp() {
  const app = express();

  app.use(express.json({ limit: '100kb' })); // разбор тела запроса в формате JSON
  app.use(cookieParser());                   // разбор cookie (в ней лежит токен входа)

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/movies', movieRoutes);
  app.use('/api/halls', hallRoutes);
  app.use('/api/sessions', sessionRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/bookings', bookingRoutes);

  // Запрос к несуществующему маршруту программного интерфейса.
  app.use('/api', () => {
    throw new HttpError(404, 'Маршрут не найден');
  });

  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    // Остальные адреса (/sessions/5, /admin/movies…) — страницы React-приложения:
    // отдаём index.html, а нужную страницу выбирает маршрутизатор в браузере.
    app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: clientDist }));
  }

  app.use(errorHandler); // должен быть подключён последним
  return app;
}
