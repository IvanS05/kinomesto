# КиноМесто

Веб-приложение для бронирования мест в кинотеатре (курсовой проект).

## Запуск

```bash
docker compose up --build
```

Приложение доступно по адресу http://localhost:8080

Тестовые учётные записи (создаются при первом запуске):

| Роль | Почта | Пароль |
|---|---|---|
| Администратор | `admin@kinomesto.by` | `admin12345` |
| Кассир | `cashier@kinomesto.by` | `cashier12345` |
| Клиент | `client@kinomesto.by` | `client12345` |
| Клиент | `client2@kinomesto.by` | `client12345` |

## Тесты

Нужны Node.js 20.12+ и запущенная база данных (`docker compose up -d db`).

```bash
cd server && npm install && npm test
cd e2e && npm install && npm test
```
