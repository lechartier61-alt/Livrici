// Génère et imprime un reçu client à partir d'une commande.
export function printOrderReceipt(order) {
  if (!order) return;
  const euro = (n) => `${Number(n || 0).toFixed(2)} €`;
  const items = (order.items || []).map((it) => {
    const opts = (it.selectedOptions || []).flatMap((g) => (g.choices || []).map((c) => c.name)).filter(Boolean);
    return `<tr><td>${it.qty}×</td><td>${escapeHtml(it.name)}${opts.length ? `<br><small>${escapeHtml(opts.join(', '))}</small>` : ''}</td><td style="text-align:right">${euro((Number(it.price) || 0) * (Number(it.qty) || 1))}</td></tr>`;
  }).join('');
  const line = (label, value) => `<tr><td colspan="2">${label}</td><td style="text-align:right">${value}</td></tr>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Reçu ${escapeHtml(order.code)}</title>
    <style>body{font-family:system-ui,Arial,sans-serif;max-width:340px;margin:0 auto;padding:16px;color:#1a1a1a}
    h2{text-align:center;margin:0 0 2px}table{width:100%;border-collapse:collapse;font-size:13px}
    td{padding:3px 0;vertical-align:top}hr{border:none;border-top:1px dashed #bbb;margin:10px 0}
    .tot td{font-weight:700;font-size:15px}small{color:#666}.muted{color:#666;text-align:center;font-size:12px}</style>
    </head><body>
    <h2>Livrici</h2>
    <p class="muted">Reçu — commande ${escapeHtml(order.code)}<br>${new Date(order.createdAt).toLocaleString('fr-FR')}</p>
    <hr><div style="font-weight:600">${escapeHtml(order.restaurantName || '')}</div>
    <table>${items}</table><hr>
    <table>
      ${line('Sous-total', euro(order.subtotal))}
      ${Number(order.delivery) > 0 ? line('Livraison', euro(order.delivery)) : ''}
      ${Number(order.tip) > 0 ? line('Pourboire', euro(order.tip)) : ''}
      ${Number(order.serviceFee) > 0 ? line('Frais de service', euro(order.serviceFee)) : ''}
      ${Number(order.promoDiscount) > 0 ? line(`Promo${order.promoCode ? ` (${escapeHtml(order.promoCode)})` : ''}`, '−' + euro(order.promoDiscount)) : ''}
      <tr class="tot">${`<td colspan="2">TOTAL</td><td style="text-align:right">${euro(order.total)}</td>`}</tr>
    </table><hr>
    <div>${order.mode === 'delivery' ? 'Livraison' : 'Retrait sur place'}${order.address ? ` — ${escapeHtml(order.address)}` : ''}</div>
    <div>${escapeHtml(order.customerName || '')}</div>
    <div class="muted" style="margin-top:8px">Paiement : ${paymentLabel(order)}</div>
    <hr><p class="muted">Merci pour votre commande !</p></body></html>`;
  const w = window.open('', '_blank', 'width=380,height=680');
  if (w) { w.opener = null; w.document.write(html); w.document.close(); w.focus(); setTimeout(() => w.print(), 100); }
}

function paymentLabel(order) {
  if (order.paymentMethod === 'card_online') return order.paid ? 'Carte en ligne (payé)' : 'Carte en ligne';
  if (order.paymentMethod === 'card_delivery') return 'Carte à la livraison';
  return 'Espèces à la livraison';
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
