// Текущий пользователь, доступный всем компонентам через useAuth().
// При загрузке страницы запрашивает /api/auth/me: если cookie с токеном действительна,
// пользователь считается вошедшим.
// Если администратор изменит роль пользователя, сервер пришлёт по Socket.IO событие
// user:updated — данные пользователя перезапрашиваются, и меню и доступ к страницам
// меняются сразу, без перезагрузки.
import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api.js';
import { socket } from '../socket.js';
import { useToast } from './ToastContext.jsx';
import { ROLE_NAMES } from '../format.js';

// Сервер определяет пользователя сокета по cookie при подключении,
// поэтому после входа и выхода соединение нужно открыть заново.
function reconnectSocket() {
  socket.disconnect().connect();
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // пока идёт проверка входа
  const toast = useToast();

  useEffect(() => {
    api
      .get('/api/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onUpdated = ({ role }) => {
      api
        .get('/api/auth/me')
        .then((data) => setUser(data.user))
        .catch(() => setUser(null));
      toast.info(`Администратор изменил вашу роль: ${ROLE_NAMES[role]}`);
    };
    socket.on('user:updated', onUpdated);
    return () => socket.off('user:updated', onUpdated);
  }, [toast]);

  async function login(email, password) {
    const data = await api.post('/api/auth/login', { email, password });
    setUser(data.user);
    reconnectSocket();
    return data.user;
  }

  async function register(fullName, email, password) {
    const data = await api.post('/api/auth/register', { fullName, email, password });
    setUser(data.user);
    reconnectSocket();
    return data.user;
  }

  async function logout() {
    await api.post('/api/auth/logout').catch(() => {}); // даже при ошибке считаем, что вышли
    setUser(null);
    reconnectSocket();
  }

  const value = { user, loading, login, register, logout };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

// Сотрудник кинотеатра: кассир или администратор.
export const isStaff = (user) => user?.role === 'cashier' || user?.role === 'admin';
