import Header from '../components/Header.jsx';
import { navigate } from '../services/router.js';
import { euro, dateShort, uid } from '../services/format.js';
import { useEffect, useState } from 'react';
import { toast } from '../components/Toast.jsx';
import { api } from '../services/api.js';

export default function ConfirmationPage({ session, onLogout, state, actions }) {
  const code = new URLSearchParams(window.location.hash.split('?')[1] || '').get('code');
  const trackingToken = new URLSearchParams(window.location.hash.split('?')[1] || '').get('token') || '';
  const stateOrder = state?.orders.find((o) => o.code === code);
  const [fetchedOrder, setFetchedOrder] = useState(null);
  const order = stateOrder || fetchedOrder;
  const [rating, setRating] = useState(0);
  const [courierRating, setCourierRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const alreadyReviewed = state?.reviews?.some((r) => r.orderId === order?.id);

  useEffect(() => {
    let cancelled = false;
    if (!code || stateOrder) return undefined;
    setFetchedOrder(null);
    api.getOrderByCode(code, trackingToken)
      .then((data) => { if (!cancelled) setFetchedOrder(data); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [code, trackingToken, stateOrder?.id]);

  async function submitReview() {
    if (!rating || reviewBusy || session?.role !== 'client') return;
    setReviewBusy(true);
    try {
      await actions.addReview({
        id: uid('review'),
        orderId: order.id,
        restaurantId: order.restaurantId,
        restaurantName: order.restaurantName,
        customerId: session.id,
        customerName: order.customerName,
        rating,
        courierRating: courierRating || null,
        text: reviewText.trim(),
        createdAt: new Date().toISOString(),
      });
      setReviewed(true);
      toast.success('Merci pour votre avis !');
    } catch (err) {
      toast.error(err.message || 'Impossible d’envoyer l’avis.');
    } finally {
      setReviewBusy(false);
    }
  }

  return (
    <div>
      <Header session={session} onLogout={onLogout} />
      <main className="static-page narrow">
        <div className="success-icon">✓</div>
        <h1>Commande envoyée !</h1>
        <p className="lead">Votre commande <strong>{code || ''}</strong> a bien été créée.</p>
        <p className="confirmation-email-note" role="status">
          {order?.confirmationEmailSentAt
            ? '✓ La confirmation et le lien de suivi ont été envoyés par e-mail.'
            : 'La confirmation et le lien de suivi seront envoyés par e-mail. Conservez aussi cette page jusqu’à réception.'}
        </p>

        {order && (
          <div className="confirmation-summary">
            <div className="confirmation-row">
              <span>Restaurant</span><strong>{order.restaurantName}</strong>
            </div>
            <div className="confirmation-row">
              <span>Mode</span><strong>{order.mode === 'delivery' ? '🚴 Livraison' : '🏠 Retrait'}</strong>
            </div>
            {order.mode === 'delivery' && (
              <div className="confirmation-row">
                <span>Adresse</span><strong>{order.address}</strong>
              </div>
            )}
            <div className="confirmation-row">
              <span>Date</span><strong>{dateShort(order.createdAt)}</strong>
            </div>
            <div className="confirmation-row">
              <span>Statut</span>
              <span className="mini-status mini-status--soon">{order.status}</span>
            </div>
            <hr className="confirmation-divider" />
            {order.items.map((item, index) => (
              <div className="confirmation-row" key={item.lineId || `${item.id}-${index}`}>
                <span>{item.qty}× {item.name}</span>
                <strong>{euro(item.price * item.qty)}</strong>
              </div>
            ))}
            <hr className="confirmation-divider" />
            <div className="confirmation-row">
              <span>Sous-total</span><strong>{euro(order.subtotal)}</strong>
            </div>
            {order.delivery > 0 && (
              <div className="confirmation-row">
                <span>Livraison</span><strong>{euro(order.delivery)}</strong>
              </div>
            )}
            {Number(order.tip) > 0 && <div className="confirmation-row"><span>Pourboire</span><strong>{euro(order.tip)}</strong></div>}
            {Number(order.promoDiscount) > 0 && <div className="confirmation-row"><span>Réduction{order.promoCode ? ` (${order.promoCode})` : ''}</span><strong>−{euro(order.promoDiscount)}</strong></div>}
            {Number(order.serviceFee) > 0 && <div className="confirmation-row"><span>Frais de service</span><strong>{euro(order.serviceFee)}</strong></div>}
            <div className="confirmation-row confirmation-row--total">
              <span>Total</span><strong>{euro(order.total)}</strong>
            </div>
            {order.restaurantNote && (
              <div className="confirmation-row confirmation-note-row" style={{ marginTop: '12px' }}>
                <span>Note pour le restaurant</span><em>{order.restaurantNote}</em>
              </div>
            )}
            {order.courierNote && (
              <div className="confirmation-row confirmation-note-row">
                <span>Instructions pour le livreur</span><em>{order.courierNote}</em>
              </div>
            )}
          </div>
        )}

        {/* Section avis — visible si commande livrée et pas encore noté */}
        {session?.role === 'client' && ['Livrée', 'Déposée'].includes(order?.status) && !alreadyReviewed && !reviewed && (
          <div className="review-box">
            <h2>Votre avis sur {order.restaurantName}</h2>
            <p>Votre commande est livrée — prenez 10 secondes pour noter votre expérience.</p>
            <div className="star-rating">
              {[1,2,3,4,5].map((star) => (
                <button
                  key={star}
                  type="button"
                  className={`star-btn ${star <= rating ? 'active' : ''}`}
                  onClick={() => setRating(star)}
                  aria-label={`${star} étoile${star > 1 ? 's' : ''}`}
                >★</button>
              ))}
            </div>
            {order.courierId && (
              <>
                <p style={{ margin: '10px 0 4px', fontWeight: 600, fontSize: '14px' }}>Note du livreur (optionnel)</p>
                <div className="star-rating">
                  {[1,2,3,4,5].map((star) => (
                    <button type="button" key={`c${star}`} className={`star-btn ${star <= courierRating ? 'active' : ''}`} onClick={() => setCourierRating(star)} aria-label={`${star} étoile${star>1?'s':''} livreur`}>★</button>
                  ))}
                </div>
              </>
            )}
            {rating > 0 && (
              <textarea
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Commentaire optionnel…"
                rows={2}
                style={{ marginTop: '10px' }}
              />
            )}
            {rating > 0 && (
              <button className="primary" style={{ marginTop: '10px' }} onClick={submitReview} disabled={reviewBusy}>
                {reviewBusy ? 'Envoi…' : 'Envoyer mon avis'}
              </button>
            )}
          </div>
        )}
        {(reviewed || alreadyReviewed) && ['Livrée', 'Déposée'].includes(order?.status) && (
          <div className="review-box review-box--done">
            <span>⭐ Merci pour votre avis !</span>
          </div>
        )}

        <div className="button-row" style={{ marginTop: '2rem' }}>
          <button className="primary" onClick={() => navigate('/')}>Retour accueil</button>
          {session?.role === 'client' && (
            <button className="ghost" onClick={() => navigate('/client/commandes')}>Mes commandes</button>
          )}
        </div>
      </main>
    </div>
  );
}
