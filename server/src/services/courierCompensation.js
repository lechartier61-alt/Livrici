/**
 * Rémunération de base du livreur pour une nouvelle commande :
 * 100 % des frais de livraison + 100 % du pourboire.
 * Le bonus super-livreur est ajouté séparément lors de l'attribution.
 */
export function calculateBaseCourierFee(deliveryFee, tip = 0) {
  const deliveryCents = Math.max(0, Math.round((Number(deliveryFee) || 0) * 100));
  const tipCents = Math.max(0, Math.round((Number(tip) || 0) * 100));
  return (deliveryCents + tipCents) / 100;
}
