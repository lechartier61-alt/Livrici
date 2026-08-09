// Les 14 allergènes à déclaration obligatoire (annexe II du règlement UE n°1169/2011 « INCO »).
export const ALLERGENS = [
  { id: 'gluten',        label: 'Gluten',         hint: 'blé, seigle, orge, avoine…' },
  { id: 'crustaces',     label: 'Crustacés',      hint: 'crevettes, crabe, homard…' },
  { id: 'oeufs',         label: 'Œufs',           hint: '' },
  { id: 'poissons',      label: 'Poissons',       hint: '' },
  { id: 'arachides',     label: 'Arachides',      hint: 'cacahuètes' },
  { id: 'soja',          label: 'Soja',           hint: '' },
  { id: 'lait',          label: 'Lait',           hint: 'lactose inclus' },
  { id: 'fruits-coque',  label: 'Fruits à coque', hint: 'amandes, noix, noisettes…' },
  { id: 'celeri',        label: 'Céleri',         hint: '' },
  { id: 'moutarde',      label: 'Moutarde',       hint: '' },
  { id: 'sesame',        label: 'Sésame',         hint: '' },
  { id: 'sulfites',      label: 'Sulfites',       hint: 'SO₂ > 10 mg/kg' },
  { id: 'lupin',         label: 'Lupin',          hint: '' },
  { id: 'mollusques',    label: 'Mollusques',     hint: 'moules, huîtres, calamars…' },
];

const BY_ID = Object.fromEntries(ALLERGENS.map((a) => [a.id, a]));

/** ['gluten','lait'] → 'Gluten, Lait' */
export function allergenLabels(ids = []) {
  return ids.map((id) => BY_ID[id]?.label).filter(Boolean).join(', ');
}
