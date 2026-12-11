# КиноМесто

Веб-приложение для бронирования мест в кинотеатре с блокировкой мест в реальном времени.

**Технологии:** Node.js, Express, React, PostgreSQL, Socket.IO.

## Структура

```
kinomesto/
├── docker-compose.yml   — контейнер PostgreSQL
├── server/              — серверная часть (REST API, Socket.IO)
└── client/              — клиентская часть (React)
```

## Запуск базы данных

```bash
cp .env.example .env
docker compose up -d db
```

## Подготовка базы данных

```bash
cd server
npm install
npm run db:reset   # создать таблицы и заполнить тестовыми данными
```

Другие команды:

- `npm run db:init` — создать недостающие таблицы, данные не изменяются;
- `npm run db:seed` — очистить таблицы и заново заполнить тестовыми данными.

Схема базы данных находится в файле `server/db/schema.sql`.

## Запуск сервера

```bash
cd server
npm run dev     # с перезапуском при изменении файлов
npm start       # обычный запуск
```

Сервер доступен по адресу http://localhost:3000.

## Автотесты

```bash
cd server
npm test
```

Тесты используют отдельную базу данных `kinomesto_test` (создаётся автоматически),
поэтому рабочие данные не изменяются.

## Тестовые учётные записи

| Роль | Адрес электронной почты | Пароль |
|---|---|---|
| Администратор | admin@kinomesto.by | admin12345 |
| Кассир | cashier@kinomesto.by | cashier12345 |
| Клиент | client@kinomesto.by | client12345 |
| Клиент | client2@kinomesto.by | client12345 |
