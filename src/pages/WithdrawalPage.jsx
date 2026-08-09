import { useState } from 'react';
import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import { Card, Field } from '../components/Form.jsx';
import { api } from '../services/api.js';
import { navigate } from '../services/router.js';

export default function WithdrawalPage({ session, onLogout }) {
  const [form, setForm] = useState({ orderCode: '', email: session?.email || '', statement: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  async function submit(event) {
    event.preventDefault();
    setError(''); setResult(null); setBusy(true);
    try {
      const response = await api.requestWithdrawal(form);
      setResult(response);
    } catch (err) {
      setError(err.message || 'Impossible d’enregistrer la déclaration.');
    } finally { setBusy(false); }
  }

  return (
    <div>
      <Header session={session} onLogout={onLogout} />
      <main className="static-page withdrawal-page">
        <p className="eyebrow">Droits du consommateur</p>
        <h1>Exercer un droit de rétractation</h1>
        <p className="lead">Cette fonction permet d’enregistrer une déclaration de rétractation pour une commande lorsque ce droit est légalement applicable.</p>

        <div className="legal-configuration-warning withdrawal-notice">
          Les repas préparés, les denrées susceptibles de se détériorer rapidement et certaines prestations de restauration peuvent relever d’exceptions légales. L’envoi du formulaire horodate votre déclaration ; Livrici vérifie ensuite si le droit s’applique aux biens ou services de la commande.
        </div>

        <Card title="Déclaration en ligne">
          <form onSubmit={submit} className="withdrawal-form">
            <div className="withdrawal-form__grid">
              <Field label="Code de commande" required><input required value={form.orderCode} onChange={(e) => update('orderCode', e.target.value)} placeholder="Ex. LIV-123456" autoComplete="off" /></Field>
              <Field label="E-mail utilisé pour la commande" required><input required type="email" value={form.email} onChange={(e) => update('email', e.target.value)} placeholder="vous@exemple.fr" autoComplete="email" /></Field>
            </div>
            <Field label="Déclaration / précision facultative" hint="Vous pouvez simplement indiquer que vous souhaitez vous rétracter.">
              <textarea value={form.statement} onChange={(e) => update('statement', e.target.value)} maxLength={1500} rows={4} placeholder="Je vous informe de ma décision de me rétracter pour les éléments de cette commande auxquels ce droit s’applique." />
            </Field>
            <input tabIndex="-1" aria-hidden="true" className="withdrawal-honeypot" value={form.website} onChange={(e) => update('website', e.target.value)} autoComplete="off" />
            {error && <div className="withdrawal-result is-error">{error}</div>}
            {result && <div className="withdrawal-result is-success"><strong>Déclaration enregistrée.</strong><span>Référence : {result.requestId || 'enregistrée'}</span><span>{result.emailSent ? 'Un accusé de réception a été envoyé par e-mail.' : 'La demande est enregistrée ; vérifiez la configuration e-mail avant la sortie officielle.'}</span></div>}
            <div className="withdrawal-actions"><button className="primary" type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer ma déclaration'}</button><button type="button" className="ghost" onClick={() => navigate('/cgu')}>Consulter les CGV</button></div>
          </form>
        </Card>
      </main>
      <Footer />
    </div>
  );
}
