// Ограничение доступа к странице: только вошедшим пользователям с одной из ролей.
// Гостя отправляет на страницу входа, после входа он вернётся обратно.
// Это удобство интерфейса, а не защита: права всё равно проверяет сервер при каждом запросе.
import { Link, Navigate, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { Loader } from './Ui.jsx';

export default function RequireRole({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Loader />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="container page">
        <h1 className="page-title">Недостаточно прав</h1>
        <p className="page-lead" style={{ marginBottom: 24 }}>Эта страница недоступна для вашей роли.</p>
        <Link to="/" className="btn">На афишу</Link>
      </div>
    );
  }
  return children;
}
