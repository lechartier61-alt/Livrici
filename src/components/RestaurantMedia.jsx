import { useEffect, useState } from 'react';
import { getMediaObjectUrl } from '../services/mediaStore.js';
import { COMPACT_MEDIA_QUERY, selectResponsiveMedia } from '../services/responsiveMedia.js';

// Les appareils tactiles utilisent la création mobile/tablette même en mode
// paysage. Une largeur <= 1024 px couvre aussi les petits écrans classiques.
export { COMPACT_MEDIA_QUERY };

export function useMediaSource(mediaId, fallbackUrl = '') {
  const [src, setSrc] = useState(fallbackUrl || '');

  useEffect(() => {
    let alive = true;
    if (!mediaId) {
      setSrc(fallbackUrl || '');
      return () => { alive = false; };
    }
    setSrc('');
    getMediaObjectUrl(mediaId)
      .then((url) => { if (alive) setSrc(url || fallbackUrl || ''); })
      .catch(() => { if (alive) setSrc(fallbackUrl || ''); });
    return () => { alive = false; };
  }, [mediaId, fallbackUrl]);

  return src;
}

export function isVideoMedia(type = '') {
  return String(type || '').startsWith('video/');
}

export function useCompactMedia() {
  const [compact, setCompact] = useState(() => (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(COMPACT_MEDIA_QUERY).matches
      : false
  ));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(COMPACT_MEDIA_QUERY);
    const update = () => setCompact(query.matches);
    update();
    if (typeof query.addEventListener === 'function') query.addEventListener('change', update);
    else query.addListener?.(update);
    return () => {
      if (typeof query.removeEventListener === 'function') query.removeEventListener('change', update);
      else query.removeListener?.(update);
    };
  }, []);

  return compact;
}

/** Sélectionne mobile/tablette si disponible, sinon conserve la version PC. */
export function useResponsiveMediaSource({
  desktopMediaId = '', desktopUrl = '', desktopType = '',
  mobileMediaId = '', mobileUrl = '', mobileType = '',
} = {}) {
  const desktopSrc = useMediaSource(desktopMediaId, desktopUrl);
  const mobileSrc = useMediaSource(mobileMediaId, mobileUrl);
  const compact = useCompactMedia();
  return { ...selectResponsiveMedia({ compact, desktopSrc, desktopType, mobileSrc, mobileType }), compact };
}
