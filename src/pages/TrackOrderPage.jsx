import { lazy, Suspense, useEffect, useState } from 'react';
import Header from '../components/Header.jsx';
import { euro } from '../services/format.js';
import { api } from '../services/api.js';
import { usePolling } from '../hooks/usePolling.js';
import { useRealtime } from '../hooks/useRealtime.js';
const LiveDeliveryMap = lazy(() => import('../components/LiveDeliveryMap.jsx'));

// ─────────────────────────────────────────────────────────────────────────────
//  Suivi PUBLIC d'une commande via son code — aucun compte requis.
//  Le client peut partager ce lien (#/suivi/LVRC-XXXXXX) à un proche qui
//  réceptionne la commande. Mise à jour en temps réel + carte du livreur.
// ─────────────────────────────────────────────────────────────────────────────

const ORDER_STEPS = [
  { status: 'En attente de livreur', label: 'Reçue',   icon: '📋' },
  { status: 'Livreur assigné', label: 'Livreur attribué', icon: '🚴' },
  { status: 'Acceptée',       label: 'Acceptée',       icon: '✅' },
  { status: 'En préparation', label: 'En préparation', icon: '👨‍🍳' },
  { status: 'Prête',          label: 'Prête',          icon: '📦' },
  { status: 'En livraison',   label: 'En livraison',   icon: '🚴' },
  { status: 'Arrivé',         label: 'Livreur arrivé', icon: '📍' },
  { status: 'Livrée',         label: 'Livrée',         icon: '🎉' },
];

export default function TrackOrderPage({ code, session, onLogout }) {
  const trackingToken = new URLSearchParams(window.location.hash.split('?')[1] || '').get('token') || '';
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [position, setPosition] = useState(null);

  async function load(silent = false) {
    try {
      const o = await api.getOrderByCode(code, trackingToken);
      setOrder(o);
      setError('');
    } catch (err) {
      if (!silent) setError(err.status === 404 ? 'Commande introuvable. Vérifiez le lien.' : (err.message || 'Erreur de chargement.'));
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [code, trackingToken]);

  const finished = order && ['Livrée', 'Déposée', 'Annulée'].includes(order.status);
  const realtimeRoom = trackingToken.startsWith('share.') ? `order-share:${code}` : `order:${code}`;
  useRealtime(finished ? [] : [{ room: realtimeRoom, trackingToken }], {
    'order:update': (o) => { if (o.code === code) setOrder(o); },
    'order:location': (loc) => { if (loc.code === code) setPosition({ lat: loc.lat, lng: loc.lng, at: loc.at }); },
  });
  usePolling(() => { if (order && !finished) load(true); }, 25000); // filet de secours — le socket pousse déjà chaque changement

  const normalizedStatus = order?.status === 'Nouvelle' ? 'En attente de livreur'
    : order?.status === 'En pause' ? 'En préparation'
    : order?.status === 'Déposée' ? 'Livrée' : order?.status;
  const currentStep = order ? ORDER_STEPS.findIndex((s) => s.status === normalizedStatus) : -1;
  const progress = currentStep === -1 ? 0 : Math.round((currentStep / (ORDER_STEPS.length - 1)) * 100);

  return (
    <div>
      <Header session={session} onLogout={onLogout} />
      <main className="checkout-page" style={{ maxWidth: '640px', margin: '0 auto' }}>
        {error && (
          <section className="panel"><p style={{ color: 'var(--danger)' }}>{error}</p></section>
        )}
        {!order && !error && <section className="panel"><p className="muted">Chargement du suivi…</p></section>}

        {order && (
          <section className="panel">
            <header className="panel__header" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <h2>Suivi · {order.code}</h2>
              <span className={`mini-status mini-status--${['Livrée','Déposée'].includes(order.status) ? 'open' : order.status === 'Annulée' ? 'closed' : 'soon'}`}>{order.status}</span>
            </header>
            <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '0 0 16px' }}>
              {order.restaurantName} · {euro(order.total)} · {order.mode === 'delivery' ? '🚴 Livraison' : '🏠 Retrait'}
              {order.scheduledFor ? ` · ⏰ ${new Date(order.scheduledFor).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}
        {order.readyAt && ['Acceptée', 'En préparation', 'En pause'].includes(order.status) ? ` · 🕐 Prêt vers ${new Date(order.readyAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}
        {order.deliveryCode && order.mode === 'delivery' && ['Prête', 'En livraison', 'Arrivé'].includes(order.status) ? (
          <span style={{ display: 'inline-block', marginLeft: '8px', padding: '2px 10px', background: 'var(--soft)', borderRadius: '8px', fontWeight: 800, letterSpacing: '2px' }}>
            🔐 Code livreur : {order.deliveryCode}
          </span>
        ) : ''}
            </p>

            {order.status === 'Annulée' ? (
              <p style={{ padding: '12px 14px', background: 'var(--soft)', borderRadius: '10px' }}>Cette commande a été annulée.</p>
            ) : (
              <>
                <div style={{ background: 'var(--line)', borderRadius: '6px', height: '8px', marginBottom: '20px', overflow: 'hidden' }}>
                  <div style={{ width: `${progress}%`, height: '100%', background: 'var(--primary)', borderRadius: '6px', transition: 'width .6s ease' }} />
                </div>
                <div className="order-steps">
                  {ORDER_STEPS.map((step, i) => {
                    const isDone = i < currentStep;
                    const isCurrent = i === currentStep;
                    return (
                      <div key={step.status} className={`order-step ${isDone ? 'done' : ''} ${isCurrent ? 'current' : ''}`}>
                        <span className="order-step__icon">{isDone ? '✓' : isCurrent ? step.icon : '○'}</span>
                        <span className="order-step__label">{step.label}</span>
                      </div>
                    );
                  })}
                </div>

                {['En livraison', 'Arrivé'].includes(order.status) && (
                  <div style={{ marginTop: '14px' }}>
                    {order.courierName && (
                      <p style={{ margin: '0 0 10px', padding: '10px 14px', background: 'var(--soft)', borderRadius: '10px', fontSize: '14px' }}>
                        🚴 <strong>{order.courierName}</strong> est en route.
                      </p>
                    )}
                    {order.mode === 'delivery' && (
                      <Suspense fallback={<p className="muted">Chargement de la carte…</p>}>
                        <LiveDeliveryMap order={order} position={position} />
                      </Suspense>
                    )}
                  </div>
                )}
                {['Livrée', 'Déposée'].includes(order.status) && (
                  <p style={{ marginTop: '14px', padding: '10px 14px', background: 'var(--soft)', borderRadius: '10px' }}>{order.status === 'Déposée' ? '📷 Commande déposée. La photo privée est visible depuis le compte client.' : '🎉 Commande livrée. Bon appétit !'}</p>
                )}
              </>
            )}

            <p className="muted" style={{ fontSize: '12px', marginTop: '16px' }}>
              Cette page se met à jour automatiquement. Utilisez le bouton « Partager le suivi » de votre espace client pour créer un lien sans code de remise.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
