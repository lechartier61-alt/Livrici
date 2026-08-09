import { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { toast } from './Toast.jsx';

/**
 * Activation des virements automatiques (Stripe Connect Express).
 * États : loading → unavailable (pas de Stripe serveur) / todo / pending / active
 */
export default function PayoutSetup() {
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.connectStatus()
      .then((s) => setState(s.enabled ? 'active' : s.reason === 'stripe_absent' ? 'unavailable' : s.detailsSubmitted ? 'pending' : 'todo'))
      .catch(() => setState('unavailable'));
  }, []);

  async function start() {
    setBusy(true);
    try {
      const { url } = await api.connectOnboard();
      window.location.href = url; // formulaire sécurisé Stripe (identité + IBAN)
    } catch (err) {
      toast.error(err.message || 'Activation impossible pour le moment.');
      setBusy(false);
    }
  }

  if (state === 'loading' || state === 'unavailable') return null;
  if (state === 'active') {
    return <span className="mini-status mini-status--open" title="Vos parts sont virées automatiquement à chaque commande carte livrée">💶 Virements automatiques actifs</span>;
  }
  return (
    <button className="ghost" style={{ minHeight: '36px', fontSize: '13px' }} disabled={busy} onClick={start}
      title="Recevez automatiquement votre part de chaque commande payée par carte (identité + IBAN via Stripe, 3 minutes)">
      {busy ? 'Redirection…' : state === 'pending' ? '💶 Virements : finaliser la vérification' : '💶 Activer mes virements automatiques'}
    </button>
  );
}
