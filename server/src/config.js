// Настройки приложения.
// Значения берутся из переменных окружения. При локальном запуске они
// читаются из файла .env в корне проекта, в Docker передаются через docker-compose.yml.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  timeZone: 'Europe/Minsk', // часовой пояс кинотеатра: по нему фильтруются сеансы по дате

  // Почтовый сервер (SMTP). Если SMTP_HOST не задан, письма отправляются
  // в тестовый сервис Ethereal: они не доставляются, но их можно открыть по ссылке из журнала сервера.
  mail: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'КиноМесто <no-reply@kinomesto.local>',
  },
};

// Правила предметной области (раздел 2.2 пояснительной записки).
// Собраны в одном месте, чтобы их было легко найти и изменить.
export const rules = {
  lockMinutes: 5,            // срок блокировки места до подтверждения
  maxSeatsPerSession: 6,     // сколько мест один пользователь может держать на сеансе
  releaseIntervalSeconds: 15, // как часто фоновая задача снимает просроченные блокировки
  hallPrepMinutes: 15,       // время на подготовку зала между сеансами
  scheduleDays: 7,           // расписание на неделю: сеанс можно создать с сегодняшнего дня по (сегодня + 6)
  clientCancelHours: 1,      // клиент отменяет бронь не позднее чем за 1 ч до начала
  bcryptRounds: 10,          // параметр стоимости bcrypt
  sessionHours: 24,          // срок действия токена входа
};

if (!config.databaseUrl) {
  throw new Error('Не задана переменная окружения DATABASE_URL (см. .env.example)');
}
if (!config.jwtSecret) {
  throw new Error('Не задана переменная окружения JWT_SECRET (см. .env.example)');
}
