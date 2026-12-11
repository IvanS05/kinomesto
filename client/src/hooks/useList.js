// Загрузка списка (GET-запрос, ответ вида { items: [...] }) для страниц с поиском и фильтрами.
//
//   const [items, reload, setItems] = useList(`/api/movies${toQuery({ q })}`);
//
// - Первая загрузка и reload() выполняются сразу, а при изменении адреса (ввод в поле
//   поиска, выбор фильтра) запрос отправляется через 300 мс после последнего изменения,
//   а не на каждую букву.
// - Ответ на устаревший запрос отбрасывается: если пользователь успел изменить фильтр,
//   медленный ответ на старый запрос не перезапишет список.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useToast } from '../context/ToastContext.jsx';

export function useList(url, delay = 300) {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [version, setVersion] = useState(0);
  const lastUrl = useRef(null);

  useEffect(() => {
    const urlChanged = lastUrl.current !== null && lastUrl.current !== url;
    lastUrl.current = url;

    let cancelled = false;
    const timer = setTimeout(
      () => {
        api
          .get(url)
          .then((data) => !cancelled && setItems(data.items))
          .catch((err) => !cancelled && toast.error(err.message));
      },
      urlChanged ? delay : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [url, version, delay, toast]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return [items, reload, setItems];
}
