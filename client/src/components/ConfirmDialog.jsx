// Окно подтверждения действия (удаление, отмена брони).
// onConfirm может быть асинхронной: пока она выполняется, кнопки заблокированы.
import { useState } from 'react';
import Modal from './Modal.jsx';

export default function ConfirmDialog({ title, text, confirmLabel = 'Подтвердить', danger = false, onConfirm, onClose }) {
  const [pending, setPending] = useState(false);

  async function handleConfirm() {
    setPending(true);
    try {
      await onConfirm();
      onClose();
    } catch {
      setPending(false); // сообщение об ошибке показывает вызывающий код
    }
  }

  return (
    <Modal title={title} onClose={pending ? () => {} : onClose}>
      <p style={{ marginBottom: 24 }}>{text}</p>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onClose} disabled={pending}>
          Отмена
        </button>
        <button
          type="button"
          className={`btn${danger ? ' btn--danger' : ''}`}
          onClick={handleConfirm}
          disabled={pending}
        >
          {pending ? 'Выполняется…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
