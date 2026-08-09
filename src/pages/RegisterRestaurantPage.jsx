import { useState } from 'react';
import Header from '../components/Header.jsx';
import { Card, Field } from '../components/Form.jsx';
import { navigate } from '../services/router.js';
import { toast } from '../components/Toast.jsx';
import { isValidSiret, formatSiret } from '../services/siret.js';

export default function RegisterRestaurantPage({ actions, session, onLogout }) {
  const [form, setForm] = useState({ name: '', managerName: '', email: '', phone: '', address: '', message: '', siret: '' });
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [certify, setCertify] = useState(false);
  const [certifyHygiene, setCertifyHygiene] = useState(false);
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
      await actions.addRestaurantApplication({ ...form, siret: form.siret.replace(/\D/g, ''), acceptTerms, certify, certifyHygiene });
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
        <p className="eyebrow">Partenaire restaurant</p>
        <h1>Ouvrir un restaurant sur Livrici</h1>
        {done ? (
          <Card title="Demande envoyée ✓">
            <p>Merci ! Votre dossier est complet. L'équipe Livrici l'examine, vous recontacte, puis crée votre restaurant et vos accès restaurateur.</p>
            <div className="button-row">
              <button className="primary" onClick={() => navigate('/')}>Retour accueil</button>
            </div>
          </Card>
        ) : (
          <form onSubmit={submit}>
            <Card title="Votre établissement">
              <div className="form-grid two">
                <Field label="Nom du restaurant">
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="La Bonne Table" />
                </Field>
                <Field label="Nom du responsable">
                  <input required value={form.managerName} onChange={(e) => setForm({ ...form, managerName: e.target.value })} autoComplete="name" placeholder="Prénom Nom" />
                </Field>
                <Field label="Email de contact">
                  <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" placeholder="contact@restaurant.fr" />
                </Field>
                <Field label="Téléphone">
                  <input required type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoComplete="tel" inputMode="numeric" placeholder="02 97 00 00 00" />
                </Field>
                <Field label="Adresse de l'établissement">
                  <input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} autoComplete="street-address" placeholder="12 rue du Port, Vannes" />
                </Field>
                <Field label="Numéro SIRET" hint="14 chiffres — sur votre extrait Kbis ou avis INSEE">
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
                <Field label="Type de cuisine / message">
                  <input value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Ex : pizzeria, burgers, sushi…" />
                </Field>
              </div>

              <div style={{ marginTop: '18px', padding: '14px', background: 'var(--soft)', borderRadius: '12px' }}>
                <p style={{ margin: '0 0 8px', fontWeight: 700, fontSize: '14px' }}>🧼 Hygiène & sécurité alimentaire</p>
                <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '13px', lineHeight: 1.55, cursor: 'pointer' }}>
                  <input type="checkbox" required checked={certifyHygiene} onChange={(e) => setCertifyHygiene(e.target.checked)} style={{ marginTop: '2px', flexShrink: 0 }} />
                  <span>
                    Je certifie sur l'honneur que mon établissement respecte la réglementation d'hygiène et de sécurité alimentaire en vigueur, notamment :
                    <span style={{ display: 'block', marginTop: '6px' }}>
                      • le <strong>règlement (CE) n°852/2004</strong> relatif à l'hygiène des denrées alimentaires, avec des procédures fondées sur les principes <strong>HACCP</strong> (plan de maîtrise sanitaire) ;<br />
                      • la <strong>déclaration de l'établissement auprès de la DDPP</strong> avant ouverture (formulaire Cerfa n°13984) ;<br />
                      • la présence d'<strong>au moins une personne formée en hygiène alimentaire</strong> (art. L.233-4 du Code rural, décret n°2011-731) ;<br />
                      • l'<strong>information des clients sur les 14 allergènes majeurs</strong> (règlement UE n°1169/2011 « INCO », décret n°2015-447), y compris pour la vente à emporter et en livraison.
                    </span>
                    <span style={{ display: 'block', marginTop: '6px' }}>
                      Je m'engage à maintenir cette conformité pendant toute la durée du partenariat et je comprends que Livrici peut suspendre l'établissement en cas de manquement constaté ou signalé.
                    </span>
                  </span>
                </label>
              </div>

              <div style={{ display: 'grid', gap: '10px', marginTop: '16px' }}>
                <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '13px', lineHeight: 1.55, cursor: 'pointer' }}>
                  <input type="checkbox" required checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} style={{ marginTop: '2px', flexShrink: 0 }} />
                  <span>J'accepte les <button type="button" className="link" onClick={() => window.open('#/cgu', '_blank')}>conditions générales d'utilisation</button> et la <button type="button" className="link" onClick={() => window.open('/privacy', '_blank')}>politique de confidentialité</button> de Livrici.</span>
                </label>
                <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '13px', lineHeight: 1.55, cursor: 'pointer' }}>
                  <input type="checkbox" required checked={certify} onChange={(e) => setCertify(e.target.checked)} style={{ marginTop: '2px', flexShrink: 0 }} />
                  <span>Je certifie être habilité(e) à représenter cet établissement et que les informations fournies (SIRET, coordonnées) sont exactes.</span>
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
