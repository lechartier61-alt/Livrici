import { useMemo, useState } from 'react';
import { euro, uid } from '../services/format.js';
import { formatFileSize, saveMediaFile } from '../services/mediaStore.js';
import { useMediaSource } from './RestaurantMedia.jsx';
import { ALLERGENS } from '../services/allergens.js';

const NEW_CATEGORY_VALUE = '__new_category__';

const GROUP_TYPES = [
  { value: 'single', label: 'Choix unique' },
  { value: 'multiple', label: 'Suppléments / choix multiples' },
];

const OPTION_TEMPLATES = [
  {
    value: 'none',
    label: 'Plat simple',
    shortLabel: 'Simple',
    description: 'Nom + prix seulement, sans questions client.',
    groups: [],
  },
  {
    value: 'burger',
    label: 'Menu burger / kebab complet',
    shortLabel: 'Burger/kebab',
    description: 'Accompagnement obligatoire, sauces et suppléments.',
    groups: [
      {
        name: 'Accompagnement',
        helper: 'Choisissez-en 1.',
        type: 'single',
        required: true,
        min: 1,
        max: 1,
        choices: [
          ['Frites', 0],
          ['Salade', 0],
          ['Riz', 0],
        ],
      },
      {
        name: 'Sauces',
        helper: 'Choisissez jusqu’à 3 sauces.',
        type: 'multiple',
        required: false,
        min: 0,
        max: 3,
        choices: [
          ['Ketchup', 0],
          ['Mayonnaise', 0],
          ['Algérienne', 0],
          ['Barbecue', 0],
        ],
      },
      {
        name: 'Suppléments',
        helper: 'Ajoutez ce qui vous fait plaisir.',
        type: 'multiple',
        required: false,
        min: 0,
        max: 10,
        choices: [
          ['Cheddar', 1],
          ['Œuf', 1],
          ['Bacon', 1.5],
        ],
      },
    ],
  },
  {
    value: 'pizza',
    label: 'Pizza avec taille et suppléments',
    shortLabel: 'Pizza',
    description: 'Taille obligatoire et ingrédients en supplément.',
    groups: [
      {
        name: 'Taille',
        helper: 'Choisissez la taille.',
        type: 'single',
        required: true,
        min: 1,
        max: 1,
        choices: [
          ['Junior', 0],
          ['Senior', 3],
          ['Méga', 6],
        ],
      },
      {
        name: 'Suppléments pizza',
        helper: 'Ajoutez des ingrédients.',
        type: 'multiple',
        required: false,
        min: 0,
        max: 10,
        choices: [
          ['Fromage', 1],
          ['Champignons', 1],
          ['Poulet', 2],
          ['Merguez', 2],
        ],
      },
    ],
  },
  {
    value: 'boisson',
    label: 'Boisson avec choix du parfum',
    shortLabel: 'Boisson',
    description: 'Un choix obligatoire pour le parfum ou la canette.',
    groups: [
      {
        name: 'Parfum',
        helper: 'Choisissez une boisson.',
        type: 'single',
        required: true,
        min: 1,
        max: 1,
        choices: [
          ['Coca-Cola', 0],
          ['Oasis', 0],
          ['Ice Tea', 0],
          ['Eau', 0],
        ],
      },
    ],
  },
];

function createChoice(name = 'Nouvelle option', price = 0) {
  return { id: uid('choice'), name, price, visible: true };
}

function createOptionGroup(type = 'single', patch = {}) {
  const base = {
    id: uid('optgrp'),
    name: type === 'single' ? 'Accompagnement' : 'Suppléments',
    helper: type === 'single' ? 'Choisissez-en 1.' : 'Choisissez de 0 à 10.',
    type,
    required: type === 'single',
    min: type === 'single' ? 1 : 0,
    max: type === 'single' ? 1 : 10,
    visible: true,
    choices: [createChoice()],
  };
  return normalizeGroupPatch({ ...base, ...patch, id: uid('optgrp') }, {});
}

function createProduct(overrides = {}) {
  return {
    id: uid('prod'),
    name: 'Nouvel article',
    description: '',
    price: 0,
    visible: true,
    imageUrl: '',
    imageMediaId: '',
    imageMediaType: '',
    imageMediaName: '',
    imageMediaSize: 0,
    badge: '',
    optionGroups: [],
    ...overrides,
  };
}


function ProductPhotoField({ product, onPatch }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const photoSrc = useMediaSource(product.imageMediaId, product.imageUrl);

  async function uploadPhoto(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMessage('La photo du plat doit être une image.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const media = await saveMediaFile(file);
      onPatch({ imageMediaId: '', imageMediaType: media.type, imageMediaName: media.name, imageMediaSize: media.size, imageUrl: media.url });
      setMessage(`Photo ajoutée : ${media.name} (${formatFileSize(media.size)})`);
    } catch (error) {
      setMessage(error.message || 'Impossible d’ajouter la photo.');
    } finally {
      setBusy(false);
    }
  }

  function clearUploadedPhoto() {
    onPatch({ imageMediaId: '', imageMediaType: '', imageMediaName: '', imageMediaSize: 0 });
    setMessage('Photo uploadée retirée.');
  }

  return (
    <div className="product-photo-admin field-group wide">
      <label>Photo du plat / article</label>
      <div className="product-photo-admin__row">
        <div className="product-photo-admin__preview">
          {photoSrc ? <img loading="lazy" decoding="async" src={photoSrc} alt="Aperçu du plat" /> : <span>🍽️</span>}
        </div>
        <div className="product-photo-admin__controls">
          <input type="file" accept="image/*" onChange={(event) => uploadPhoto(event.target.files?.[0])} disabled={busy} />
          <input value={product.imageUrl || ''} onChange={(event) => onPatch({ imageUrl: event.target.value, imageMediaId: '', imageMediaType: '', imageMediaName: '', imageMediaSize: 0 })} placeholder="Ou coller une URL https://..." />
          {product.imageMediaId && <button type="button" className="ghost danger" onClick={clearUploadedPhoto}>Retirer la photo uploadée</button>}
          {product.imageMediaName && <small className="upload-help">Fichier : {product.imageMediaName} ({formatFileSize(product.imageMediaSize)})</small>}
          {message && <small className="upload-help">{message}</small>}
        </div>
      </div>
    </div>
  );
}

function cleanNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function getTemplate(key) {
  return OPTION_TEMPLATES.find((template) => template.value === key) || OPTION_TEMPLATES[0];
}

function buildTemplateGroups(key) {
  return getTemplate(key).groups.map((group) => createOptionGroup(group.type, {
    ...group,
    choices: group.choices.map(([name, price]) => createChoice(name, price)),
  }));
}

function createCategory(name = 'Nouvelle catégorie', products = []) {
  return { id: uid('cat'), name, description: '', visible: true, products };
}

function countProducts(menu) {
  return menu.reduce((total, category) => total + (category.products || []).length, 0);
}

export default function MenuEditor({ menu, setMenu, title = 'Menu' }) {
  const safeMenu = Array.isArray(menu) ? menu : [];
  const [quickDraft, setQuickDraft] = useState({ categoryId: '', categoryName: '', productName: '', productPrice: '', template: 'none', photoFile: null, photoName: '' });
  const [uploadMessage, setUploadMessage] = useState('');
  const [busyUpload, setBusyUpload] = useState('');
  const stats = useMemo(() => ({ categories: safeMenu.length, products: countProducts(safeMenu) }), [safeMenu]);
  const selectedTemplate = getTemplate(quickDraft.template);
  const selectedCategoryId = quickDraft.categoryId || safeMenu[0]?.id || NEW_CATEGORY_VALUE;

  function addCategory() {
    setMenu((current) => [...(Array.isArray(current) ? current : []), createCategory()]);
  }

  function updateCategory(catId, patch) {
    setMenu((current) => (current || []).map((cat) => (cat.id === catId ? { ...cat, ...patch } : cat)));
  }

  function deleteCategory(catId) {
    setMenu((current) => (current || []).filter((cat) => cat.id !== catId));
  }

  function addProduct(catId, overrides = {}) {
    setMenu((current) => (current || []).map((cat) => cat.id === catId ? { ...cat, products: [...(cat.products || []), createProduct(overrides)] } : cat));
  }

  function updateProduct(catId, productId, patch) {
    setMenu((current) => (current || []).map((cat) => cat.id === catId ? { ...cat, products: (cat.products || []).map((product) => product.id === productId ? { ...product, ...patch } : product) } : cat));
  }

  function deleteProduct(catId, productId) {
    setMenu((current) => (current || []).map((cat) => cat.id === catId ? { ...cat, products: (cat.products || []).filter((product) => product.id !== productId) } : cat));
  }

  function duplicateProduct(catId, product) {
    const copy = { ...product, id: uid('prod'), name: `${product.name || 'Article'} copie`, optionGroups: (product.optionGroups || []).map((group) => ({ ...group, id: uid('optgrp'), choices: (group.choices || []).map((choice) => ({ ...choice, id: uid('choice') })) })) };
    setMenu((current) => (current || []).map((cat) => cat.id === catId ? { ...cat, products: [...(cat.products || []), copy] } : cat));
  }

  function addGroup(catId, productId, type = 'single') {
    setMenu((current) => (current || []).map((cat) => cat.id === catId ? {
      ...cat,
      products: (cat.products || []).map((product) => product.id === productId ? { ...product, optionGroups: [...(product.optionGroups || []), createOptionGroup(type)] } : product),
    } : cat));
  }

  function addTemplateToProduct(catId, productId, templateKey) {
    const groups = buildTemplateGroups(templateKey);
    if (!groups.length) return;
    setMenu((current) => (current || []).map((cat) => cat.id === catId ? {
      ...cat,
      products: (cat.products || []).map((product) => product.id === productId ? { ...product, optionGroups: [...(product.optionGroups || []), ...groups] } : product),
    } : cat));
  }

  function updateGroup(catId, productId, groupId, patch) {
    setMenu((current) => (current || []).map((cat) => cat.id === catId ? {
      ...cat,
      products: (cat.products || []).map((product) => {
        if (product.id !== productId) return product;
        return { ...product, optionGroups: (product.optionGroups || []).map((group) => group.id === groupId ? normalizeGroupPatch(group, patch) : group) };
      }),
    } : cat));
  }

  function deleteGroup(catId, productId, groupId) {
    setMenu((current) => (current || []).map((cat) => cat.id === catId ? {
      ...cat,
      products: (cat.products || []).map((product) => product.id === productId ? { ...product, optionGroups: (product.optionGroups || []).filter((group) => group.id !== groupId) } : product),
    } : cat));
  }

  function addChoice(catId, productId, groupId) {
    setMenu((current) => (current || []).map((cat) => cat.id === catId ? {
      ...cat,
      products: (cat.products || []).map((product) => product.id === productId ? {
        ...product,
        optionGroups: (product.optionGroups || []).map((group) => group.id === groupId ? { ...group, choices: [...(group.choices || []), createChoice()] } : group),
      } : product),
    } : cat));
  }

  function updateChoice(catId, productId, groupId, choiceId, patch) {
    setMenu((current) => (current || []).map((cat) => cat.id === catId ? {
      ...cat,
      products: (cat.products || []).map((product) => product.id === productId ? {
        ...product,
        optionGroups: (product.optionGroups || []).map((group) => group.id === groupId ? { ...group, choices: (group.choices || []).map((choice) => choice.id === choiceId ? { ...choice, ...patch } : choice) } : group),
      } : product),
    } : cat));
  }

  function deleteChoice(catId, productId, groupId, choiceId) {
    setMenu((current) => (current || []).map((cat) => cat.id === catId ? {
      ...cat,
      products: (cat.products || []).map((product) => product.id === productId ? {
        ...product,
        optionGroups: (product.optionGroups || []).map((group) => group.id === groupId ? { ...group, choices: (group.choices || []).filter((choice) => choice.id !== choiceId) } : group),
      } : product),
    } : cat));
  }

  async function addQuickProduct(event) {
    event.preventDefault();
    const shouldCreateCategory = selectedCategoryId === NEW_CATEGORY_VALUE || !safeMenu.some((cat) => cat.id === selectedCategoryId);
    const categoryId = shouldCreateCategory ? uid('cat') : selectedCategoryId;
    const categoryName = (quickDraft.categoryName || '').trim() || 'Nouvelle catégorie';
    const productName = (quickDraft.productName || '').trim() || 'Nouvel article';
    let mediaPatch = {};
    if (quickDraft.photoFile) {
      if (!quickDraft.photoFile.type.startsWith('image/')) {
        setUploadMessage('La photo du plat doit être une image.');
        return;
      }
      setBusyUpload('quick');
      setUploadMessage('');
      try {
        const media = await saveMediaFile(quickDraft.photoFile);
        mediaPatch = { imageMediaId: '', imageMediaType: media.type, imageMediaName: media.name, imageMediaSize: media.size, imageUrl: media.url };
      } catch (error) {
        setUploadMessage(error.message || 'Impossible d’ajouter la photo du plat.');
        setBusyUpload('');
        return;
      }
      setBusyUpload('');
    }

    const product = createProduct({
      name: productName,
      price: cleanNumber(quickDraft.productPrice, 0),
      optionGroups: buildTemplateGroups(quickDraft.template),
      ...mediaPatch,
    });

    setMenu((current) => {
      const list = Array.isArray(current) ? current : [];
      if (shouldCreateCategory) return [...list, createCategory(categoryName, [product])];
      return list.map((cat) => cat.id === categoryId ? { ...cat, products: [...(cat.products || []), product] } : cat);
    });

    setQuickDraft((current) => ({ ...current, categoryId, productName: '', productPrice: '', categoryName: '', photoFile: null, photoName: '' }));
    setUploadMessage(quickDraft.photoFile ? 'Photo du plat ajoutée avec l’article.' : 'Article créé.');
    event.currentTarget.reset();
  }

  return (
    <section className="advanced-menu-editor">
      <div className="advanced-menu-editor__top">
        <div>
          <span className="menu-editor-kicker">Création rapide + réglages complets</span>
          <h2>{title}</h2>
          <p>Ajoute un plat en une ligne, puis ouvre les détails seulement si tu veux gérer description, image, accompagnements, sauces ou suppléments.</p>
        </div>
        <div className="menu-editor-stats" aria-label="Résumé du menu">
          <span><strong>{stats.categories}</strong> catégorie(s)</span>
          <span><strong>{stats.products}</strong> plat(s)</span>
        </div>
      </div>

      <form className="quick-menu-create" onSubmit={addQuickProduct}>
        <div className="quick-menu-create__header">
          <div>
            <strong>Ajouter un plat rapidement</strong>
            <p>{selectedTemplate.description}</p>
          </div>
          <button type="submit" className="primary">Créer le plat</button>
        </div>
        <div className="quick-menu-create__grid">
          <div className="field-group wide">
            <label>Catégorie</label>
            <select value={selectedCategoryId} onChange={(event) => setQuickDraft((current) => ({ ...current, categoryId: event.target.value }))}>
              {safeMenu.map((cat) => <option key={cat.id} value={cat.id}>{cat.name || 'Sans nom'}</option>)}
              <option value={NEW_CATEGORY_VALUE}>+ Nouvelle catégorie</option>
            </select>
          </div>
          {(selectedCategoryId === NEW_CATEGORY_VALUE || !safeMenu.length) && (
            <div className="field-group wide">
              <label>Nom de la nouvelle catégorie</label>
              <input value={quickDraft.categoryName} onChange={(event) => setQuickDraft((current) => ({ ...current, categoryName: event.target.value }))} placeholder="Ex : Burgers, Menus, Desserts" />
            </div>
          )}
          <div className="field-group wide">
            <label>Nom du plat</label>
            <input value={quickDraft.productName} onChange={(event) => setQuickDraft((current) => ({ ...current, productName: event.target.value }))} placeholder="Ex : Menu cheese burger" />
          </div>
          <div className="field-group">
            <label>Prix</label>
            <input type="number" min="0" step="0.1" value={quickDraft.productPrice} onChange={(event) => setQuickDraft((current) => ({ ...current, productPrice: event.target.value }))} placeholder="9.90" />
          </div>
          <div className="field-group wide">
            <label>Modèle d’options</label>
            <select value={quickDraft.template} onChange={(event) => setQuickDraft((current) => ({ ...current, template: event.target.value }))}>
              {OPTION_TEMPLATES.map((template) => <option key={template.value} value={template.value}>{template.label}</option>)}
            </select>
          </div>
          <div className="field-group wide">
            <label>Photo du plat</label>
            <input type="file" accept="image/*" disabled={busyUpload === 'quick'} onChange={(event) => { const file = event.target.files?.[0] || null; setQuickDraft((current) => ({ ...current, photoFile: file, photoName: file?.name || '' })); }} />
            {quickDraft.photoName && <small className="upload-help">Sélectionnée : {quickDraft.photoName}</small>}
          </div>
        </div>
        {uploadMessage && <p className="media-admin-message">{uploadMessage}</p>}
      </form>

      <div className="menu-editor-actions-row">
        <button type="button" className="ghost" onClick={addCategory}>Ajouter une catégorie vide</button>
        <span>Les champs avancés restent disponibles dans chaque plat.</span>
      </div>

      {!safeMenu.length && <p className="muted empty-inline">Aucune catégorie pour le moment. Utilise le formulaire rapide ci-dessus pour créer le premier plat.</p>}

      <div className="advanced-menu-editor__list">
        {safeMenu.map((cat) => (
          <article className="menu-category-editor" key={cat.id}>
            <div className="menu-category-editor__head">
              <div className="field-group wide">
                <label>Nom de catégorie</label>
                <input value={cat.name || ''} onChange={(event) => updateCategory(cat.id, { name: event.target.value })} placeholder="Ex : Burgers, Menus, Desserts" />
              </div>
              <div className="field-group wide">
                <label>Description courte</label>
                <input value={cat.description || ''} onChange={(event) => updateCategory(cat.id, { description: event.target.value })} placeholder="Optionnel" />
              </div>
              <label className="mini-toggle"><input type="checkbox" checked={cat.visible !== false} onChange={(event) => updateCategory(cat.id, { visible: event.target.checked })} /> Visible</label>
              <button type="button" className="danger" onClick={() => deleteCategory(cat.id)}>Supprimer</button>
            </div>

            <div className="product-editor-list">
              {(cat.products || []).map((product) => {
                const groups = product.optionGroups || [];
                return (
                  <section className="product-editor-v2 simplified-product-editor" key={product.id}>
                    <div className="product-core-grid">
                      <div className="field-group wide"><label>Nom du plat</label><input value={product.name || ''} onChange={(event) => updateProduct(cat.id, product.id, { name: event.target.value })} placeholder="Ex : Menu burger" /></div>
                      <div className="field-group"><label>Prix de base</label><input type="number" min="0" step="0.1" value={product.price ?? 0} onChange={(event) => updateProduct(cat.id, product.id, { price: cleanNumber(event.target.value) })} /></div>
                      <label className="mini-toggle product-visibility"><input type="checkbox" checked={product.visible !== false} onChange={(event) => updateProduct(cat.id, product.id, { visible: event.target.checked })} /> Visible</label>
                      <label className="mini-toggle product-visibility" title="L'article reste affiché mais ne peut plus être commandé"><input type="checkbox" checked={Boolean(product.soldOut)} onChange={(event) => updateProduct(cat.id, product.id, { soldOut: event.target.checked })} /> Épuisé</label>
                      <details style={{ width: '100%', marginTop: '6px' }}>
                        <summary style={{ cursor: 'pointer', fontSize: '12.5px', fontWeight: 600, color: 'var(--muted)' }}>
                          ⚠ Allergènes {(product.allergens || []).length ? `(${product.allergens.length})` : '(aucun déclaré)'}
                        </summary>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '8px 0 2px' }}>
                          {ALLERGENS.map((a) => {
                            const active = (product.allergens || []).includes(a.id);
                            return (
                              <button type="button" key={a.id} title={a.hint}
                                onClick={() => {
                                  const cur = product.allergens || [];
                                  const next = active ? cur.filter((x) => x !== a.id) : [...cur, a.id];
                                  updateProduct(cat.id, product.id, { allergens: next, allergensReviewed: false });
                                }}
                                style={{
                                  fontSize: '12px', padding: '4px 10px', borderRadius: '999px', cursor: 'pointer',
                                  border: `1.5px solid ${active ? 'var(--primary)' : 'var(--line)'}`,
                                  background: active ? 'var(--soft)' : 'var(--card)',
                                  fontWeight: active ? 700 : 500,
                                }}>
                                {a.label}
                              </button>
                            );
                          })}
                        </div>
                        <small className="muted" style={{ fontSize: '11.5px' }}>Les 14 allergènes à déclaration obligatoire (règlement INCO). Ils s'affichent sur votre fiche publique.</small>
                        <label className="allergen-review-check">
                          <input
                            type="checkbox"
                            checked={product.allergensReviewed === true}
                            onChange={(event) => updateProduct(cat.id, product.id, { allergensReviewed: event.target.checked })}
                          />
                          <span>J’ai vérifié la composition : la liste ci-dessus est complète, même lorsqu’aucun allergène n’est sélectionné.</span>
                        </label>
                      </details>
                      <div className="product-editor-v2__actions">
                        <button type="button" className="ghost" onClick={() => duplicateProduct(cat.id, product)}>Dupliquer</button>
                        <button type="button" className="danger" onClick={() => deleteProduct(cat.id, product.id)}>Supprimer</button>
                      </div>
                    </div>

                    <details className="product-details-box">
                      <summary>Infos avancées du plat</summary>
                      <div className="product-details-box__grid">
                        <div className="field-group wide"><label>Description</label><input value={product.description || ''} onChange={(event) => updateProduct(cat.id, product.id, { description: event.target.value })} placeholder="Burger + frites fraîches" /></div>
                        <ProductPhotoField product={product} onPatch={(patch) => updateProduct(cat.id, product.id, patch)} />
                        <div className="field-group"><label>Badge</label><input value={product.badge || ''} onChange={(event) => updateProduct(cat.id, product.id, { badge: event.target.value })} placeholder="Populaire" /></div>
                      </div>
                    </details>

                    <details className="product-details-box option-details-box">
                      <summary>Options, accompagnements et suppléments <span>{groups.length ? `${groups.length} groupe(s)` : 'facultatif'}</span></summary>
                      <div className="option-groups-editor">
                        <div className="option-groups-editor__head">
                          <div>
                            <strong>Options du plat</strong>
                            <p>Ajoute un modèle complet ou crée tes groupes à la main.</p>
                          </div>
                          <div className="button-row compact">
                            {OPTION_TEMPLATES.filter((template) => template.value !== 'none').map((template) => (
                              <button type="button" className="ghost" key={template.value} onClick={() => addTemplateToProduct(cat.id, product.id, template.value)}>+ {template.shortLabel}</button>
                            ))}
                            <button type="button" className="ghost" onClick={() => addGroup(cat.id, product.id, 'single')}>+ Choix unique</button>
                            <button type="button" className="ghost" onClick={() => addGroup(cat.id, product.id, 'multiple')}>+ Multiple</button>
                          </div>
                        </div>

                        {!groups.length && <p className="muted">Aucune option. Le plat sera ajouté directement au panier.</p>}

                        {groups.map((group) => (
                          <div className="option-group-card" key={group.id}>
                            <div className="option-group-card__grid">
                              <div className="field-group wide"><label>Titre option</label><input value={group.name || ''} onChange={(event) => updateGroup(cat.id, product.id, group.id, { name: event.target.value })} placeholder="Accompagnement" /></div>
                              <div className="field-group"><label>Type</label><select value={group.type || 'single'} onChange={(event) => updateGroup(cat.id, product.id, group.id, { type: event.target.value })}>{GROUP_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select></div>
                              <label className="mini-toggle"><input type="checkbox" checked={group.required !== false} onChange={(event) => updateGroup(cat.id, product.id, group.id, { required: event.target.checked, min: event.target.checked ? Math.max(1, cleanNumber(group.min, 1)) : 0 })} /> Obligatoire</label>
                              <label className="mini-toggle"><input type="checkbox" checked={group.visible !== false} onChange={(event) => updateGroup(cat.id, product.id, group.id, { visible: event.target.checked })} /> Visible</label>
                              <div className="field-group wide"><label>Texte aide</label><input value={group.helper || ''} onChange={(event) => updateGroup(cat.id, product.id, group.id, { helper: event.target.value })} placeholder="Choisissez-en 1." /></div>
                              <div className="field-group"><label>Minimum</label><input type="number" min="0" max="10" value={group.min ?? 0} onChange={(event) => updateGroup(cat.id, product.id, group.id, { min: cleanNumber(event.target.value) })} /></div>
                              <div className="field-group"><label>Maximum</label><input type="number" min="1" max="10" value={group.max ?? (group.type === 'single' ? 1 : 10)} onChange={(event) => updateGroup(cat.id, product.id, group.id, { max: cleanNumber(event.target.value, 1) })} /></div>
                              <button type="button" className="danger" onClick={() => deleteGroup(cat.id, product.id, group.id)}>Supprimer option</button>
                            </div>

                            <div className="option-choice-list">
                              {(group.choices || []).map((choice) => (
                                <div className="option-choice-row" key={choice.id}>
                                  <input value={choice.name || ''} onChange={(event) => updateChoice(cat.id, product.id, group.id, choice.id, { name: event.target.value })} placeholder="Nom" />
                                  <input type="number" step="0.1" value={choice.price ?? 0} onChange={(event) => updateChoice(cat.id, product.id, group.id, choice.id, { price: cleanNumber(event.target.value) })} title="Prix en plus" />
                                  <span>{euro(choice.price || 0)}</span>
                                  <label><input type="checkbox" checked={choice.visible !== false} onChange={(event) => updateChoice(cat.id, product.id, group.id, choice.id, { visible: event.target.checked })} /> visible</label>
                                  <button type="button" className="danger" onClick={() => deleteChoice(cat.id, product.id, group.id, choice.id)}>×</button>
                                </div>
                              ))}
                              <button type="button" className="ghost" onClick={() => addChoice(cat.id, product.id, group.id)}>Ajouter une ligne d’option</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </details>
                  </section>
                );
              })}
            </div>

            <button type="button" className="ghost" onClick={() => addProduct(cat.id)}>Ajouter un plat vide</button>
          </article>
        ))}
      </div>
    </section>
  );
}

function normalizeGroupPatch(group, patch) {
  const next = { ...group, ...patch };
  if (patch.type === 'single') {
    next.required = true;
    next.max = 1;
    next.min = next.required === false ? 0 : 1;
    next.helper = next.helper || 'Choisissez-en 1.';
  }
  if (patch.type === 'multiple') {
    next.required = false;
    next.max = Math.min(10, Math.max(1, cleanNumber(next.max, 10)));
    next.min = Math.min(next.max, Math.max(0, cleanNumber(next.min, 0)));
    next.helper = next.helper || `Choisissez de ${next.min} à ${next.max}.`;
  }
  if (patch.max !== undefined) next.max = Math.min(10, Math.max(1, cleanNumber(patch.max, 1)));
  if (patch.min !== undefined) next.min = Math.max(0, Math.min(cleanNumber(patch.min, 0), cleanNumber(next.max, 10)));
  if (next.type === 'single') next.max = 1;
  return next;
}
