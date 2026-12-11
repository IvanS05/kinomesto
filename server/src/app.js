// Создание приложения Express: промежуточные обработчики, маршруты и обработка ошибок.
import express from 'express';
import cookieParser from 'cookie-parser';
import { HttpError, errorHandler } from './errors.js';
import authRoutes from './routes/auth.js';

export function createApp() {
  const app = express();

  app.use(express.json({ limit: '100kb' })); // разбор тела запроса в формате JSON
  app.use(cookieParser());                   // разбор cookie (в ней лежит токен входа)

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRoutes);

  // Запрос к несуществующему маршруту программного интерфейса.
  app.use('/api', () => {
    throw new HttpError(404, 'Маршрут не найден');
  });

  app.use(errorHandler); // должен быть подключён последним
  return app;
}
