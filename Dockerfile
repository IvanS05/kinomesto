# Образ приложения: собранная клиентская часть + сервер в одном контейнере.

# 1. Сборка клиентской части (React → статические файлы client/dist).
FROM node:22-slim AS client
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# 2. Сервер: только зависимости для работы (без тестовых) и собранный клиент.
FROM node:22-slim
ENV NODE_ENV=production \
    TZ=Europe/Minsk
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/ ./
COPY --from=client /app/client/dist /app/client/dist

EXPOSE 3000
# Перед запуском — подготовка базы: таблицы и тестовые данные, если база пустая.
CMD ["sh", "-c", "node db/prepare.js && node src/index.js"]
