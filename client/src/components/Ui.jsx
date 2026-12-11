// Мелкие общие элементы интерфейса.

// Поле формы: подпись, элемент ввода и сообщение об ошибке под ним.
// <Field label="Пароль" error={errors.password}><input ... /></Field>
export function Field({ label, error, hint, children }) {
  return (
    <label className="field" data-invalid={Boolean(error)}>
      <span className="field__label">{label}</span>
      {children}
      {error ? <span className="field__error">{error}</span> : hint ? <span className="field__hint">{hint}</span> : null}
    </label>
  );
}

// Индикатор загрузки.
export function Loader({ text = 'Загрузка…' }) {
  return (
    <div className="loader" role="status">
      <span className="loader__bar" aria-hidden="true" />
      {text}
    </div>
  );
}

// Сообщение «ничего не найдено».
export function Empty({ title, children }) {
  return (
    <div className="empty">
      <p className="empty__title">{title}</p>
      {children && <div className="muted">{children}</div>}
    </div>
  );
}

// Метка статуса брони.
export function StatusBadge({ status }) {
  const names = { locked: 'Ожидает оплаты', confirmed: 'Оплачено', cancelled: 'Отменено' };
  return <span className={`badge badge--${status}`}>{names[status]}</span>;
}
