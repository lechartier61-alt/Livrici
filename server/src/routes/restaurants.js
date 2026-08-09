import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';

const router = Router();

/**
 * Les anciens menus n'avaient pas toujours de propriété `visible`.
 * Une valeur absente signifie "visible" ; seule la valeur explicite `false`
 * doit masquer une catégorie ou un produit.
 */
function normalizeRestaurantMenu(menu) {
  let parsedMenu = menu;
  if (typeof parsedMenu === 'string') {
    try { parsedMenu = JSON.parse(parsedMenu); } catch { parsedMenu = []; }
  }
  if (!Array.isArray(parsedMenu)) return [];

  return parsedMenu.map((category) => ({
    ...category,
    visible: category?.visible !== false,
    products: Array.isArray(category?.products)
      ? category.products.map((product) => ({ ...product, visible: product?.visible !== false }))
      : [],
  }));
}

/** Convertit une ligne SQL (snake_case) vers l'objet front (camelCase). */
function mapRestaurant(r) {
  return {
    commissionRate: r.commission_rate == null ? 20 : Number(r.commission_rate),
    id: r.id,
    slug: r.slug,
    name: r.name,
    subtitle: r.subtitle,
    categoriesText: r.categories_text,
    address: r.address,
    phone: r.phone,
    email: r.email,
    legalName: r.legal_name || '',
    siret: r.siret || '',
    managerName: r.manager_name || '',
    onboardingCompletedAt: r.onboarding_completed_at || null,
    eta: r.eta,
    minOrder: Number(r.min_order),
    deliveryFee: Number(r.delivery_fee),
    rating: Number(r.rating),
    active: r.active,
    archived: Boolean(r.deleted_at),
    comingSoon: r.coming_soon,
    comingSoonDate: r.coming_soon_date,
    comingSoonNote: r.coming_soon_note,
    coverUrl: r.cover_url,
    coverMediaType: r.cover_media_type || '',
    coverMobileUrl: r.cover_mobile_url || '',
    coverMobileMediaType: r.cover_mobile_media_type || '',
    homeCoverUrl: r.home_cover_url,
    homeCoverMobileUrl: r.home_cover_mobile_url || '',
    logoUrl: r.logo_url,
    menu: normalizeRestaurantMenu(r.menu),
    schedule: r.schedule,
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function hidePrivateRestaurantFields(restaurant, viewer) {
  const ownsRestaurant = viewer?.role === 'restaurant' && viewer.restaurantId === restaurant.id;
  if (viewer?.role !== 'admin' && !ownsRestaurant) delete restaurant.commissionRate;
  if (viewer?.role !== 'admin' && !ownsRestaurant) {
    delete restaurant.legalName;
    delete restaurant.siret;
    delete restaurant.managerName;
    delete restaurant.onboardingCompletedAt;
  }
  return restaurant;
}

/** GET /api/restaurants — public, liste les restaurants non archivés */
router.get('/', asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM restaurants ${req.user?.role === 'admin' ? '' : 'WHERE deleted_at IS NULL'} ORDER BY created_at DESC`
  );
  const mapped = rows.map(mapRestaurant).map((restaurant) => hidePrivateRestaurantFields(restaurant, req.user));
  res.json(mapped);
}));

/** GET /api/restaurants/:slug — public */
router.get('/:slug', asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM restaurants WHERE slug = $1 ${req.user?.role === 'admin' ? '' : 'AND deleted_at IS NULL'}`,
    [req.params.slug]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Restaurant introuvable.' });
  const restaurant = hidePrivateRestaurantFields(mapRestaurant(rows[0]), req.user);
  res.json(restaurant);
}));

const choiceSchema = z.object({
  id: z.string().min(1).max(120), name: z.string().min(1).max(160),
  price: z.coerce.number().min(0).max(10_000).default(0), visible: z.boolean().optional().default(true),
});
const optionGroupSchema = z.object({
  id: z.string().min(1).max(120), name: z.string().min(1).max(160),
  helper: z.string().max(500).optional().default(''),
  type: z.enum(['single', 'multiple']).default('single'), required: z.boolean().optional().default(true),
  min: z.coerce.number().int().min(0).max(20).default(0), max: z.coerce.number().int().min(1).max(20).default(1),
  visible: z.boolean().optional().default(true), choices: z.array(choiceSchema).max(100).default([]),
});
const productSchema = z.object({
  id: z.string().min(1).max(120), name: z.string().min(1).max(200),
  description: z.string().max(2_000).optional().default(''), price: z.coerce.number().min(0).max(100_000),
  visible: z.boolean().optional().default(true), soldOut: z.boolean().optional().default(false),
  imageUrl: z.string().max(2_000).optional().default(''),
  imageMediaId: z.string().max(120).optional().default(''),
  imageMediaType: z.string().max(100).optional().default(''),
  imageMediaName: z.string().max(255).optional().default(''),
  imageMediaSize: z.coerce.number().int().min(0).max(100_000_000).optional().default(0),
  badge: z.string().max(120).optional().default(''),
  allergens: z.array(z.enum(['gluten','crustaces','oeufs','poissons','arachides','soja','lait','fruits-coque','celeri','moutarde','sesame','sulfites','lupin','mollusques'])).max(14).optional().default([]),
  optionGroups: z.array(optionGroupSchema).max(30).optional().default([]),
});
const categorySchema = z.object({
  id: z.string().min(1).max(120), name: z.string().min(1).max(160),
  description: z.string().max(1_000).optional().default(''), visible: z.boolean().optional().default(true),
  products: z.array(productSchema).max(300).default([]),
});
const timeSchema = z.string().regex(/^\d{2}:\d{2}$/).refine((value) => {
  const [hour, minute] = value.split(':').map(Number);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}, 'Heure invalide.');
const scheduleSchema = z.array(z.object({
  day: z.coerce.number().int().min(0).max(6), closed: z.boolean().optional().default(false),
  slots: z.array(z.object({ open: timeSchema, close: timeSchema })).max(3).default([]),
})).max(7);

const restaurantSchema = z.object({
  slug: z.string().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string().min(1).max(200),
  subtitle: z.string().max(300).optional().default(''),
  categoriesText: z.string().max(500).optional().default(''),
  address: z.string().max(500).optional().default('Vannes'),
  phone: z.string().max(40).optional().default(''),
  email: z.union([z.string().email(), z.literal('')]).optional().default(''),
  eta: z.string().max(80).optional().default('10–30 min'),
  minOrder: z.coerce.number().min(0).max(100_000).optional().default(0),
  deliveryFee: z.coerce.number().min(0).max(1_000).optional().default(2.5),
  rating: z.coerce.number().min(0).max(5).optional().default(5),
  commissionRate: z.coerce.number().min(0).max(50).optional().default(20),
  active: z.boolean().optional().default(true),
  comingSoon: z.boolean().optional().default(false),
  comingSoonDate: z.string().max(80).optional().default(''),
  comingSoonNote: z.string().max(500).optional().default(''),
  coverUrl: z.string().max(2_000).optional().default(''),
  coverMediaType: z.string().max(100).optional().default(''),
  coverMobileUrl: z.string().max(2_000).optional().default(''),
  coverMobileMediaType: z.string().max(100).optional().default(''),
  homeCoverUrl: z.string().max(2_000).optional().default(''),
  homeCoverMobileUrl: z.string().max(2_000).optional().default(''),
  logoUrl: z.string().max(2_000).optional().default(''),
  menu: z.array(categorySchema).max(100).optional().default([]),
  schedule: scheduleSchema.optional().default([]),
  notes: z.string().max(5_000).optional().default(''),
});

function validateRestaurantStructure(menu, schedule) {
  if (new Set(schedule.map((day) => day.day)).size !== schedule.length) return 'Les horaires contiennent un jour en double.';
  const categoryIds = new Set();
  const productIds = new Set();
  for (const category of menu) {
    if (categoryIds.has(category.id)) return 'Le menu contient une catégorie en double.';
    categoryIds.add(category.id);
    for (const product of category.products) {
      if (productIds.has(product.id)) return 'Le menu contient un produit en double.';
      productIds.add(product.id);
      const groupIds = new Set();
      for (const group of product.optionGroups) {
        if (groupIds.has(group.id)) return 'Un produit contient un groupe d’options en double.';
        groupIds.add(group.id);
        if (group.min > group.max || (group.type === 'single' && group.max !== 1) || (group.required && group.min < 1) || (!group.required && group.min !== 0)) {
          return `Les limites du groupe « ${group.name} » sont incohérentes.`;
        }
        if (group.visible && group.required && group.choices.filter((choice) => choice.visible).length < group.min) {
          return `Le groupe « ${group.name} » n’a pas assez de choix visibles.`;
        }
        const choiceIds = new Set();
        for (const choice of group.choices) {
          if (choiceIds.has(choice.id)) return 'Un groupe contient un choix en double.';
          choiceIds.add(choice.id);
        }
      }
    }
  }
  return '';
}

/** POST /api/restaurants — admin crée/met à jour, restaurateur met à jour son restaurant lié */
router.post('/', requireRole('admin', 'restaurant'), asyncHandler(async (req, res) => {
  const d = restaurantSchema.parse(req.body);
  const structureError = validateRestaurantStructure(d.menu, d.schedule);
  if (structureError) return res.status(400).json({ error: structureError });

  if (req.user.role === 'restaurant') {
    const restaurantId = req.user.restaurantId;
    const requestedId = String(req.body?.id || '');
    if (!restaurantId) return res.status(403).json({ error: 'Aucun restaurant associé à ce compte.' });
    if (requestedId && requestedId !== restaurantId) {
      return res.status(403).json({ error: 'Ce compte ne peut modifier que son restaurant.' });
    }

    const { rows } = await pool.query(
      `UPDATE restaurants SET
          subtitle=$1, categories_text=$2, address=$3, phone=$4, email=$5, eta=$6,
          cover_url=$7, cover_media_type=$8, cover_mobile_url=$9,
          cover_mobile_media_type=$10, home_cover_url=$11, home_cover_mobile_url=$12,
          logo_url=$13, menu=$14, schedule=$15, notes=$16, active=$17, updated_at=now()
       WHERE id=$18
       RETURNING *`,
      [d.subtitle, d.categoriesText, d.address, d.phone, d.email, d.eta,
       d.coverUrl, d.coverMediaType, d.coverMobileUrl, d.coverMobileMediaType,
       d.homeCoverUrl, d.homeCoverMobileUrl, d.logoUrl, JSON.stringify(d.menu), JSON.stringify(d.schedule),
       d.notes, d.active, restaurantId]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Restaurant introuvable.' });
    return res.json(mapRestaurant(rows[0]));
  }

  const requestedId = z.string().uuid().safeParse(req.body?.id);
  if (requestedId.success) {
    const { rows } = await pool.query(
      `UPDATE restaurants SET
          slug=$1, name=$2, subtitle=$3, categories_text=$4, address=$5, phone=$6,
          email=$7, eta=$8, min_order=$9, delivery_fee=$10, rating=$11, active=$12,
          coming_soon=$13, coming_soon_date=$14, coming_soon_note=$15, cover_url=$16,
          cover_media_type=$17, cover_mobile_url=$18, cover_mobile_media_type=$19,
          home_cover_url=$20, home_cover_mobile_url=$21, logo_url=$22, menu=$23,
          schedule=$24, notes=$25, commission_rate=$26, deleted_at=NULL, updated_at=now()
        WHERE id=$27 RETURNING *`,
      [d.slug, d.name, d.subtitle, d.categoriesText, d.address, d.phone, d.email, d.eta,
       d.minOrder, d.deliveryFee, d.rating, d.active, d.comingSoon, d.comingSoonDate, d.comingSoonNote,
       d.coverUrl, d.coverMediaType, d.coverMobileUrl, d.coverMobileMediaType,
       d.homeCoverUrl, d.homeCoverMobileUrl, d.logoUrl, JSON.stringify(d.menu), JSON.stringify(d.schedule),
       d.notes, Number(d.commissionRate), requestedId.data]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Restaurant introuvable.' });
    return res.json(mapRestaurant(rows[0]));
  }

  const { rows } = await pool.query(
    `INSERT INTO restaurants (slug, name, subtitle, categories_text, address, phone, email, eta,
        min_order, delivery_fee, rating, active, coming_soon, coming_soon_date, coming_soon_note,
        cover_url, cover_media_type, cover_mobile_url, cover_mobile_media_type,
        home_cover_url, home_cover_mobile_url, logo_url, menu, schedule, notes, commission_rate)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
     ON CONFLICT (slug) DO UPDATE SET
        name=$2, subtitle=$3, categories_text=$4, address=$5, phone=$6, email=$7, eta=$8,
        min_order=$9, delivery_fee=$10, rating=$11, active=$12, coming_soon=$13,
        coming_soon_date=$14, coming_soon_note=$15, cover_url=$16, cover_media_type=$17,
        cover_mobile_url=$18, cover_mobile_media_type=$19, home_cover_url=$20,
        home_cover_mobile_url=$21, logo_url=$22, menu=$23, schedule=$24, notes=$25,
        commission_rate=$26, deleted_at=NULL, updated_at=now()
     RETURNING *`,
    [d.slug, d.name, d.subtitle, d.categoriesText, d.address, d.phone, d.email, d.eta,
     d.minOrder, d.deliveryFee, d.rating, d.active, d.comingSoon, d.comingSoonDate, d.comingSoonNote,
     d.coverUrl, d.coverMediaType, d.coverMobileUrl, d.coverMobileMediaType,
     d.homeCoverUrl, d.homeCoverMobileUrl, d.logoUrl, JSON.stringify(d.menu), JSON.stringify(d.schedule),
     d.notes, Number(d.commissionRate)]
  );
  res.status(201).json(mapRestaurant(rows[0]));
}));

/** PATCH /api/restaurants/:id/toggle — admin */
router.patch('/:id/toggle', requireRole('admin'), asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    'UPDATE restaurants SET active = NOT active, updated_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING *',
    [req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Restaurant introuvable.' });
  res.json(mapRestaurant(rows[0]));
}));

/** DELETE /api/restaurants/:id — archive sans effacer commandes/factures */
router.delete('/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(
    'UPDATE restaurants SET active = false, deleted_at = now(), updated_at = now() WHERE id = $1',
    [req.params.id]
  );
  if (!rowCount) return res.status(404).json({ error: 'Restaurant introuvable.' });
  res.json({ ok: true });
}));

export { mapRestaurant, normalizeRestaurantMenu };
export default router;
