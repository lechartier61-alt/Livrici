import { useEffect, useMemo, useState } from 'react';
import Header from '../components/Header.jsx';
import HomeHero from '../components/HomeHero.jsx';
import RestaurantCard from '../components/RestaurantCard.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Footer from '../components/Footer.jsx';
import Icon from '../components/Icon.jsx';
import { initials } from '../services/format.js';
import { isVideoMedia, useResponsiveMediaSource } from '../components/RestaurantMedia.jsx';
import { getRestaurantStatus } from '../services/hours.js';
import { getFavoriteRestaurantIds, getRecentRestaurantIds, toggleFavoriteRestaurant } from '../services/preferences.js';

function extractCategories(restaurants) {
  const set = new Set();
  restaurants.forEach((restaurant) => {
    const text = `${restaurant.categoriesText || ''} ${restaurant.subtitle || ''}`.toLowerCase();
    text.split(/[\s,·•/\-]+/).filter((word) => word.length >= 3).forEach((word) => set.add(word));
  });
  const priority = ['pizza', 'kebab', 'halal', 'burger', 'sushi', 'tacos', 'indien', 'japonais', 'dessert', 'salade', 'poulet', 'vegan'];
  return [...new Set([...priority.filter((item) => set.has(item)), ...[...set].filter((item) => !priority.includes(item)).sort()])].slice(0, 12);
}

const QUICK_FILTERS = [
  { id: 'all', label: 'Tout', icon: 'restaurant' },
  { id: 'open', label: 'Ouvert', icon: 'clock' },
  { id: 'fast', label: 'Rapide', icon: 'trend' },
  { id: 'rated', label: 'Mieux notés', icon: 'star' },
  { id: 'favorites', label: 'Mes favoris', icon: 'heart' },
];

export default function HomePage({ state, session, onLogout, mode, setMode }) {
  const [address, setAddress] = useState(state.settings.defaultAddress);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [quickFilter, setQuickFilter] = useState(() => window.location.hash.includes('favoris=1') ? 'favorites' : 'all');
  const [sort, setSort] = useState('default');
  const [showFilters, setShowFilters] = useState(false);
  const [showUpcoming, setShowUpcoming] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState(() => getFavoriteRestaurantIds());
  const [recentIds, setRecentIds] = useState(() => getRecentRestaurantIds());

  useEffect(() => {
    const refresh = () => {
      setFavoriteIds(getFavoriteRestaurantIds());
      setRecentIds(getRecentRestaurantIds());
    };
    window.addEventListener('livrici:preferences', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('livrici:preferences', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const activeRestaurants = useMemo(
    () => state.restaurants.filter((restaurant) => restaurant.active && !restaurant.comingSoon),
    [state.restaurants],
  );
  const categories = useMemo(() => extractCategories(activeRestaurants), [activeRestaurants]);
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const upcomingRestaurants = useMemo(() => (
    state.restaurants
      .filter((restaurant) => restaurant.comingSoon)
      .sort((a, b) => String(a.comingSoonDate || '9999-12-31').localeCompare(String(b.comingSoonDate || '9999-12-31')))
  ), [state.restaurants]);

  const restaurants = useMemo(() => {
    const query = search.trim().toLowerCase();
    let list = activeRestaurants
      .filter((restaurant) => category === 'all' || String(restaurant.categoriesText || restaurant.subtitle).toLowerCase().includes(category))
      .filter((restaurant) => {
        if (!query) return true;
        const products = (restaurant.menu || []).flatMap((group) => group.products || []).map((product) => `${product.name || ''} ${product.description || ''}`).join(' ');
        return `${restaurant.name} ${restaurant.subtitle || ''} ${restaurant.categoriesText || ''} ${products}`.toLowerCase().includes(query);
      })
      .filter((restaurant) => {
        const status = getRestaurantStatus(restaurant);
        const eta = parseInt(String(restaurant.eta || '').replace(/\D.*/, ''), 10) || 99;
        if (quickFilter === 'open') return status.isOpen;
        if (quickFilter === 'fast') return eta <= 30;
        if (quickFilter === 'rated') return Number(restaurant.rating || 0) >= 4.5;
        if (quickFilter === 'favorites') return favoriteSet.has(restaurant.id);
        return true;
      });

    if (sort === 'eta') list = [...list].sort((a, b) => (parseInt(a.eta) || 99) - (parseInt(b.eta) || 99));
    if (sort === 'rating') list = [...list].sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
    if (sort === 'minOrder') list = [...list].sort((a, b) => Number(a.minOrder || 0) - Number(b.minOrder || 0));
    if (sort === 'deliveryFee') list = [...list].sort((a, b) => Number(a.deliveryFee || 0) - Number(b.deliveryFee || 0));
    if (sort === 'new') list = [...list].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return list;
  }, [activeRestaurants, search, category, quickFilter, sort, favoriteSet]);

  const recommendationIds = useMemo(() => {
    const ordered = (state.orders || [])
      .filter((order) => order.customerId === session?.id)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .map((order) => order.restaurantId);
    return [...new Set([...favoriteIds, ...ordered, ...recentIds])];
  }, [state.orders, session?.id, favoriteIds, recentIds]);

  const recommended = useMemo(
    () => recommendationIds.map((id) => activeRestaurants.find((restaurant) => restaurant.id === id)).filter(Boolean).slice(0, 4),
    [recommendationIds, activeRestaurants],
  );

  function toggleFavorite(id) {
    setFavoriteIds(toggleFavoriteRestaurant(id));
  }

  function resetSearch() {
    setSearch('');
    setCategory('all');
    setQuickFilter('all');
    setSort('default');
  }

  return (
    <div className="home-page home-page--premium">
      <Header session={session} onLogout={onLogout} />
      <HomeHero
        mode={mode}
        setMode={setMode}
        address={address}
        setAddress={setAddress}
        city={state.settings.city}
        heroMediaId={state.settings.heroMediaId || ''}
        heroMediaUrl={state.settings.heroMediaUrl || ''}
        heroMediaType={state.settings.heroMediaType || ''}
        heroMobileMediaId={state.settings.heroMobileMediaId || ''}
        heroMobileMediaUrl={state.settings.heroMobileMediaUrl || ''}
        heroMobileMediaType={state.settings.heroMobileMediaType || ''}
      />

      <main className="home-list">
        <section className="home-list__inner">
          {recommended.length > 0 && !search && quickFilter === 'all' && category === 'all' && (
            <section className="home-personal-section" aria-labelledby="home-personal-title">
              <div className="home-section-heading">
                <div>
                  <p className="eyebrow">Pour vous</p>
                  <h2 id="home-personal-title">Retrouvez vos préférés</h2>
                  <p>Favoris, dernières visites et restaurants déjà commandés.</p>
                </div>
              </div>
              <div className="restaurant-grid restaurant-grid--compact">
                {recommended.map((restaurant) => (
                  <RestaurantCard
                    key={`recommended-${restaurant.id}`}
                    restaurant={restaurant}
                    favorite={favoriteSet.has(restaurant.id)}
                    onToggleFavorite={toggleFavorite}
                  />
                ))}
              </div>
            </section>
          )}

          <section className="home-discovery" aria-labelledby="home-discovery-title">
            <div className="home-section-heading">
              <div>
                <p className="eyebrow">Livraison locale</p>
                <h2 id="home-discovery-title">Près de chez vous</h2>
                <p>{restaurants.length} restaurant{restaurants.length > 1 ? 's' : ''} correspondent à votre recherche.</p>
              </div>
            </div>

            <div className="home-search-shell">
              <Icon name="search" size={21} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Restaurant, plat ou cuisine…"
                aria-label="Rechercher un restaurant ou un plat"
              />
              {search && (
                <button type="button" className="home-search-clear" onClick={() => setSearch('')} aria-label="Effacer la recherche">
                  <Icon name="close" size={18} />
                </button>
              )}
              <button type="button" className={`home-filter-trigger${showFilters ? ' active' : ''}`} onClick={() => setShowFilters((value) => !value)} aria-expanded={showFilters}>
                <Icon name="filter" size={18} /> <span>Filtres</span>
              </button>
            </div>

            <div className="home-quick-filters" aria-label="Filtres rapides">
              {QUICK_FILTERS.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={quickFilter === item.id ? 'active' : ''}
                  onClick={() => setQuickFilter(item.id)}
                >
                  <Icon name={item.icon} size={16} /> {item.label}
                  {item.id === 'favorites' && favoriteIds.length > 0 && <span>{favoriteIds.length}</span>}
                </button>
              ))}
            </div>

            {showFilters && (
              <div className="home-advanced-filters">
                <div>
                  <strong>Type de cuisine</strong>
                  <div className="filter-panel filter-panel--inline">
                    <button className={category === 'all' ? 'active' : ''} onClick={() => setCategory('all')}>Toutes</button>
                    {categories.map((item) => (
                      <button key={item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item}</button>
                    ))}
                  </div>
                </div>
                <label>
                  Trier par
                  <select value={sort} onChange={(event) => setSort(event.target.value)}>
                    <option value="default">Pertinence</option>
                    <option value="eta">Livraison la plus rapide</option>
                    <option value="rating">Meilleure note</option>
                    <option value="deliveryFee">Frais de livraison</option>
                    <option value="minOrder">Commande minimum</option>
                    <option value="new">Nouveautés</option>
                  </select>
                </label>
              </div>
            )}

            {restaurants.length ? (
              <div className="restaurant-grid restaurant-grid--premium">
                {restaurants.map((restaurant) => (
                  <RestaurantCard
                    key={restaurant.id}
                    restaurant={restaurant}
                    favorite={favoriteSet.has(restaurant.id)}
                    onToggleFavorite={toggleFavorite}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                title={quickFilter === 'favorites' ? 'Aucun favori pour le moment' : 'Aucun résultat'}
                text={quickFilter === 'favorites' ? 'Touchez le cœur sur un restaurant pour le retrouver ici.' : 'Essayez un autre plat, une cuisine différente ou retirez certains filtres.'}
                actionLabel="Réinitialiser les filtres"
                onAction={resetSearch}
              />
            )}
          </section>

          <UpcomingRestaurantsButton count={upcomingRestaurants.length} onClick={() => setShowUpcoming(true)} />
        </section>
      </main>
      <Footer />
      {showUpcoming && <UpcomingRestaurantsFloatingPanel restaurants={upcomingRestaurants} onClose={() => setShowUpcoming(false)} session={session} />}
    </div>
  );
}

function UpcomingRestaurantsButton({ count, onClick }) {
  return (
    <div className="upcoming-bar">
      <button type="button" onClick={onClick}>
        <span className="upcoming-bar__count">{count}</span>
        <span>Les {count} prochains restaurants</span>
        <strong>Voir lesquels <Icon name="arrow" size={16} /></strong>
      </button>
    </div>
  );
}

function UpcomingRestaurantsFloatingPanel({ restaurants, onClose, session }) {
  return (
    <div className="floating-panel-backdrop" role="presentation" onMouseDown={onClose}>
      <aside className="floating-panel" role="dialog" aria-modal="true" aria-label="Prochains restaurants" onMouseDown={(event) => event.stopPropagation()}>
        <div className="floating-panel__header">
          <div>
            <p className="eyebrow">Prochainement</p>
            <h2>Les prochains restaurants</h2>
            <p>De nouveaux partenaires arrivent bientôt sur Livrici.</p>
          </div>
          <button type="button" className="floating-panel__close" onClick={onClose} aria-label="Fermer"><Icon name="close" size={20} /></button>
        </div>
        {restaurants.length ? (
          <div className="upcoming-list">
            {restaurants.map((restaurant) => <UpcomingRestaurantItem key={restaurant.id} restaurant={restaurant} />)}
          </div>
        ) : (
          <div className="upcoming-empty">
            <Icon name="restaurant" size={42} />
            <h3>Aucun restaurant annoncé</h3>
            <p>{session?.role === 'admin' ? 'Ajoutez une date d’arrivée depuis l’administration.' : 'Revenez bientôt pour découvrir les nouveaux partenaires.'}</p>
          </div>
        )}
      </aside>
    </div>
  );
}

function UpcomingRestaurantItem({ restaurant }) {
  const dateText = formatComingSoonDate(restaurant.comingSoonDate);
  const { src: restaurantBannerSrc, type: restaurantBannerType } = useResponsiveMediaSource({
    desktopMediaId: restaurant.coverMediaId, desktopUrl: restaurant.coverUrl, desktopType: restaurant.coverMediaType,
    mobileMediaId: restaurant.coverMobileMediaId, mobileUrl: restaurant.coverMobileUrl, mobileType: restaurant.coverMobileMediaType,
  });
  const { src: homeBannerSrc } = useResponsiveMediaSource({
    desktopMediaId: restaurant.homeCoverMediaId, desktopUrl: restaurant.homeCoverUrl,
    mobileMediaId: restaurant.homeCoverMobileMediaId, mobileUrl: restaurant.homeCoverMobileUrl,
  });
  const coverSrc = homeBannerSrc || (isVideoMedia(restaurantBannerType) ? '' : restaurantBannerSrc);
  return (
    <article className="upcoming-item">
      <div className="upcoming-item__media">
        {coverSrc ? <img decoding="async" src={coverSrc} alt="" /> : <span>{initials(restaurant.name)}</span>}
      </div>
      <div>
        <strong>{restaurant.name || 'Restaurant à venir'}</strong>
        <p>{restaurant.subtitle || restaurant.categoriesText || 'Nouveau partenaire local'}</p>
        {restaurant.comingSoonNote && <small>{restaurant.comingSoonNote}</small>}
        <div className="upcoming-item__meta">
          <span>{dateText}</span>
          {restaurant.address && <span>{restaurant.address}</span>}
        </div>
      </div>
    </article>
  );
}

function formatComingSoonDate(value) {
  if (!value) return 'Date à venir';
  try {
    const date = new Date(`${value}T12:00:00`);
    if (Number.isNaN(date.getTime())) return 'Date à venir';
    return `Arrive le ${new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long' }).format(date)}`;
  } catch {
    return 'Date à venir';
  }
}
