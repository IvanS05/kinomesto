// Текущий пользователь, доступный всем компонентам через useAuth().
// При загрузке страницы запрашивает /api/auth/me: если cookie с токеном действительна,
// пользователь считается вошедшим.
import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // пока идёт проверка входа

  useEffect(() => {
    api
      .get('/api/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const data = await api.post('/api/auth/login', { email, password });
    setUser(data.user);
    return data.user;
  }

  async function register(fullName, email, password) {
    const data = await api.post('/api/auth/register', { fullName, email, password });
    setUser(data.user);
    return data.user;
  }

  async function logout() {
    await api.post('/api/auth/logout').catch(() => {}); // даже при ошибке считаем, что вышли
    setUser(null);
  }

  const value = { user, loading, login, register, logout };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

// Сотрудник кинотеатра: кассир или администратор.
export const isStaff = (user) => user?.role === 'cashier' || user?.role === 'admin';
