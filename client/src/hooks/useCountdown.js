// Обратный отсчёт до момента deadline (дата ISO) в секундах; обновляется раз в секунду.
// clockOffset — разница часов сервера и компьютера, чтобы отсчёт совпадал с сервером.
// Возвращает null, если deadline не задан.
import { useEffect, useState } from 'react';

export function useCountdown(deadline, clockOffset = 0) {
  const calc = () => (deadline ? (new Date(deadline).getTime() - (Date.now() + clockOffset)) / 1000 : null);
  const [seconds, setSeconds] = useState(calc);

  useEffect(() => {
    setSeconds(calc());
    if (!deadline) return undefined;
    const timer = setInterval(() => setSeconds(calc()), 1000);
    return () => clearInterval(timer);
  }, [deadline, clockOffset]);

  return seconds;
}
