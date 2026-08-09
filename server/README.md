# Livrici — Backend API

API REST Livrici basée sur Express, PostgreSQL, JWT, cookies httpOnly, contrôle des rôles côté serveur, recalcul serveur des prix et validation des entrées.

## Configuration attendue

Créer les variables d'environnement côté hébergeur à partir de `server/.env.example`.

Variables principales :

```env
PORT=4000
NODE_ENV=production
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
CLIENT_ORIGIN=https://ton-site.example.com
JWT_SECRET=une-cle-longue-et-secrete
COOKIE_SECURE=true
```

## Scripts

```bash
npm install
npm run migrate
npm run seed
npm start
```

`npm run seed` charge des données de démonstration. À éviter sur une base de production réelle si tu ne veux pas de données de test.

## Endpoints principaux

```text
POST   /api/auth/login
POST   /api/auth/register
POST   /api/auth/logout
GET    /api/auth/me

GET    /api/restaurants
GET    /api/restaurants/:slug
POST   /api/restaurants
PATCH  /api/restaurants/:id/toggle
DELETE /api/restaurants/:id

GET    /api/orders
POST   /api/orders
GET    /api/orders/code/:code
PATCH  /api/orders/:id/status
POST   /api/orders/:id/messages

GET    /api/reviews
POST   /api/reviews

GET    /api/promos
POST   /api/promos
DELETE /api/promos/:id

POST   /api/applications/restaurant
POST   /api/applications/courier
GET    /api/applications

GET    /api/settings
PATCH  /api/settings
```

## Sécurité

- Mots de passe hashés avec bcrypt
- JWT en cookie httpOnly
- Contrôle d'accès par rôle côté serveur
- Prix recalculés côté serveur
- Rate limiting sur l'API et la connexion
- Helmet pour les en-têtes de sécurité
- CORS limité via `CLIENT_ORIGIN`
- Validation des entrées avec Zod
