import { useState } from 'react';
import Header from '../components/Header.jsx';
import GoogleSignIn from '../components/GoogleSignIn.jsx';
import AuthVisualPanel from '../components/AuthVisualPanel.jsx';
import { navigate } from '../services/router.js';
import { toast } from '../components/Toast.jsx';

function passwordStrength(pass) {
  if (!pass) return null;
  let score = 0;
  if (pass.length >= 8) score += 1;
  if (pass.length >= 12) score += 1;
  if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score += 1;
  if (/\d/.test(pass) || /[^A-Za-z0-9]/.test(pass)) score += 1;
  if (score <= 1) return { label: 'Faible', level: 1 };
  if (score === 2) return { label: 'Correct', level: 2 };
  if (score === 3) return { label: 'Bon', level: 3 };
  return { label: 'Solide', level: 4 };
}

export default function RegisterClientPage({ register, onGoogleLogin, session, onLogout }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [showPass, setShowPass] = useState(false);
  const [cgu, setCgu] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const strength = passwordStrength(form.password);
  const mismatch = form.confirm.length > 0 && form.confirm !== form.password;

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    if (form.password.length < 8) { setError('Le mot de passe doit contenir au moins 8 caractères.'); return; }
    if (form.password !== form.confirm) { setError('Les deux mots de passe ne correspondent pas.'); return; }
    if (!cgu) { setError('Veuillez accepter les conditions générales pour continuer.'); return; }
    setLoading(true);
    setError('');
    try {
      await register({ name: form.name.trim(), email: form.email.trim(), password: form.password, role: 'client', acceptTerms: true, acceptPrivacy: true });
      toast.success('Bienvenue sur Livrici ! Votre compte est prêt.');
      let nextPath = '/';
      try {
        const savedPath = sessionStorage.getItem('livrici-after-auth');
        if (savedPath?.startsWith('/')) nextPath = savedPath;
        sessionStorage.removeItem('livrici-after-auth');
      } catch {}
      navigate(nextPath);
    } catch (err) {
      if (err.status === 409) setError('Un compte existe déjà avec cet email.');
      else if (err.status === 429) setError('Trop de tentatives. Patientez quelques minutes.');
      else setError(err.message || 'Erreur lors de la création du compte.');
      setLoading(false);
    }
  }

  return (
    <main className="auth-page auth-page--premium">
      <Header simple session={session} onLogout={onLogout} />

      <section className="auth-premium-shell auth-premium-shell--register">
        <section className="auth-premium-form" aria-labelledby="register-title">
          <nav className="auth-mode-switch" aria-label="Choisir entre connexion et inscription">
            <button type="button" onClick={() => navigate('/login')}>Connexion</button>
            <button type="button" className="is-active" aria-current="page">Inscription</button>
          </nav>

          <header className="auth-premium-header auth-premium-header--register">
            <p className="eyebrow">Compte client</p>
            <h1 id="register-title">Créer votre compte</h1>
            <p>Quelques informations suffisent pour commencer.</p>
          </header>

          {onGoogleLogin && <GoogleSignIn onCredential={onGoogleLogin} context="signup" showDivider />}

          <form className="auth-premium-fields auth-premium-fields--register" onSubmit={submit} noValidate>
            <div className="auth-register-grid">
              <div className="field auth-register-grid__full">
                <label htmlFor="reg-name">Nom complet</label>
                <div className="auth-input-wrap">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c.7-4.2 3.4-6 8-6s7.3 1.8 8 6"/></svg>
                  <input id="reg-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                    autoComplete="name" placeholder="Prénom Nom" autoFocus required />
                </div>
              </div>

              <div className="field auth-register-grid__full">
                <label htmlFor="reg-email">Adresse e-mail</label>
                <div className="auth-input-wrap">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/></svg>
                  <input id="reg-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                    autoComplete="email" inputMode="email" placeholder="vous@exemple.fr" required />
                </div>
              </div>

              <div className="field">
                <label htmlFor="reg-pass">Mot de passe</label>
                <div className="auth-input-wrap auth-input-wrap--password">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>
                  <input id="reg-pass" type={showPass ? 'text' : 'password'} value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    autoComplete="new-password" placeholder="8 caractères minimum" minLength={8} required />
                  <button type="button" className="auth-password-toggle" onClick={() => setShowPass(!showPass)}
                    aria-label={showPass ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
                    {showPass ? 'Masquer' : 'Afficher'}
                  </button>
                </div>
                {strength && (
                  <div className={`auth-strength auth-strength--${strength.level}`}>
                    <span><i /><i /><i /><i /></span>
                    <small>{strength.label}</small>
                  </div>
                )}
              </div>

              <div className="field">
                <label htmlFor="reg-confirm">Confirmation</label>
                <div className={`auth-input-wrap${mismatch ? ' has-error' : ''}`}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>
                  <input id="reg-confirm" type={showPass ? 'text' : 'password'} value={form.confirm}
                    onChange={(e) => setForm({ ...form, confirm: e.target.value })}
                    autoComplete="new-password" placeholder="Confirmez" required />
                </div>
                {mismatch && <small className="auth-field-error">Les mots de passe diffèrent.</small>}
              </div>
            </div>

            <label className="auth-consent">
              <input type="checkbox" checked={cgu} onChange={(e) => setCgu(e.target.checked)} />
              <span>
                J’accepte les <button type="button" className="link" onClick={() => window.open('#/cgu', '_blank')}>conditions générales</button>
                {' '}et la <button type="button" className="link" onClick={() => window.open('/privacy', '_blank')}>confidentialité</button>.
              </span>
            </label>

            {error && <p className="form-error" role="alert">{error}</p>}

            <button className={`primary wide auth-premium-submit${loading ? ' loading' : ''}`} disabled={loading}>
              {loading ? 'Création…' : 'Créer mon compte'}
            </button>
          </form>

          <div className="auth-quick-register">
            <span>Déjà inscrit ?</span>
            <button type="button" onClick={() => navigate('/login')}>Se connecter</button>
          </div>
        </section>

        <AuthVisualPanel variant="register" />
      </section>
    </main>
  );
}
