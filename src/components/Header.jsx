import Brand from './Brand.jsx';
import { navigate } from '../services/router.js';

const ROLE_HOME = {
  admin:      '/admin',
  client:     '/client/accueil',
  restaurant: '/restaurant',
  driver:     '/livreur/accueil',
};

const ROLE_LABEL = {
  admin:      'Admin',
  client:     'Mon compte',
  restaurant: 'Mon restaurant',
  driver:     'Mes courses',
};

export default function Header({ session, onLogout, simple = false }) {
  return (
    <header className="topbar">
      <div className="topbar__inner">
        <Brand compact />
        {!simple && (
          <nav className="topbar__nav" aria-label="Navigation principale">
            {session ? (
              <>
                <button
                  className="topbar__link"
                  onClick={() => navigate(ROLE_HOME[session.role] || '/')}
                  aria-label="Accéder au tableau de bord"
                >
                  {ROLE_LABEL[session.role] || 'Tableau de bord'}
                </button>
                <button className="topbar__btn" onClick={onLogout}>
                  Déconnexion
                </button>
              </>
            ) : (
              <>
                <button className="topbar__link" onClick={() => navigate('/register')}>
                  S'inscrire
                </button>
                <button className="topbar__btn" onClick={() => navigate('/login')}>
                  Connexion
                </button>
              </>
            )}
          </nav>
        )}
      </div>
    </header>
  );
}
