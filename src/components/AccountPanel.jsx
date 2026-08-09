import { useState } from 'react';
import { Card, Field } from './Form.jsx';
import { toast } from './Toast.jsx';

/**
 * « Mon compte » partagé (restaurateur, livreur) : nom, email,
 * changement de mot de passe avec vérification de l'actuel.
 * S'appuie sur PATCH /auth/account (déjà multi-rôles côté serveur).
 */
export default function AccountPanel({ session, actions }) {
  const [form, setForm] = useState({ name: session?.name || '', email: session?.email || '', currentPassword: '', newPassword: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    setError('');
    const payload = {};
    if (form.name.trim() && form.name !== session.name) payload.name = form.name.trim();
    if (form.email.trim() && form.email !== session.email) { payload.email = form.email.trim(); payload.currentPassword = form.currentPassword; }
    if (form.newPassword) {
      if (form.newPassword.length < 8) { setError('Nouveau mot de passe : 8 caractères minimum.'); return; }
      if (form.newPassword !== form.confirm) { setError('Les deux nouveaux mots de passe ne correspondent pas.'); return; }
      payload.currentPassword = form.currentPassword;
      payload.newPassword = form.newPassword;
    }
    if (!Object.keys(payload).length) { toast.info('Aucun changement à enregistrer.'); return; }
    setSaving(true);
    try {
      const user = await actions.updateAccount(payload);
      toast.success(user.pendingEmail ? `Un lien de confirmation a été envoyé à ${user.pendingEmail}.` : 'Compte mis à jour.');
      setForm({ name: user.name, email: user.email, currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      setError(err.status === 400 ? 'Mot de passe actuel incorrect.'
        : err.status === 409 ? 'Cet email est déjà utilisé par un autre compte.'
        : (err.message || 'Enregistrement impossible.'));
    }
    setSaving(false);
  }

  return (
    <Card title="Mon compte">
      <form onSubmit={save} style={{ display: 'grid', gap: '14px', maxWidth: '480px' }}>
        <Field label="Nom">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" required />
        </Field>
        <Field label="Email de connexion">
          <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" required />
        </Field>
        <div style={{ borderTop: '1px solid var(--line)', paddingTop: '14px', display: 'grid', gap: '14px' }}>
          <p className="muted" style={{ margin: 0, fontSize: '13px' }}>Changer de mot de passe (laissez vide pour ne rien changer) — pensez-y si vous utilisez encore le mot de passe provisoire.</p>
          <Field label="Mot de passe actuel" hint="requis pour changer l’e-mail ou le mot de passe">
            <input type="password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} autoComplete="current-password" />
          </Field>
          <Field label="Nouveau mot de passe">
            <input type="password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} autoComplete="new-password" minLength={8} placeholder="8 caractères minimum" />
          </Field>
          <Field label="Confirmez le nouveau mot de passe">
            <input type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} autoComplete="new-password" />
          </Field>
        </div>
        {session?.pendingEmail && <p className="auth-security-notice">Confirmation en attente pour {session.pendingEmail}.</p>}
        {error && <p className="form-error">{error}</p>}
        <button className={`primary${saving ? ' loading' : ''}`} disabled={saving} style={{ justifySelf: 'start' }}>
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </form>
    </Card>
  );
}
