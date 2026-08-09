# Livrici — amélioration des espaces métiers

Date : 6 août 2026

Cette version améliore le projet existant `Livrici-COMPLET-ASSETLINKS` sans créer une nouvelle application et sans modifier sa technologie principale.

## Espace restaurateur

- Nouveau centre d’actions avec commandes à accepter, retards, commandes prêtes en attente et problèmes de menu.
- File active des prochaines commandes avec ordre de priorité opérationnel.
- Calcul financier plus juste : ventes produits, commission Livrici et net restaurant estimé.
- Panier moyen et suivi des commandes du jour.
- Indice de qualité du menu : catégories vides, images et descriptions manquantes.
- Détection visuelle des commandes en retard.
- Tri des commandes selon l’urgence métier plutôt que seulement par date.
- Statut prenant en compte les horaires réels du restaurant.

## Espace livreur

- Les gains et historiques sont limités aux courses réellement attribuées au livreur connecté.
- Les courses test sont exclues des gains.
- Utilisation de la date réelle de fin de course pour les statistiques quotidiennes.
- Course active priorisée selon son statut.
- Gains du jour, moyenne par course, total sur 7 jours et total général.
- Export CSV personnel des gains.
- Avertissement visuel pour les courses restées trop longtemps sans livreur.
- Saisie du code de livraison corrigée et limitée à 6 chiffres.
- Rappel de confidentialité sur les adresses et numéros des clients.

## Administration

- Nouvelle présentation des comptes sous forme de cartes métier.
- Recherche par nom, email ou restaurant.
- Indicateurs par utilisateur : commandes actives, terminées et montant métier estimé.
- Affichage du restaurant associé au compte restaurateur.
- Statut Stripe Connect plus lisible.
- Statut en ligne des livreurs et dernier signal reçu.
- Possibilité de forcer un livreur hors ligne.
- Gestion du bonus super-livreur, blocage et réinitialisation du mot de passe conservée et améliorée.

## Serveur et sécurité

- Correction de l’avertissement PostgreSQL lié aux requêtes concurrentes sur un même client.
- Configuration du fuseau horaire PostgreSQL dès l’ouverture de la connexion.
- Contrôles d’invitation restaurateur rendus séquentiels et atomiques.
- Valeurs sensibles supprimées du fichier d’exemple Railway.
- Aucun secret réel ne doit être ajouté au dépôt GitHub.

## Vérifications réalisées

- Syntaxe validée sur tous les fichiers JavaScript serveur.
- Syntaxe JSX/JavaScript validée sur tout le frontend avec TypeScript en mode analyse.
- Recherche de clés Stripe, Google, PostgreSQL et fichiers de certificats privés.

L’installation `npm ci` n’a pas pu être rejouée dans l’environnement de préparation car son miroir npm interne ne contenait pas une archive dépendance. Le projet conserve ses fichiers `package-lock.json` d’origine pour une installation reproductible sur GitHub Actions, Railway ou un poste local.
