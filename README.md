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
