import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// В режиме разработки клиент работает на порту 5173, сервер — на 3000.
// Прокси пересылает запросы /api и соединение Socket.IO на сервер, поэтому для браузера
// всё находится на одном адресе и cookie с токеном входа отправляется автоматически.
// Адрес сервера можно изменить переменной окружения API_URL.
const apiUrl = process.env.API_URL || 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    // Явный IPv4-адрес: по умолчанию Vite слушает только IPv6 [::1],
    // и на некоторых компьютерах браузер не может подключиться к localhost:5173.
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': apiUrl,
      '/socket.io': { target: apiUrl, ws: true },
    },
  },
});
