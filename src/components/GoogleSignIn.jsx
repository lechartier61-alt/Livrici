import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';

let googleScriptPromise;

function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (googleScriptPromise) return googleScriptPromise;
  googleScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-livrici-google]');
    if (existing) {
      existing.addEventListener('load', resolve, { once: true });
      existing.addEventListener('error', () => reject(new Error('Google indisponible.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.livriciGoogle = 'true';
    script.onload = resolve;
    script.onerror = () => reject(new Error('Impossible de charger la connexion Google.'));
    document.head.appendChild(script);
  });
  return googleScriptPromise;
}

export default function GoogleSignIn({ onCredential, context = 'signin', showDivider = false }) {
  const buttonRef = useRef(null);
  const busyRef = useRef(false);
  const onCredentialRef = useRef(onCredential);
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  onCredentialRef.current = onCredential;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const config = await api.googleConfig();
        if (!active || !config.enabled || !config.clientId) return;
        setEnabled(true);
        await loadGoogleScript();
        if (!active || !buttonRef.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: config.clientId,
          context,
          ux_mode: 'popup',
          callback: async (response) => {
            if (!response?.credential || busyRef.current) return;
            busyRef.current = true;
            setBusy(true);
            setError('');
            try {
              await onCredentialRef.current(response.credential);
            } catch (err) {
              setError(err.message || 'Connexion Google impossible.');
              busyRef.current = false;
              setBusy(false);
            }
          },
        });
        buttonRef.current.replaceChildren();
        window.google.accounts.id.renderButton(buttonRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text: 'continue_with',
          logo_alignment: 'left',
          locale: 'fr',
          width: Math.min(360, Math.max(240, buttonRef.current.clientWidth || 320)),
        });
        setReady(true);
      } catch (err) {
        if (active) setError(err.message || 'Connexion Google indisponible.');
      }
    })();
    return () => { active = false; };
  }, [context]);

  if (!enabled && !error) return null;
  return (
    <>
      <div className={`google-signin${busy ? ' google-signin--busy' : ''}`} aria-busy={busy}>
        <div ref={buttonRef} className="google-signin__button" />
        {enabled && !ready && !error && <small>Préparation de la connexion Google…</small>}
        {busy && <small>Connexion sécurisée en cours…</small>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
      {showDivider && ready && !error && <div className="auth-divider"><span>ou avec votre e-mail</span></div>}
    </>
  );
}
