// Состояние формы: значения полей, ошибки по полям от сервера и признак отправки.
//
//   const form = useForm({ title: '', genre: '' });
//   <input {...form.field('title')} />
//   await form.submit(() => api.post('/api/movies', form.values));
//
// Если сервер ответил ошибкой с полями (400), они показываются под полями формы.
import { useState } from 'react';

export function useForm(initialValues) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [pending, setPending] = useState(false);

  // Свойства для элемента ввода: значение и обработчик изменения.
  // Для полей type="number" значение передаётся на сервер числом.
  function field(name, { number = false } = {}) {
    return {
      name,
      value: values[name] ?? '',
      onChange: (e) => {
        const raw = e.target.value;
        setValues((v) => ({ ...v, [name]: number && raw !== '' ? Number(raw) : raw }));
      },
    };
  }

  async function submit(send) {
    setPending(true);
    setErrors({});
    try {
      return await send();
    } catch (err) {
      setErrors(err.fields && Object.keys(err.fields).length ? err.fields : { _form: err.message });
      throw err;
    } finally {
      setPending(false);
    }
  }

  return { values, setValues, errors, pending, field, submit };
}
