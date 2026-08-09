import { useState } from 'react';
import ModeSwitch from './ModeSwitch.jsx';
import heroTitleImage from '../assets/hero-plus-proche-moins-cher.png';
import { useResponsiveMediaSource, isVideoMedia } from './RestaurantMedia.jsx';

export default function HomeHero({ mode, setMode, address, setAddress, city = 'Vannes', heroMediaId = '', heroMediaUrl = '', heroMediaType = '', heroMobileMediaId = '', heroMobileMediaUrl = '', heroMobileMediaType = '' }) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');

  // Résolution du média (IndexedDB si ID présent, sinon URL directe)
  const { src: mediaSrc, type: selectedMediaType } = useResponsiveMediaSource({
    desktopMediaId: heroMediaId,
    desktopUrl: heroMediaUrl,
    desktopType: heroMediaType,
    mobileMediaId: heroMobileMediaId,
    mobileUrl: heroMobileMediaUrl,
    mobileType: heroMobileMediaType,
  });
  const isVideo = isVideoMedia(selectedMediaType);
  const hasMedia = Boolean(mediaSrc);

  function geolocate() {
    if (!navigator.geolocation) {
      setGeoError('Géolocalisation indisponible sur ce navigateur.');
      return;
    }
    setLocating(true);
    setGeoError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&accept-language=fr`
          );
          const data = await res.json();
          const road     = data.address?.road || '';
          const number   = data.address?.house_number || '';
          const city_    = data.address?.city || data.address?.town || data.address?.village || '';
          const postcode = data.address?.postcode || '';
          const parts = [number && road ? `${number} ${road}` : road, postcode && city_ ? `${postcode} ${city_}` : city_].filter(Boolean);
          setAddress(parts.join(', ') || data.display_name || 'Position détectée');
        } catch {
          setAddress('Position détectée');
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        if (err.code === 1) setGeoError('Accès refusé. Active la localisation dans ton navigateur.');
        else setGeoError('Impossible de détecter ta position. Saisis-la manuellement.');
      },
      { timeout: 8000 }
    );
  }

  return (
    <section className="home-hero" aria-label="Recherche de restaurants">

      {/* ── Fond : vidéo / image / couleur unie ── */}
      {hasMedia && isVideo && (
        <video
          className="home-hero__bg-video"
          src={mediaSrc}
          autoPlay
          muted
          loop
          playsInline
          aria-hidden="true"
        />
      )}
      {hasMedia && !isVideo && (
        <div
          className="home-hero__bg-image"
          style={{ backgroundImage: `url(${mediaSrc})` }}
          aria-hidden="true"
        />
      )}
      {/* Overlay sombre pour lisibilité du texte sur media */}
      {hasMedia && <div className="home-hero__overlay" aria-hidden="true" />}
      {/* Fond crème neutre quand aucun media */}
      {!hasMedia && <div className="home-hero__bg-plain" aria-hidden="true" />}

      {/* ── Contenu centré ── */}
      <div className="home-hero__center">
        <h1 className="home-hero__title-image-wrap">
          <img decoding="async"
            className="home-hero__title-image"
            src={heroTitleImage}
            alt="Plus proche, moins cher"
            width="740"
            height="165"
          />
        </h1>
        <p>Commandez local à <strong>{city}</strong> — livraison rapide, prix transparents.</p>

        <div className="address-widget" role="search" aria-label="Adresse de livraison">
          <div className="address-line">
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              aria-label="Votre adresse de livraison"
              placeholder="Ex : 12 rue du Commerce, Vannes"
            />
            <button
              className={`pin-btn${locating ? ' pin-btn--loading' : ''}`}
              aria-label={locating ? 'Localisation en cours…' : 'Me géolocaliser'}
              onClick={geolocate}
              disabled={locating}
            >
              {locating
                ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ animation: 'spin 1s linear infinite' }}><circle cx="12" cy="12" r="9" strokeDasharray="30 14"/></svg>
                : (
                  <svg className="location-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 21s6.2-5.5 6.2-11.3a6.2 6.2 0 1 0-12.4 0C5.8 15.5 12 21 12 21Z" />
                    <circle cx="12" cy="9.7" r="2.25" />
                    <path d="M18.8 5.2 21 3" />
                    <path d="M19.7 8.2h2.8" />
                  </svg>
                )
              }
            </button>
          </div>
          {geoError && <p className="geo-error" role="alert">{geoError}</p>}
          <ModeSwitch mode={mode} setMode={setMode} />
        </div>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </section>
  );
}
