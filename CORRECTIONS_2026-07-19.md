# Corrections Livrici — 19 juillet 2026

## Menus visibles côté client

- Les anciens menus sans propriété `visible` sont désormais considérés comme visibles par défaut, comme dans l'administration.
- L'API normalise les catégories et les produits avant de les envoyer au site public.
- La page restaurant ouvre automatiquement la première catégorie contenant des produits.
- Les futures données initiales enregistrent explicitement les catégories comme visibles.
- Tests automatiques ajoutés sur les 12 restaurants et les 172 produits du catalogue transcrit.

## Invitation restaurateur avec lien et QR code

- Création automatique d'une invitation juste après l'ajout d'un restaurant par
  l'administration.
- QR code généré localement dans le navigateur, lien copiable et image PNG
  téléchargeable, sans service QR externe.
- Invitation aléatoire valable 7 jours, à usage unique ; seul son hash est
  conservé en PostgreSQL et chaque renouvellement révoque l'ancien lien.
- Formulaire lié au bon établissement : raison sociale, responsable, e-mail,
  téléphone, adresse, SIRET, mot de passe et attestations obligatoires.
- Création atomique du compte restaurateur et rattachement au restaurant, avec
  contrôle d'unicité de l'e-mail et du SIRET.
- Dossier professionnel visible uniquement par l'administration et le
  restaurateur concerné, jamais dans l'API publique.
- E-mail de confirmation automatique après activation lorsque SMTP est configuré.

## Médias séparés PC et téléphone/tablette

- Deux fonds photo/vidéo distincts pour le grand visuel de la page d'accueil.
- Pour chaque restaurant, deux images de carte d'accueil et deux bannières de
  fiche restaurant, ces dernières acceptant aussi les vidéos.
- Sélection automatique téléphone/tablette selon la largeur et le type de
  pointeur, avec repli sur la version PC si aucun média mobile n'est fourni.
- Les anciens médias restent utilisés comme versions PC : aucune création déjà
  enregistrée n'est supprimée par la migration.
- Types vidéo des bannières restaurant désormais conservés en PostgreSQL.
- Formulaires identiques disponibles côté administration et côté restaurateur,
  avec aperçus et dimensions conseillées.

## E-mails automatiques vérifiables

- Configuration SMTP validée avant l'envoi : hôte, port, mode sécurisé,
  identifiants et adresse expéditrice.
- Nouveau panneau réservé à l'administrateur dans **Paramètres → E-mails
  automatiques** pour tester la connexion SMTP de Railway et envoyer un vrai
  message de diagnostic.
- E-mails de bienvenue, confirmation client, nouvelle commande restaurant,
  suivi des étapes clés, dépôt avec photo et réinitialisation du mot de passe.
- Liens et boutons harmonisés avec le bordeaux Livrici ; contenus dynamiques
  échappés et accès local/URL de Nodemailer désactivés.
- Script `npm run email:test`, guide `EMAILS_AUTOMATIQUES.md` et tests isolés du
  transport SMTP pour éviter les faux positifs.

## Connexion Google et configuration Railway

- Inscription et connexion des clients avec Google Identity Services sur les
  pages client, sans exposer ni stocker le mot de passe Google.
- Vérification serveur du jeton Google (signature, audience, émetteur,
  expiration et email vérifié) avant toute création de session.
- Création automatique d'un compte de rôle `client` lors de la première
  connexion ; les comptes professionnels et administrateurs restent séparés.
- Le bouton est automatiquement masqué tant que `GOOGLE_CLIENT_ID` n'est pas
  configuré.
- Le premier administrateur est créé automatiquement pendant la migration quand
  `ADMIN_EMAIL` et `ADMIN_PASSWORD` sont définies.
- Nouveau modèle `RAILWAY_VARIABLES_A_COPIER.example` et guide
  `GOOGLE_CONNEXION.md`.

## Affichage cohérent sur téléphone

- Le thème visuel reste désormais clair même lorsque le téléphone Android est
  réglé en mode sombre.
- La barre du navigateur, le manifeste PWA et les raccourcis utilisent le
  bordeaux Livrici `#9b1735` à la place de l'ancien orange.
- L'ancienne icône orange « L » a été remplacée par une icône bordeaux.

## Mise à jour : suivi complet et disponibilité des livreurs

- Présence livreur gérée par le serveur avec statut en ligne et heartbeat de
  30 secondes ; une présence silencieuse depuis plus de 2 minutes ne permet plus
  à un client de payer.
- Vérification de capacité avant l'intention Stripe puis une seconde fois dans
  la transaction de création. Si la capacité disparaît après paiement, le
  mécanisme de remboursement automatique existant prend le relais.
- Nouveau parcours livraison : `En attente de livreur` → `Livreur assigné` →
  acceptation restaurant → préparation → livraison.
- Super-livreurs activables côté administration, avec bonus Livrici de 1,50 €
  intégré au virement livreur et déduit du revenu plateforme.
- Pause/reprise restaurant avec motif, délai ajouté à l'ETA et notifications au
  client et au livreur.
- Arrivée GPS, délai de 10 minutes et contrôle d'une zone de 250 m avant dépôt
  avec photo. Le fichier est validé par signature JPEG/PNG/WebP, limité à 8 Mo,
  stocké dans PostgreSQL et servi par une route authentifiée.
- Statut terminal `Déposée`, compatible avec les gains, virements, statistiques,
  avis, reçus et suivi client.
- Journal `order_events` consultable dans le détail de commande : statut,
  attribution, pause, reprise, arrivée, dépôt et messagerie commune.
- L'administration dispose d'un sélecteur de tous les statuts et du bouton de
  gestion super-livreur dans la page Utilisateurs.
- Correctifs mobiles sur les lignes de courses/commandes, les formulaires, les
  chiffres de statistiques, la timeline et la navigation basse active.

## Correctif de déploiement PostgreSQL

- La migration refuse maintenant immédiatement une `DATABASE_URL` absente avec
  un diagnostic Railway explicite, au lieu d'afficher `Échec :` sans détail.
- Les erreurs réseau groupées PostgreSQL sont développées dans les logs et les
  connexions transitoirement indisponibles sont retentées jusqu'à 5 fois.
- Railway lance la migration avec `preDeployCommand` : un échec bloque le
  nouveau déploiement proprement sans faire redémarrer le conteneur en boucle.
- Après la migration, Railway ajoute automatiquement les 12 restaurants réels
  et les 2 établissements « à venir » absents, sans remplacer ceux déjà modifiés.
- Le catalogue `server/src/db/data/livrici-reel.json` est explicitement conservé
  par Git afin qu'il soit toujours présent dans l'image de déploiement Railway.
- Dans le service applicatif Railway, `DATABASE_URL` doit référencer
  `${{Postgres.DATABASE_URL}}` (nom du service à adapter si nécessaire).

## Principales corrections

- Les logos des cartes restaurants sont maintenant séparés des couvertures :
  pastille de 52 px, image entière non recadrée et aucun masquage de la bannière.
- Les boutons et le filtre « Favoris » ont été retirés de l'accueil et des pages restaurants.
- La page de connexion a été entièrement restructurée : présentation professionnelle,
  formulaire plus lisible, accès client/restaurant/livreur séparés et responsive mobile.
- calcul serveur fiable des produits, quantités, options, suppléments, promotions,
  frais de livraison, frais de service, commissions et pourboires ;
- rôles, sessions et WebSockets revérifiés depuis PostgreSQL ; inscription publique
  limitée au rôle client et invalidation des sessions après changement de mot de passe ;
- liens de suivi protégés par jetons cryptographiques, avec un jeton partageable
  distinct qui ne révèle pas le code de remise ;
- code de remise à six chiffres, transitions de statut atomiques et attribution
  concurrente des courses verrouillée ;
- paiement Stripe lié à une commande précise, anti-rejeu, remboursement des annulations,
  rapprochement automatique des paiements abandonnés et reprise des virements Connect ;
- uploads réellement envoyés au serveur, validation par signature de fichier et dossier
  persistant configurable avec `UPLOAD_DIR` ;
- CSP, contrôle d’origine, limitation de débit, prévention XSS/CSV et validation Zod ;
- archivage des restaurants sans effacer l’historique ;
- avis réservés aux commandes livrées, une fois par commande, avec identité publique réduite ;
- horaires et statistiques calculés dans `Europe/Paris` ;
- navigation mobile complète, écrans admin Utilisateurs/Signalements rétablis et carte
  Leaflet intégrée au bundle ;
- politique de confidentialité, CGU, FAQ et mentions mises en cohérence avec l’application ;
- dépendances mises à jour et carte chargée dans un bloc séparé pour alléger le chargement initial.

## Correctif : commission propre à chaque restaurant

- Le taux choisi dans l'éditeur admin n'est plus supprimé lors de la préparation
  de la requête : il est bien enregistré dans PostgreSQL.
- La limite de l'interface et celle du serveur sont alignées de 0 à 50 %.
- L'éditeur affiche en direct la répartition sur 100 € et la liste admin montre
  le taux actuel de chaque restaurant.
- Chaque nouvelle commande conserve le taux appliqué ainsi que le montant de la
  commission. Une modification future ne réécrit pas l'historique.
- Le détail admin/restaurateur, les statistiques restaurateur et les exports CSV
  permettent de contrôler le taux, la commission et le net restaurant.
- Le calcul partagé et son arrondi au centime sont couverts par quatre tests.
- Procédure détaillée : `COMMISSION_RESTAURANTS.md`.

## Correctif : part livreur sur les frais de livraison

- Pour chaque nouvelle commande, le livreur reçoit maintenant 100 % des frais
  de livraison au lieu de 80 %, plus 100 % du pourboire.
- Le bonus super-livreur de 1,50 € reste ajouté lors de l'attribution de la course.
- Les revenus Livrici n'intègrent plus les anciens 20 % des frais de livraison.
- Les virements Stripe, les gains livreur, les statistiques, les détails admin
  et les exports utilisent tous le même montant `courier_fee` figé sur la commande.
- Les commandes historiques conservent leur répartition d'origine.

## Vérifications effectuées

```text
npm test       40 tests réussis sur 40
npm run build  compilation Vite réussie
npm audit      0 vulnérabilité (racine et serveur)
node --check   syntaxe serveur et tests validée
GET /api/health 200 avec en-têtes de sécurité
```

Les tests avec PostgreSQL, Stripe et un SMTP réels doivent être réalisés dans
l’environnement de préproduction, car aucune base ni clé externe n’était fournie
avec l’archive. Le panneau admin effectue ensuite le contrôle SMTP réel depuis Railway.

## À renseigner avant publication

1. Compléter les variables `VITE_LEGAL_*` de `.env.example` avec l’identité juridique,
   le SIRET, le siège, le directeur de publication et le médiateur réels.
2. Configurer les variables obligatoires de `server/.env.example`, en particulier
   `DATABASE_URL`, `CLIENT_ORIGIN`, `JWT_SECRET`, `TIME_ZONE` et `UPLOAD_DIR`.
3. Monter un volume Railway sur `/data` si `UPLOAD_DIR=/data/uploads`.
4. Ajouter ensemble les clés Stripe du même mode, puis tester paiement, annulation,
   remboursement et virements Connect en mode test.
5. Ajouter les variables SMTP, puis utiliser **Admin → Paramètres → E-mails
   automatiques** pour vérifier la connexion et envoyer un message de test.
6. Vérifier les durées de conservation et les textes contractuels avec le conseil juridique
   de l’entreprise avant l’ouverture commerciale.

Le fichier `railway.toml` applique désormais automatiquement le schéma PostgreSQL avant
le démarrage du serveur.

## Ajustement supplémentaire — logos de la page d'accueil

- Logos des cartes restaurants agrandis de 52 px à 70 px sur ordinateur.
- Taille adaptée à 66 px sur mobile.
- Marge blanche intérieure réduite de 4 px à 1 px.
- Affichage recadré au centre pour mieux utiliser toute la surface du logo.
- Espacement du titre et du contenu recalculé pour éviter tout chevauchement.
- Guide `GOOGLE_CONNEXION.md` actualisé avec les variables Railway, les domaines
  autorisés et la procédure Google Auth Platform.
- Build Vite réussi et 44 tests serveur réussis.
