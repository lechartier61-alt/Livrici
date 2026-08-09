# Livrici

Application de commande et livraison locale : frontend React/Vite, API Express,
PostgreSQL, Socket.io et paiements Stripe optionnels.

Les grands médias disposent de deux créations séparées : une version PC et une
version téléphone/tablette. Cela concerne le fond principal de l'accueil, les
cartes restaurant de l'accueil et la bannière photo/vidéo des fiches restaurant.
La version PC sert automatiquement de secours si la version mobile est vide.
Voir `MEDIAS_RESPONSIVE.md`.

Après la création d'un restaurant, l'administration reçoit un lien sécurisé et
un QR code à transmettre au responsable. Celui-ci renseigne son SIRET, ses
coordonnées, ses attestations et choisit son propre mot de passe. Voir
`INVITATION_RESTAURATEUR.md`.

La commission est configurable séparément pour chaque restaurant. Le taux est
figé dans chaque nouvelle commande et contrôlable dans le détail admin et les
exports. Voir `COMMISSION_RESTAURANTS.md`.

## Parcours opérationnel des commandes

- Pour une livraison, le panier reste utilisable mais le paiement est bloqué si
  aucun livreur n'a un heartbeat « en ligne » de moins de 2 minutes.
- La commande est d'abord proposée aux livreurs. Elle n'apparaît au restaurant
  qu'après acceptation par l'un d'eux.
- Le restaurant accepte ensuite la commande, annonce 15/20/30/45 minutes, peut
  signaler un retard, mettre la préparation en pause et la reprendre.
- Le livreur peut remettre la commande avec le code client. Si le client est
  absent, il signale son arrivée GPS, attend 10 minutes dans la même zone, puis
  dépose la commande avec une photo.
- La photo de dépôt est conservée dans PostgreSQL, jamais dans le dossier public
  `/uploads`, et n'est lisible que par le client, le livreur, le restaurant et
  l'administration autorisés.
- L'administration peut changer le statut et consulter le journal complet :
  création, attribution, statuts, pause/reprise, arrivée, photo et messages.
- Un compte peut être marqué « super-livreur » par l'administration. Lorsqu'il
  est en ligne et accepte une course réelle, son gain reçoit 1,50 € financé par
  Livrici, sans modifier le total client ni la part restaurant.
- Pour chaque nouvelle commande, le livreur reçoit 100 % des frais de livraison
  et 100 % du pourboire. Une future règle kilométrique pourra compléter ce calcul.

## Contenu

```text
src/              Frontend React + Vite
server/           Backend Node.js + Express + PostgreSQL
.env.example      Exemple de configuration frontend sans secret
server/.env.example Exemple de configuration backend sans secret
```

## Préparation GitHub

Les dépendances lourdes et secrets ne doivent pas être envoyés sur GitHub. Le dépôt inclut donc un `.gitignore` pour exclure notamment `node_modules`, `.env`, les builds et les fichiers d'upload.

## Variables à configurer sur l'hébergement

Frontend (mentions légales) :

```env
VITE_LEGAL_NAME=Livrici
VITE_LEGAL_FORM=...
VITE_LEGAL_CAPITAL=...
VITE_LEGAL_SIRET=...
VITE_LEGAL_ADDRESS=...
VITE_LEGAL_DIRECTOR=...
VITE_LEGAL_EMAIL=contact@livrici.com
VITE_LEGAL_MEDIATOR=...
```

Backend :

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
CLIENT_ORIGIN=https://ton-site.example.com
JWT_SECRET=une-cle-longue-et-secrete
COOKIE_SECURE=true
TIME_ZONE=Europe/Paris
UPLOAD_DIR=/data/uploads
ADMIN_EMAIL=admin@livrici.com
ADMIN_PASSWORD=mot-de-passe-solide-de-12-caracteres-minimum
GOOGLE_CLIENT_ID=identifiant-oauth-web.apps.googleusercontent.com
```

Ne mets jamais les vraies valeurs secrètes dans GitHub. Utilise les variables d'environnement de ton hébergeur.
Sur Railway, ajoute `DATABASE_URL=${{Postgres.DATABASE_URL}}` dans les variables
du **service applicatif** (en adaptant `Postgres` au nom réel du service).

## Commandes utiles

Frontend :

```bash
npm install
npm run build
npm test
```

Backend :

```bash
cd server
npm install
npm start
```

Base de données : Railway applique le schéma, puis ajoute automatiquement les
12 restaurants réels et les 2 établissements « à venir » qui seraient absents,
sans écraser leurs futures modifications administratives. Monte un volume
persistant sur `/data` pour conserver les
médias publics du restaurant. Les preuves de dépôt sont, elles, conservées dans
PostgreSQL. `npm run seed` ne crée les comptes de démonstration que si
`SEED_DEMO=true`.

Le fichier `RAILWAY_VARIABLES_A_COPIER.example` rassemble toutes les variables
Railway. `GOOGLE_CONNEXION.md` décrit l'activation du bouton Google pour les
clients. `EMAILS_AUTOMATIQUES.md` explique la configuration SMTP et le test réel
depuis le compte administrateur. Si `ADMIN_PASSWORD` est renseignée, la migration
crée automatiquement le premier compte administrateur.

## Envoi vers le dépôt GitHub

Le dépôt cible est :

```text
https://github.com/lechartier61-alt/Livrici.git
```

Les commandes Git Bash complètes sont dans `GIT_BASH_ENVOI_GITHUB.txt`.

## Amélioration des espaces métiers — août 2026

Les espaces administrateur, restaurateur et livreur ont été renforcés sans changer l’architecture du projet. Le détail des changements se trouve dans `AMELIORATIONS-ESPACES-METIERS-2026-08-06.md`.

## Admin & conformité — mise à jour 9 août 2026

La version comprend désormais :
- suivi de dernière connexion et dernière activité authentifiée de tous les comptes ;
- flux des dernières actions métier des commandes dans le tableau admin ;
- centre Admin → Conformité ;
- mentions légales renforcées et variables RCS/RNE/TVA/téléphone/médiateur ;
- parcours en ligne de déclaration de rétractation ;
- contrôles RGPD/géolocalisation/AIPD/DPA/DAC7/DSA/facturation électronique ;
- verrou `LEGAL_COMPLIANCE_SIGNOFF` avant sortie officielle.

Consulter `AMELIORATIONS-ADMIN-LEGAL-2026-08-09.md` et `CHECKLIST-JURIDIQUE-AVANT-PRODUCTION-2026-08-09.md` avant le passage en production.
