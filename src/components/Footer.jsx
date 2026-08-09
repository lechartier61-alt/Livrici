import { navigate } from '../services/router.js';

const YEAR = new Date().getFullYear();

export default function Footer() {
  return (
    <footer className="footer">
      <div>
        <strong>Découvrir</strong>
        <button onClick={() => navigate('/notre-approche')}>Notre approche</button>
        <button onClick={() => navigate('/faq')}>FAQ</button>
        <button onClick={() => navigate('/bientot')}>Prochainement</button>
      </div>
      <div>
        <strong>Rejoindre</strong>
        <button onClick={() => navigate('/register/restaurant')}>Ouvrir un restaurant</button>
        <button onClick={() => navigate('/devenir-livreur')}>Devenir livreur</button>
        <button onClick={() => navigate('/register')}>Créer un compte client</button>
      </div>
      <div>
        <strong>Légal</strong>
        <button onClick={() => window.location.assign('/privacy')}>Confidentialité</button>
        <button onClick={() => navigate('/cgu')}>CGV / CGU</button>
        <button onClick={() => navigate('/mentions-legales')}>Mentions légales</button>
        <button onClick={() => navigate('/retractation')}>Rétractation</button>
        <button onClick={() => navigate('/login')}>Connexion</button>
      </div>
      <div className="footer-legal" style={{ gridColumn: '1/-1' }}>
        © {YEAR} Livrici — Livraison locale. Tous droits réservés.
      </div>
    </footer>
  );
}
