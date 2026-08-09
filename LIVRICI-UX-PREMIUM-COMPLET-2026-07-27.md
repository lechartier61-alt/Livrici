# Livrici — Pack UX Premium complet

Date : 27 juillet 2026

Cette version rassemble les améliorations visuelles et fonctionnelles des espaces client, restaurateur, livreur et administrateur, ainsi que le nouveau tunnel de commande multi-pages.

## Accueil et découverte

- Recherche parmi les restaurants, les plats et leurs descriptions.
- Filtres rapides : ouvert, rapide, mieux noté, petits frais et favoris.
- Filtres par type de cuisine et tris par délai, note, frais ou minimum de commande.
- Restaurants favoris enregistrés localement.
- Mise en avant des favoris, restaurants récents et établissements déjà commandés.
- Cartes restaurants enrichies : statut, promotion, note, délai, livraison et minimum de commande.
- Nouvelle famille d’icônes SVG cohérente avec l’identité Livrici.
- Affichage responsive pour téléphone et ordinateur.

## Restaurant et menu public

- Recherche directe d’un plat dans le menu.
- Navigation par catégories avec nombre de produits.
- Cartes produits modernisées et informations plus lisibles.
- États épuisé, indisponible et allergènes mieux présentés.
- Fenêtre de configuration des plats conservée.

## Panier et parcours de commande

- Panier flottant et récapitulatif de prix plus clair.
- Progression vers le minimum de commande.
- Tunnel séparé en six pages :
  1. Planification et mode de remise
  2. Coordonnées ou connexion
  3. Adresse
  4. Instructions et pourboire
  5. Vérification et conditions
  6. Paiement
- Brouillon de commande conservé entre les pages et après une connexion.
- Note restaurant et instructions livreur stockées séparément.
- Confidentialité par rôle : chaque professionnel reçoit uniquement la note qui le concerne.
- Confirmation de commande et e-mails enrichis avec les instructions pertinentes.

## Espace client

- Nouvelle page d’accueil du compte.
- Commande active et progression visibles immédiatement.
- Accès rapide aux adresses, favoris et historique.
- Fonction « Commander à nouveau ».
- Suivi de commande modernisé.
- Affichage séparé des notes restaurant et livreur.

## Espace restaurateur

- Tableau de bord recentré sur les commandes urgentes.
- Statut ouvert/en pause plus lisible.
- Indicateurs du jour modernisés.
- Accès rapide à la disponibilité des produits.
- File de commandes et outils mieux hiérarchisés.
- Impression du ticket avec la note cuisine uniquement.

## Espace livreur

- Bouton de disponibilité plus visible.
- Mise en avant de la course actuelle.
- Itinéraire récupération/livraison plus clair.
- Instructions du client visibles sur la course assignée.
- Actions principales regroupées : appel, navigation et changement de statut.
- Gains et courses disponibles présentés plus simplement.

## Administration

- Tableau de bord transformé en centre de pilotage.
- Statistiques essentielles mises en avant.
- Centre d’alertes : paiements, menus incomplets, restaurants inactifs et commandes anciennes.
- Accès rapides aux commandes, restaurants, livreurs et paramètres.
- Navigation et cartes harmonisées avec les autres comptes.

## Base de données et serveur

La migration ajoute automatiquement :

- `orders.restaurant_note`
- `orders.courier_note`

Les anciennes notes sont recopiées vers la note restaurant pour conserver la compatibilité.

## Vérifications réalisées

- Transpilation statique de 60 fichiers JavaScript/JSX : réussie.
- Vérification de tous les imports locaux : réussie.
- Vérification de syntaxe de tous les fichiers serveur : réussie.
- Vérification de structure du CSS : réussie.
- 30 tests autonomes : 30 réussis.
- Test spécifique de séparation et confidentialité des notes : réussi.
- Recherche de clés Stripe et de clés privées dans l’archive : aucun secret trouvé.

La compilation Vite complète et les cinq tests nécessitant les dépendances externes n’ont pas pu être exécutés dans l’environnement de préparation, car le registre npm a répondu HTTP 503. Railway réinstallera les dépendances lors du déploiement. Une vérification de préproduction reste recommandée avant la production.

## Contrôle conseillé après déploiement

1. Tester une commande livraison et une commande à emporter.
2. Tester un client invité puis un client connecté.
3. Vérifier la note cuisine côté restaurateur.
4. Vérifier l’instruction côté livreur assigné.
5. Tester le paiement Stripe en mode test.
6. Tester les favoris, la recherche et la commande à nouveau.
7. Tester sur un petit téléphone, une tablette et un ordinateur.
