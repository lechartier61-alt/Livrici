import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const SOCKET_URL = API_BASE.replace(/\/api\/?$/, '') || window.location.origin;

let socket = null;
function getSocket() {
  if (!socket) socket = io(SOCKET_URL, { transports: ['websocket'], withCredentials: true });
  return socket;
}

export function refreshRealtimeConnection() {
  if (!socket) return;
  socket.disconnect();
  socket.connect();
}

/**
 * useRealtime(rooms, handlers)
 * rooms    : string[] — ex ['drivers'], [`restaurant:${id}`], [`order:${code}`]
 * handlers : { 'order:new': fn, 'order:update': fn, 'order:available': fn }
 */
export function useRealtime(rooms, handlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const s = getSocket();
    const join = () => s.emit('join', rooms);
    if (s.connected) join(); else s.on('connect', join);

    const bound = {};
    Object.keys(handlersRef.current || {}).forEach((event) => {
      bound[event] = (payload) => handlersRef.current[event]?.(payload);
      s.on(event, bound[event]);
    });

    return () => {
      Object.entries(bound).forEach(([event, fn]) => s.off(event, fn));
      s.off('connect', join);
      s.emit('leave', rooms);
    };
  }, [JSON.stringify(rooms)]);
}
