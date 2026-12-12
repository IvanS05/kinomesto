// Страница регистрации клиента.
import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Field } from '../components/Ui.jsx';
import { nextPage } from './LoginPage.jsx';

export default function RegisterPage() {
  const { user, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);

  // Пользователь уже вошёл — регистрация не нужна.
  if (user && !pending) return <Navigate to={nextPage(searchParams, user)} replace />;

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setPending(true);
    setErrors({});
    setMessage('');
    try {
      const user = await register(form.fullName, form.email, form.password);
      toast.success('Регистрация выполнена');
      navigate(nextPage(searchParams, user), { replace: true });
    } catch (err) {
      setErrors(err.fields || {});
      if (!err.fields) setMessage(err.message);
      setPending(false);
    }
  }

  return (
    <div className="auth container">
      <form className="auth__card" onSubmit={handleSubmit} noValidate>
        <h1 className="page-title">Регистрация</h1>
        {message && <p className="form-error" role="alert">{message}</p>}

        <Field label="Имя и фамилия" error={errors.fullName}>
          <input name="fullName" autoComplete="name" required minLength={2} maxLength={100} value={form.fullName} onChange={change} />
        </Field>
        <Field label="Адрес электронной почты" error={errors.email} hint="На этот адрес придут билеты">
          <input name="email" type="email" autoComplete="email" required value={form.email} onChange={change} />
        </Field>
        <Field label="Пароль" error={errors.password} hint="Не менее 8 символов">
          <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={form.password} onChange={change} />
        </Field>

        <button className="btn btn--block" disabled={pending}>
          {pending ? 'Регистрация…' : 'Зарегистрироваться'}
        </button>
        <p className="auth__switch">
          Уже есть учётная запись? <Link to={`/login${window.location.search}`}>Войти</Link>
        </p>
      </form>
    </div>
  );
}
