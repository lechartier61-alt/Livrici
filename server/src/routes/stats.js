import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';

// ─────────────────────────────────────────────────────────────────────────────
//  Statistiques agrégées CÔTÉ SQL — l'historique complet est pris en compte,
//  pas seulement les commandes chargées dans le front.
//  GET /api/stats?days=30
//   - admin      : global (CA plateforme, top restaurants, top produits…)
//   - restaurant : uniquement son établissement
//   - driver     : uniquement ses courses (gains = courier_fee, pourboire inclus)
// ─────────────────────────────────────────────────────────────────────────────

const router = Router();

router.get('/', requireRole('restaurant', 'driver'), asyncHandler(async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 7), 365);
  const { role } = req.user;

  if (role === 'driver') {
    return res.json(await driverStats(req.user.id, days));
  }
  if (role === 'restaurant') {
    if (!req.user.restaurantId) return res.status(400).json({ error: 'Aucun restaurant associé à ce compte.' });
    return res.json(await restaurantStats(req.user.restaurantId, days));
  }
  // admin (laissé passer par requireRole)
  return res.json(await adminStats(days));
}));

// Série quotidienne sans trous : commandes livrées + CA par jour
async function dailySeries({ where, params, valueExpr }, days) {
  const { rows } = await pool.query(
    `SELECT d::date AS day,
            COALESCE(x.orders, 0)::int    AS orders,
            COALESCE(x.revenue, 0)::float AS revenue
       FROM generate_series(CURRENT_DATE - make_interval(days => $${params.length + 1})::interval + interval '1 day', CURRENT_DATE, '1 day') d
       LEFT JOIN (
         SELECT created_at::date AS day, COUNT(*) AS orders, SUM(${valueExpr}) AS revenue
           FROM orders ${where}
            AND created_at >= CURRENT_DATE - make_interval(days => $${params.length + 1})::interval + interval '1 day'
          GROUP BY 1
       ) x ON x.day = d::date
      ORDER BY d`,
    [...params, days]
  );
  return rows.map((r) => ({ day: r.day, orders: r.orders, revenue: Math.round(r.revenue * 100) / 100 }));
}

// Répartition par heure de la journée (heures de pointe)
async function hourly({ where, params }, days) {
  const { rows } = await pool.query(
    `SELECT EXTRACT(HOUR FROM created_at)::int AS hour, COUNT(*)::int AS orders
       FROM orders ${where}
        AND created_at >= CURRENT_DATE - make_interval(days => $${params.length + 1})::interval + interval '1 day'
      GROUP BY 1 ORDER BY 1`,
    [...params, days]
  );
  const byHour = Array.from({ length: 24 }, (_, h) => ({ hour: h, orders: 0 }));
  rows.forEach((r) => { byHour[r.hour].orders = r.orders; });
  return byHour;
}

// Totaux génériques (CA = commandes livrées uniquement)
async function totals({ whereBase, params, revenueExpr }) {
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int                                                        AS orders_all,
            COUNT(*) FILTER (WHERE status IN ('Livrée','Déposée'))::int          AS delivered,
            COUNT(*) FILTER (WHERE status = 'Annulée')::int                      AS cancelled,
            COALESCE(SUM(${revenueExpr}) FILTER (WHERE status IN ('Livrée','Déposée')), 0)::float AS revenue,
            COALESCE(SUM(${revenueExpr}) FILTER (WHERE status IN ('Livrée','Déposée') AND created_at::date = CURRENT_DATE), 0)::float AS revenue_today,
            COALESCE(SUM(${revenueExpr}) FILTER (WHERE status IN ('Livrée','Déposée') AND created_at >= CURRENT_DATE - interval '6 days'), 0)::float AS revenue_7,
            COALESCE(SUM(${revenueExpr}) FILTER (WHERE status IN ('Livrée','Déposée') AND created_at >= CURRENT_DATE - interval '29 days'), 0)::float AS revenue_30,
            COALESCE(AVG(${revenueExpr}) FILTER (WHERE status IN ('Livrée','Déposée')), 0)::float AS avg_value
       FROM orders ${whereBase}`,
    params
  );
  const t = rows[0];
  const round = (n) => Math.round(n * 100) / 100;
  return {
    orders: t.orders_all,
    delivered: t.delivered,
    cancelled: t.cancelled,
    cancelRate: t.orders_all ? Math.round((t.cancelled / t.orders_all) * 100) : 0,
    revenue: round(t.revenue),
    revenueToday: round(t.revenue_today),
    revenue7: round(t.revenue_7),
    revenue30: round(t.revenue_30),
    avgValue: round(t.avg_value),
  };
}

// Top produits depuis le JSONB items (commandes livrées)
async function topProducts({ where, params }, days, limit = 8) {
  const { rows } = await pool.query(
    `SELECT item->>'name' AS name,
            SUM(COALESCE((item->>'qty')::int, 1))::int AS qty,
            SUM(COALESCE((item->>'price')::numeric, 0) * COALESCE((item->>'qty')::int, 1))::float AS revenue
       FROM orders o, jsonb_array_elements(o.items) AS item
       ${where}
        AND o.created_at >= CURRENT_DATE - make_interval(days => $${params.length + 1})::interval + interval '1 day'
      GROUP BY 1 ORDER BY qty DESC LIMIT ${Number(limit)}`,
    [...params, days]
  );
  return rows.map((r) => ({ name: r.name, qty: r.qty, revenue: Math.round(r.revenue * 100) / 100 }));
}

async function restaurantStats(restaurantId, days) {
  const scope = { where: `WHERE restaurant_id = $1 AND status IN ('Livrée','Déposée') AND is_test = false`, params: [restaurantId], valueExpr: '(subtotal - commission)' };
  const [series, byHour, tot, top] = await Promise.all([
    dailySeries(scope, days),
    hourly({ where: `WHERE restaurant_id = $1 AND status NOT IN ('Annulée') AND is_test = false`, params: [restaurantId] }, days),
    totals({ whereBase: 'WHERE restaurant_id = $1 AND is_test = false', params: [restaurantId], revenueExpr: '(subtotal - commission)' }),
    topProducts({ where: `WHERE o.restaurant_id = $1 AND o.status IN ('Livrée','Déposée') AND o.is_test = false`, params: [restaurantId] }, days),
  ]);
  const [{ rows: comm }, { rows: restaurantRows }] = await Promise.all([
    pool.query(
      `SELECT COALESCE(SUM(commission), 0)::float AS c FROM orders
        WHERE restaurant_id = $1 AND status IN ('Livrée','Déposée') AND is_test = false`, [restaurantId]),
    pool.query('SELECT commission_rate::float AS rate FROM restaurants WHERE id = $1', [restaurantId]),
  ]);
  tot.commission = Math.round(comm[0].c * 100) / 100;
  tot.net = tot.revenue;
  return { role: 'restaurant', days, commissionRate: Number(restaurantRows[0]?.rate ?? 20), series, byHour, totals: tot, topProducts: top };
}

async function driverStats(driverId, days) {
  const scope = { where: `WHERE courier_id = $1 AND status IN ('Livrée','Déposée') AND is_test = false`, params: [driverId], valueExpr: 'courier_fee' };
  const [series, byHour, tot] = await Promise.all([
    dailySeries(scope, days),
    hourly({ where: `WHERE courier_id = $1 AND status IN ('Livrée','Déposée') AND is_test = false`, params: [driverId] }, days),
    totals({ whereBase: 'WHERE courier_id = $1 AND is_test = false', params: [driverId], revenueExpr: 'courier_fee' }),
  ]);
  const { rows: rt } = await pool.query(
    `SELECT AVG(courier_rating)::float AS avg, COUNT(courier_rating)::int AS n FROM reviews WHERE courier_id = $1 AND courier_rating IS NOT NULL`, [driverId]);
  tot.avgRating = rt[0].avg ? Math.round(rt[0].avg * 10) / 10 : null;
  tot.ratingCount = rt[0].n;
  return { role: 'driver', days, series, byHour, totals: tot };
}

async function adminStats(days) {
  const scope = { where: `WHERE status IN ('Livrée','Déposée') AND is_test = false`, params: [], valueExpr: 'total' };
  const [series, byHour, tot, top, topRestos] = await Promise.all([
    dailySeries(scope, days),
    hourly({ where: `WHERE status NOT IN ('Annulée') AND is_test = false`, params: [] }, days),
    totals({ whereBase: 'WHERE is_test = false', params: [], revenueExpr: 'total' }),
    topProducts({ where: `WHERE o.status IN ('Livrée','Déposée') AND o.is_test = false`, params: [] }, days),
    pool.query(
      `SELECT restaurant_name AS name, COUNT(*)::int AS orders, COALESCE(SUM(total), 0)::float AS revenue
         FROM orders
        WHERE status IN ('Livrée','Déposée') AND is_test = false
          AND created_at >= CURRENT_DATE - make_interval(days => $1)::interval + interval '1 day'
        GROUP BY 1 ORDER BY revenue DESC LIMIT 8`,
      [days]
    ).then(({ rows }) => rows.map((r) => ({ name: r.name, orders: r.orders, revenue: Math.round(r.revenue * 100) / 100 }))),
  ]);
  const { rows: pf } = await pool.query(
    `SELECT COALESCE(SUM(total - (subtotal - commission) - courier_fee), 0)::float AS r FROM orders
      WHERE status IN ('Livrée','Déposée') AND is_test = false`);
  tot.platformRevenue = Math.round(pf[0].r * 100) / 100;
  return { role: 'admin', days, series, byHour, totals: tot, topProducts: top, topRestaurants: topRestos };
}

// ── Export CSV des commandes (périmètre selon le rôle) ─────────────────────
// Format Excel FR : séparateur « ; », BOM UTF-8, décimales à virgule.
function csvCell(v) {
  const raw = String(v ?? '');
  const s = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const frNum = (n) => Number(n || 0).toFixed(2).replace('.', ',');

router.get('/export', requireRole('restaurant', 'driver'), asyncHandler(async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 365);
  const { role } = req.user;

  let where, params;
  if (role === 'restaurant') {
    if (!req.user.restaurantId) return res.status(400).json({ error: 'Aucun restaurant associé à ce compte.' });
    where = 'WHERE o.restaurant_id = $1'; params = [req.user.restaurantId];
  } else if (role === 'driver') {
    where = `WHERE o.courier_id = $1 AND o.status IN ('Livrée','Déposée')`; params = [req.user.id];
  } else {
    where = ''; params = []; // admin : tout
  }

  const cond = `${where ? `${where} AND` : 'WHERE'} o.is_test = false AND o.created_at >= CURRENT_DATE - make_interval(days => $${params.length + 1})::interval + interval '1 day'`;
  const { rows } = await pool.query(
    `SELECT o.*, cu.name AS courier_name FROM orders o
       LEFT JOIN users cu ON cu.id = o.courier_id
      ${cond}
      ORDER BY o.created_at DESC
      LIMIT 20000`,
    [...params, days]
  );

  const payLabel = { cash: 'Espèces', card_delivery: 'Carte à la livraison', card_online: 'Carte en ligne' };
  const header = role === 'driver'
    ? ['Code', 'Date', 'Restaurant', 'Mode', 'Statut', 'Gain (EUR)']
    : ['Code', 'Date', 'Restaurant', 'Client', 'Mode', 'Statut', 'Sous-total', 'Taux commission (%)', 'Commission Livrici', 'Net restaurant', 'Livraison', 'Pourboire', 'Part livreur', 'Remise', 'Total (EUR)', 'Paiement', 'Payé', 'Livreur'];

  const lines = rows.map((o) => {
    const date = new Date(o.created_at).toLocaleString('fr-FR');
    if (role === 'driver') {
      return [o.code, date, o.restaurant_name, o.mode === 'delivery' ? 'Livraison' : 'Retrait', o.status, frNum(o.courier_fee)];
    }
    return [
      o.code, date, o.restaurant_name, o.customer_name,
      o.mode === 'delivery' ? 'Livraison' : 'Retrait', o.status,
      frNum(o.subtotal), frNum(o.commission_rate), frNum(o.commission), frNum(Number(o.subtotal) - Number(o.commission || 0)),
      frNum(o.delivery), frNum(o.tip), frNum(o.courier_fee), frNum(o.promo_discount), frNum(o.total),
      payLabel[o.payment_method] || 'Espèces', o.paid ? 'Oui' : 'Non', o.courier_name || '',
    ];
  });

  const csv = '\uFEFF' + [header, ...lines].map((row) => row.map(csvCell).join(';')).join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="livrici-commandes-${days}j.csv"`);
  res.send(csv);
}));

export default router;
