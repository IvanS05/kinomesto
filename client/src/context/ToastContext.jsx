// Всплывающие сообщения о результате операций (Toast).
// Использование: const toast = useToast(); toast.success('Сохранено'); toast.error('Ошибка');
import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const ToastContext = createContext(null);
const DURATION = 4000; // сообщение исчезает через 4 с

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const show = useCallback(
    (type, text) => {
      const id = Date.now() + Math.random();
      setToasts((list) => [...list.slice(-2), { id, type, text }]); // не больше трёх сразу
      setTimeout(() => remove(id), DURATION);
    },
    [remove],
  );

  const toast = useMemo(
    () => ({
      success: (text) => show('success', text),
      error: (text) => show('error', text),
      info: (text) => show('info', text),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.type}`} onClick={() => remove(t.id)}>
            <span className="toast__mark" aria-hidden="true">
              {t.type === 'error' ? '!' : t.type === 'success' ? '✓' : 'i'}
            </span>
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
