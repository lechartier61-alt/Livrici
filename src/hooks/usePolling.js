import { useEffect, useRef } from 'react';

export function usePolling(callback, intervalMs = 5000) {
  const cbRef = useRef(callback);
  cbRef.current = callback;

  useEffect(() => {
    let timer = null;

    function tick() {
      if (!document.hidden) cbRef.current();
    }

    function start() { if (!timer) timer = setInterval(tick, intervalMs); }
    function stop()  { if (timer) { clearInterval(timer); timer = null; } }
    function onVis() { document.hidden ? stop() : start(); }

    document.addEventListener('visibilitychange', onVis);
    start();
    return () => { stop(); document.removeEventListener('visibilitychange', onVis); };
  }, [intervalMs]);
}

export function requestNotifPermission() {
  if (!('Notification' in window)) return Promise.resolve(false);
  if (Notification.permission === 'granted') return Promise.resolve(true);
  if (Notification.permission === 'denied') return Promise.resolve(false);
  return Notification.requestPermission().then((p) => p === 'granted');
}

export function sendNotif(title, body, onClick) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const n = new Notification(title, {
    body,
    icon: '/favicon.ico',
    badge: '/favicon.ico',
  });
  if (onClick) n.onclick = () => { window.focus(); onClick(); n.close(); };
}
