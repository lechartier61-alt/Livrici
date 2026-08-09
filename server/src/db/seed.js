import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { pool } from './pool.js';
import { SEED_RESTAURANTS } from '../../../src/services/seedData.js';
import { createTestAccounts } from './testAccounts.js';

// Convertit le schedule format front {0:{open,slots}} vers JSONB tel quel
function buildMenu(menu = []) {
  return menu.map((cat, ci) => ({
    id: `cat-${ci}`,
    name: cat.categoryName,
    products: (cat.products || []).map((prod, pi) => ({
      id: `prod-${ci}-${pi}`,
      name: prod.name,
      description: prod.description || '',
      price: prod.price,
      imageUrl: prod.imageUrl || '',
      optionGroups: [],
    })),
  }));
}

async function seed() {
  console.log('[seed] Démarrage…');

  // ── 1. Compte administrateur ─────────────────────────────────
  // Mot de passe : variable ADMIN_PASSWORD, sinon généré aléatoirement et
  // affiché UNE SEULE FOIS dans les logs. Plus aucun mot de passe en dur.
  const SEED_DEMO = process.env.SEED_DEMO === 'true';
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@livrici.com').toLowerCase();
  const generated = !process.env.ADMIN_PASSWORD;
  const adminPassword = process.env.ADMIN_PASSWORD || randomBytes(9).toString('base64url');
  {
    const hash = await bcrypt.hash(adminPassword, 12);
    const { rowCount } = await pool.query(
      `INSERT INTO users (role, name, email, password_hash) VALUES ('admin','Administrateur Livrici',$1,$2)
       ON CONFLICT (email) DO NOTHING`,
      [adminEmail, hash]
    );
    if (rowCount) {
      console.log(`[seed] ✓ Compte admin créé : ${adminEmail}`);
      if (generated) console.log(`[seed] ⚠️  Mot de passe admin généré (notez-le, il ne sera plus affiché) : ${adminPassword}`);
    } else {
      console.log(`[seed] · Compte admin déjà existant (${adminEmail}) — inchangé`);
    }
  }

  // Les comptes de test sont créés après les restaurants afin de pouvoir
  // lier correctement le restaurateur à un établissement actif.

  // ── 2. Restaurants ────────────────────────────────────────────
  for (const r of SEED_RESTAURANTS) {
    const { rows } = await pool.query(
      `INSERT INTO restaurants (slug, name, subtitle, categories_text, address, eta,
          min_order, delivery_fee, rating, active, cover_url, logo_url, menu, schedule)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,$10,$11,$12,$13)
       ON CONFLICT (slug) DO UPDATE SET
          name=$2, menu=$12, schedule=$13, updated_at=now()
       RETURNING id`,
      [r.slug, r.name, r.subtitle || '', r.categoriesText || '', r.address || 'Vannes',
       r.eta || '10–30 min', r.minOrder || 0, r.deliveryFee ?? 2.5, r.rating ?? 5,
       r.coverUrl || '', r.logoUrl || '', JSON.stringify(buildMenu(r.menu)), JSON.stringify(r.schedule || {})]
    );
  }
  console.log(`[seed] ✓ ${SEED_RESTAURANTS.length} restaurants`);

  if (SEED_DEMO) {
    const { accounts, restaurant } = await createTestAccounts(pool);
    console.log(`[seed] ✓ ${accounts.length} comptes de test sécurisés ; restaurateur lié à ${restaurant.name}`);
  }

  // ── 3. Code promo de démo ─────────────────────────────────────
  await pool.query(
    `INSERT INTO promo_codes (code, type, value, max_uses) VALUES ('BIENVENUE10','percent',10,0)
     ON CONFLICT (code) DO NOTHING`
  );
  console.log('[seed] ✓ Code promo BIENVENUE10');

  console.log('\n[seed] ✅ Terminé.' + (SEED_DEMO ? ' Les trois comptes de test sont prêts.' : ' Mode production : aucun compte de test créé.') + '\n');
  await pool.end();
}

seed().catch((err) => {
  console.error('[seed] ✗ Échec :', err.message);
  process.exit(1);
});
