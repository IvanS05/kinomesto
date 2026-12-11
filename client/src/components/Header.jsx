// Шапка: название приложения, меню по роли пользователя, имя и выход.
// На узких экранах меню сворачивается в кнопку.
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLE_NAMES } from '../format.js';

// Пункты меню и роли, которым они доступны (null — всем, включая гостя).
const MENU = [
  { to: '/', label: 'Афиша', roles: null, end: true },
  { to: '/my/bookings', label: 'Мои брони', roles: ['client'] },
  { to: '/cashier', label: 'Касса', roles: ['cashier', 'admin'] },
  { to: '/admin/bookings', label: 'Брони', roles: ['cashier', 'admin'] },
  { to: '/admin/movies', label: 'Фильмы', roles: ['admin'] },
  { to: '/admin/halls', label: 'Залы', roles: ['admin'] },
  { to: '/admin/sessions', label: 'Сеансы', roles: ['admin'] },
  { to: '/admin/users', label: 'Пользователи', roles: ['admin'] },
];

export default function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [location.pathname]); // закрыть меню при переходе

  const items = MENU.filter((item) => !item.roles || (user && item.roles.includes(user.role)));

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <header className="header">
      <div className="header__inner container">
        <Link to="/" className="logo" aria-label="КиноМесто — на главную">
          <span className="logo__mark" aria-hidden="true" />
          КиноМесто
        </Link>

        <button
          type="button"
          className="header__burger"
          aria-expanded={open}
          aria-controls="main-menu"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="visually-hidden">Меню</span>
          <span className="burger-icon" data-open={open} aria-hidden="true" />
        </button>

        <nav id="main-menu" className="header__nav" data-open={open}>
          <ul className="menu">
            {items.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} className="menu__link">
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>

          <div className="header__user">
            {user ? (
              <>
                <span className="header__name">
                  {user.fullName}
                  <small>{ROLE_NAMES[user.role]}</small>
                </span>
                <button type="button" className="btn btn--ghost btn--sm" onClick={handleLogout}>
                  Выйти
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn--ghost btn--sm">Войти</Link>
                <Link to="/register" className="btn btn--sm">Регистрация</Link>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
