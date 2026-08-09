import { useEffect, useState } from 'react';
import logoLivrici from '../assets/logo-livrici.png';

function EyeIcon({ hidden }) {
  return hidden ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 3l18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M9.9 4.2A10.8 10.8 0 0 1 12 4c5.3 0 9 4.7 9 4.7a16.1 16.1 0 0 1-3.1 3.4M6.2 6.2A16.7 16.7 0 0 0 3 8.7s3.7 4.7 9 4.7c.8 0 1.5-.1 2.2-.3" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 12s3.7-5 9-5 9 5 9 5-3.7 5-9 5-9-5-9-5Z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

export default function MaintenanceScreen({ settings, onAdminLogin }) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [twoFactor, setTwoFactor] = useState(null);
  const [securityCode, setSecurityCode] = useState('');

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') setPanelOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const result = await onAdminLogin(
        email.trim(), password,
        twoFactor ? { challengeId: twoFactor.challengeId, code: securityCode.trim() } : null,
      );
      if (result?.twoFactorRequired) {
        setTwoFactor(result);
        setSecurityCode('');
        setLoading(false);
      }
    } catch (err) {
      if (err.status === 401) setError(twoFactor ? 'Code incorrect ou expiré.' : 'Email ou mot de passe incorrect.');
      else if (err.status === 403) setError('Ce compte n’est pas administrateur.');
      else if (err.status === 429) setError('Trop de tentatives. Patientez quelques minutes.');
      else setError(err.message || 'Connexion administrateur impossible.');
      setLoading(false);
    }
  }

  return (
    <main className="maintenance-screen">
      <section className="maintenance-card" aria-labelledby="maintenance-title">
        <img className="maintenance-logo" src={logoLivrici} alt="Livrici" />

        <div className="maintenance-loader" aria-hidden="true">
          <span className="maintenance-loader__halo" />
          <span className="maintenance-loader__orbit" />
          <span className="maintenance-loader__center-mark">
            <img src={logoLivrici} alt="" />
          </span>
          <span className="maintenance-loader__pulse-ring maintenance-loader__pulse-ring--one" />
          <span className="maintenance-loader__pulse-ring maintenance-loader__pulse-ring--two" />
        </div>

        <p className="maintenance-eyebrow">Mise à jour en cours</p>
        <h1 id="maintenance-title">{settings.maintenanceTitle || 'Livrici est momentanément indisponible'}</h1>
        <p className="maintenance-message">
          {settings.maintenanceMessage || 'Suite à un problème technique, notre service est temporairement indisponible. Notre équipe travaille activement pour rétablir la situation au plus vite.'}
        </p>
        <p className="maintenance-thanks">Merci pour votre patience et votre compréhension.</p>
        <div className="maintenance-status"><span /> Intervention technique en cours</div>
      </section>

      <button
        type="button"
        className="maintenance-admin-bubble"
        onClick={() => { setPanelOpen((value) => !value); setError(''); }}
        aria-label="Connexion administrateur"
        aria-expanded={panelOpen}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="10" width="14" height="10" rx="3" />
          <path d="M8.5 10V7.8a3.5 3.5 0 0 1 7 0V10" />
          <circle cx="12" cy="15" r="1" />
        </svg>
      </button>

      {panelOpen && (
        <aside className="maintenance-admin-panel" aria-label="Connexion administrateur">
          <button type="button" className="maintenance-admin-panel__close" onClick={() => setPanelOpen(false)} aria-label="Fermer">×</button>
          <form className={`maintenance-admin-form${error ? ' has-error' : ''}`} onSubmit={submit} noValidate>
            {twoFactor ? (
              <div className="maintenance-login-field maintenance-login-field--code">
                <input value={securityCode} onChange={(event) => setSecurityCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="Code à 6 chiffres" aria-label="Code de sécurité" autoFocus required />
                <button type="button" className="maintenance-login-reset" onClick={() => { setTwoFactor(null); setSecurityCode(''); setError(''); }} aria-label="Revenir à la connexion">↶</button>
              </div>
            ) : (
              <>
            <div className="maintenance-login-field">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 6h16v12H4z" />
                <path d="m4 7 8 6 8-6" />
              </svg>
              <input
                id="maintenance-admin-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                inputMode="email"
                autoFocus
                placeholder="E-mail"
                aria-label="E-mail"
                required
              />
            </div>
            <div className="maintenance-login-field maintenance-login-field--password">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="5" y="10" width="14" height="10" rx="3" />
                <path d="M8.5 10V7.8a3.5 3.5 0 0 1 7 0V10" />
              </svg>
              <input
                id="maintenance-admin-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="Mot de passe"
                aria-label="Mot de passe"
                required
              />
              <button
                type="button"
                className="maintenance-password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              >
                <EyeIcon hidden={showPassword} />
              </button>
            </div>
              </>
            )}
            {error && (
              <span className="maintenance-login-error" role="alert" aria-label={error}>!</span>
            )}
            <button
              type="submit"
              className={`maintenance-login-submit${loading ? ' is-loading' : ''}`}
              disabled={loading || (twoFactor ? securityCode.length !== 6 : (!email.trim() || !password))}
              aria-label="Se connecter"
            >
              {loading ? <span className="maintenance-login-spinner" /> : <span aria-hidden="true">→</span>}
            </button>
          </form>
        </aside>
      )}
    </main>
  );
}
