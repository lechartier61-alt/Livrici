import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const DEFAULT_CENTER = { lat: 47.6587, lng: -2.7603 };

function emojiIcon(emoji, size) {
  const node = document.createElement('div');
  node.textContent = emoji;
  node.style.fontSize = `${size}px`;
  node.style.lineHeight = '1';
  return L.divIcon({ html: node, className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
}

function textPopup(text) {
  const node = document.createElement('span');
  node.textContent = text;
  return node;
}

/** Carte de suivi : seule la position du livreur est transmise aux tuiles OSM. */
export default function LiveDeliveryMap({ order, position }) {
  const mapRef = useRef(null);
  const containerRef = useRef(null);
  const driverMarkerRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const live = position || (order.courierLat != null ? { lat: order.courierLat, lng: order.courierLng, at: order.courierLocationAt || null } : null);
  const locationAgeMs = live?.at ? Math.max(0, Date.now() - new Date(live.at).getTime()) : null;
  const locationFresh = locationAgeMs == null || locationAgeMs <= 60_000;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;
    try {
      const center = live || DEFAULT_CENTER;
      const map = L.map(containerRef.current, { zoomControl: true, attributionControl: true }).setView([center.lat, center.lng], 14);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap',
      }).addTo(map);
      mapRef.current = map;
      setReady(true);
      const timer = setTimeout(() => map.invalidateSize(), 150);
      return () => {
        clearTimeout(timer);
        map.remove();
        mapRef.current = null;
        driverMarkerRef.current = null;
      };
    } catch (err) {
      setError(err.message || 'Carte indisponible.');
      return undefined;
    }
    // La carte est créée une seule fois ; la position est mise à jour ci-dessous.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !live || !Number.isFinite(Number(live.lat)) || !Number.isFinite(Number(live.lng))) return;
    const latlng = [Number(live.lat), Number(live.lng)];
    if (!driverMarkerRef.current) {
      const label = order.courierName ? `${order.courierName} — livreur` : 'Votre livreur';
      driverMarkerRef.current = L.marker(latlng, { icon: emojiIcon('🚴', 26) })
        .addTo(map)
        .bindPopup(textPopup(label));
    } else {
      driverMarkerRef.current.setLatLng(latlng);
    }
    map.panTo(latlng, { animate: true });
  }, [live?.lat, live?.lng, order.courierName]);

  return (
    <div style={{ marginTop: '12px' }}>
      <div ref={containerRef} style={{ height: '260px', width: '100%', borderRadius: '12px', overflow: 'hidden', background: 'var(--soft)' }} />
      {error && <p style={{ color: 'var(--danger)', fontSize: '13px', marginTop: '6px' }}>{error}</p>}
      {!error && (
        <p className="muted" style={{ fontSize: '13px', marginTop: '8px' }}>
          {live ? (locationFresh ? '🚴 Position du livreur en direct' : '🕒 Dernière position reçue il y a plus d’une minute') : (ready ? '⏳ En attente de la position du livreur…' : 'Chargement de la carte…')}
        </p>
      )}
    </div>
  );
}
