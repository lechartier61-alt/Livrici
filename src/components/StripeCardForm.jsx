import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';

// Charge https://js.stripe.com/v3 une seule fois
let stripeJsPromise = null;
function loadStripeJs() {
  if (window.Stripe) return Promise.resolve(window.Stripe);
  if (stripeJsPromise) return stripeJsPromise;
  stripeJsPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://js.stripe.com/v3';
    s.async = true;
    s.onload = () => resolve(window.Stripe);
    s.onerror = () => reject(new Error('Impossible de charger Stripe.'));
    document.head.appendChild(s);
  });
  return stripeJsPromise;
}

/**
 * Paiement par carte (Stripe Payment Element).
 * props :
 *  - publishableKey, restaurantId, items, mode, promoCode
 *  - amountLabel : texte du bouton (ex "12,90 €")
 *  - onPaid()    : appelé après paiement réussi → le parent crée la commande
 *  - disabled    : désactive le bouton
 */
export default function StripeCardForm({ publishableKey, restaurantId, items, mode, promoCode, tip = 0, address = '', scheduledFor = null, expectedAmount, amountLabel, onPaid, disabled }) {
  const elementRef = useRef(null);
  const stripeRef = useRef(null);
  const elementsRef = useRef(null);
  const checkoutTokenRef = useRef('');
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setStatus('loading'); setError('');
        const intent = await api.paymentIntent({ restaurantId, items, mode, promoCode, tip, address, scheduledFor });
        if (cancelled) return;
        if (!intent.clientSecret) {
          // Stripe non réellement configuré côté serveur
          setStatus('error');
          setError(intent.message || 'Paiement en ligne indisponible. Choisissez « à la livraison ».');
          return;
        }
        if (Number.isFinite(Number(expectedAmount)) && Math.abs(Number(intent.amount) - Number(expectedAmount)) > 0.009) {
          setStatus('error');
          setError('Le prix du panier a changé. Actualisez la page avant de payer.');
          return;
        }
        checkoutTokenRef.current = intent.checkoutToken || '';
        const Stripe = await loadStripeJs();
        if (cancelled) return;
        const stripe = Stripe(publishableKey);
        const elements = stripe.elements({ clientSecret: intent.clientSecret, appearance: { theme: 'stripe' } });
        const paymentElement = elements.create('payment');
        paymentElement.mount(elementRef.current);
        stripeRef.current = stripe;
        elementsRef.current = elements;
        setStatus('ready');
      } catch (err) {
        if (!cancelled) { setStatus('error'); setError(err.message || 'Erreur de paiement.'); }
      }
    })();
    return () => { cancelled = true; };
    // Recharge si le panier / la promo changent
  }, [restaurantId, mode, promoCode, tip, address, scheduledFor, expectedAmount, JSON.stringify(items)]);

  async function pay() {
    if (paying || !stripeRef.current || !elementsRef.current) return;
    setPaying(true); setError('');
    try {
      const { error: stripeError, paymentIntent } = await stripeRef.current.confirmPayment({
        elements: elementsRef.current,
        redirect: 'if_required',
      });
      if (stripeError) {
        setError(stripeError.message || 'Le paiement a échoué.');
        setPaying(false);
        return;
      }
      onPaid(paymentIntent?.id, checkoutTokenRef.current); // succès → création liée à ce paiement précis
    } catch (err) {
      setError(err.message || 'Le paiement a échoué.');
      setPaying(false);
    }
  }

  return (
    <div style={{ marginTop: '12px' }}>
      <div ref={elementRef} />
      {status === 'loading' && <p className="muted" style={{ fontSize: '13px' }}>Chargement du paiement sécurisé…</p>}
      {error && <p style={{ color: 'var(--danger)', fontSize: '13px', marginTop: '6px' }}>{error}</p>}
      <button
        type="button"
        className={`primary wide checkout-submit${paying ? ' loading' : ''}`}
        disabled={disabled || paying || status !== 'ready'}
        onClick={pay}
        style={{ marginTop: '12px' }}
      >
        {paying ? 'Paiement en cours…' : `Commander et payer · ${amountLabel}`}
      </button>
    </div>
  );
}
