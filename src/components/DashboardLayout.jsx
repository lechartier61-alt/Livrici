import { useEffect, useRef } from 'react';
import Brand from './Brand.jsx';
import { navigate } from '../services/router.js';

const ROLE_META = {
  admin: { label: 'Administrateur', className: 'is-admin' },
  client: { label: 'Client', className: 'is-client' },
  restaurant: { label: 'Restaurateur', className: 'is-restaurant' },
  driver: { label: 'Livreur', className: 'is-driver' },
};

function NavIcon({ path }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
  let content;
  if (path.includes('stats') || path.includes('gains')) content = <><path d="M5 19V11M12 19V5M19 19v-8"/><path d="M3 19h18"/></>;
  else if (path.includes('orders') || path.includes('commandes') || path.includes('courses')) content = <><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5V3h6v1.5M8.5 9h7M8.5 13h7M8.5 17h4"/></>;
  else if (path.includes('menu')) content = <><path d="M6 3v8M3.8 3v5a2.2 2.2 0 0 0 4.4 0V3M6 11v10M15 3v18M15 3c3 1.7 4.3 4.3 4 8h-4"/></>;
  else if (path.includes('horaires')) content = <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>;
  else if (path.includes('avis')) content = <><path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/></>;
  else if (path.includes('settings') || path.includes('infos')) content = <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1L7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9A1.7 1.7 0 0 0 21 10h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/></>;
  else if (path.includes('users') || path.includes('applications')) content = <><path d="M16 20v-1.5a4.5 4.5 0 0 0-4.5-4.5h-4A4.5 4.5 0 0 0 3 18.5V20"/><circle cx="9.5" cy="7" r="4"/><path d="M17 10a3.5 3.5 0 0 1 0 7M18 4.7a3.5 3.5 0 0 1 0 6.6"/></>;
  else if (path.includes('reports')) content = <><path d="M5 21V4M5 5h12l-2 4 2 4H5"/></>;
  else if (path.includes('promos')) content = <><path d="M20 13 13 20 4 11V4h7l9 9Z"/><circle cx="8.5" cy="8.5" r="1"/></>;
  else if (path.includes('suivi')) content = <><path d="M12 21s6-5.5 6-11a6 6 0 1 0-12 0c0 5.5 6 11 6 11Z"/><circle cx="12" cy="10" r="2"/></>;
  else if (path.includes('compte')) content = <><circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></>;
  else content = <><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></>;
  return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>{content}</svg>;
}

export default function DashboardLayout({ title, eyebrow, nav = [], children, session, onLogout }) {
  const currentPath = window.location.hash.replace('#', '') || '/';
  const role = ROLE_META[session?.role] || { label: session?.role || '', className: '' };
  const initial = (session?.name || 'L').charAt(0).toUpperCase();
  const mobileNavRef = useRef(null);

  useEffect(() => {
    mobileNavRef.current?.querySelector('.bottom-tab.active')?.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'center' });
  }, [currentPath]);

  const isActive = (path) => currentPath === path || currentPath.startsWith(`${path}/`);

  return (
    <main className={`dashboard dashboard--${session?.role || 'guest'}`}>
      <aside className="sidebar" aria-label="Navigation latérale">
        <div className="sidebar__brand"><Brand compact /></div>
        <div className={`sidebar__user ${role.className}`}>
          <div className="sidebar__avatar">{initial}</div>
          <div className="sidebar__identity">
            <strong>{session?.name || 'Livrici'}</strong>
            <span>{role.label}</span>
          </div>
        </div>
        <nav className="sidebar__nav" aria-label="Navigation principale">
          {nav.map((item) => (
            <button key={item.path} onClick={() => navigate(item.path)} className={isActive(item.path) ? 'sidebar-active' : ''} aria-current={currentPath === item.path ? 'page' : undefined}>
              <span className="sidebar-icon"><NavIcon path={item.path} /></span>
              <span className="sidebar-label">{item.label}</span>
              {item.badge > 0 && <span className="sidebar-badge" aria-label={`${item.badge} nouveaux`}>{item.badge}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar__footer">
          <button className="sidebar__secondary" onClick={() => navigate('/')}><span>←</span> Accueil</button>
          {session && <button className="sidebar__secondary sidebar__secondary--danger" onClick={onLogout}>Déconnexion</button>}
        </div>
      </aside>

      <section className="dashboard__content">
        <header className="dashboard__header">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h1>{title}</h1>
            <p className="dashboard__welcome">Bonjour {session?.name?.split(' ')[0] || ''}, voici l’essentiel de votre espace.</p>
          </div>
          <button className="dashboard__home-button" onClick={() => navigate('/')} aria-label="Retourner à l'accueil">Accueil</button>
        </header>
        <div className="dashboard__body">{children}</div>
        <div className="bottom-tab-spacer" />
      </section>

      {nav.length > 0 && (
        <nav ref={mobileNavRef} className="bottom-tab-bar" aria-label="Navigation mobile">
          {nav.map((item) => (
            <button key={item.path} className={`bottom-tab ${isActive(item.path) ? 'active' : ''}`} onClick={() => navigate(item.path)} aria-label={item.label} aria-current={currentPath === item.path ? 'page' : undefined}>
              <span className="bottom-tab__icon"><NavIcon path={item.path} /></span>
              <span className="bottom-tab__label">{item.label}</span>
              {item.badge > 0 && <span className="bottom-tab__badge" aria-label={`${item.badge} nouveaux`}>{item.badge}</span>}
            </button>
          ))}
        </nav>
      )}
    </main>
  );
}
