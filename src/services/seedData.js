// ─────────────────────────────────────────────────────────────────────────────
// SEED DATA — Restaurants réels de livrici.com (scrappé le 28/05/2026)
// Photos : URLs directes depuis le CDN UploadThing (gmb2mezqxh.ufs.sh)
// Usage : importer et appeler seedRestaurants(actions) depuis l'admin
// ─────────────────────────────────────────────────────────────────────────────

// Shorthand pour construire les URLs d'images CDN
const CDN = (path) => `https://gmb2mezqxh.ufs.sh/f/${path}`;
const UBER = (path) => `https://tb-static.uber.com/prod/image-proc/processed_images/${path}/70aa2a4db7f990373ca9c376323e3dea.jpeg`;
const UBER2 = (path) => `https://tb-static.uber.com/prod/image-proc/processed_images/${path}/a19bb09692310dfd41e49a96c424b3a6.jpeg`;

function p(name, price, desc = '', imageUrl = '') {
  return { name, price, description: desc, imageUrl };
}

export const SEED_RESTAURANTS = [
  // ── 1. BUFF-ET ───────────────────────────────────────────────────────────
  {
    slug: 'buff-et',
    name: 'BUFF-ET',
    subtitle: 'Cuisine orientale & grill turc',
    categoriesText: 'Salade · Oriental',
    address: '9 Avenue Georges Pompidou, Vannes',
    eta: '10–30 min',
    minOrder: 20,
    deliveryFee: 0,
    rating: 4.8,
    coverUrl: CDN('hFiUnpdW9eq1h51ckLdW9eq1TbXptEsna4ZVuF3K6oHz2Dfw'),
    logoUrl:  CDN('hFiUnpdW9eq1gJ1wWlPj8vxkpPGtCqVmzLrgWKAsXEhBuf9b'),
    schedule: {
      0: { open: true,  slots: [{ open: '11:00', close: '16:00' }, { open: '16:00', close: '22:00' }] },
      1: { open: false, slots: [] },
      2: { open: true,  slots: [{ open: '11:30', close: '14:30' }, { open: '18:30', close: '22:00' }] },
      3: { open: true,  slots: [{ open: '18:30', close: '22:00' }] },
      4: { open: true,  slots: [{ open: '11:30', close: '14:30' }, { open: '18:30', close: '22:00' }] },
      5: { open: true,  slots: [{ open: '11:30', close: '14:30' }, { open: '18:30', close: '23:00' }] },
      6: { open: true,  slots: [{ open: '11:30', close: '14:30' }, { open: '18:30', close: '23:00' }] },
    },
    menu: [
      { categoryName: 'Les Formules', products: [
        { name: 'Formule 1', price: 22.50, description: 'Sauté de bœuf, riz ou boulgour, dessert au choix', imageUrl: CDN('hFiUnpdW9eq1KOwtrjyIfRsMtZBV8xlOhaLXEvAP7YD0oTU1') },
        { name: 'Formule 2', price: 21.00, description: 'Poulet, boulgour ou riz, dessert au choix', imageUrl: CDN('hFiUnpdW9eq1wvgoqkGi3A0ehYjasHt2Vy1GPovzXk7CQEgr') },
        { name: 'Formule 3', price: 19.00, description: 'Poulet, boulgour ou riz, dessert au choix' },
      ]},
      { categoryName: 'Entrées - Mezzé', products: [
        p('Humus', 4.50, 'Purée de pois chiches, tahini, citron et huile d\'olive'),
        p('Patlican Ezmesi', 4.50, 'Aubergine grillée, yaourt, ail et huile d\'olive'),
        p('Corba', 6.00, 'Soupe maison, variant selon le jour'),
        p('Cig Kofte', 4.50, 'Boulgour fin, tomates, épices piquantes et herbes fraîches'),
        { name: 'Cacik', price: 4.50, description: 'Yaourt frais au concombre, ail, menthe et aneth', imageUrl: CDN('hFiUnpdW9eq1jQOpkeF3EKzw8GHT1BiSbcURq92tZXsJxguA') },
        { name: 'Ezme', price: 4.50, description: 'Tomates concassées, piments verts, oignons, persil et citron', imageUrl: CDN('hFiUnpdW9eq12DGhjogk753RYcLgTFjNqt9un4sHDdZeJXSl') },
        { name: 'Lahmacun', price: 6.00, description: 'Pâte fine garnie de viande hachée, tomates, oignons et épices', imageUrl: CDN('hFiUnpdW9eq1bc0nWMrPAldvIKW9EGciwZLuFmX03syYznVN') },
      ]},
      { categoryName: 'Grill - Izgara', products: [
        { name: 'Buff-Et', price: 25.50, description: 'Entrecôte grillée, riz et frites, sauce au choix (150g, 200g, 250g)', imageUrl: CDN('hFiUnpdW9eq1pLXFp8DQv2pu18mazcXeHUJWhLIixl5sD9Gw') },
        { name: 'Adana Kebab', price: 20.50, description: 'Viande d\'agneau hachée, piment rouge, poivron, épices, riz et frites', imageUrl: CDN('hFiUnpdW9eq1BM6zipU1iek2s8uaPYvqBQrcHzfU5VSdORG9') },
        p('Tavuk-Et', 20.00, 'Brochettes de poulet grillées, riz et frites, sauce au choix'),
        p('Köfte', 20.50, 'Viande hachée de bœuf, oignon, persil, ail, épices, riz et frites'),
        p('Pirzola', 24.00, 'Côtelettes d\'agneau grillées, riz et frites, sauce au choix'),
      ]},
    ],
  },

  // ── 2. CHEZ ALI BABA ─────────────────────────────────────────────────────
  {
    slug: 'chez-ali-baba',
    name: 'Chez Ali Baba - Le Snack Bosphore',
    subtitle: 'Kebab & Burgers halal',
    categoriesText: 'Kebab',
    address: '2 Place Maurice Marchais, Vannes',
    eta: '10–25 min',
    minOrder: 20,
    deliveryFee: 0,
    rating: 4.7,
    coverUrl: CDN('hFiUnpdW9eq1530FrCZRjcMX41SRhIEdla76yoAfO3WwrDVP'),
    logoUrl:  CDN('hFiUnpdW9eq12B03mYgk753RYcLgTFjNqt9un4sHDdZeJXSl'),
    schedule: {
      0: { open: false, slots: [] },
      1: { open: true,  slots: [{ open: '11:00', close: '15:00' }, { open: '18:00', close: '23:00' }] },
      2: { open: true,  slots: [{ open: '11:00', close: '15:00' }, { open: '18:00', close: '23:00' }] },
      3: { open: true,  slots: [{ open: '11:00', close: '15:00' }, { open: '18:00', close: '23:00' }] },
      4: { open: true,  slots: [{ open: '11:00', close: '15:00' }, { open: '18:00', close: '23:00' }] },
      5: { open: true,  slots: [{ open: '11:00', close: '15:00' }, { open: '18:00', close: '23:00' }] },
      6: { open: true,  slots: [{ open: '11:00', close: '15:00' }, { open: '18:00', close: '23:00' }] },
    },
    menu: [
      { categoryName: 'Menu Kebab', products: [
        { name: 'Menu galette kebab', price: 14.99, description: 'Galette, kebab, frites, boisson et sauce', imageUrl: CDN('hFiUnpdW9eq1LW7pTaj5NvPybYX51J8kdUxZHWzTa3ewKpsB') },
        { name: 'Menu kebab', price: 15.99, description: 'Pain, kebab, frites, boisson et sauce', imageUrl: CDN('hFiUnpdW9eq1PRWxMg4LSg2AIlT3XcukBhisr5LJz6mEQnwq') },
      ]},
      { categoryName: 'Assiettes', products: [
        { name: 'Assiette kebab', price: 15.99, description: 'Viande kebab, frites, salade, sauce', imageUrl: CDN('hFiUnpdW9eq1t7Tr2eq16Jh2q5AVLxYIyPswa90diEHSFRnU') },
        { name: 'Assiette mixte', price: 19.99, description: 'Kebab + poulet, frites, salade, sauce', imageUrl: CDN('hFiUnpdW9eq1xM0cCqHoZOqiUXW6KyV9mrY5fB78tIMvdu23') },
        { name: 'Assiette poulet tender', price: 15.99, description: 'Tenders de poulet, frites, sauce', imageUrl: CDN('hFiUnpdW9eq1oGeiGYKxsnQNfwzL4u9ItWFiZh6aOM5JHeUT') },
        { name: 'Assiette steak œuf', price: 16.99, description: 'Steak haché, œuf, frites', imageUrl: CDN('hFiUnpdW9eq1xXudZ6HoZOqiUXW6KyV9mrY5fB78tIMvdu23') },
        { name: 'Assiette chef Ali Baba', price: 22.99, description: 'Assiette spéciale du chef, viandes grillées et accompagnements', imageUrl: CDN('hFiUnpdW9eq1ffJ5BL6oUQdq3We2pgrTizFKDa5h9YRMm4fx') },
      ]},
      { categoryName: 'Les Burgers', products: [
        { name: 'Chef burger', price: 11.90, description: 'Burger signature Ali Baba', imageUrl: CDN('hFiUnpdW9eq16BMEEGXAZzdU2nPLeFsbvMEw3o7xOJ5VGTl9') },
        { name: 'Double chicken burger', price: 10.90, description: 'Double steak de poulet, salade, tomate, sauce', imageUrl: CDN('hFiUnpdW9eq18YsX492FGMWJLy0egAY9jImqKTXNwnDoVQCE') },
        { name: 'Double cheeseburger', price: 10.00, description: 'Double steak bœuf, double cheddar', imageUrl: CDN('hFiUnpdW9eq1AxAnwS4ovTZ23y4HxideEcQV7PYumkXFqMt0') },
      ]},
    ],
  },

  // ── 3. LE DÉPANNEUR ──────────────────────────────────────────────────────
  {
    slug: 'le-depanneur',
    name: 'Le Depanneur',
    subtitle: 'Épicerie nuit · Boissons · Snacks',
    categoriesText: 'Desserts · Alcool',
    address: '1 Place des Lices, Vannes',
    eta: '10–25 min',
    minOrder: 20,
    deliveryFee: 0,
    rating: 4.5,
    coverUrl: CDN('hFiUnpdW9eq1mmYGqPOB819g5kiuJHCNtW6eTO72hzxPfGXj'),
    logoUrl:  CDN('hFiUnpdW9eq18SsWMB2FGMWJLy0egAY9jImqKTXNwnDoVQCE'),
    schedule: {
      0: { open: true, slots: [{ open: '19:00', close: '23:00' }] },
      1: { open: true, slots: [{ open: '19:00', close: '23:00' }] },
      2: { open: true, slots: [{ open: '19:00', close: '23:00' }] },
      3: { open: true, slots: [{ open: '19:00', close: '23:00' }] },
      4: { open: true, slots: [{ open: '19:00', close: '23:00' }] },
      5: { open: true, slots: [{ open: '19:00', close: '23:00' }] },
      6: { open: true, slots: [{ open: '19:00', close: '23:00' }] },
    },
    menu: [
      { categoryName: 'Boissons (33cl)', products: [
        { name: 'Coca-Cola', price: 3.00, imageUrl: CDN('hFiUnpdW9eq17LHHFhxeRsX8ELkpHmOu4CfMUcVlagYjAzGQ') },
        { name: 'Coca-Cola Zéro', price: 3.00, imageUrl: CDN('hFiUnpdW9eq13HH8yHQjSah4uTpIYcrU0vyH3Z1z5mBtbgsW') },
        { name: 'Sprite', price: 3.00, imageUrl: CDN('hFiUnpdW9eq1exy65I8lQaHiFqI8gYypXNLWdZTMVfPxwCGE') },
        { name: 'Orangina', price: 3.00, imageUrl: CDN('hFiUnpdW9eq15FLOs8RjcMX41SRhIEdla76yoAfO3WwrDVPg') },
        { name: 'Fanta Orange', price: 3.00, imageUrl: CDN('hFiUnpdW9eq14aWt3z0dgB9aKNiWqmw6Sv48sfGDU5Z7pbQX') },
        { name: 'Fanta Citron', price: 3.00, imageUrl: CDN('hFiUnpdW9eq1hkGxhjdW9eq1TbXptEsna4ZVuF3K6oHz2Dfw') },
        { name: 'Ice Tea', price: 3.00, imageUrl: CDN('hFiUnpdW9eq12hDoj9gk753RYcLgTFjNqt9un4sHDdZeJXSl') },
        { name: 'Oasis Tropical', price: 3.00, imageUrl: CDN('hFiUnpdW9eq1iHH0V9P79TQf8GVk61XldrRSENJLz25Oupx3') },
        { name: 'Bouteille d\'Eau (50cl)', price: 2.50, imageUrl: CDN('hFiUnpdW9eq1kPRwyREHy2d3wcvJW016OVzQU8ahnxSMigYX') },
      ]},
      { categoryName: 'Alcool', products: [
        p('Leffe Unité 33cl', 4.60, 'Bière abbaye belge 6,6%'),
        p('Desperados Unité 33cl', 4.60, 'Bière tequila 5,9%'),
        p('Poliakov 70cl', 40.25, 'Vodka'),
        p('Captain Morgan 70cl', 40.25, 'Rhum épicé'),
        p('Absolut 70cl', 46.00, 'Vodka suédoise'),
        p('Jack Daniels 70cl', 51.75, 'Tennessee Whiskey'),
        p('Baileys 70cl', 34.50, 'Liqueur irlandaise'),
        p('Malibu 70cl', 34.50, 'Liqueur de coco'),
        p('Jägermeister 70cl', 46.00, 'Liqueur d\'herbes'),
      ]},
      { categoryName: 'Sucré', products: [
        p('Haribo Croco PIK 120g', 4.00, 'Bonbons pique'),
        p('Haribo Tagada 120g', 4.00, 'Bonbons fraise'),
        p('Haribo Schtroumpfs 120g', 4.00, 'Bonbons schtroumpfs'),
        p('Kinder Bueno 43g', 3.00, 'Gaufrette chocolat noisette'),
        p('Mars 51g', 3.00, 'Caramel, nougatine, chocolat'),
        p('Snickers 50g', 3.00, 'Cacahuètes, caramel, chocolat'),
        p('Twix 50g', 3.00, 'Biscuit, caramel, chocolat'),
        p('KitKat 41,5g', 3.00, 'Gaufrette chocolat'),
        p('M&MS 45g', 3.00, 'Dragées chocolatées'),
      ]},
    ],
  },

  // ── 4. LE MARRAKECH ──────────────────────────────────────────────────────
  {
    slug: 'le-marrakech',
    name: 'Le Marrakech',
    subtitle: 'Kebab, burgers & oriental halal',
    categoriesText: 'Kebab · Desserts · Burger · Végétarien · Halal',
    address: '47 Rue du Maréchal Leclerc, Vannes',
    eta: '10–25 min',
    minOrder: 20,
    deliveryFee: 0,
    rating: 4.6,
    coverUrl: CDN('hFiUnpdW9eq1W6qMJW3Kf70NbDLxwVuQtPZlzGgrhCiFEqs6'),
    logoUrl:  CDN('hFiUnpdW9eq1i3TZyC79TQf8GVk61XldrRSENJLz25Oupx3n'),
    schedule: {
      0: { open: true,  slots: [{ open: '16:00', close: '23:00' }] },
      1: { open: true,  slots: [{ open: '12:00', close: '14:00' }, { open: '18:00', close: '01:00' }] },
      2: { open: false, slots: [] },
      3: { open: true,  slots: [{ open: '18:00', close: '23:00' }] },
      4: { open: true,  slots: [{ open: '12:00', close: '14:00' }, { open: '18:00', close: '23:00' }] },
      5: { open: true,  slots: [{ open: '12:00', close: '14:00' }, { open: '18:00', close: '23:00' }] },
      6: { open: true,  slots: [{ open: '16:00', close: '23:00' }] },
    },
    menu: [
      { categoryName: 'Panini', products: [
        { name: 'Panini Fromage', price: 8.90, description: 'Panini garni de fromage fondu', imageUrl: CDN('hFiUnpdW9eq11UPtlaSP4IrtyUpHxNwzQM9i2b6T5oCE0LfV') },
        { name: 'Panini Poulet', price: 9.80, description: 'Panini garni de poulet grillé', imageUrl: CDN('hFiUnpdW9eq1t6bCuyq16Jh2q5AVLxYIyPswa90diEHSFRnU') },
        { name: 'Panini Steak', price: 9.80, description: 'Panini garni de steak haché', imageUrl: CDN('hFiUnpdW9eq1NePHCsaBjR9tlxT3GYQJk6oqsmrDEc8bpZu4') },
      ]},
      { categoryName: 'Sandwichs', products: [
        { name: 'Sandwich Kebab Classique', price: 11.25, description: 'Pain, kebab, salade, tomate, oignon, sauce', imageUrl: CDN('hFiUnpdW9eq1YP1bGKAWC1o74wGTljBvAiIaFbmMNQ6J8q9D') },
        { name: 'Sandwich Chicken Tikka', price: 11.60, description: 'Poulet tikka mariné, sauce tikka', imageUrl: CDN('hFiUnpdW9eq16lCstJXAZzdU2nPLeFsbvMEw3o7xOJ5VGTl9') },
        { name: 'Sandwich Kefta', price: 11.60, description: 'Boulettes de viande épicée', imageUrl: CDN('hFiUnpdW9eq15aHXKhRjcMX41SRhIEdla76yoAfO3WwrDVPg') },
        { name: 'Sandwich Steak', price: 11.60, description: 'Steak haché, salade, tomate, sauce', imageUrl: CDN('hFiUnpdW9eq1Orw9bTCtnu5jLY7QhGi6H0NU8vDx3aoeXZP1') },
      ]},
      { categoryName: 'Burgers', products: [
        { name: 'Burger Géant', price: 15.20, description: 'Double steak, cheddar, salade, tomate, oignons, sauce', imageUrl: CDN('hFiUnpdW9eq18PA5ZpG2FGMWJLy0egAY9jImqKTXNwnDoVQC') },
        { name: 'Cheeseburger', price: 8.90, description: 'Steak, cheddar, salade, tomate, sauce', imageUrl: CDN('hFiUnpdW9eq1WKHrcp3Kf70NbDLxwVuQtPZlzGgrhCiFEqs6') },
        { name: 'Burger Royal', price: 12.50, description: 'Steak Royal, fromage fondu, sauce spéciale', imageUrl: CDN('hFiUnpdW9eq15FptdhRjcMX41SRhIEdla76yoAfO3WwrDVPg') },
        { name: 'Country Cheeseburger', price: 11.60, description: 'Steak, cheddar, sauce barbecue, oignons croustillants', imageUrl: CDN('hFiUnpdW9eq1K4KlzWyIfRsMtZBV8xlOhaLXEvAP7YD0oTU1') },
      ]},
    ],
  },

  // ── 5. MY THAILAND ───────────────────────────────────────────────────────
  {
    slug: 'my-thailand',
    name: 'My Thailand',
    subtitle: 'Street food thaïlandaise authentique',
    categoriesText: 'Thaï',
    address: '28 Rue du Capitaine Jude, Vannes',
    eta: '10–30 min',
    minOrder: 12,
    deliveryFee: 0,
    rating: 4.9,
    coverUrl: CDN('hFiUnpdW9eq1PQAmViLSg2AIlT3XcukBhisr5LJz6mEQnwqv'),
    logoUrl:  CDN('hFiUnpdW9eq1Gg5Ml3hCM9jglr0w87zJ2WXpRSYKoNEZ3cmv'),
    schedule: {
      0: { open: true,  slots: [{ open: '18:30', close: '21:30' }] },
      1: { open: true,  slots: [{ open: '11:30', close: '14:00' }, { open: '18:30', close: '21:30' }] },
      2: { open: true,  slots: [{ open: '11:30', close: '14:00' }, { open: '18:30', close: '21:30' }] },
      3: { open: true,  slots: [{ open: '11:30', close: '14:00' }, { open: '18:30', close: '21:30' }] },
      4: { open: true,  slots: [{ open: '11:30', close: '14:00' }, { open: '18:30', close: '21:30' }] },
      5: { open: true,  slots: [{ open: '11:30', close: '14:00' }, { open: '18:30', close: '21:30' }] },
      6: { open: true,  slots: [{ open: '18:30', close: '21:30' }] },
    },
    menu: [
      { categoryName: 'Pannang', products: [
        { name: 'Pannang Poulet', price: 12.60, description: 'Curry Pannang au lait de coco avec poulet tendre', imageUrl: UBER2('481785fac397076deb6ffadd92d67f81') },
        p('Pannang Crevettes', 13.90, 'Curry Pannang au lait de coco avec crevettes'),
        p('Pannang Tofu', 12.60, 'Curry Pannang végétarien au tofu'),
      ]},
      { categoryName: 'Green Curry', products: [
        p('Green Curry Poulet', 12.60, 'Curry vert thaï au lait de coco, poulet et légumes'),
        { name: 'Green Curry Crevettes', price: 13.90, description: 'Curry vert thaï au lait de coco et crevettes', imageUrl: UBER2('1d31daa4ef441a8e90255e071b74afcc') },
        p('Green Curry Tofu Bio', 12.60, 'Curry vert végétarien au tofu bio'),
      ]},
      { categoryName: 'Red Curry', products: [
        { name: 'Red Curry Poulet 🌶', price: 12.60, description: 'Curry rouge épicé au lait de coco et poulet', imageUrl: UBER2('1c10af7c980a06cfee4b1817d554d28e') },
        p('Red Curry Crevettes 🌶', 13.90, 'Curry rouge épicé aux crevettes'),
        p('Red Curry Tofu Bio 🌶', 12.60, 'Curry rouge végétarien au tofu bio'),
      ]},
      { categoryName: 'Tom Ka', products: [
        p('Tom Ka Poulet', 12.60, 'Soupe thaï au lait de coco, citronnelle et poulet'),
        p('Tom Ka Crevettes', 13.90, 'Soupe thaï au lait de coco et crevettes'),
        p('Tom Ka Tofu', 12.60, 'Soupe thaï végétarienne au tofu'),
      ]},
      { categoryName: 'Pad Thaï', products: [
        p('Pad Thaï Poulet', 12.60, 'Nouilles sautées, œuf, cacahuètes, sauce Pad Thaï, poulet'),
        p('Pad Thaï Crevettes', 13.90, 'Nouilles sautées, œuf, cacahuètes, sauce Pad Thaï, crevettes'),
      ]},
      { categoryName: 'Émincé de Poulet à la Thaï', products: [
        p('Émincé de Poulet Mariné à la Thaï', 12.60, 'Poulet mariné aux épices thaï, riz jasmin'),
      ]},
      { categoryName: 'Chicken Noodle Soup', products: [
        p('Chicken Noodle Soup', 12.60, 'Bouillon de poulet, nouilles, légumes'),
      ]},
    ],
  },

  // ── 6. KEBAB LE 56 ───────────────────────────────────────────────────────
  {
    slug: 'kebab-le-56',
    name: 'Kebab Le 56',
    subtitle: 'Kebab halal & cuisine indienne',
    categoriesText: 'Halal · Indien · Kebab',
    address: '44 Rue du Maréchal Leclerc, Vannes',
    eta: '10–30 min',
    minOrder: 12,
    deliveryFee: 0,
    rating: 4.7,
    coverUrl: CDN('hFiUnpdW9eq1Api8OIT4ovTZ23y4HxideEcQV7PYumkXFqMt'),
    logoUrl:  CDN('hFiUnpdW9eq1ApFbzrZ4ovTZ23y4HxideEcQV7PYumkXFqMt'),
    schedule: {
      0: { open: true, slots: [{ open: '11:00', close: '15:00' }, { open: '17:00', close: '23:00' }] },
      1: { open: true, slots: [{ open: '11:00', close: '15:00' }, { open: '17:00', close: '22:30' }] },
      2: { open: true, slots: [{ open: '11:00', close: '15:00' }, { open: '17:00', close: '23:00' }] },
      3: { open: true, slots: [{ open: '11:00', close: '15:00' }, { open: '17:00', close: '23:00' }] },
      4: { open: true, slots: [{ open: '11:00', close: '15:00' }, { open: '17:00', close: '23:00' }] },
      5: { open: true, slots: [{ open: '11:00', close: '15:00' }, { open: '17:00', close: '23:00' }] },
      6: { open: true, slots: [{ open: '11:00', close: '15:00' }, { open: '17:00', close: '23:00' }] },
    },
    menu: [
      { categoryName: 'Formules', products: [
        { name: 'Formule kebab', price: 10.00, description: 'Sandwich kebab, frites, boisson et sauce', imageUrl: CDN('hFiUnpdW9eq1OzvnLKCtnu5jLY7QhGi6H0NU8vDx3aoeXZP1') },
        { name: 'Galette Kebab Frites', price: 10.00, description: 'Galette, kebab, frites et sauce', imageUrl: CDN('hFiUnpdW9eq1X7r65IwlX81hBbYUmti02JjVeZAq9sFDHp4z') },
        { name: 'Sandwich chicken chika', price: 10.70, description: 'Poulet mariné, salade, tomate, sauce', imageUrl: CDN('hFiUnpdW9eq1uLQ3LuVhabArNc0UEMpV4wjYz8CFtGkPO6iy') },
        { name: 'Sandwich american steak', price: 10.70, description: 'Steak américain, cheddar, salade, sauce', imageUrl: CDN('hFiUnpdW9eq1mIdVRSCOB819g5kiuJHCNtW6eTO72hzxPfGX') },
        { name: 'Sandwich kefta', price: 10.00, description: 'Boulettes de viande épicée, harissa', imageUrl: CDN('hFiUnpdW9eq1PnP3UQLSg2AIlT3XcukBhisr5LJz6mEQnwqv') },
        { name: 'Burger steak', price: 12.00, description: 'Steak haché, salade, tomate, fromage, sauce', imageUrl: CDN('hFiUnpdW9eq1jQlLPxF3EKzw8GHT1BiSbcURq92tZXsJxguA') },
        { name: 'Assiette Kebab', price: 13.00, description: 'Viande kebab, frites, salade, sauce', imageUrl: CDN('hFiUnpdW9eq1B5t5iaU1iek2s8uaPYvqBQrcHzfU5VSdORG9') },
        { name: 'Burger Végé', price: 11.60, description: 'Galette végétale, cheddar vegan, salade', imageUrl: CDN('hFiUnpdW9eq1LcQsds5NvPybYX51J8kdUxZHWzTa3ewKpsBh') },
      ]},
      { categoryName: 'Namasté Indian', products: [
        { name: 'Riz avec pois chiches', price: 5.80, description: 'Riz basmati, curry de pois chiches', imageUrl: CDN('hFiUnpdW9eq12LA7vPlgk753RYcLgTFjNqt9un4sHDdZeJXS') },
        { name: 'Assiette grillades riz basmatique', price: 12.80, description: 'Grillades mixtes, riz basmati parfumé', imageUrl: CDN('hFiUnpdW9eq1Du4yHbl5SwmUQApjE9tN4WanP1h6Fo7slJiv') },
        { name: 'Assiette cuisse de poulet riz basmatique', price: 12.80, description: 'Cuisse de poulet marinée, riz basmati', imageUrl: CDN('hFiUnpdW9eq1RXUZsGW0X2IgjWZa7oezAy5CPO6Rvd9qwsfG') },
        { name: 'Samoussa viande hachée', price: 2.30, description: 'Samoussa croustillant, viande hachée épicée', imageUrl: CDN('hFiUnpdW9eq1ubewZBVhabArNc0UEMpV4wjYz8CFtGkPO6iy') },
        { name: 'Samoussa poulet', price: 2.30, description: 'Samoussa croustillant, poulet épicé', imageUrl: CDN('hFiUnpdW9eq1FYjeAfi40zTw9r2KmNuafUvhOXsPdcMCQJtj') },
        p('Samoussa fromage', 2.30, 'Samoussa croustillant, fromage fondant'),
      ]},
      { categoryName: 'Les Tacos', products: [
        { name: 'Tacos 1 viande', price: 8.99, description: 'Tortilla, 1 viande au choix, fromage fondu, sauce', imageUrl: CDN('hFiUnpdW9eq1gDVDFyPj8vxkpPGtCqVmzLrgWKAsXEhBuf9b') },
        { name: 'Tacos 2 viandes', price: 11.60, description: 'Tortilla, 2 viandes au choix, fromage fondu, sauce', imageUrl: CDN('hFiUnpdW9eq1VWKz7U16lhTj9t5D4RkUrOLZWoI0yGwvQVYx') },
        { name: 'Tacos 3 viandes', price: 13.75, description: 'Tortilla, 3 viandes au choix, fromage fondu, sauce', imageUrl: CDN('hFiUnpdW9eq1AnMpMV4ovTZ23y4HxideEcQV7PYumkXFqMt0') },
      ]},
    ],
  },

  // ── 7. FABBRICA PIZZA ────────────────────────────────────────────────────
  {
    slug: 'fabbrica-pizza',
    name: 'Fabbrica Pizza',
    subtitle: 'Pizzas artisanales au feu de bois',
    categoriesText: 'Pizza',
    address: '5 Rue Winston Churchill, Vannes',
    eta: '10–30 min',
    minOrder: 15,
    deliveryFee: 0,
    rating: 5.0,
    coverUrl: CDN('hFiUnpdW9eq14CVnFa0dgB9aKNiWqmw6Sv48sfGDU5Z7pbQX'),
    logoUrl:  CDN('hFiUnpdW9eq10lD1vkipkldAqJzVSEIsHOjNtfYrgi7UvGbK'),
    schedule: {
      0: { open: true,  slots: [{ open: '18:00', close: '21:30' }] },
      1: { open: false, slots: [] },
      2: { open: true,  slots: [{ open: '11:00', close: '14:00' }, { open: '18:00', close: '21:30' }] },
      3: { open: true,  slots: [{ open: '11:00', close: '14:00' }, { open: '18:00', close: '21:30' }] },
      4: { open: true,  slots: [{ open: '11:00', close: '14:00' }, { open: '18:00', close: '21:30' }] },
      5: { open: true,  slots: [{ open: '11:00', close: '14:00' }, { open: '18:00', close: '22:00' }] },
      6: { open: true,  slots: [{ open: '11:30', close: '14:00' }, { open: '18:00', close: '22:00' }] },
    },
    menu: [
      { categoryName: 'Mise en bouche', products: [
        { name: 'Bouchées de camembert', price: 8.50, description: 'Camembert pané et frit, sauce airelle', imageUrl: CDN('hFiUnpdW9eq1rXzMOujfvqew08PhgdQXtWYc4VS2opRjxMNs') },
        p('Préfou de chez nous', 8.50, 'Pain brioché à l\'ail et au beurre'),
      ]},
      { categoryName: 'Les Classiques', products: [
        { name: 'Pizza Reine', price: 9.50, description: 'Tomate, mozzarella, jambon, champignons', imageUrl: CDN('hFiUnpdW9eq12Le1xxgk753RYcLgTFjNqt9un4sHDdZeJXSl') },
        { name: 'Pizza Margherita', price: 9.50, description: 'Tomate, mozzarella, basilic frais', imageUrl: CDN('hFiUnpdW9eq1lMV2K5jdzsEjmxLAcG9WSC2rtwYQXFh4VuNo') },
        { name: 'Pizza Sicilienne', price: 9.50, description: 'Tomate, mozzarella, anchois, câpres, olives', imageUrl: CDN('hFiUnpdW9eq1E0VOKWuufU0BnGPIF6zbq5sVpcQKYhE31RAw') },
      ]},
      { categoryName: 'Les Incontournables', products: [
        { name: 'Pizza Végétarienne', price: 12.50, description: 'Tomate, mozzarella, courgettes, poivrons, champignons, olives', imageUrl: CDN('hFiUnpdW9eq1DDgAc0l5SwmUQApjE9tN4WanP1h6Fo7slJiv') },
        { name: 'Pizza 4 Saisons', price: 12.50, description: 'Tomate, mozzarella, jambon, champignons, artichauts, olives', imageUrl: CDN('hFiUnpdW9eq1LoAVDD5NvPybYX51J8kdUxZHWzTa3ewKpsBh') },
        { name: 'Pizza Tartiflette', price: 12.50, description: 'Crème, reblochon, lardons, pommes de terre, oignons', imageUrl: CDN('hFiUnpdW9eq1t65BHTq16Jh2q5AVLxYIyPswa90diEHSFRnU') },
        { name: 'Pizza Océane', price: 12.50, description: 'Crème fraîche, saumon fumé, oignons, câpres', imageUrl: CDN('hFiUnpdW9eq1FJGlRYi40zTw9r2KmNuafUvhOXsPdcMCQJtj') },
        { name: 'Pizza 5 Fromages', price: 12.50, description: 'Mozzarella, gorgonzola, chèvre, emmental, parmesan', imageUrl: CDN('hFiUnpdW9eq1rDtdSQfvqew08PhgdQXtWYc4VS2opRjxMNsa') },
        { name: 'Pizza Barbecue', price: 12.50, description: 'Sauce BBQ, poulet grillé, oignons, poivrons, cheddar', imageUrl: CDN('hFiUnpdW9eq1d4grpkzafrcCsAd9OjT3pP412htivwkxy0MR') },
        { name: 'Pizza Indienne', price: 12.50, description: 'Crème tikka, poulet, poivrons, oignons rouges, coriandre', imageUrl: CDN('hFiUnpdW9eq1eo24dp8lQaHiFqI8gYypXNLWdZTMVfPxwCGE') },
        { name: 'Pizza Kebab', price: 12.50, description: 'Tomate, mozzarella, viande kebab, oignons, sauce kebab', imageUrl: CDN('hFiUnpdW9eq12LWuke1gk753RYcLgTFjNqt9un4sHDdZeJXS') },
        { name: 'Pizza Provençale', price: 12.50, description: 'Tomate, mozzarella, herbes de Provence, olives, tomates cerises', imageUrl: CDN('hFiUnpdW9eq11iQxK9SP4IrtyUpHxNwzQM9i2b6T5oCE0LfV') },
        { name: 'Pizza Lune de Miel', price: 12.50, description: 'Crème fraîche, lardons, miel, noix, fromage de chèvre', imageUrl: CDN('hFiUnpdW9eq16WhHwoXAZzdU2nPLeFsbvMEw3o7xOJ5VGTl9') },
      ]},
    ],
  },

  // ── 8. FOOD TIME ─────────────────────────────────────────────────────────
  {
    slug: 'food-time',
    name: 'Food Time',
    subtitle: 'Fast food · Pizzas · Burgers',
    categoriesText: 'Pizza · Burger · Kebab · Salade · Desserts',
    address: '14 Route de Nantes, Séné',
    eta: '10–30 min',
    minOrder: 12,
    deliveryFee: 0,
    rating: 4.5,
    coverUrl: CDN('hFiUnpdW9eq1PzlxccLSg2AIlT3XcukBhisr5LJz6mEQnwqv'),
    logoUrl:  CDN('hFiUnpdW9eq1AzZPWw4ovTZ23y4HxideEcQV7PYumkXFqMt0'),
    schedule: {
      0: { open: true, slots: [{ open: '18:00', close: '22:00' }] },
      1: { open: true, slots: [{ open: '11:30', close: '14:00' }, { open: '18:00', close: '23:00' }] },
      2: { open: true, slots: [{ open: '11:30', close: '14:00' }, { open: '18:00', close: '23:00' }] },
      3: { open: true, slots: [{ open: '11:30', close: '14:00' }, { open: '18:00', close: '23:00' }] },
      4: { open: true, slots: [{ open: '11:30', close: '14:00' }, { open: '18:00', close: '23:00' }] },
      5: { open: true, slots: [{ open: '11:30', close: '14:00' }, { open: '18:00', close: '23:00' }] },
      6: { open: true, slots: [{ open: '11:30', close: '14:00' }, { open: '18:00', close: '23:00' }] },
    },
    menu: [
      { categoryName: 'Kébab', products: [
        p('Formule Kébab + Frites + Boisson', 10.80, 'Kebab, frites, boisson, sauce au choix'),
      ]},
      { categoryName: 'Les Paninis', products: [
        p('Jambon Fromage', 6.25, 'Panini jambon, fromage fondu'),
        p('Chorizo Fromage', 6.25, 'Panini chorizo, fromage fondu'),
        p('3 Fromages', 6.25, 'Mozzarella, gorgonzola, chèvre'),
      ]},
      { categoryName: 'Salade de saison', products: [
        p('Salade Poulet', 9.30, 'Salade, tomate, poulet grillé, fromage, sauce'),
      ]},
    ],
  },

  // ── 9. MY COUSCOUS ───────────────────────────────────────────────────────
  {
    slug: 'my-couscous',
    name: 'My Couscous',
    subtitle: 'Couscous & tajines orientaux halal',
    categoriesText: 'Oriental · Halal',
    address: '4 Passage de Fareham, Vannes',
    eta: '10–30 min',
    minOrder: 12,
    deliveryFee: 0,
    rating: 4.8,
    coverUrl: CDN('hFiUnpdW9eq1g5WnpaJPj8vxkpPGtCqVmzLrgWKAsXEhBuf9'),
    logoUrl:  CDN('hFiUnpdW9eq1GwtptNhCM9jglr0w87zJ2WXpRSYKoNEZ3cmv'),
    schedule: {
      0: { open: true, slots: [{ open: '11:00', close: '13:00' }, { open: '17:30', close: '21:30' }] },
      1: { open: true, slots: [{ open: '11:00', close: '13:30' }, { open: '17:30', close: '21:30' }] },
      2: { open: true, slots: [{ open: '11:00', close: '13:30' }, { open: '17:30', close: '21:30' }] },
      3: { open: true, slots: [{ open: '11:00', close: '13:30' }, { open: '17:30', close: '21:30' }] },
      4: { open: true, slots: [{ open: '11:00', close: '13:30' }, { open: '17:30', close: '21:30' }] },
      5: { open: true, slots: [{ open: '11:00', close: '13:30' }, { open: '17:30', close: '21:30' }] },
      6: { open: true, slots: [{ open: '11:00', close: '13:30' }, { open: '17:30', close: '21:30' }] },
    },
    menu: [
      { categoryName: 'Petite Box', products: [
        { name: 'Petite box légumes', price: 7.00, description: 'Couscous, légumes mijotés', imageUrl: UBER('81cc00ebeb08f67a5b0b619239b50319') },
        { name: 'Petite box 1 viande', price: 9.00, description: 'Couscous, légumes, 1 viande au choix', imageUrl: UBER('62a77761c63417f904659d7ad74617d6') },
        { name: 'Petite box 2 viandes', price: 11.00, description: 'Couscous, légumes, 2 viandes au choix', imageUrl: UBER('d6c8b2b562ce86512337a9c3c361c2f2') },
        { name: 'Petite box 3 viandes', price: 13.00, description: 'Couscous, légumes, 3 viandes au choix', imageUrl: UBER('d7ee21df1f828988ecf689d5fc5ec7be') },
      ]},
      { categoryName: 'Grande Box', products: [
        { name: 'Grande box légumes', price: 9.00, description: 'Grande portion couscous, légumes mijotés', imageUrl: UBER('91cc801096a2f5e64849f5d06d06fb11') },
        { name: 'Grande box 1 viande', price: 12.00, description: 'Grande portion couscous, légumes, 1 viande', imageUrl: UBER('5eb83c4d70b5eb90086ff1af577defe6') },
        { name: 'Grande box 2 viandes', price: 15.00, description: 'Grande portion couscous, légumes, 2 viandes', imageUrl: UBER('eab3288416072e2ed501cb338ea872d4') },
        { name: 'Grande box 3 viandes', price: 17.00, description: 'Grande portion couscous, légumes, 3 viandes', imageUrl: UBER('7b62e6b918ab120f7bf26cbc35914b29') },
      ]},
      { categoryName: 'Pâtisseries', products: [
        { name: 'Baklava', price: 2.60, description: 'Pâtisserie orientale au miel et aux pistaches', imageUrl: UBER('83d9e183eab67ed09dbb363d858647d2') },
      ]},
    ],
  },

  // ── 10. SUSHIS WORLD ─────────────────────────────────────────────────────
  {
    slug: 'sushis-world',
    name: 'Sushis World',
    subtitle: 'Sushis artisanaux & Poké Bowls',
    categoriesText: 'Sushi',
    address: '1 Place d\'Irlande, Séné',
    eta: '10–30 min',
    minOrder: 12,
    deliveryFee: 0,
    rating: 5.0,
    coverUrl: CDN('hFiUnpdW9eq1X6FfzSwlX81hBbYUmti02JjVeZAq9sFDHp4z'),
    logoUrl:  CDN('hFiUnpdW9eq11FxTLsSP4IrtyUpHxNwzQM9i2b6T5oCE0LfV'),
    schedule: {
      0: { open: false, slots: [] },
      1: { open: true, slots: [{ open: '12:00', close: '13:40' }, { open: '18:15', close: '21:00' }] },
      2: { open: true, slots: [{ open: '12:00', close: '13:40' }, { open: '18:15', close: '21:00' }] },
      3: { open: true, slots: [{ open: '12:00', close: '13:40' }, { open: '18:15', close: '21:00' }] },
      4: { open: true, slots: [{ open: '12:00', close: '13:40' }, { open: '18:15', close: '21:00' }] },
      5: { open: true, slots: [{ open: '12:00', close: '13:40' }, { open: '18:15', close: '21:00' }] },
      6: { open: true, slots: [{ open: '12:00', close: '13:40' }] },
    },
    menu: [
      { categoryName: 'Plateaux Sushis', products: [
        { name: 'Plateau Sushi', price: 28.50, description: 'Assortiment de sushis, makis et californias', imageUrl: UBER('8123b0695354cb7776d3c46164f98271') },
        { name: 'Sushi Balls', price: 15.20, description: 'Billes de riz garnies', imageUrl: UBER('473132fad262587596e0e34ef448b64e') },
      ]},
      { categoryName: 'Makis Crunchy', products: [
        { name: 'Maki Crunchy Saumon Crème Cheese Combava', price: 14.30, description: 'Maki croustillant, saumon, cream cheese, zeste de combava', imageUrl: UBER('3fd6093e7f8b91a834b9b3a040c6c6a7') },
        { name: 'Maki Crunchy Poulet Thaï', price: 14.30, description: 'Maki croustillant, poulet thaï, sauce satay', imageUrl: UBER('dbf71b574b47fef8f53dd168331c1e1e') },
      ]},
      { categoryName: 'Poké Bowls', products: [
        { name: 'Poke Bowl Poulet Katsu', price: 16.60, description: 'Riz vinaigré, poulet katsu croustillant, avocat, edamame, sauce ponzu', imageUrl: UBER('fe4d473a8296464b49ad57f9c60d103c') },
        { name: 'Poke Bowl Saumon', price: 16.60, description: 'Riz vinaigré, saumon mariné, avocat, concombre, sauce soja', imageUrl: UBER('daaffa179ba4364cb2f6a41b7b47ff16') },
        { name: 'Poke Bowl Œufs Ajitama', price: 16.60, description: 'Riz vinaigré, œufs marinés, edamame, algues, sauce miso', imageUrl: UBER('b2ee96f0f95e28c467d52e889f8cc054') },
      ]},
      { categoryName: 'Onigiris', products: [
        p('Onigiri Saumon', 4.50, 'Triangle de riz japonais farci au saumon'),
        p('Onigiri Thon Mayo', 4.50, 'Triangle de riz japonais farci au thon mayonnaise'),
      ]},
    ],
  },
];

/**
 * Charge tous les restaurants seed dans le state.
 * Appelé depuis l'admin > Actions rapides > "Charger les données démo Livrici"
 */
export async function seedRestaurants(actions, defaultRestaurantFn, uidFn) {
  await Promise.all(SEED_RESTAURANTS.map((data, index) => {
    const resto = defaultRestaurantFn({
      ...data,
      id: uidFn(`seed-${index}`),
      active: true,
      menu: (data.menu || []).map((cat) => ({
        id: uidFn('cat'),
        name: cat.categoryName,
        products: (cat.products || []).map((prod) => ({
          id: uidFn('prod'),
          name: prod.name,
          description: prod.description || '',
          price: prod.price,
          imageUrl: prod.imageUrl || '',
          imageMediaId: '',
          imageMediaType: '',
          imageMediaName: '',
          imageMediaSize: 0,
          optionGroups: [],
        })),
      })),
    });
    return actions.saveRestaurant(resto);
  }));
}
