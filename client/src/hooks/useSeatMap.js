// Схема зала сеанса с обновлением в реальном времени (ФТ-8, ФТ-12).
//
// 1. Загружает схему зала запросом GET /api/sessions/:id/seats.
// 2. Входит в комнату сеанса Socket.IO (session:join) и слушает события:
//      seat:locked    — место заблокировано (у остальных оно становится заштрихованным);
//      seat:released  — место снова свободно;
//      seat:confirmed — место продано.
// 3. После входа в комнату (сервер подтверждает вход) загружает схему заново.
//    Так не теряются события, которые произошли между первой загрузкой и подпиской,
//    а при восстановлении соединения — пока связи не было.
// 4. Изменения мест, которые пришли, пока идёт загрузка схемы, запоминаются и применяются
//    поверх загруженной схемы. Иначе ответ сервера, подготовленный до изменения,
//    затёр бы уже показанное изменение (место снова выглядело бы свободным).
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { socket } from '../socket.js';

export function useSeatMap(sessionId, user) {
  const [data, setData] = useState(null); // { session, hall, seats, serverTime }
  // Ошибка загрузки: { status, message }. status 404 — сеанса нет; другие коды и 0 (нет связи) —
  // временный сбой, например сервер перезапускается.
  const [error, setError] = useState(null);
  const [connected, setConnected] = useState(socket.connected);
  // Разница между часами сервера и компьютера: таймер блокировки считается по времени сервера.
  const [clockOffset, setClockOffset] = useState(0);
  // Обработчики событий Socket.IO создаются один раз, поэтому актуальные пользователь
  // и схема зала читаются через ref, а не из замыкания.
  const userRef = useRef(user);
  userRef.current = user;
  const dataRef = useRef(data);
  dataRef.current = data;
  // Списки изменений мест для загрузок схемы, которые сейчас выполняются.
  const loadsInProgress = useRef(new Set());

  // Номер сеанса из адреса страницы: /sessions/abc — не номер, запрашивать нечего.
  const validId = Number.isInteger(sessionId) && sessionId > 0;

  const reload = useCallback(async () => {
    if (!validId) {
      setError({ status: 404, message: 'Сеанс не найден' });
      return;
    }
    const missed = []; // изменения мест, сделанные во время этой загрузки
    loadsInProgress.current.add(missed);
    try {
      const fresh = await api.get(`/api/sessions/${sessionId}/seats`);
      setClockOffset(new Date(fresh.serverTime).getTime() - Date.now());
      setData(missed.reduce((result, [seatId, patch]) => patchSeat(result, seatId, patch), fresh));
      setError(null);
    } catch (err) {
      setError({ status: err.status, message: err.message });
    } finally {
      loadsInProgress.current.delete(missed);
    }
  }, [sessionId, validId]);

  // Изменить одно место: updateSeat(id, { status: 'sold' }).
  const updateSeat = useCallback((seatId, patch) => {
    loadsInProgress.current.forEach((missed) => missed.push([seatId, patch]));
    setData((current) => current && patchSeat(current, seatId, patch));
  }, []);

  // Загрузка схемы при открытии страницы и при входе или выходе пользователя.
  useEffect(() => {
    reload();
  }, [reload, user?.id]);

  // Подписка на события сеанса.
  useEffect(() => {
    if (!validId) return undefined;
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

    // Сначала подписка, затем загрузка: схема загружается после подтверждения входа в комнату.
    const join = () => socket.emit('session:join', sessionId, () => reload());
    const onConnect = () => {
      setConnected(true);
      join();
    };
    const onDisconnect = () => setConnected(false);

    socket.on('seat:locked', onLocked);
    socket.on('seat:released', onReleased);
    socket.on('seat:confirmed', onConfirmed);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    if (socket.connected) join();

    return () => {
      socket.emit('session:leave', sessionId);
      socket.off('seat:locked', onLocked);
      socket.off('seat:released', onReleased);
      socket.off('seat:confirmed', onConfirmed);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, [sessionId, validId, reload, updateSeat]);

  return { data, error, connected, clockOffset, reload, updateSeat };
}

// Схема зала, в которой у одного места изменены поля.
function patchSeat(data, seatId, patch) {
  return {
    ...data,
    seats: data.seats.map((s) => (s.id === seatId ? { ...withoutOwnership(s), ...patch } : s)),
  };
}

// Убрать признаки «моё место» при смене статуса места.
function withoutOwnership(seat) {
  const rest = { ...seat };
  delete rest.mine;
  delete rest.bookingId;
  delete rest.lockedUntil;
  delete rest.price;
  return rest;
}
