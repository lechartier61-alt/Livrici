// ─────────────────────────────────────────────────────────────────────────────
//  Pricing serveur — recalcule TOUS les prix à partir du menu en base.
//  Principe : on ne fait JAMAIS confiance au prix envoyé par le client.
//  Le client n'envoie que des identifiants (produit + options choisies) ;
//  le montant facturé est dérivé uniquement des données de référence du menu.
// ─────────────────────────────────────────────────────────────────────────────

/** Index { productId -> product } construit depuis le menu JSONB du restaurant. */
function indexMenu(menu = []) {
  const map = new Map();
  for (const cat of Array.isArray(menu) ? menu : []) {
    for (const product of cat?.products || []) {
      if (product?.id != null) map.set(String(product.id), product);
    }
  }
  return map;
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  throw err;
}

/** Valide les contraintes et reconstruit les options depuis le menu serveur. */
function computeTrustedOptions(product, selectedOptions = []) {
  const submitted = Array.isArray(selectedOptions) ? selectedOptions : [];
  const submittedByGroup = new Map();
  for (const group of submitted) {
    // Le front utilise groupId. `id` reste accepté pour les anciens paniers.
    const groupId = String(group?.groupId ?? group?.id ?? '');
    if (!groupId || submittedByGroup.has(groupId)) badRequest('Options de commande invalides.');
    submittedByGroup.set(groupId, group);
  }

  const canonical = [];
  let total = 0;
  const visibleGroups = (product.optionGroups || []).filter((g) => g?.visible !== false);
  const knownGroupIds = new Set(visibleGroups.map((g) => String(g.id)));
  for (const submittedId of submittedByGroup.keys()) {
    if (!knownGroupIds.has(submittedId)) badRequest('Une option choisie n’est plus disponible. Actualisez votre panier.');
  }

  for (const refGroup of visibleGroups) {
    const groupId = String(refGroup.id);
    const selected = submittedByGroup.get(groupId);
    const rawChoices = Array.isArray(selected?.choices) ? selected.choices : [];
    const selectedIds = rawChoices.map((c) => String(c?.id || '')).filter(Boolean);
    const uniqueIds = [...new Set(selectedIds)];
    if (uniqueIds.length !== selectedIds.length) badRequest(`« ${refGroup.name} » contient un choix en double.`);

    const type = refGroup.type === 'multiple' ? 'multiple' : 'single';
    const max = type === 'single' ? 1 : Math.max(1, Math.min(20, Number(refGroup.max || 10)));
    const min = refGroup.required === false
      ? Math.max(0, Math.min(max, Number(refGroup.min || 0)))
      : Math.max(1, Math.min(max, Number(refGroup.min || 1)));
    if (uniqueIds.length < min) badRequest(`${refGroup.name} : choisissez au moins ${min} option${min > 1 ? 's' : ''}.`);
    if (uniqueIds.length > max) badRequest(`${refGroup.name} : maximum ${max} choix.`);

    const choicesById = new Map(
      (refGroup.choices || []).filter((c) => c?.visible !== false).map((c) => [String(c.id), c])
    );
    const canonicalChoices = uniqueIds.map((id) => {
      const choice = choicesById.get(id);
      if (!choice) badRequest('Une option choisie n’est plus disponible. Actualisez votre panier.');
      const price = Number(choice.price || 0);
      if (!Number.isFinite(price) || price < 0) badRequest('Le prix d’une option est invalide.');
      total += price;
      return { id, name: String(choice.name || 'Option'), price: Math.round(price * 100) / 100 };
    });
    if (canonicalChoices.length) {
      canonical.push({ groupId, groupName: String(refGroup.name || 'Options'), type, choices: canonicalChoices });
    }
  }

  return { selectedOptions: canonical, total: Math.round(total * 100) / 100 };
}

/**
 * Recalcule chaque ligne à partir du menu serveur.
 * @returns {{ items: Array, subtotal: number }} items contient le prix unitaire RÉEL.
 * @throws {Error} (status 400) si un produit commandé n'existe plus au menu.
 */
export function computeServerItems(restaurant, items = []) {
  const index = indexMenu(restaurant?.menu);
  const computed = [];
  let subtotal = 0;

  for (const it of Array.isArray(items) ? items : []) {
    const product = index.get(String(it?.id));
    if (!product) {
      const err = new Error('Un article n’est plus disponible. Actualisez votre panier.');
      err.status = 400;
      throw err;
    }
    if (product.visible === false) badRequest(`« ${product.name} » n’est plus disponible.`);
    if (product.soldOut) {
      const err = new Error(`« ${product.name} » est épuisé. Retirez-le de votre panier.`);
      err.status = 400;
      throw err;
    }
    const qty = Math.max(1, Math.min(99, Math.floor(Number(it.qty) || 1)));
    const base = Number(product.price || 0);
    if (!Number.isFinite(base) || base < 0) badRequest(`Le prix de « ${product.name} » est invalide.`);
    const trusted = computeTrustedOptions(product, it.selectedOptions);
    const unitPrice = Math.round((base + trusted.total) * 100) / 100;

    subtotal += unitPrice * qty;
    computed.push({
      id: String(product.id),
      name: product.name,                       // nom de référence serveur
      qty,
      price: unitPrice,                         // prix unitaire RÉEL (base + options validées)
      selectedOptions: trusted.selectedOptions,
      lineId: typeof it.lineId === 'string' ? it.lineId.slice(0, 120) : undefined,
    });
  }

  return { items: computed, subtotal: Math.round(subtotal * 100) / 100 };
}
