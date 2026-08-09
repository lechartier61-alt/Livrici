import { useState } from 'react';
import Header from '../components/Header.jsx';
import { Card, Field } from '../components/Form.jsx';
import { navigate } from '../services/router.js';
import { api } from '../services/api.js';
import { toast } from '../components/Toast.jsx';

/**
 * Page double usage :
 *  - /#/reset           → demande de réinitialisation (saisie email)
 *  - /#/reset?token=... → définition du nouveau mot de passe
 */
export default function ResetPasswordPage({ session, onLogout }) {
  const token = new URLSearchParams(window.location.hash.split('?')[1] || '').get('token');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function requestReset(e) {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      await api.forgotPassword(email);
      setSent(true);
    } catch (err) { setError(err.message); }
    setLoading(false);
  }

  async function applyReset(e) {
    e.preventDefault();
    if (password.length < 8) { setError('8 caractères minimum.'); return; }
    setLoading(true); setError('');
    try {
      await api.resetPassword(token, password);
      setDone(true);
      toast.success('Mot de passe réinitialisé !');
    } catch (err) {
      setError(err.status === 400 ? 'Lien invalide ou expiré.' : err.message);
    }
    setLoading(false);
  }

  return (
    <div>
      <Header session={session} onLogout={onLogout} />
      <main className="static-page narrow">
        <p className="eyebrow">Mot de passe</p>

        {/* Mode : définir un nouveau mot de passe */}
        {token ? (
          <>
            <h1>Nouveau mot de passe</h1>
            {done ? (
              <Card title="Mot de passe modifié">
                <p>Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.</p>
                <button className="primary" onClick={() => navigate('/login')}>Se connecter</button>
              </Card>
            ) : (
              <form onSubmit={applyReset}>
                <Card title="Choisir un nouveau mot de passe">
                  <Field label="Nouveau mot de passe" hint="8 caractères minimum">
                    <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
                  </Field>
                  {error && <p className="form-error">{error}</p>}
                </Card>
                <button className={`primary wide${loading ? ' loading' : ''}`} disabled={loading}>
                  {loading ? 'Validation…' : 'Réinitialiser'}
                </button>
              </form>
            )}
          </>
        ) : (
          /* Mode : demander un lien de réinitialisation */
          <>
            <h1>Mot de passe oublié</h1>
            {sent ? (
              <Card title="Email envoyé">
                <p>Si un compte existe avec cet email, vous recevrez un lien de réinitialisation. Pensez à vérifier vos spams.</p>
                <button className="primary" onClick={() => navigate('/login')}>Retour à la connexion</button>
              </Card>
            ) : (
              <form onSubmit={requestReset}>
                <Card title="Recevoir un lien de réinitialisation">
                  <Field label="Votre email">
                    <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                  </Field>
                  {error && <p className="form-error">{error}</p>}
                </Card>
                <button className={`primary wide${loading ? ' loading' : ''}`} disabled={loading}>
                  {loading ? 'Envoi…' : 'Envoyer le lien'}
                </button>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  );
}
