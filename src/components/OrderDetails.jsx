import { useEffect, useState } from 'react';
import { euro } from '../services/format.js';
import { toast } from './Toast.jsx';
import { api } from '../services/api.js';

const SENDER_LABEL = { client: 'Client', restaurant: 'Restaurant', driver: 'Livreur', admin: 'Support' };

/** Fil de messages de la commande + réponse (le rôle est fourni par la page appelante). */
function OrderChatThread({ order, actions, chatAs }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const messages = order.messages || [];

  async function send() {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    try { await actions.addOrderMessage(order.id, t); setText(''); }
    catch (err) { toast.error(err.message || 'Message non envoyé.'); }
    finally { setSending(false); }
  }

  return (
    <div style={{ marginTop: '10px', borderTop: '1px dashed var(--line)', paddingTop: '10px' }}>
      <p style={{ fontSize: '12.5px', fontWeight: 700, margin: '0 0 6px' }}>💬 Discussion commande · client, restaurant, livreur et support</p>
      {messages.length > 0 ? (
        <div style={{ display: 'grid', gap: '5px', marginBottom: '8px', maxHeight: '170px', overflowY: 'auto' }}>
          {messages.map((m, i) => {
            const mine = m.sender === chatAs;
            return (
              <div key={i} style={{ justifySelf: mine ? 'end' : 'start', maxWidth: '85%', background: mine ? 'var(--primary)' : 'var(--soft)', color: mine ? '#fff' : 'var(--ink, inherit)', borderRadius: '10px', padding: '5px 10px', fontSize: '12.5px' }}>
                {!mine && <strong style={{ display: 'block', fontSize: '10.5px', opacity: 0.7 }}>{SENDER_LABEL[m.sender] || m.sender}</strong>}
                {m.text}
              </div>
            );
          })}
        </div>
      ) : (
        <p style={{ margin: '0 0 8px', fontSize: '12px', color: 'var(--muted)' }}>Aucun message pour l'instant.</p>
      )}
      <div style={{ display: 'flex', gap: '6px' }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Écrire aux participants…" style={{ flex: 1, minHeight: '34px', fontSize: '13px' }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } }} />
        <button type="button" className="primary" onClick={send} disabled={sending} style={{ minHeight: '34px', fontSize: '13px', padding: '0 12px', whiteSpace: 'nowrap' }}>{sending ? '…' : 'Envoyer'}</button>
      </div>
    </div>
  );
}

const boxStyle = {
  marginTop: '8px',
  padding: '12px 14px',
  background: 'var(--bg)',
  border: '1px solid var(--line)',
  borderRadius: '12px',
  fontSize: '13px',
};

function optionsLabel(item) {
  const groups = item.selectedOptions || [];
  const names = groups.flatMap((g) => (g.choices || []).map((c) => c.name)).filter(Boolean);
  return names.length ? ` (${names.join(', ')})` : '';
}

/**
 * Détail de commande dépliable, partagé admin / resto / livreur.
 * Affiche : articles + options, totaux, mode, adresse, téléphone (cliquable), note.
 */
export default function OrderDetails({ order, defaultOpen = false, actions, chatAs }) {
  const [open, setOpen] = useState(defaultOpen);
  const [timeline, setTimeline] = useState(null);
  const items = order.items || [];
  const totalQty = items.reduce((s, i) => s + (Number(i.qty) || 1), 0);
  const phone = order.phone?.trim();
  const canSeeSettlement = chatAs === 'admin' || chatAs === 'restaurant';
  const commissionRate = Number(order.commissionRate || 0);
  const restaurantNet = Math.max(0, Number(order.subtotal || 0) - Number(order.commission || 0));
  const platformNet = Number(order.total || 0) - restaurantNet - Number(order.courierFee || 0);
  useEffect(() => { setTimeline(null); }, [order.updatedAt]);
  useEffect(() => {
    if (!open || !chatAs || timeline) return;
    api.orderTimeline(order.id).then(setTimeline).catch(() => setTimeline([]));
  }, [open, chatAs, order.id, timeline]);

  return (
    <div style={{ gridColumn: '1 / -1' }}>
      <button
        type="button"
        className="ghost"
        onClick={() => setOpen((o) => !o)}
        style={{ fontSize: '12px', minHeight: '28px', padding: '0 8px', marginTop: '6px' }}
        aria-expanded={open}
      >
        {open ? '▾ Masquer le détail' : `▸ Voir le détail · ${totalQty} article${totalQty > 1 ? 's' : ''}${(order.messages || []).length ? ` · 💬 ${order.messages.length}` : ''}`}
      </button>

      {open && (
        <div style={boxStyle}>
          {/* Articles */}
          <div style={{ display: 'grid', gap: '4px', marginBottom: '10px' }}>
            {items.length ? items.map((it, idx) => (
              <div key={it.lineId || `${it.id}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                <span><strong>{it.qty}×</strong> {it.name}<span style={{ color: 'var(--muted)' }}>{optionsLabel(it)}</span></span>
                <span style={{ whiteSpace: 'nowrap' }}>{euro((Number(it.price) || 0) * (Number(it.qty) || 1))}</span>
              </div>
            )) : <span style={{ color: 'var(--muted)' }}>Aucun article.</span>}
          </div>

          {/* Totaux */}
          <div style={{ display: 'grid', gap: '2px', paddingTop: '8px', borderTop: '1px solid var(--line)', color: 'var(--muted)' }}>
            <Row label="Sous-total" value={euro(order.subtotal)} />
            {Number(order.delivery) > 0 && <Row label="Livraison" value={euro(order.delivery)} />}
            {Number(order.serviceFee) > 0 && <Row label="Frais de service" value={euro(order.serviceFee)} />}
            {Number(order.tip) > 0 && <Row label="Pourboire livreur" value={euro(order.tip)} />}
            {Number(order.promoDiscount) > 0 && <Row label={`Promo${order.promoCode ? ` (${order.promoCode})` : ''}`} value={`−${euro(order.promoDiscount)}`} />}
            <Row label="Total" value={euro(order.total)} strong />
          </div>

          {canSeeSettlement && (
            <div className="order-settlement">
              <div className="order-settlement__title">
                <strong>Répartition financière figée à la création</strong>
                <span className="mini-status mini-status--open">{commissionRate.toLocaleString('fr-FR')} %</span>
              </div>
              <Row label="Commission Livrici sur les articles" value={euro(order.commission)} />
              <Row label="Net restaurant" value={euro(restaurantNet)} strong />
              {chatAs === 'admin' && <Row label="Part livreur actuelle (pourboire inclus)" value={euro(order.courierFee)} />}
              {chatAs === 'admin' && <Row label="Revenu plateforme estimé" value={euro(platformNet)} />}
              <small>Changer le taux du restaurant ne modifie jamais rétroactivement cette commande.</small>
            </div>
          )}

          {/* Livraison / contact */}
          <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid var(--line)', display: 'grid', gap: '4px' }}>
            <div><span style={{ color: 'var(--muted)' }}>Mode : </span>{order.mode === 'delivery' ? 'Livraison' : 'Retrait sur place'}</div>
            {order.mode === 'delivery' && order.address && (
              <div><span style={{ color: 'var(--muted)' }}>Adresse : </span>{order.address}</div>
            )}
            {phone && (
              <div>
                <span style={{ color: 'var(--muted)' }}>Téléphone : </span>
                <a href={`tel:${phone.replace(/\s+/g, '')}`} style={{ fontWeight: 600 }}>{phone}</a>
              </div>
            )}
            {(chatAs === 'admin' || chatAs === 'restaurant') && order.restaurantNote && (
              <div className="order-recipient-note order-recipient-note--restaurant">
                <span>Note pour le restaurant</span>
                <p>{order.restaurantNote}</p>
              </div>
            )}
            {(chatAs === 'admin' || chatAs === 'driver') && order.courierNote && (
              <div className="order-recipient-note order-recipient-note--driver">
                <span>Instructions pour le livreur</span>
                <p>{order.courierNote}</p>
              </div>
            )}
          </div>
          {actions && chatAs && <OrderChatThread order={order} actions={actions} chatAs={chatAs} />}
          {order.deliveryProofAvailable && (
            <div style={{ marginTop: '12px', borderTop: '1px dashed var(--line)', paddingTop: '10px' }}>
              <strong style={{ display: 'block', fontSize: '13px', marginBottom: '6px' }}>📷 Preuve de dépôt privée</strong>
              <img src={api.deliveryProofUrl(order.id)} crossOrigin="use-credentials" alt={`Commande ${order.code} déposée`} style={{ display: 'block', width: '100%', maxWidth: '420px', maxHeight: '320px', objectFit: 'cover', borderRadius: '10px', border: '1px solid var(--line)' }} />
              <small className="muted">Visible uniquement par les participants autorisés et l’administration.</small>
            </div>
          )}
          {chatAs && (
            <div style={{ marginTop: '12px', borderTop: '1px dashed var(--line)', paddingTop: '10px' }}>
              <strong style={{ display: 'block', fontSize: '13px', marginBottom: '6px' }}>🕒 Historique complet</strong>
              {timeline === null ? <small className="muted">Chargement…</small> : timeline.length ? (
                <div className="order-timeline-list">
                  {timeline.map((event) => (
                    <div key={event.id} className="order-timeline-event">
                      <span>{new Date(event.createdAt).toLocaleString('fr-FR')}</span>
                      <strong>{event.fromStatus && event.toStatus ? `${event.fromStatus} → ${event.toStatus}` : event.type === 'message' ? 'Message envoyé' : event.toStatus || event.type}</strong>
                      <small>{event.actorName}{event.message ? ` · ${event.message}` : ''}</small>
                    </div>
                  ))}
                </div>
              ) : <small className="muted">Aucun événement historique.</small>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ label, value, strong }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', color: strong ? 'var(--text)' : 'inherit', fontWeight: strong ? 700 : 400 }}>
      <span>{label}</span><span>{value}</span>
    </div>
  );
}
