export const COMPACT_MEDIA_QUERY = '(max-width: 1024px), (hover: none) and (pointer: coarse)';

export function selectResponsiveMedia({
  compact = false,
  desktopSrc = '', desktopType = '',
  mobileSrc = '', mobileType = '',
} = {}) {
  const useMobile = Boolean(mobileSrc) && (compact || !desktopSrc);
  return {
    src: useMobile ? mobileSrc : (desktopSrc || mobileSrc),
    type: useMobile ? mobileType : (desktopSrc ? desktopType : mobileType),
    variant: useMobile ? 'mobile' : 'desktop',
  };
}
