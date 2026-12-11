// Схема зала сеанса с обновлением в реальном времени (ФТ-8, ФТ-12).
//
// 1. Загружает схему зала запросом GET /api/sessions/:id/seats.
// 2. Входит в комнату сеанса Socket.IO (session:join) и слушает события:
//      seat:locked    — место заблокировано (у остальных оно становится заштрихованным);
//      seat:released  — место снова свободно;
//      seat:confirmed — место продано.
// 3. При восстановлении соединения загружает схему заново: пока связи не было,
//    события могли быть пропущены.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { socket } from '../socket.js';

export function useSeatMap(sessionId, user) {
  const [data, setData] = useState(null); // { session, hall, seats, serverTime }
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(socket.connected);
  // Разница между часами сервера и компьютера: таймер блокировки считается по времени сервера.
  const [clockOffset, setClockOffset] = useState(0);
  // Обработчики событий Socket.IO создаются один раз, поэтому актуальные пользователь
  // и схема зала читаются через ref, а не из замыкания.
  const userRef = useRef(user);
  userRef.current = user;
  const dataRef = useRef(data);
  dataRef.current = data;

  const reload = useCallback(async () => {
    try {
      const fresh = await api.get(`/api/sessions/${sessionId}/seats`);
      setClockOffset(new Date(fresh.serverTime).getTime() - Date.now());
      setData(fresh);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [sessionId]);

  // Изменить одно место: updateSeat(id, { status: 'sold' }).
  const updateSeat = useCallback((seatId, patch) => {
    setData((current) =>
      current && {
        ...current,
        seats: current.seats.map((s) => (s.id === seatId ? { ...withoutOwnership(s), ...patch } : s)),
      },
    );
  }, []);

  // Загрузка схемы при открытии страницы и при входе или выходе пользователя.
  useEffect(() => {
    reload();
  }, [reload, user?.id]);

  // Подписка на события сеанса.
  useEffect(() => {
    const forThisSession = (handler) => (event) => {
      if (event.sessionId === sessionId) handler(event);
    };

    const onLocked = forThisSession(({ seatId, userId, lockedUntil }) => {
      if (userRef.current && userId === userRef.current.id) {
        // Своё место: страница обновляет его сама по ответу сервера (событие может прийти
        // даже раньше ответа). Если через секунду место всё ещё не отмечено как моё —
        // значит, оно выбрано в другой вкладке: загружаем схему, чтобы получить номер брони.
        setTimeout(() => {
          const seat = dataRef.current?.seats.find((s) => s.id === seatId);
          if (seat && !seat.mine && seat.status !== 'sold') reload();
        }, 1000);
        return;
      }
      updateSeat(seatId, { status: 'locked', lockedUntil });
    });
    const onReleased = forThisSession(({ seatId }) => updateSeat(seatId, { status: 'free' }));
    const onConfirmed = forThisSession(({ seatId }) => updateSeat(seatId, { status: 'sold' }));

    const join = () => socket.emit('session:join', sessionId);
    let firstConnect = true;
    const onConnect = () => {
      setConnected(true);
      join();
      if (!firstConnect) reload(); // соединение восстановлено — обновить схему
      firstConnect = false;
    };
    const onDisconnect = () => setConnected(false);

    socket.on('seat:locked', onLocked);
    socket.on('seat:released', onReleased);
    socket.on('seat:confirmed', onConfirmed);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    if (socket.connected) {
      join();
      firstConnect = false;
    }

    return () => {
      socket.emit('session:leave', sessionId);
      socket.off('seat:locked', onLocked);
      socket.off('seat:released', onReleased);
      socket.off('seat:confirmed', onConfirmed);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, [sessionId, reload, updateSeat]);

  return { data, error, connected, clockOffset, reload, updateSeat };
}

// Убрать признаки «моё место» при смене статуса места.
function withoutOwnership(seat) {
  const rest = { ...seat };
  delete rest.mine;
  delete rest.bookingId;
  delete rest.lockedUntil;
  return rest;
}
