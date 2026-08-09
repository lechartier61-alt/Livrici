import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';

/**
 * Partage GPS explicite pendant une livraison active.
 * La position est envoyée environ toutes les 12 s au serveur puis diffusée au
 * client. Un verrou d'écran est demandé lorsqu'il est disponible afin de
 * limiter les interruptions du suivi sur mobile (sans promettre le suivi en
 * arrière-plan, qui reste dépendant du navigateur/OS).
 */
export default function DriverLocationShare({ order }) {
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');
  const watchRef = useRef(null);
  const wakeLockRef = useRef(null);
  const lastSentRef = useRef(0);

  useEffect(() => {
    if (!sharing) return undefined;
    if (!('geolocation' in navigator)) {
      setError('GPS non disponible sur cet appareil.');
      setSharing(false);
      return undefined;
    }

    let active = true;
    lastSentRef.current = 0;

    const requestWakeLock = async () => {
      if (!active || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      try {
        if (!wakeLockRef.current) {
          wakeLockRef.current = await navigator.wakeLock.request('screen');
          wakeLockRef.current.addEventListener('release', () => { wakeLockRef.current = null; }, { once: true });
        }
      } catch {
        // Le suivi GPS reste fonctionnel même si l'appareil refuse le Wake Lock.
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') requestWakeLock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    requestWakeLock();

    const send = async (lat, lng) => {
      const now = Date.now();
      if (lastSentRef.current && now - lastSentRef.current < 12000) return;
      lastSentRef.current = now;
      try {
        await api.postOrderLocation(order.id, { lat, lng });
        if (active) setError('');
      } catch (err) {
        if (!active) return;
        setError(err?.message || 'Impossible d’envoyer la position au serveur.');
        // Si la course n'est plus autorisée/active, ne pas afficher à tort
        // « partage actif » alors que le serveur refuse les positions.
        if ([401, 403, 409].includes(Number(err?.status))) setSharing(false);
      }
    };

    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => { send(pos.coords.latitude, pos.coords.longitude); },
      (err) => {
        if (!active) return;
        if (err?.code === 1) setError('Autorisez la localisation pour partager votre position.');
        else if (err?.code === 3) setError('Le GPS met trop de temps à répondre. Vérifiez le signal puis réessayez.');
        else setError('Position GPS momentanément indisponible.');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      if (watchRef.current != null) {
        navigator.geolocation.clearWatch(watchRef.current);
        watchRef.current = null;
      }
      const lock = wakeLockRef.current;
      wakeLockRef.current = null;
      if (lock) lock.release().catch(() => {});
    };
  }, [sharing, order.id]);

  return (
    <div style={{ width: '100%', marginTop: '8px' }}>
      <button
        type="button"
        className={sharing ? 'primary' : 'ghost'}
        style={{ fontSize: '12px', minHeight: '34px', padding: '0 12px' }}
        onClick={() => { setError(''); setSharing((v) => !v); }}
      >
        {sharing ? '📍 Partage actif — arrêter' : '📍 Partager ma position au client'}
      </button>
      {error && <p style={{ color: 'var(--danger)', fontSize: '12px', marginTop: '4px' }}>{error}</p>}
      {sharing && !error && (
        <p className="muted" style={{ fontSize: '12px', marginTop: '4px' }}>
          Le client voit votre position en direct. Pour un suivi continu, gardez Livrici ouvert : Android/iOS peuvent suspendre le GPS si l’app passe en arrière-plan.
        </p>
      )}
    </div>
  );
}
