// Страница входа. После входа возвращает пользователя туда, откуда он пришёл (?next=...).
import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { Field } from '../components/Ui.jsx';

// Куда перейти после входа: адрес из ?next= (только внутренний) или страница по роли.
export function nextPage(searchParams, user) {
  const next = searchParams.get('next');
  if (next && next.startsWith('/') && !next.startsWith('//')) return next;
  return user.role === 'client' ? '/' : user.role === 'cashier' ? '/cashier' : '/admin/sessions';
}

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);

  // Пользователь уже вошёл — форма входа не нужна.
  if (user && !pending) return <Navigate to={nextPage(searchParams, user)} replace />;

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setPending(true);
    setErrors({});
    setMessage('');
    try {
      const user = await login(form.email, form.password);
      navigate(nextPage(searchParams, user), { replace: true });
    } catch (err) {
      setErrors(err.fields || {});
      setMessage(err.message);
      setPending(false);
    }
  }

  return (
    <div className="auth container">
      <form className="auth__card" onSubmit={handleSubmit} noValidate>
        <h1 className="page-title">Вход</h1>
        {searchParams.get('next')?.startsWith('/sessions/') && (
          <p className="muted" style={{ marginTop: -12, marginBottom: 24 }}>Войдите или зарегистрируйтесь, чтобы выбрать места. После входа вы вернётесь к сеансу.</p>
        )}
        {message && <p className="form-error" role="alert">{message}</p>}

        <Field label="Адрес электронной почты" error={errors.email}>
          <input name="email" type="email" autoComplete="email" required value={form.email} onChange={change} />
        </Field>
        <Field label="Пароль" error={errors.password}>
          <input name="password" type="password" autoComplete="current-password" required value={form.password} onChange={change} />
        </Field>

        <button className="btn btn--block" disabled={pending}>
          {pending ? 'Вход…' : 'Войти'}
        </button>
        <p className="auth__switch">
          Нет учётной записи? <Link to={`/register${window.location.search}`}>Зарегистрироваться</Link>
        </p>
      </form>
    </div>
  );
}
