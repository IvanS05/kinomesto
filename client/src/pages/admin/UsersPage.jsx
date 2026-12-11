// Администрирование: пользователи и назначение ролей (ФТ-16).
// Собственную роль администратор изменить не может.
import { useCallback, useEffect, useState } from 'react';
import { api, toQuery } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { Empty, Loader } from '../../components/Ui.jsx';
import { formatShortDate, ROLE_NAMES } from '../../format.js';

export default function UsersPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [users, setUsers] = useState(null);
  const [savingId, setSavingId] = useState(null);

  const load = useCallback(() => {
    api.get(`/api/users${toQuery({ q })}`).then((d) => setUsers(d.items)).catch((e) => toast.error(e.message));
  }, [q, toast]);

  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load]);

  async function changeRole(user, role) {
    setSavingId(user.id);
    try {
      const { user: saved } = await api.patch(`/api/users/${user.id}`, { role });
      setUsers((list) => list.map((u) => (u.id === saved.id ? saved : u)));
      toast.success(`${saved.fullName}: роль «${ROLE_NAMES[role]}»`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="page-title page-title--xl">Пользователи</h1>
      </div>

      <div className="toolbar">
        <input
          className="toolbar__search"
          type="search"
          placeholder="Имя или адрес электронной почты"
          aria-label="Поиск пользователя"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {!users && <Loader />}
      {users?.length === 0 && <Empty title="Пользователи не найдены" />}
      {users?.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Имя</th>
                <th>Адрес электронной почты</th>
                <th>Регистрация</th>
                <th>Роль</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td data-label="Имя" className="table__main">{u.fullName}</td>
                  <td data-label="Почта">{u.email}</td>
                  <td data-label="Регистрация">{formatShortDate(u.createdAt)}</td>
                  <td data-label="Роль">
                    <select
                      aria-label={`Роль пользователя ${u.fullName}`}
                      value={u.role}
                      disabled={u.id === me.id || savingId === u.id}
                      title={u.id === me.id ? 'Собственную роль изменить нельзя' : undefined}
                      onChange={(e) => changeRole(u, e.target.value)}
                    >
                      {Object.entries(ROLE_NAMES).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
