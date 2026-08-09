import { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { euro } from '../services/format.js';

// ─────────────────────────────────────────────────────────────────────────────
//  Panneau de statistiques partagé (admin / restaurant / livreur).
//  Les chiffres viennent de /api/stats (agrégation SQL sur TOUT l'historique),
//  le serveur adapte le contenu au rôle connecté.
// ─────────────────────────────────────────────────────────────────────────────

const PERIODS = [
  { days: 7, label: '7 jours' },
  { days: 30, label: '30 jours' },
  { days: 90, label: '90 jours' },
];

export default function StatsPanel() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  async function exportCsv() {
    if (exporting) return;
    setExporting(true);
    try { await api.downloadOrdersCsv(days); }
    catch (err) { setError(err.message || 'Export impossible.'); }
    finally { setExporting(false); }
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError('');
    api.stats(days)
      .then((d) => { if (!cancelled) setData(d); })
      .catch((err) => { if (!cancelled) setError(err.message || 'Statistiques indisponibles.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [days]);

  const isDriver = data?.role === 'driver';
  const isRestaurant = data?.role === 'restaurant';
  const moneyLabel = isDriver ? 'Gains' : isRestaurant ? 'Net restaurant' : 'CA';

  return (
    <section className="panel">
      <header className="panel__header" style={{ flexWrap: 'wrap', gap: '10px' }}>
        <h2>Statistiques</h2>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {PERIODS.map((p) => (
            <button key={p.days} type="button" className={days === p.days ? 'primary' : 'ghost'} style={{ minHeight: '32px', padding: '0 12px', fontSize: '13px' }} onClick={() => setDays(p.days)}>
              {p.label}
            </button>
          ))}
          <button type="button" className="ghost" style={{ minHeight: '32px', padding: '0 12px', fontSize: '13px' }} onClick={exportCsv} disabled={exporting}>
            {exporting ? 'Export…' : '⬇ Export CSV'}
          </button>
        </div>
      </header>

      {loading && <p className="muted">Chargement des statistiques…</p>}
      {error && <p style={{ color: 'var(--danger)' }}>{error}</p>}

      {data && !loading && (
        <div style={{ display: 'grid', gap: '20px' }}>
          {/* Cartes de synthèse (tout l'historique) */}
          <div className="stats-grid">
            <article className="stat-card"><span>{moneyLabel} total</span><strong>{euro(data.totals.revenue)}</strong></article>
            <article className="stat-card"><span>Aujourd'hui</span><strong>{euro(data.totals.revenueToday)}</strong></article>
            <article className="stat-card"><span>7 derniers jours</span><strong>{euro(data.totals.revenue7)}</strong></article>
            <article className="stat-card"><span>30 derniers jours</span><strong>{euro(data.totals.revenue30)}</strong></article>
            <article className="stat-card"><span>{isDriver ? 'Courses livrées' : 'Commandes livrées'}</span><strong>{data.totals.delivered}</strong></article>
            <article className="stat-card"><span>{isDriver ? 'Gain moyen / course' : 'Panier moyen'}</span><strong>{euro(data.totals.avgValue)}</strong></article>
            {!isDriver && <article className="stat-card"><span>Taux d'annulation</span><strong>{data.totals.cancelRate}%</strong></article>}
            {data.totals.commission != null && data.role === 'restaurant' && (
              <article className="stat-card"><span>Commission Livrici</span><strong>−{euro(data.totals.commission)}</strong></article>
            )}
            {isRestaurant && data.commissionRate != null && (
              <article className="stat-card"><span>Taux actuel · nouvelles commandes</span><strong>{Number(data.commissionRate).toLocaleString('fr-FR')} %</strong></article>
            )}
            {data.totals.platformRevenue != null && (
              <article className="stat-card"><span>Revenus Livrici</span><strong>{euro(data.totals.platformRevenue)}</strong></article>
            )}
            {isDriver && data.totals.avgRating != null && (
              <article className="stat-card"><span>Note moyenne</span><strong>⭐ {data.totals.avgRating} ({data.totals.ratingCount})</strong></article>
            )}
          </div>

          <BarChart
            title={`${moneyLabel} par jour (${data.days} j)`}
            bars={data.series.map((s) => ({ label: shortDay(s.day), value: s.revenue, hint: `${fullDay(s.day)} — ${euro(s.revenue)} · ${s.orders} commande${s.orders > 1 ? 's' : ''}` }))}
            format={(v) => euro(v)}
          />

          <BarChart
            title={`Heures de pointe (${isDriver ? 'livraisons' : 'commandes'}, ${data.days} j)`}
            bars={data.byHour.map((h) => ({ label: h.hour % 3 === 0 ? `${h.hour}h` : '', value: h.orders, hint: `${h.hour}h–${h.hour + 1}h : ${h.orders}` }))}
            format={(v) => `${v}`}
            color="var(--green, #27ae60)"
          />

          {(data.topProducts?.length > 0 || data.topRestaurants?.length > 0) && (
            <div style={{ display: 'grid', gap: '16px', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
              {data.topRestaurants?.length > 0 && (
                <TopList title="Top restaurants" rows={data.topRestaurants.map((r) => ({ name: r.name, right: euro(r.revenue), sub: `${r.orders} commandes` }))} />
              )}
              {data.topProducts?.length > 0 && (
                <TopList title="Produits les plus vendus" rows={data.topProducts.map((p) => ({ name: p.name, right: `×${p.qty}`, sub: euro(p.revenue) }))} />
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Graphique en barres pur CSS — léger et sans dépendance */
function BarChart({ title, bars, format, color = 'var(--primary)' }) {
  const max = Math.max(...bars.map((b) => b.value), 0.01);
  const peak = bars.reduce((best, b) => (b.value > best.value ? b : best), bars[0] || { value: 0 });
  return (
    <div>
      <p style={{ fontWeight: 700, fontSize: '14px', margin: '0 0 4px' }}>{title}</p>
      {peak?.value > 0 && <p className="muted" style={{ fontSize: '12px', margin: '0 0 8px' }}>Pic : {peak.hint || format(peak.value)}</p>}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: '120px', padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
        {bars.map((b, i) => (
          <div key={i} title={b.hint} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%', minWidth: 0 }}>
            <div style={{
              height: `${Math.max(b.value > 0 ? 4 : 1, Math.round((b.value / max) * 100))}%`,
              background: b.value > 0 ? color : 'var(--line)',
              borderRadius: '3px 3px 0 0',
              opacity: b === peak && b.value > 0 ? 1 : 0.75,
              transition: 'height .3s ease',
            }} />
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: '2px', marginTop: '4px' }}>
        {bars.map((b, i) => (
          <span key={i} style={{ flex: 1, fontSize: '9px', color: 'var(--muted)', textAlign: 'center', overflow: 'hidden', whiteSpace: 'nowrap', minWidth: 0 }}>{b.label}</span>
        ))}
      </div>
    </div>
  );
}

function TopList({ title, rows }) {
  const maxRight = rows.length;
  return (
    <div style={{ border: '1px solid var(--line)', borderRadius: '12px', padding: '14px' }}>
      <p style={{ fontWeight: 700, fontSize: '14px', margin: '0 0 10px' }}>{title}</p>
      <div style={{ display: 'grid', gap: '8px' }}>
        {rows.map((r, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
            <span style={{ width: '20px', textAlign: 'right', color: 'var(--muted)', fontWeight: 700 }}>{i + 1}.</span>
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
            {r.sub && <small style={{ color: 'var(--muted)' }}>{r.sub}</small>}
            <strong>{r.right}</strong>
          </div>
        ))}
      </div>
      {maxRight === 0 && <p className="muted">Aucune donnée sur la période.</p>}
    </div>
  );
}

function shortDay(iso) {
  const d = new Date(iso);
  return `${d.getDate()}`;
}
function fullDay(iso) {
  return new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}
