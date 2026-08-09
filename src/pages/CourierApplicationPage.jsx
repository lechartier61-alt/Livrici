import { useState } from 'react';
import Header from '../components/Header.jsx';
import { Card, Field } from '../components/Form.jsx';
import { navigate } from '../services/router.js';
import { toast } from '../components/Toast.jsx';
import { isValidSiret, formatSiret } from '../services/siret.js';

export default function CourierApplicationPage({ actions, session, onLogout }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', vehicle: 'Vélo', city: 'Vannes', siret: '' });
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [certify, setCertify] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const siretOk = isValidSiret(form.siret);
  const siretTouched = form.siret.replace(/\D/g, '').length > 0;

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    if (!siretOk) { setError('Numéro SIRET invalide — vérifiez les 14 chiffres.'); return; }
    setLoading(true);
    setError('');
    try {
      await actions.addCourierApplication({ ...form, siret: form.siret.replace(/\D/g, ''), acceptTerms, certify });
      setDone(true);
      toast.success('Candidature envoyée !');
    } catch (err) {
      setError(err.message || 'Erreur lors de l\'envoi.');
      setLoading(false);
    }
  }

  return (
    <div>
      <Header session={session} onLogout={onLogout} />
      <main className="static-page narrow">
        <p className="eyebrow">Livreur partenaire</p>
        <h1>Devenir livreur Livrici</h1>
        {done ? (
          <Card title="Candidature envoyée ✓">
            <p>Merci ! Votre dossier est complet. L'équipe Livrici l'examine et vous recontacte à l'adresse indiquée pour créer votre accès livreur.</p>
            <div className="button-row">
              <button className="primary" onClick={() => navigate('/')}>Retour accueil</button>
            </div>
          </Card>
        ) : (
          <form onSubmit={submit}>
            <Card title="Vos informations">
              <div className="form-grid two">
                <Field label="Nom complet">
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" placeholder="Prénom Nom" />
                </Field>
                <Field label="Email">
                  <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" placeholder="vous@exemple.fr" />
                </Field>
                <Field label="Téléphone">
                  <input required type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoComplete="tel" inputMode="numeric" placeholder="06 12 34 56 78" />
                </Field>
                <Field label="Ville / zone de livraison">
                  <input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Vannes" />
                </Field>
                <Field label="Véhicule">
                  <select value={form.vehicle} onChange={(e) => setForm({ ...form, vehicle: e.target.value })}>
                    <option>Vélo</option>
                    <option>Vélo électrique</option>
                    <option>Scooter</option>
                    <option>Voiture</option>
                  </select>
                </Field>
                <Field label="Numéro SIRET" hint="14 chiffres — délivré à la création de votre micro-entreprise">
                  <input required value={form.siret} inputMode="numeric" maxLength={17}
                    onChange={(e) => setForm({ ...form, siret: formatSiret(e.target.value) })}
                    placeholder="123 456 789 00012"
                    style={siretTouched ? { borderColor: siretOk ? '#27ae60' : '#c0392b' } : undefined} />
                  {siretTouched && (
                    <small style={{ color: siretOk ? '#27ae60' : '#c0392b', fontWeight: 600 }}>
                      {siretOk ? '✓ SIRET valide' : 'SIRET incomplet ou clé incorrecte'}
                    </small>
                  )}
                </Field>
              </div>

              <div style={{ display: 'grid', gap: '10px', marginTop: '16px' }}>
                <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '13px', lineHeight: 1.55, cursor: 'pointer' }}>
                  <input type="checkbox" required checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} style={{ marginTop: '2px', flexShrink: 0 }} />
                  <span>J'accepte les <button type="button" className="link" onClick={() => window.open('#/cgu', '_blank')}>conditions générales d'utilisation</button> et la <button type="button" className="link" onClick={() => window.open('/privacy', '_blank')}>politique de confidentialité</button> de Livrici.</span>
                </label>
                <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '13px', lineHeight: 1.55, cursor: 'pointer' }}>
                  <input type="checkbox" required checked={certify} onChange={(e) => setCertify(e.target.checked)} style={{ marginTop: '2px', flexShrink: 0 }} />
                  <span>Je certifie être majeur(e), autorisé(e) à travailler en France, exercer sous un statut indépendant en règle (micro-entreprise ou équivalent) et que les informations fournies sont exactes.</span>
                </label>
              </div>

              {error && <p className="form-error">{error}</p>}
            </Card>
            <button className={`primary wide${loading ? ' loading' : ''}`} disabled={loading}>
              {loading ? 'Envoi…' : 'Envoyer ma candidature'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
