-- Схема базы данных веб-приложения «КиноМесто».
-- Таблицы, ограничения и индексы соответствуют разделу 3.2 пояснительной записки.
-- Скрипт можно выполнять повторно: существующие объекты не пересоздаются.

-- Пользователи. Роль определяет доступные функции.
CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    email         VARCHAR(254) NOT NULL UNIQUE,      -- адрес хранится в нижнем регистре
    password_hash CHAR(60)     NOT NULL,             -- хеш bcrypt всегда длиной 60 символов
    full_name     VARCHAR(100) NOT NULL,
    role          VARCHAR(10)  NOT NULL DEFAULT 'client'
                  CHECK (role IN ('client', 'cashier', 'admin')),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Фильмы афиши.
CREATE TABLE IF NOT EXISTS movies (
    id           SERIAL PRIMARY KEY,
    title        VARCHAR(200) NOT NULL,
    genre        VARCHAR(30)  NOT NULL,
    duration_min INTEGER      NOT NULL CHECK (duration_min BETWEEN 30 AND 300),
    age_rating   VARCHAR(3)   NOT NULL CHECK (age_rating IN ('0+', '6+', '12+', '16+', '18+')),
    description  TEXT         NOT NULL DEFAULT '',
    poster_url   VARCHAR(500)
);

-- Два фильма с одинаковым названием в афише запутали бы покупателей и администратора.
-- Сравнение без учёта регистра: «Начало» и «начало» считаются одним названием.
CREATE UNIQUE INDEX IF NOT EXISTS ux_movies_title ON movies (lower(title));

-- Залы. Размер зала задаётся числом рядов и мест в ряду.
CREATE TABLE IF NOT EXISTS halls (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(50) NOT NULL UNIQUE,
    rows_count    INTEGER     NOT NULL CHECK (rows_count BETWEEN 1 AND 30),
    seats_per_row INTEGER     NOT NULL CHECK (seats_per_row BETWEEN 1 AND 40)
);

-- Места зала. is_active = false — место исключено из продажи (например, проход).
CREATE TABLE IF NOT EXISTS seats (
    id          SERIAL PRIMARY KEY,
    hall_id     INTEGER NOT NULL REFERENCES halls (id) ON DELETE CASCADE,
    row_number  INTEGER NOT NULL,
    seat_number INTEGER NOT NULL,
    is_active   BOOLEAN NOT NULL DEFAULT true,
    UNIQUE (hall_id, row_number, seat_number)        -- в зале не может быть двух мест с одним номером
);

-- Сеансы. ends_at = начало + длительность фильма + время подготовки зала;
-- поле вычисляет сервер и использует для проверки пересечения сеансов в одном зале.
CREATE TABLE IF NOT EXISTS sessions (
    id        SERIAL PRIMARY KEY,
    movie_id  INTEGER      NOT NULL REFERENCES movies (id) ON DELETE RESTRICT,
    hall_id   INTEGER      NOT NULL REFERENCES halls (id) ON DELETE RESTRICT,
    starts_at TIMESTAMPTZ  NOT NULL,
    ends_at   TIMESTAMPTZ  NOT NULL,
    price     NUMERIC(6,2) NOT NULL CHECK (price BETWEEN 1 AND 100),
    CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS ix_sessions_hall_starts ON sessions (hall_id, starts_at);

-- Брони мест на сеансы.
--   locked    — место временно заблокировано (до locked_until);
--   confirmed — бронь подтверждена (оплачена), выдан билет ticket_code;
--   cancelled — бронь отменена или срок блокировки истёк.
-- user_id — кто создал бронь (клиент или кассир);
-- customer_name — имя посетителя при продаже в кассе.
-- price — цена на момент бронирования (изменение цены сеанса не влияет на старые брони).
CREATE TABLE IF NOT EXISTS bookings (
    id            SERIAL PRIMARY KEY,
    session_id    INTEGER      NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
    seat_id       INTEGER      NOT NULL REFERENCES seats (id),
    user_id       INTEGER      NOT NULL REFERENCES users (id),
    customer_name VARCHAR(100),
    status        VARCHAR(10)  NOT NULL DEFAULT 'locked'
                  CHECK (status IN ('locked', 'confirmed', 'cancelled')),
    price         NUMERIC(6,2) NOT NULL,
    locked_until  TIMESTAMPTZ,
    ticket_code   UUID UNIQUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    confirmed_at  TIMESTAMPTZ
);

-- ГЛАВНОЕ ОГРАНИЧЕНИЕ: на одно место одного сеанса может быть только одна
-- действующая бронь (locked или confirmed). Отменённые брони не учитываются,
-- поэтому после отмены место можно забронировать снова.
-- Проверку выполняет сама СУБД, поэтому двойная продажа невозможна даже при
-- одновременных запросах: вторая вставка получит ошибку 23505.
CREATE UNIQUE INDEX IF NOT EXISTS ux_bookings_active_seat
    ON bookings (session_id, seat_id)
    WHERE status <> 'cancelled';

-- Быстрый поиск броней пользователя («Мои брони»).
CREATE INDEX IF NOT EXISTS ix_bookings_user ON bookings (user_id);

-- Быстрый поиск просроченных блокировок фоновой задачей.
CREATE INDEX IF NOT EXISTS ix_bookings_status_locked ON bookings (status, locked_until);
