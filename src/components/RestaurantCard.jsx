import { euro, initials } from '../services/format.js';
import { getRestaurantStatus } from '../services/hours.js';
import { navigate } from '../services/router.js';
import { rememberRestaurant } from '../services/preferences.js';
import Icon from './Icon.jsx';
import { isVideoMedia, useMediaSource, useResponsiveMediaSource } from './RestaurantMedia.jsx';

export function RestaurantCardSkeleton() {
  return (
    <article className="restaurant-card restaurant-card--skeleton" aria-hidden="true">
      <div className="restaurant-card__cover skeleton-block" />
      <div className="restaurant-card__body">
        <div className="skeleton-line" style={{ width: '60%', height: '18px', marginBottom: '8px' }} />
        <div className="skeleton-line" style={{ width: '80%', height: '14px', marginBottom: '10px' }} />
        <div className="skeleton-line" style={{ width: '50%', height: '13px' }} />
      </div>
    </article>
  );
}

function getPromotionLabel(restaurant) {
  return restaurant.promotionLabel || restaurant.promoLabel || restaurant.offerText || restaurant.badge || '';
}

export default function RestaurantCard({ restaurant, favorite = false, onToggleFavorite }) {
  const status = getRestaurantStatus(restaurant);
  const { src: restaurantBannerSrc, type: restaurantBannerType } = useResponsiveMediaSource({
    desktopMediaId: restaurant.coverMediaId, desktopUrl: restaurant.coverUrl, desktopType: restaurant.coverMediaType,
    mobileMediaId: restaurant.coverMobileMediaId, mobileUrl: restaurant.coverMobileUrl, mobileType: restaurant.coverMobileMediaType,
  });
  const { src: homeBannerSrc } = useResponsiveMediaSource({
    desktopMediaId: restaurant.homeCoverMediaId, desktopUrl: restaurant.homeCoverUrl,
    mobileMediaId: restaurant.homeCoverMobileMediaId, mobileUrl: restaurant.homeCoverMobileUrl,
  });
  const logoSrc = useMediaSource(restaurant.logoMediaId, restaurant.logoUrl);
  const restaurantBannerIsVideo = isVideoMedia(restaurantBannerType);
  const cardCoverSrc = homeBannerSrc || (restaurantBannerIsVideo ? '' : restaurantBannerSrc);
  const etaMinutes = parseInt(String(restaurant.eta || '').replace(/\D.*/, ''), 10) || 30;
  const deliveryFee = Number(restaurant.deliveryFee || 0);
  const promotion = getPromotionLabel(restaurant);

  function openRestaurant() {
    rememberRestaurant(restaurant.id);
    navigate(`/restaurants/${restaurant.slug}`);
  }

  function toggleFavorite(event) {
    event.preventDefault();
    event.stopPropagation();
    onToggleFavorite?.(restaurant.id);
  }

  return (
    <article
      className={`restaurant-card restaurant-card--premium ${status.isOpen ? '' : 'restaurant-card--closed'}`}
      onClick={openRestaurant}
      role="button"
      tabIndex={0}
      aria-label={`${restaurant.name} — ${status.label}`}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openRestaurant();
        }
      }}
    >
      <div className="restaurant-card__cover">
        {cardCoverSrc
          ? <img className="restaurant-card__cover-media" src={cardCoverSrc} alt={`Couverture ${restaurant.name}`} loading="lazy" decoding="async" />
          : <div className="cover-placeholder" aria-hidden="true"><Icon name="restaurant" size={52} /></div>
        }
        <div className="restaurant-card__top-badges">
          <span className={`status-pill status-pill--${status.type}`}>{status.label}</span>
          {promotion && <span className="restaurant-card__promo">{promotion}</span>}
        </div>
        <button
          type="button"
          className={`restaurant-card__favorite${favorite ? ' is-active' : ''}`}
          onClick={toggleFavorite}
          aria-label={favorite ? `Retirer ${restaurant.name} des favoris` : `Ajouter ${restaurant.name} aux favoris`}
          aria-pressed={favorite}
        >
          <Icon name={favorite ? 'heartFill' : 'heart'} size={20} />
        </button>
      </div>

      {logoSrc
        ? <img className="restaurant-card__logo" src={logoSrc} alt="" loading="lazy" decoding="async" />
        : <span className="restaurant-card__logo restaurant-card__logo--text" aria-hidden="true">{initials(restaurant.name)}</span>
      }

      <div className="restaurant-card__body">
        <div className="restaurant-card__heading">
          <div>
            <h3>{restaurant.name}</h3>
            <p>{restaurant.subtitle || restaurant.categoriesText || 'Restaurant local'}</p>
          </div>
          <span className="restaurant-card__rating"><Icon name="star" size={14} /> {Number(restaurant.rating || 5).toFixed(1)}</span>
        </div>

        <div className="restaurant-card__metrics" aria-label="Informations de commande">
          <span className={etaMinutes <= 25 ? 'is-fast' : ''}><Icon name="clock" size={15} /> {restaurant.eta || `${etaMinutes} min`}</span>
          <span><Icon name="bike" size={16} /> {deliveryFee > 0 ? euro(deliveryFee) : 'Offerte'}</span>
          {restaurant.minOrder > 0 && <span><Icon name="bag" size={15} /> Min. {euro(restaurant.minOrder)}</span>}
        </div>
      </div>
      <span className="restaurant-card__open-arrow" aria-hidden="true"><Icon name="arrow" size={18} /></span>
    </article>
  );
}
