# 🚀 DÉPLOIEMENT RAILWAY — LIVRICI
## Guide complet, étape par étape

---

## ARCHITECTURE

Un seul service Railway héberge tout :

```
Internet → Railway Service (port dynamique)
              └── Express (server/src/index.js)
                    ├── /api/*        ← Routes API
                    ├── /uploads/*    ← Fichiers uploadés
                    └── /*            ← Frontend React (dist/)
```

---

## ÉTAPE 1 — PUSHER SUR GITHUB

```bash
git init
git branch -M main
git add .
git commit -m "Initial commit Livrici Railway-ready"
git remote add origin https://github.com/lechartier61-alt/Livrici.git
git push -u origin main
```

---

## ÉTAPE 2 — CRÉER LE PROJET SUR RAILWAY

1. Va sur **railway.app** → "New Project"
2. Choisis **"Deploy from GitHub repo"**
3. Sélectionne `lechartier61-alt/Livrici`
4. Railway lit `railway.toml` automatiquement ✓

---

## ÉTAPE 3 — AJOUTER POSTGRESQL

Dans le projet Railway :
1. Clique **"+ New"** → **"Database"** → **"Add PostgreSQL"**
2. Attends que le nouveau service PostgreSQL soit en ligne.
3. Ouvre ensuite le **service Livrici** → **Variables**.
4. Ajoute une variable de référence (ne copie pas un mot de passe en dur) :

```env
DATABASE_URL=${{Postgres.DATABASE_URL}}
```

Si ton service de base de données ne s'appelle pas `Postgres`, sélectionne sa
variable `DATABASE_URL` dans l'autocomplétion Railway : le nom sera adapté.

---

## ÉTAPE 4 — VARIABLES D'ENVIRONNEMENT

Dans **Settings → Variables**, ajoute :

### OBLIGATOIRES

```
NODE_ENV=production
JWT_SECRET=<clé longue — voir ci-dessous>
COOKIE_SECURE=true
TIME_ZONE=Europe/Paris
UPLOAD_DIR=/data/uploads
MIGRATE_MAX_ATTEMPTS=5
ADMIN_EMAIL=admin@livrici.com
ADMIN_PASSWORD=<mot de passe administrateur — 12 caractères minimum>
GOOGLE_CLIENT_ID=<identifiant OAuth Web Google — se termine par .apps.googleusercontent.com>
```

Générer JWT_SECRET :
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Ajoute aussi un volume Railway monté sur `/data` : les photos et vidéos publiques
envoyées par l'administration sont écrites dans `/data/uploads` et restent ainsi
présentes après un redéploiement. Les preuves privées de dépôt des livreurs sont
stockées directement dans PostgreSQL et ne dépendent pas de ce volume.

### URL PUBLIQUE (obligatoire en production)

Une fois ton domaine Railway connu :
```
CLIENT_ORIGIN=https://ton-domaine.up.railway.app
```

`CLIENT_ORIGIN` doit être l’URL HTTPS publique exacte du service. Elle protège
les requêtes, les WebSockets et sert aux liens d’e-mail et à Stripe Connect.

Le premier compte administrateur est créé automatiquement par la migration si
`ADMIN_PASSWORD` est renseignée. La migration ne remplace jamais le mot de passe
d'un administrateur existant.

Pour activer l'inscription et la connexion Google des clients, suis
`GOOGLE_CONNEXION.md`. Avec le domaine actuel, l'origine JavaScript autorisée est :

```text
https://livrici-production.up.railway.app
```

### EMAIL (optionnel)
```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=ton@email.com
SMTP_PASS=mot-de-passe-app
MAIL_FROM=Livrici <ton@email.com>
EMAIL_TEST_TO=ton@email.com
```

Le mot de passe Gmail doit être un **mot de passe d'application**, pas le mot de
passe habituel du compte. Le guide complet et la liste des notifications sont
dans `EMAILS_AUTOMATIQUES.md`. Après le redéploiement, connecte-toi en admin puis
ouvre **Paramètres → E-mails automatiques** pour vérifier SMTP et envoyer un vrai
message de test.

### STRIPE (optionnel)
```
STRIPE_SECRET_KEY=sk_live_...
STRIPE_PUBLISHABLE_KEY=pk_live_...
```

---

## ÉTAPE 5 — MIGRATION BASE DE DONNÉES

Le `preDeployCommand` Railway applique automatiquement le schéma idempotent une
fois avant la mise en ligne. Il ajoute ensuite les 12 restaurants réels et les
2 établissements « à venir » qui seraient absents. Les restaurants existants
ne sont jamais remplacés par cette initialisation automatique. Si une étape
échoue, le nouveau déploiement est arrêté proprement au lieu de faire redémarrer
le serveur en boucle. Pour lancer la migration manuellement en local :

```bash
npm --prefix server run migrate
```

Pour ajouter manuellement uniquement les restaurants manquants :

```bash
npm --prefix server run seed:reel -- --missing-only
```

Optionnel — données de démo :
```bash
npm --prefix server run seed
```

---

## ÉTAPE 6 — VÉRIFIER

| URL | Résultat attendu |
|---|---|
| `https://ton-domaine.up.railway.app/api/health` | `{"status":"ok"}` |
| `https://ton-domaine.up.railway.app/` | Page d'accueil Livrici |

---

## CORRECTIONS APPORTÉES DANS CE ZIP

| Fichier | Correction |
|---|---|
| `vite.config.js` | `base: '/'` au lieu de `'./'` — évite les pages blanches sur refresh |
| `server/src/db/pool.js` | SSL activé pour la connexion PostgreSQL de production |
| `server/src/db/migrate.js` | Diagnostic détaillé et nouvelles tentatives si PostgreSQL démarre lentement |
| `railway.toml` | Build, pre-deploy, start et healthcheck définis explicitement |
| `.nixpacks.toml` | Nouveau — Node 20 fixé |

---

## DÉPANNAGE

| Erreur | Solution |
|---|---|
| `[DATABASE_URL_MISSING]` ou `Échec :` vide | Dans le service Livrici, crée `DATABASE_URL=${{Postgres.DATABASE_URL}}`, puis redéploie |
| `SSL connection is required` | pool.js : `ssl: { rejectUnauthorized: false }` ✓ déjà corrigé |
| Page blanche après F5 | `base: '/'` dans vite.config.js ✓ déjà corrigé |
| `Cannot find module` (server) | Vérifie `postinstall` dans package.json racine |
| `ETIMEDOUT` vers `internal.api.openai.org` | Utilise ce ZIP corrigé : verrou npm nettoyé et registre public forcé |
| `Database does not exist` | Lance `npm --prefix server run migrate` |
| Port refusé | Express lit `process.env.PORT` — Railway injecte automatiquement |
| `SMTP non configuré` | Renseigne les six variables SMTP puis redéploie le service |
| Authentification SMTP refusée avec Gmail | Active la validation en deux étapes et utilise un mot de passe d'application |

---

## VARIABLES FINALES (récap Railway)

```
NODE_ENV              production
JWT_SECRET            [généré]
COOKIE_SECURE         true
DATABASE_URL          ${{Postgres.DATABASE_URL}} [référence créée dans le service Livrici]
CLIENT_ORIGIN         [URL HTTPS publique Railway — obligatoire]
TIME_ZONE             Europe/Paris
UPLOAD_DIR            /data/uploads (avec volume Railway monté sur /data)
MIGRATE_MAX_ATTEMPTS  5
```

## Contrôle de sortie officielle

Avant l'ouverture publique :

```bash
npm run release:check
```

Laisser `OFFICIAL_RELEASE=false` pendant la préparation. Le passer à `true` uniquement lorsque le contrôle ne signale plus de blocage.

Le webhook Stripe doit être créé sur :

```text
https://livrici.com/api/payment/webhook
```

Le dossier `UPLOAD_DIR=/data/uploads` doit être relié à un volume Railway persistant. Un simple chemin sans volume ne protège pas les images lors d'un redéploiement.
