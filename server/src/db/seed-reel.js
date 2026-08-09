// ─────────────────────────────────────────────────────────────────────────────
//  Seed des DONNÉES RÉELLES de livrici.com (12 restaurants + 2 à venir)
//  Source : src/db/data/livrici-reel.json (extraction du site du 06/07/2026)
//
//  Usage :
//    node src/db/seed-reel.js --dry   → aperçu sans toucher la base
//    node src/db/seed-reel.js         → upsert en base (DATABASE_URL requis)
//    node src/db/seed-reel.js --missing-only
//                                  → ajoute uniquement les restaurants absents
//
//  Idempotent : relançable sans doublon (upsert par slug).
//  Ne touche PAS aux utilisateurs ni aux commandes existantes.
// ─────────────────────────────────────────────────────────────────────────────
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(__dirname, 'data', 'livrici-reel.json');
if (!existsSync(DATA_FILE)) {
  throw new Error(
    'Catalogue restaurants absent : server/src/db/data/livrici-reel.json. '
    + 'Vérifiez que ce fichier est bien suivi par Git avant de redéployer.'
  );
}
const DATA = JSON.parse(readFileSync(DATA_FILE, 'utf8'));

const DAY_INDEX = { Lundi: 0, Mardi: 1, Mercredi: 2, Jeudi: 3, Vendredi: 4, Samedi: 5, Dimanche: 6 };
const DAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

/** "11:00-15:00 / 18:00-23:00" → [{open:'11:00',close:'15:00'},…] ; "Fermé" → closed */
function parseDaySchedule(text) {
  const t = String(text || '').trim();
  if (!t || /ferm/i.test(t)) return { closed: true, slots: [] };
  const slots = t.split('/').map((part) => {
    const m = part.trim().match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/);
    return m ? { open: m[1].padStart(5, '0'), close: m[2].padStart(5, '0') } : null;
  }).filter(Boolean);
  // dédoublonne les créneaux identiques ou enchaînés (ex. « 11:00-16:00 / 16:00-22:00 »)
  const merged = [];
  for (const s of slots) {
    const last = merged[merged.length - 1];
    if (last && last.close === s.open) last.close = s.close;
    else if (!merged.some((x) => x.open === s.open && x.close === s.close)) merged.push(s);
  }
  return { closed: merged.length === 0, slots: merged };
}

function buildSchedule(raw = {}) {
  return DAY_LABELS.map((label) => {
    const { closed, slots } = parseDaySchedule(raw[label]);
    return { day: DAY_INDEX[label], label, closed, slots };
  });
}

function slugPart(s) {
  return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'x';
}

function buildMenu(resto) {
  const cats = resto.categories || [];
  return cats.map((cat, ci) => ({
    id: `cat-${resto.slug}-${ci}`,
    name: cat.name,
    description: cat.description || '',
    visible: true,
    products: (cat.products || []).map((p, pi) => ({
      id: `prod-${resto.slug}-${ci}-${pi}-${slugPart(p.name).slice(0, 24)}`,
      name: p.name,
      description: p.description || '',
      price: Number(p.price) || 0,
      imageUrl: p.image || '',
      visible: true,
      soldOut: false,
      optionGroups: [], // ← options à ressaisir (le site n'expose que les compteurs)
    })),
  }));
}

function buildNotes(resto) {
  const parts = [];
  const withOpts = (resto.categories || []).flatMap((c) => c.products || []).filter((p) => (p.optionsCount || 0) > 0);
  if (withOpts.length) parts.push(`Options à ressaisir sur ${withOpts.length} produit(s) : ${withOpts.slice(0, 6).map((p) => `${p.name} (${p.optionsCount})`).join(', ')}${withOpts.length > 6 ? '…' : ''}.`);
  const emptyCats = (resto.categories || []).filter((c) => (c.products || []).length === 0 && c.productsCount);
  if (emptyCats.length) parts.push(`Catégories à compléter : ${emptyCats.map((c) => `${c.name} (${c.productsCount})`).join(', ')}.`);
  if (resto.note) parts.push(resto.note);
  if (resto.scheduleWarning) parts.push(resto.scheduleWarning);
  return parts.join(' ');
}

function transformAll() {
  const restos = [];
  const upcoming = [];
  for (const entry of DATA) {
    if (entry._section === 'a-venir' || entry.upcoming) {
      for (const u of entry.upcoming || []) {
        upcoming.push({
          slug: slugPart(u.name), name: u.name, subtitle: u.subtitle || '',
          coverUrl: u.banner || '', logoUrl: u.logo || '',
          comingSoonNote: u.badge || '',
        });
      }
      continue;
    }
    restos.push({
      slug: entry.slug,
      name: entry.name,
      subtitle: entry.subtitle || '',
      categoriesText: entry.subtitle || '',
      address: entry.address || 'Vannes',
      eta: entry.eta || '10–30 min',
      minOrder: Number(entry.minOrder) || 0,
      rating: Number(entry.rating) || 5,
      coverUrl: entry.banner || '',
      logoUrl: entry.logo || '',
      menu: buildMenu(entry),
      schedule: buildSchedule(entry.schedule),
      notes: buildNotes(entry),
    });
  }
  return { restos, upcoming };
}

async function main() {
  const dry = process.argv.includes('--dry');
  const missingOnly = process.argv.includes('--missing-only');
  const { restos, upcoming } = transformAll();

  console.log(`[seed-reel] ${restos.length} restaurants + ${upcoming.length} « à venir »`);
  for (const r of restos) {
    const nProds = r.menu.reduce((s, c) => s + c.products.length, 0);
    const nImgs = r.menu.reduce((s, c) => s + c.products.filter((p) => p.imageUrl).length, 0);
    const openDays = r.schedule.filter((d) => !d.closed).length;
    console.log(`  · ${r.name} — ${r.menu.length} catégories, ${nProds} produits (${nImgs} photos), min ${r.minOrder} €, ${openDays} j/7 ouverts`);
  }
  for (const u of upcoming) console.log(`  · [À venir] ${u.name} (${u.subtitle})`);

  if (dry) { console.log('[seed-reel] --dry : aucune écriture en base.'); return; }

  const { pool } = await import('./pool.js');
  const restaurantConflict = missingOnly
    ? 'DO NOTHING'
    : `DO UPDATE SET
          name=$2, subtitle=$3, categories_text=$4, address=$5, eta=$6,
          min_order=$7, rating=$8, cover_url=$9, logo_url=$10,
          menu=$11, schedule=$12, notes=$13, updated_at=now()`;
  const upcomingConflict = missingOnly
    ? 'DO NOTHING'
    : `DO UPDATE SET
          name=$2, subtitle=$3, coming_soon=true, coming_soon_note=$4,
          cover_url=$5, logo_url=$6, updated_at=now()`;
  let written = 0;
  let preserved = 0;

  if (missingOnly) {
    console.log('[seed-reel] Mode sécurisé : les restaurants déjà présents seront conservés.');
  }

  for (const r of restos) {
    const result = await pool.query(
      `INSERT INTO restaurants (slug, name, subtitle, categories_text, address, eta,
          min_order, rating, active, coming_soon, cover_url, logo_url, menu, schedule, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,false,$9,$10,$11,$12,$13)
       ON CONFLICT (slug) ${restaurantConflict}
       RETURNING id`,
      [r.slug, r.name, r.subtitle, r.categoriesText, r.address, r.eta,
       r.minOrder, r.rating, r.coverUrl, r.logoUrl,
       JSON.stringify(r.menu), JSON.stringify(r.schedule), r.notes]
    );
    if (result.rowCount > 0) written += 1;
    else preserved += 1;
  }
  for (const u of upcoming) {
    const result = await pool.query(
      `INSERT INTO restaurants (slug, name, subtitle, categories_text, active, coming_soon, coming_soon_note, cover_url, logo_url, menu, schedule)
       VALUES ($1,$2,$3,$3,true,true,$4,$5,$6,'[]','[]')
       ON CONFLICT (slug) ${upcomingConflict}
       RETURNING id`,
      [u.slug, u.name, u.subtitle, u.comingSoonNote, u.coverUrl, u.logoUrl]
    );
    if (result.rowCount > 0) written += 1;
    else preserved += 1;
  }
  const action = missingOnly ? 'ajouté(s)' : 'ajouté(s) ou actualisé(s)';
  console.log(`[seed-reel] ✓ Terminé — ${written} restaurant(s) ${action}, ${preserved} déjà présent(s) conservé(s).`);
  await pool.end();
}

main().catch((err) => { console.error('[seed-reel] ERREUR :', err.message); process.exit(1); });
