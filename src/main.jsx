import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { registerSW } from './services/push.js';


// Après un déploiement, un onglet ancien peut encore référencer un chunk Vite
// qui n'existe plus. Vite émet `vite:preloadError` dans ce cas. On recharge une
// seule fois afin de récupérer le nouvel index.html, sans créer de boucle.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const key = 'livrici-last-chunk-reload';
    const previous = Number(sessionStorage.getItem(key) || 0);
    if (Date.now() - previous < 30_000) return;
    sessionStorage.setItem(key, String(Date.now()));
  } catch { /* sessionStorage peut être indisponible en navigation privée */ }
  window.location.reload();
});

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// PWA : service worker (notifications push + installation sur l'écran d'accueil)
registerSW().catch(() => {});
