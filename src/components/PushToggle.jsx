import { useEffect, useState } from 'react';
import { pushStatus, enablePush, disablePush } from '../services/push.js';
import { toast } from './Toast.jsx';

/** Bouton d'activation des notifications même application fermée. */
export default function PushToggle() {
  const [status, setStatus] = useState('loading');
  useEffect(() => { pushStatus().then(setStatus); }, []);

  if (status === 'loading' || status === 'unsupported' || status === 'unavailable') return null;

  async function toggle() {
    try {
      if (status === 'on') { await disablePush(); setStatus('off'); toast.info('Notifications désactivées sur cet appareil.'); }
      else { await enablePush(); setStatus('on'); toast.success('Notifications activées — vous serez prévenu même application fermée.'); }
    } catch (err) {
      toast.error(err.message || 'Impossible de modifier les notifications.');
      pushStatus().then(setStatus);
    }
  }

  if (status === 'blocked') {
    return <p className="muted" style={{ fontSize: '12.5px' }}>🔕 Notifications bloquées — autorisez-les dans les réglages du navigateur.</p>;
  }
  return (
    <button type="button" className={status === 'on' ? 'primary' : 'ghost'} style={{ minHeight: '36px', fontSize: '13px', padding: '0 12px' }} onClick={toggle}>
      {status === 'on' ? '🔔 Notifications activées' : '🔔 Activer les notifications'}
    </button>
  );
}
