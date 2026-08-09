import test from 'node:test';
import assert from 'node:assert/strict';
import { selectResponsiveMedia } from '../../src/services/responsiveMedia.js';
import { mapRestaurant } from '../src/routes/restaurants.js';

test('sélectionne le média PC sur ordinateur et le média compact sur téléphone/tablette', () => {
  const media = {
    desktopSrc: '/pc.mp4', desktopType: 'video/mp4',
    mobileSrc: '/mobile.webp', mobileType: 'image/webp',
  };
  assert.deepEqual(selectResponsiveMedia({ ...media, compact: false }), {
    src: '/pc.mp4', type: 'video/mp4', variant: 'desktop',
  });
  assert.deepEqual(selectResponsiveMedia({ ...media, compact: true }), {
    src: '/mobile.webp', type: 'image/webp', variant: 'mobile',
  });
});

test('utilise automatiquement la version PC si aucune version mobile n’est fournie', () => {
  assert.deepEqual(selectResponsiveMedia({
    compact: true, desktopSrc: '/pc.webp', desktopType: 'image/webp',
  }), {
    src: '/pc.webp', type: 'image/webp', variant: 'desktop',
  });
});

test('l’API restaurant conserve les URLs et types PC/mobile', () => {
  const mapped = mapRestaurant({
    id: 'id', slug: 'resto', name: 'Resto', subtitle: '', categories_text: '', address: '', phone: '', email: '', eta: '',
    min_order: 0, delivery_fee: 0, rating: 5, active: true, deleted_at: null,
    coming_soon: false, coming_soon_date: '', coming_soon_note: '',
    cover_url: '/pc.mp4', cover_media_type: 'video/mp4',
    cover_mobile_url: '/mobile.webp', cover_mobile_media_type: 'image/webp',
    home_cover_url: '/card-pc.webp', home_cover_mobile_url: '/card-mobile.webp',
    logo_url: '', menu: [], schedule: [], notes: '', created_at: null, updated_at: null,
  });
  assert.equal(mapped.coverUrl, '/pc.mp4');
  assert.equal(mapped.coverMediaType, 'video/mp4');
  assert.equal(mapped.coverMobileUrl, '/mobile.webp');
  assert.equal(mapped.coverMobileMediaType, 'image/webp');
  assert.equal(mapped.homeCoverMobileUrl, '/card-mobile.webp');
});

test('les anciens menus sans champ visible restent affichés côté client', () => {
  const mapped = mapRestaurant({
    id: 'id', slug: 'resto', name: 'Resto', subtitle: '', categories_text: '', address: '', phone: '', email: '', eta: '',
    min_order: 0, delivery_fee: 0, rating: 5, active: true, deleted_at: null,
    coming_soon: false, coming_soon_date: '', coming_soon_note: '',
    cover_url: '', cover_media_type: '', cover_mobile_url: '', cover_mobile_media_type: '',
    home_cover_url: '', home_cover_mobile_url: '', logo_url: '',
    menu: [{ id: 'cat-1', name: 'Menus', products: [{ id: 'prod-1', name: 'Menu burger', price: 12 }] }],
    schedule: [], notes: '', created_at: null, updated_at: null,
  });

  assert.equal(mapped.menu[0].visible, true);
  assert.equal(mapped.menu[0].products[0].visible, true);
});

test('une valeur visible=false reste respectée par l’API publique', () => {
  const mapped = mapRestaurant({
    id: 'id', slug: 'resto', name: 'Resto', subtitle: '', categories_text: '', address: '', phone: '', email: '', eta: '',
    min_order: 0, delivery_fee: 0, rating: 5, active: true, deleted_at: null,
    coming_soon: false, coming_soon_date: '', coming_soon_note: '',
    cover_url: '', cover_media_type: '', cover_mobile_url: '', cover_mobile_media_type: '',
    home_cover_url: '', home_cover_mobile_url: '', logo_url: '',
    menu: [{ id: 'cat-1', name: 'Privé', visible: false, products: [{ id: 'prod-1', name: 'Caché', price: 12, visible: false }] }],
    schedule: [], notes: '', created_at: null, updated_at: null,
  });

  assert.equal(mapped.menu[0].visible, false);
  assert.equal(mapped.menu[0].products[0].visible, false);
});
