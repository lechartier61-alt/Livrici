import { useEffect, useState } from 'react';
import Header from '../components/Header.jsx';
import { Card, Field } from '../components/Form.jsx';
import { toast } from '../components/Toast.jsx';
import { api } from '../services/api.js';
import { formatSiret, isValidSiret } from '../services/siret.js';
import { navigate } from '../services/router.js';

export default function RestaurantInvitationPage({ token, session, onLogout }) {
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [invitation, setInvitation] = useState(null);
  const [done, setDone] = useState(null);
  const [form, setForm] = useState({
    legalName: '', managerName: '', email: '', phone: '', address: '', siret: '',
    password: '', passwordConfirm: '', acceptTerms: false, certify: false, certifyHygiene: false,
  });

  useEffect(() => {
    let alive = true;
    if (!token) {
      setError('Lien d’invitation incomplet.');
      setLoading(false);
      return () => { alive = false; };
    }
    api.getRestaurantInvitation(token)
      .then((data) => {
        if (!alive) return;
        setInvitation(data);
        setForm((current) => ({
          ...current,
          legalName: data.restaurant?.legalName || data.restaurant?.name || '',
          managerName: data.restaurant?.managerName || '',
          email: data.restaurant?.email || '',
          phone: data.restaurant?.phone || '',
          address: data.restaurant?.address || '',
          siret: formatSiret(data.restaurant?.siret || ''),
        }));
      })
      .catch((requestError) => { if (alive) setError(requestError.message || 'Invitation invalide.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [token]);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (sending) return;
    if (!isValidSiret(form.siret)) return setError('Numéro SIRET invalide — vérifiez les 14 chiffres.');
    if (form.password.length < 12) return setError('Le mot de passe doit contenir au moins 12 caractères.');
    if (form.password !== form.passwordConfirm) return setError('Les deux mots de passe ne correspondent pas.');
    if (!form.acceptTerms || !form.certify || !form.certifyHygiene) return setError('Toutes les attestations obligatoires doivent être acceptées.');
    setSending(true);
    try {
      const result = await api.completeRestaurantInvitation(token, {
        legalName: form.legalName,
        managerName: form.managerName,
        email: form.email,
        phone: form.phone,
        address: form.address,
        siret: form.siret.replace(/\D/g, ''),
        password: form.password,
        acceptTerms: form.acceptTerms,
        certify: form.certify,
        certifyHygiene: form.certifyHygiene,
      });
      setDone(result);
      toast.success('Votre espace restaurateur est prêt !');
    } catch (requestError) {
      setError(requestError.message || 'Impossible de finaliser votre inscription.');
      setSending(false);
    }
  }

  return (
    <div>
      <Header session={session} onLogout={onLogout} />
      <main className="static-page narrow">
        <p className="eyebrow">Invitation partenaire</p>
        <h1>{invitation?.restaurant?.name || 'Activation de votre restaurant'}</h1>

        {loading && <Card title="Vérification du lien…"><p>Veuillez patienter quelques secondes.</p></Card>}

        {!loading && !invitation && (
          <Card title="Invitation indisponible">
            <p>{error}</p>
            <p className="muted">Demandez à l’administrateur Livrici de créer un nouveau lien ou un nouveau QR code.</p>
          </Card>
        )}

        {done && (
          <Card title="Compte restaurateur créé ✓">
            <p>Les informations de <strong>{done.restaurantName}</strong> sont enregistrées. Connectez-vous avec <strong>{done.email}</strong> et le mot de passe que vous venez de choisir.</p>
            <button className="primary" type="button" onClick={() => navigate('/login')}>Se connecter à mon espace</button>
          </Card>
        )}

        {!loading && invitation && !done && (
          <form onSubmit={submit}>
            <Card title="Informations professionnelles">
              <p className="muted">Ce formulaire sécurisé est lié uniquement à « {invitation.restaurant.name} ». Le lien expire le {new Date(invitation.expiresAt).toLocaleDateString('fr-FR')}.</p>
              <div className="form-grid two">
                <Field label="Raison sociale"><input required value={form.legalName} onChange={(event) => update('legalName', event.target.value)} placeholder="Nom légal de l’entreprise" /></Field>
                <Field label="Nom du responsable"><input required autoComplete="name" value={form.managerName} onChange={(event) => update('managerName', event.target.value)} placeholder="Prénom Nom" /></Field>
                <Field label="Adresse e-mail de connexion"><input required type="email" autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} /></Field>
                <Field label="Téléphone professionnel"><input required type="tel" autoComplete="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} /></Field>
                <Field label="Adresse de l’établissement"><input required autoComplete="street-address" value={form.address} onChange={(event) => update('address', event.target.value)} /></Field>
                <Field label="Numéro SIRET" hint="14 chiffres — extrait Kbis ou avis INSEE">
                  <input required inputMode="numeric" maxLength={17} value={form.siret} onChange={(event) => update('siret', formatSiret(event.target.value))} placeholder="123 456 789 00012" />
                  {form.siret && <small style={{ color: isValidSiret(form.siret) ? 'var(--green)' : 'var(--danger)', fontWeight: 700 }}>{isValidSiret(form.siret) ? '✓ SIRET valide' : 'SIRET incomplet ou invalide'}</small>}
                </Field>
                <Field label="Créer un mot de passe" hint="12 caractères minimum"><input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={form.password} onChange={(event) => update('password', event.target.value)} /></Field>
                <Field label="Confirmer le mot de passe"><input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={form.passwordConfirm} onChange={(event) => update('passwordConfirm', event.target.value)} /></Field>
              </div>
            </Card>

            <Card title="Attestations obligatoires">
              <div className="invite-certifications">
                <label><input type="checkbox" required checked={form.certifyHygiene} onChange={(event) => update('certifyHygiene', event.target.checked)} /><span>Je certifie que l’établissement respecte les règles d’hygiène alimentaire, dispose des procédures HACCP nécessaires et informe les clients sur les allergènes.</span></label>
                <label><input type="checkbox" required checked={form.acceptTerms} onChange={(event) => update('acceptTerms', event.target.checked)} /><span>J’accepte les <button type="button" className="link" onClick={() => window.open('#/cgu', '_blank')}>CGU</button> et la <button type="button" className="link" onClick={() => window.open('/privacy', '_blank')}>politique de confidentialité</button>.</span></label>
                <label><input type="checkbox" required checked={form.certify} onChange={(event) => update('certify', event.target.checked)} /><span>Je certifie être habilité à représenter cet établissement et que le SIRET et les coordonnées fournis sont exacts.</span></label>
              </div>
              {error && <p className="form-error">{error}</p>}
            </Card>
            <button className={`primary wide${sending ? ' loading' : ''}`} disabled={sending}>{sending ? 'Création du compte…' : 'Activer mon espace restaurateur'}</button>
          </form>
        )}
      </main>
    </div>
  );
}
