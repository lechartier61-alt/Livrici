import logoLivrici from '../assets/logo-livrici.png';
import { navigate } from '../services/router.js';

export default function Brand({ compact = false }) {
  return (
    <button className={`brand ${compact ? 'brand--compact' : ''}`} onClick={() => navigate('/')} aria-label="Retour accueil Livrici">
      <img decoding="async" src={logoLivrici} alt="Livrici" />
    </button>
  );
}
