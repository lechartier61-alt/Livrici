import { uid } from './format.js';
import { createDefaultSchedule, normalizeSchedule } from './hours.js';

function blankMenu() {
  return [
    {
      id: uid('cat'),
      name: 'Menus',
      description: '',
      visible: true,
      products: [],
    },
  ];
}

function normalizeMenu(menu) {
  if (!Array.isArray(menu)) return blankMenu();
  return menu.map((cat) => ({
    id: cat?.id || uid('cat'),
    name: cat?.name || 'Catégorie',
    description: cat?.description || '',
    visible: cat?.visible !== false,
    products: Array.isArray(cat?.products) ? cat.products.map(normalizeProduct) : [],
  }));
}

function normalizeProduct(product = {}) {
  return {
    id: product.id || uid('prod'),
    name: product.name || 'Article',
    description: product.description || '',
    price: Number(product.price || 0),
    visible: product.visible !== false,
    imageUrl: product.imageUrl || '',
    imageMediaId: product.imageMediaId || '',
    imageMediaType: product.imageMediaType || '',
    imageMediaName: product.imageMediaName || '',
    imageMediaSize: Number(product.imageMediaSize || 0),
    badge: product.badge || '',
    optionGroups: Array.isArray(product.optionGroups) ? product.optionGroups.map(normalizeOptionGroup) : [],
  };
}

function normalizeOptionGroup(group = {}) {
  const type = group.type === 'multiple' ? 'multiple' : 'single';
  const max = type === 'single' ? 1 : Math.min(10, Math.max(1, Number(group.max || 10)));
  const required = group.required !== false;
  return {
    id: group.id || uid('optgrp'),
    name: group.name || (type === 'single' ? 'Accompagnement' : 'Suppléments'),
    helper: group.helper || (type === 'single' ? 'Choisissez-en 1.' : `Choisissez de ${required ? 1 : 0} à ${max}.`),
    type,
    required,
    min: required ? Math.max(1, Math.min(max, Number(group.min || 1))) : Math.max(0, Math.min(max, Number(group.min || 0))),
    max,
    visible: group.visible !== false,
    choices: Array.isArray(group.choices) ? group.choices.map((choice) => ({
      id: choice?.id || uid('choice'),
      name: choice?.name || 'Option',
      price: Number(choice?.price || 0),
      visible: choice?.visible !== false,
    })) : [],
  };
}

export function defaultRestaurant(overrides = {}) {
  const now = new Date().toISOString();
  return {
    id: overrides.id || uid('resto'),
    slug: overrides.slug || '',
    name: overrides.name || '',
    subtitle: overrides.subtitle || '',
    categoriesText: overrides.categoriesText || '',
    address: overrides.address || 'Vannes',
    phone: overrides.phone || '',
    email: overrides.email || '',
    openStatus: overrides.openStatus || '',
    eta: overrides.eta || '10–30 min',
    minOrder: Number(overrides.minOrder ?? 0),
    deliveryFee: Number(overrides.deliveryFee ?? 2.5),
    commissionRate: Number(overrides.commissionRate ?? 20),
    rating: Number(overrides.rating ?? 5),
    active: Boolean(overrides.active ?? true),
    comingSoon: Boolean(overrides.comingSoon ?? false),
    comingSoonDate: overrides.comingSoonDate || '',
    comingSoonNote: overrides.comingSoonNote || '',
    coverUrl: overrides.coverUrl || '',
    coverMediaId: overrides.coverMediaId || '',
    coverMediaType: overrides.coverMediaType || '',
    coverMediaName: overrides.coverMediaName || '',
    coverMediaSize: Number(overrides.coverMediaSize || 0),
    coverMobileUrl: overrides.coverMobileUrl || '',
    coverMobileMediaId: overrides.coverMobileMediaId || '',
    coverMobileMediaType: overrides.coverMobileMediaType || '',
    coverMobileMediaName: overrides.coverMobileMediaName || '',
    coverMobileMediaSize: Number(overrides.coverMobileMediaSize || 0),
    homeCoverUrl: overrides.homeCoverUrl || '',
    homeCoverMediaId: overrides.homeCoverMediaId || '',
    homeCoverMediaType: overrides.homeCoverMediaType || '',
    homeCoverMediaName: overrides.homeCoverMediaName || '',
    homeCoverMediaSize: Number(overrides.homeCoverMediaSize || 0),
    homeCoverMobileUrl: overrides.homeCoverMobileUrl || '',
    homeCoverMobileMediaId: overrides.homeCoverMobileMediaId || '',
    homeCoverMobileMediaType: overrides.homeCoverMobileMediaType || '',
    homeCoverMobileMediaName: overrides.homeCoverMobileMediaName || '',
    homeCoverMobileMediaSize: Number(overrides.homeCoverMobileMediaSize || 0),
    logoUrl: overrides.logoUrl || '',
    logoMediaId: overrides.logoMediaId || '',
    logoMediaType: overrides.logoMediaType || '',
    logoMediaName: overrides.logoMediaName || '',
    logoMediaSize: Number(overrides.logoMediaSize || 0),
    menu: normalizeMenu(overrides.menu || blankMenu()),
    schedule: normalizeSchedule(overrides.schedule || createDefaultSchedule()),
    hours: overrides.hours || '',
    notes: overrides.notes || '',
    createdAt: overrides.createdAt || now,
    updatedAt: overrides.updatedAt || now,
  };
}
