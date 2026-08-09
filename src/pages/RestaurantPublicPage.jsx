import { useMemo, useState, useEffect } from 'react';
import Header from '../components/Header.jsx';
import Cart from '../components/Cart.jsx';
import ModeSwitch from '../components/ModeSwitch.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { euro, initials, uid } from '../services/format.js';
import { formatScheduleSummary, getRestaurantStatus } from '../services/hours.js';
import { isVideoMedia, useMediaSource, useResponsiveMediaSource } from '../components/RestaurantMedia.jsx';
import { showConfirm } from '../components/Toast.jsx';
import { allergenLabels } from '../services/allergens.js';
import Icon from '../components/Icon.jsx';

export default function RestaurantPublicPage({ slug, state, session, onLogout, mode, setMode, cart, setCart }) {
  const restaurantReviews = (state.reviews || []).filter((r) => r.restaurantId === state.restaurants.find((r2) => r2.slug === slug)?.id);
  const avgRating = restaurantReviews.length ? (restaurantReviews.reduce((s, r) => s + r.rating, 0) / restaurantReviews.length).toFixed(1) : null;
  const restaurant = state.restaurants.find((item) => item.slug === slug && item.active);
  const [activeCat, setActiveCat] = useState('');
  const [configProduct, setConfigProduct] = useState(null);
  const [selections, setSelections] = useState({});
  const [optionError, setOptionError] = useState('');
  const [menuSearch, setMenuSearch] = useState('');
  const visibleCats = useMemo(() => (restaurant?.menu || []).filter(isPubliclyVisible), [restaurant]);
  const currentCat = visibleCats.find((cat) => cat.id === activeCat)
    || visibleCats.find((cat) => (cat.products || []).some(isPubliclyVisible))
    || visibleCats[0];
  const allVisibleProducts = useMemo(() => visibleCats.flatMap((category) =>
    (category.products || []).filter(isPubliclyVisible).map((product) => ({ ...product, categoryName: category.name }))
  ), [visibleCats]);
  const normalizedMenuSearch = menuSearch.trim().toLowerCase();
  const displayedProducts = normalizedMenuSearch
    ? allVisibleProducts.filter((product) => `${product.name || ''} ${product.description || ''} ${product.categoryName || ''}`.toLowerCase().includes(normalizedMenuSearch))
    : (currentCat?.products || []).filter(isPubliclyVisible);
  const status = restaurant ? getRestaurantStatus(restaurant) : null;
  const { src: coverSrc, type: coverMediaType } = useResponsiveMediaSource({
    desktopMediaId: restaurant?.coverMediaId, desktopUrl: restaurant?.coverUrl, desktopType: restaurant?.coverMediaType,
    mobileMediaId: restaurant?.coverMobileMediaId, mobileUrl: restaurant?.coverMobileUrl, mobileType: restaurant?.coverMobileMediaType,
  });
  const logoSrc = useMediaSource(restaurant?.logoMediaId, restaurant?.logoUrl);
  const hasVideoBanner = isVideoMedia(coverMediaType);

  if (!restaurant) {
    return (
      <div>
        <Header session={session} onLogout={onLogout} />
        <main className="static-page"><EmptyState title="Restaurant introuvable" text="Il est peut-être masqué ou supprimé." actionLabel="Retour accueil" actionPath="/" /></main>
      </div>
    );
  }

  async function addLine(product, selectedOptions = []) {
    const optionsTotal = selectedOptions.reduce((sum, group) => sum + group.choices.reduce((choiceSum, choice) => choiceSum + Number(choice.price || 0), 0), 0);
    const finalPrice = Number(product.price || 0) + optionsTotal;
    const line = {
      id: product.id,
      name: product.name,
      description: product.description,
      imageUrl: product.imageUrl,
      imageMediaId: product.imageMediaId,
      imageMediaType: product.imageMediaType,
      imageMediaName: product.imageMediaName,
      imageMediaSize: product.imageMediaSize,
      basePrice: Number(product.price || 0),
      price: finalPrice,
      selectedOptions,
      lineId: uid('line'),
      qty: 1,
    };
    setCart((current) => {
      if (current.restaurantId && current.restaurantId !== restaurant.id) {
        return { ...current, _needsSwitch: { line, restaurantId: restaurant.id, restaurantName: restaurant.name } };
      }
      return { restaurantId: restaurant.id, restaurantName: restaurant.name, items: [...current.items, line] };
    });
  }

  // Gère le cas où addLine a détecté un changement de restaurant
  useEffect(() => {
    if (!cart._needsSwitch) return;
    const { line, restaurantId, restaurantName } = cart._needsSwitch;
    showConfirm(
      `Vider le panier et commander chez ${restaurantName} ?`,
      `Votre panier contient des articles d'un autre restaurant.`
    ).then((ok) => {
      if (ok) {
        setCart({ restaurantId, restaurantName, items: [line] });
      } else {
        setCart((c) => { const { _needsSwitch, ...rest } = c; return rest; });
      }
    });
  }, [cart._needsSwitch]);

  function openProduct(product) {
    setConfigProduct(product);
    setSelections(createEmptySelections(product));
    setOptionError('');
  }

  function quickAddProduct(product) {
    if (!status.isOpen || product.soldOut) return;
    if (visibleOptionGroups(product).length) {
      openProduct(product);
      return;
    }
    addLine(product, []);
  }

  function updateQty(lineId, qty) {
    setCart((current) => ({ ...current, items: current.items.map((item) => item.lineId === lineId ? { ...item, qty } : item).filter((item) => item.qty > 0) }));
  }

  function toggleChoice(group, choice) {
    setSelections((current) => {
      if (group.type === 'multiple') {
        const existing = current[group.id] || [];
        const isSelected = existing.includes(choice.id);
        const max = Number(group.max || 10);
        if (!isSelected && existing.length >= max) return current;
        return { ...current, [group.id]: isSelected ? existing.filter((id) => id !== choice.id) : [...existing, choice.id] };
      }
      return { ...current, [group.id]: choice.id };
    });
    setOptionError('');
  }

  function submitConfiguredProduct() {
    if (!status.isOpen || configProduct?.soldOut) {
      setOptionError(configProduct?.soldOut ? 'Ce plat est actuellement épuisé.' : `Commande indisponible : ${status.label}.`);
      return;
    }
    const validation = validateSelections(configProduct, selections);
    if (!validation.valid) {
      setOptionError(validation.message);
      return;
    }
    addLine(configProduct, buildSelectedOptions(configProduct, selections));
    setConfigProduct(null);
    setSelections({});
  }

  const modalTotal = configProduct ? Number(configProduct.price || 0) + selectedOptionsTotal(configProduct, selections) : 0;

  return (
    <div>
      <Header session={session} onLogout={onLogout} />
      <main className="restaurant-public">
        <section className="restaurant-public__main">
          <div className="restaurant-hero-card">
            <div className="restaurant-hero-card__cover">
              {coverSrc ? (hasVideoBanner ? <video className="restaurant-hero-video" src={coverSrc} autoPlay loop muted playsInline preload="metadata" /> : <img decoding="async" src={coverSrc} alt="" />) : <div className="cover-placeholder large">{initials(restaurant.name)}</div>}
            </div>
            <div className="restaurant-hero-card__info">
              {logoSrc ? <img loading="lazy" decoding="async" className="big-logo" src={logoSrc} alt="" /> : <span className="big-logo big-logo--text">{initials(restaurant.name)}</span>}
              <div>
                <h1>{restaurant.name}</h1>
                <p>{restaurant.subtitle || restaurant.categoriesText || 'Restaurant local'} · {restaurant.address}</p>
                <div className="pill-row pill-row--premium"><span className={`mini-status mini-status--${status.type}`}>{status.label}</span><span><Icon name="clock" size={14} /> {restaurant.eta}</span><span><Icon name="bag" size={14} /> Min. {euro(restaurant.minOrder)}</span><span><Icon name="star" size={14} /> {avgRating || Number(restaurant.rating || 5).toFixed(1)}</span></div>
                <p className="schedule-summary">{formatScheduleSummary(restaurant.schedule)}</p>
              </div>
            </div>
          </div>
          <ModeSwitch mode={mode} setMode={setMode} />
          {visibleCats.length ? (
            <>
              <div className="restaurant-menu-tools">
                <div className="restaurant-menu-search">
                  <Icon name="search" size={19} />
                  <input value={menuSearch} onChange={(event) => setMenuSearch(event.target.value)} placeholder="Rechercher un plat dans ce restaurant…" aria-label="Rechercher un plat" />
                  {menuSearch && <button type="button" onClick={() => setMenuSearch('')} aria-label="Effacer la recherche"><Icon name="close" size={17} /></button>}
                </div>
              </div>
              {!normalizedMenuSearch && (
                <div className="category-tabs category-tabs--premium">
                  {visibleCats.map((cat) => <button key={cat.id} className={currentCat?.id === cat.id ? 'active' : ''} onClick={() => setActiveCat(cat.id)}>{cat.name}<span>{(cat.products || []).filter(isPubliclyVisible).length}</span></button>)}
                </div>
              )}
              <section className="menu-public menu-public--premium">
                <div className="menu-public__heading">
                  <div><p className="eyebrow">{normalizedMenuSearch ? 'Recherche' : 'Notre menu'}</p><h2>{normalizedMenuSearch ? `${displayedProducts.length} résultat${displayedProducts.length > 1 ? 's' : ''}` : currentCat?.name}</h2></div>
                  {normalizedMenuSearch && <small>pour « {menuSearch.trim()} »</small>}
                </div>
                {!normalizedMenuSearch && currentCat?.description && <p className="category-public-description">{currentCat.description}</p>}
                {displayedProducts.length ? displayedProducts.map((product) => (
                  <MenuProductCard key={`${product.categoryName || currentCat?.id}-${product.id}`} product={product} status={status} onOpen={openProduct} onQuickAdd={quickAddProduct} />
                )) : <EmptyState title={normalizedMenuSearch ? 'Aucun plat trouvé' : 'Catégorie vide'} text={normalizedMenuSearch ? 'Essayez un autre nom de plat ou une autre catégorie.' : 'Les articles seront bientôt disponibles.'} actionLabel={normalizedMenuSearch ? 'Effacer la recherche' : undefined} onAction={normalizedMenuSearch ? () => setMenuSearch('') : undefined} />}
                <p className="menu-allergen-notice">
                  <Icon name="alert" size={16} />
                  <span>Les allergènes sont déclarés par le restaurant. En cas d’allergie sévère, contactez l’établissement avant de commander.</span>
                </p>
              </section>
            </>
          ) : <EmptyState title="Menu vide" text="Le menu de ce restaurant sera bientôt disponible." />}
          {!status.isOpen && <div className="closed-notice">Ce restaurant ne prend pas de commande pour le moment : {status.label}.</div>}
        </section>
        <div>
          {/* Avis clients */}
          {restaurantReviews.length > 0 && (
            <section className="panel" style={{ marginBottom: '16px' }}>
              <header className="panel__header">
                <h2>Avis clients</h2>
                <span style={{ color: 'var(--muted)', fontSize: '14px' }}>★ {avgRating} · {restaurantReviews.length} avis</span>
              </header>
              <div style={{ display: 'grid', gap: '10px' }}>
                {restaurantReviews.slice(0, 3).map((review) => (
                  <div key={review.id} style={{ borderBottom: '1px solid var(--line)', paddingBottom: '10px' }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ color: '#f39c12' }}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
                      <span style={{ fontSize: '12px', color: 'var(--muted)', marginLeft: 'auto' }}>{review.customerName}</span>
                    </div>
                    {review.text && <p style={{ margin: 0, fontSize: '13px', color: 'var(--ink)' }}>{review.text}</p>}
                    {review.reply && (
                      <div style={{ marginTop: '6px', padding: '6px 10px', background: 'var(--soft)', borderRadius: '8px' }}>
                        <small style={{ fontWeight: 700 }}>Réponse du restaurant</small>
                        <p style={{ margin: '2px 0 0', fontSize: '12.5px' }}>{review.reply}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
          <Cart cart={cart.restaurantId === restaurant.id ? cart : { restaurantId: restaurant.id, items: [] }} restaurant={restaurant} mode={mode} serviceFee={state.settings?.serviceFee || 0} updateQty={updateQty} clearCart={() => setCart({ restaurantId: null, items: [] })} />
        </div>
      </main>

      {configProduct && (
        <ProductOptionsModal
          product={configProduct}
          selections={selections}
          onToggle={toggleChoice}
          onClose={() => setConfigProduct(null)}
          onSubmit={submitConfiguredProduct}
          total={modalTotal}
          error={optionError}
          canAdd={status.isOpen && !configProduct.soldOut}
          unavailableText={configProduct.soldOut ? 'Plat épuisé' : status.label}
        />
      )}
    </div>
  );
}



function MenuProductCard({ product, status, onOpen, onQuickAdd }) {
  const groupsCount = visibleOptionGroups(product).length;
  const soldOut = Boolean(product.soldOut);
  return (
    <article
      className={`menu-card menu-card--interactive menu-card--premium${soldOut ? ' is-sold-out' : ''}`}
      tabIndex={0}
      role="button"
      aria-label={`Voir ${product.name}`}
      onClick={() => onOpen(product)}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(product); } }}
    >
      <div className="menu-card__content">
        {product.categoryName && <small className="menu-card__category">{product.categoryName}</small>}
        <div className="menu-card__title-row"><h3>{product.name}</h3>{soldOut ? <span className="is-danger">Épuisé</span> : product.badge && <span>{product.badge}</span>}</div>
        <p>{product.description || 'Découvrez ce plat préparé par le restaurant.'}</p>
        {(product.allergens || []).length > 0 && <small className="menu-card__allergens"><Icon name="alert" size={13} /> Allergènes : {allergenLabels(product.allergens)}</small>}
        {groupsCount > 0 && <small className="menu-card__options">Personnalisable · {groupsCount} choix</small>}
        <strong>{euro(product.price)}</strong>
      </div>
      <ProductPicture product={product} />
      <button
        type="button"
        className="menu-card__add"
        disabled={!status.isOpen || soldOut}
        title={soldOut ? 'Épuisé' : status.isOpen ? 'Ajouter' : status.label}
        aria-label={`Ajouter ${product.name}`}
        onClick={(event) => { event.stopPropagation(); onQuickAdd(product); }}
      ><Icon name="plus" size={20} /></button>
    </article>
  );
}

function ProductPicture({ product }) {
  const src = useMediaSource(product?.imageMediaId, product?.imageUrl);
  return src ? <img src={src} alt="" loading="lazy" /> : <span className="menu-placeholder" aria-hidden="true">🍽️</span>;
}

function isPubliclyVisible(item) {
  return item?.visible !== false;
}

function ProductModalPicture({ product }) {
  const src = useMediaSource(product?.imageMediaId, product?.imageUrl);
  return src ? <img loading="lazy" decoding="async" className="option-modal__image" src={src} alt="" /> : null;
}

function ProductOptionsModal({ product, selections, onToggle, onClose, onSubmit, total, error, canAdd, unavailableText }) {
  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose(); }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const groups = visibleOptionGroups(product);
  return (
    <div className="option-modal-backdrop" role="presentation" onClick={onClose}
      onTouchStart={(e) => { const s = e.touches[0].clientY; e.currentTarget._ts = s; }}
      onTouchEnd={(e) => { if (e.changedTouches[0].clientY - (e.currentTarget._ts || 0) > 80) onClose(); }}
    >
      <section className="option-modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
        <button className="option-modal__close" onClick={onClose} aria-label="Fermer">×</button>
        <ProductModalPicture product={product} />
        <div className="option-modal__intro">
          <h2>{product.name}</h2>
          {product.description && <p>{product.description}</p>}
          {(product.allergens || []).length > 0 && (
            <p style={{ color: '#a5621b', fontWeight: 600, fontSize: '13px', margin: '4px 0 0' }}>⚠ Allergènes : {allergenLabels(product.allergens)}</p>
          )}
          <strong>{euro(product.price || 0)}</strong>
          {product.badge && <div className="menu-tags"><span>{product.badge}</span></div>}
        </div>
        <div className="option-modal__groups">
          {groups.map((group) => {
            const selected = selections[group.id] || (group.type === 'multiple' ? [] : '');
            const choices = visibleChoices(group);
            const pickedCount = Array.isArray(selected) ? selected.length : selected ? 1 : 0;
            return (
              <section className="option-section" key={group.id}>
                <div className="option-section__head">
                  <div>
                    <h3>{group.name}</h3>
                    <p>{group.helper || buildHelper(group)}</p>
                  </div>
                  <span>{group.required === false ? 'Optionnel' : 'Obligatoire'}</span>
                </div>
                {group.type === 'multiple' && <p className="option-counter">{pickedCount}/{group.max || 10} sélectionné(s)</p>}
                <div className="option-choice-public-list">
                  {choices.map((choice) => {
                    const isSelected = group.type === 'multiple' ? selected.includes(choice.id) : selected === choice.id;
                    return (
                      <button className={`option-choice-public ${isSelected ? 'is-selected' : ''}`} type="button" key={choice.id} onClick={() => onToggle(group, choice)}>
                        <span><strong>{choice.name}</strong>{choice.price ? <small>+{euro(choice.price)}</small> : null}</span>
                        <i aria-hidden="true">{isSelected ? '✓' : ''}</i>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
        {error && <p className="option-error">{error}</p>}
        <div className="option-modal__footer">
          <button className="primary wide" onClick={onSubmit} disabled={!canAdd}>
            {canAdd ? `Ajouter · ${euro(total)}` : unavailableText}
          </button>
        </div>
      </section>
    </div>
  );
}

function visibleOptionGroups(product) {
  return (product?.optionGroups || []).filter((group) => group.visible !== false && visibleChoices(group).length);
}

function visibleChoices(group) {
  return (group?.choices || []).filter((choice) => choice.visible !== false);
}

function createEmptySelections(product) {
  return visibleOptionGroups(product).reduce((acc, group) => {
    acc[group.id] = group.type === 'multiple' ? [] : '';
    return acc;
  }, {});
}

function validateSelections(product, selections) {
  for (const group of visibleOptionGroups(product)) {
    const selected = selections[group.id] || (group.type === 'multiple' ? [] : '');
    const count = Array.isArray(selected) ? selected.length : selected ? 1 : 0;
    const min = group.required === false ? Number(group.min || 0) : Math.max(1, Number(group.min || 1));
    const max = group.type === 'single' ? 1 : Number(group.max || 10);
    if (count < min) return { valid: false, message: `${group.name} : sélection obligatoire.` };
    if (count > max) return { valid: false, message: `${group.name} : maximum ${max} choix.` };
  }
  return { valid: true, message: '' };
}

function buildSelectedOptions(product, selections) {
  return visibleOptionGroups(product).map((group) => {
    const selected = selections[group.id] || (group.type === 'multiple' ? [] : '');
    const ids = Array.isArray(selected) ? selected : selected ? [selected] : [];
    return {
      groupId: group.id,
      groupName: group.name,
      type: group.type,
      choices: visibleChoices(group).filter((choice) => ids.includes(choice.id)).map((choice) => ({ id: choice.id, name: choice.name, price: Number(choice.price || 0) })),
    };
  }).filter((group) => group.choices.length);
}

function selectedOptionsTotal(product, selections) {
  return buildSelectedOptions(product, selections).reduce((sum, group) => sum + group.choices.reduce((choiceSum, choice) => choiceSum + Number(choice.price || 0), 0), 0);
}

function buildHelper(group) {
  if (group.type === 'multiple') return `Choisissez de ${group.min || 0} à ${group.max || 10}.`;
  return 'Choisissez-en 1.';
}
