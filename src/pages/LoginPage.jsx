import { useState } from 'react';
import Header from '../components/Header.jsx';
import GoogleSignIn from '../components/GoogleSignIn.jsx';
import AuthVisualPanel from '../components/AuthVisualPanel.jsx';
import { navigate } from '../services/router.js';

export default function LoginPage({ onLogin, onGoogleLogin, message }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [twoFactor, setTwoFactor] = useState(null);
  const [securityCode, setSecurityCode] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const result = await onLogin(
        email.trim(), password,
        twoFactor ? { challengeId: twoFactor.challengeId, code: securityCode.trim() } : null,
      );
      if (result?.twoFactorRequired) {
        setTwoFactor(result);
        setSecurityCode('');
        setLoading(false);
      }
    } catch (err) {
      if (err.status === 401) setError(twoFactor ? 'Code de sécurité incorrect ou expiré.' : 'Email ou mot de passe incorrect.');
      else if (err.status === 429) setError('Trop de tentatives. Patientez quelques minutes.');
      else setError(err.message || 'Connexion impossible. Vérifiez votre réseau.');
      setLoading(false);
    }
  }

  return (
    <main className="auth-page auth-page--premium">
      <Header simple />

      <section className="auth-premium-shell auth-premium-shell--login">
        <section className="auth-premium-form" aria-labelledby="login-title">
          <nav className="auth-mode-switch" aria-label="Choisir entre connexion et inscription">
            <button type="button" className="is-active" aria-current="page">Connexion</button>
            <button type="button" onClick={() => navigate('/register')}>Inscription</button>
          </nav>

          <header className="auth-premium-header">
            <p className="eyebrow">Espace Livrici</p>
            <h1 id="login-title">Bon retour</h1>
            <p>Accédez à vos commandes et à votre espace personnel.</p>
          </header>

          {message && <p className="login-notice">{message}</p>}

          {!twoFactor && onGoogleLogin && <GoogleSignIn onCredential={onGoogleLogin} context="signin" showDivider />}

          <form className="auth-premium-fields" onSubmit={submit} noValidate>
            {twoFactor ? (
              <div className="auth-security-notice">
                <p><strong>Vérification administrateur</strong></p>
                <p>Un code à 6 chiffres a été envoyé à {twoFactor.maskedEmail || 'votre adresse e-mail'}.</p>
                <div className="field">
                  <label htmlFor="login-security-code">Code de sécurité</label>
                  <div className="auth-input-wrap auth-input-wrap--security-code">
                    <input id="login-security-code" value={securityCode} onChange={(e) => setSecurityCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" placeholder="000000" autoFocus required />
                  </div>
                </div>
                <button type="button" className="link" onClick={() => { setTwoFactor(null); setSecurityCode(''); setError(''); }}>Revenir à la connexion</button>
              </div>
            ) : (
              <>
            <div className="field">
              <label htmlFor="login-email">Adresse e-mail</label>
              <div className="auth-input-wrap">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/></svg>
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  inputMode="email"
                  placeholder="nom@exemple.fr"
                  autoFocus
                  required
                />
              </div>
            </div>

            <div className="field">
              <div className="login-field-heading">
                <label htmlFor="login-pass">Mot de passe</label>
                <button type="button" className="link" onClick={() => navigate('/reset')}>Mot de passe oublié ?</button>
              </div>
              <div className="auth-input-wrap auth-input-wrap--password">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>
                <input
                  id="login-pass"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Votre mot de passe"
                  required
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowPass(!showPass)}
                  aria-label={showPass ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  aria-pressed={showPass}
                >
                  {showPass ? 'Masquer' : 'Afficher'}
                </button>
              </div>
            </div>
              </>
            )}

            {error && <p className="form-error" role="alert">{error}</p>}

            <button className={`primary wide auth-premium-submit${loading ? ' loading' : ''}`} type="submit" disabled={loading}>
              {loading ? 'Vérification…' : twoFactor ? 'Valider le code' : 'Se connecter'}
            </button>
          </form>

          {!twoFactor && <div className="auth-quick-register">
            <span>Pas encore de compte ?</span>
            <button type="button" onClick={() => navigate('/register')}>Créer mon compte</button>
          </div>}

          {!twoFactor && <div className="auth-pro-access" aria-label="Accès professionnels">
            <span>Accès professionnels</span>
            <div>
              <button type="button" onClick={() => navigate('/register/restaurant')}>Restaurant</button>
              <button type="button" onClick={() => navigate('/devenir-livreur')}>Livreur</button>
            </div>
          </div>}
        </section>

        <AuthVisualPanel variant="login" />
      </section>
    </main>
  );
}
