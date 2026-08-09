# Livrici — Checklist de recette finale

Cocher chaque ligne sur une version de staging/production avec `OFFICIAL_RELEASE=false` jusqu'à la fin de la recette.

## 1. Déploiement

- [ ] `npm ci` racine réussit.
- [ ] `npm --prefix server ci` réussit.
- [ ] `npm test` réussit entièrement.
- [ ] `npm run build` réussit.
- [ ] Migration PostgreSQL réussit.
- [ ] `seed:reel --missing-only` ne duplique aucun restaurant.
- [ ] `/api/health` répond.
- [ ] `www.livrici.com` charge après un déploiement neuf.
- [ ] Laisser un ancien onglet ouvert, redéployer, revenir dessus : l'application récupère correctement un chunk obsolète.
- [ ] HTTPS et certificat valides.
- [ ] Aucune clé/secrète visible dans le dépôt ou dans le frontend compilé.

## 2. Client — Android Chrome/PWA

- [ ] Inscription e-mail.
- [ ] Validation des conditions/confidentialité.
- [ ] Connexion/déconnexion/reconnexion.
- [ ] Mot de passe oublié.
- [ ] Connexion Google une fois `GOOGLE_CLIENT_ID` configuré.
- [ ] Recherche et consultation de chaque restaurant.
- [ ] Catégories/options/suppléments.
- [ ] Ajout/suppression/modification panier.
- [ ] Minimum de commande bloquant.
- [ ] Restaurant fermé bloquant.
- [ ] Aucun livreur disponible : message correct.
- [ ] Adresse de livraison.
- [ ] Code promo valide/invalide/expiré.
- [ ] Double clic sur Commander ne crée pas deux commandes.
- [ ] Suivi de commande temps réel.
- [ ] Carte livreur visible seulement quand pertinent.
- [ ] Position ancienne clairement signalée.
- [ ] Code de livraison à 6 chiffres.
- [ ] Historique des commandes.
- [ ] Export des données.
- [ ] Suppression du compte.

## 3. Client — iPhone Safari/PWA

Répéter les tests critiques Android :
- [ ] authentification ;
- [ ] panier ;
- [ ] checkout ;
- [ ] suivi temps réel ;
- [ ] carte ;
- [ ] retour depuis arrière-plan ;
- [ ] installation PWA si utilisée.

## 4. Restaurateur — desktop + téléphone/tablette

- [ ] Connexion au bon restaurant uniquement.
- [ ] Une commande d'un autre restaurant n'est jamais visible.
- [ ] Nouvelle commande reçue en temps réel.
- [ ] Son de nouvelle commande si activé.
- [ ] Accepter/refuser selon le workflow prévu.
- [ ] Passer en préparation.
- [ ] Mettre prêt.
- [ ] Retard/pause restaurant.
- [ ] États impossibles refusés.
- [ ] Menu : créer/modifier/supprimer catégorie.
- [ ] Menu : créer/modifier/supprimer produit.
- [ ] Options/suppléments.
- [ ] Produit indisponible.
- [ ] Upload JPG/PNG valide.
- [ ] Upload faux fichier/image trop grosse refusé.
- [ ] Horaires de chaque jour.
- [ ] Fermeture exceptionnelle si disponible.
- [ ] Minimum de commande.
- [ ] Statistiques et net estimé cohérents.
- [ ] Affichage responsive sans bouton inaccessible.

## 5. Livreur — scénario complet téléphone réel

### Présence
- [ ] Se mettre en ligne sans permission GPS : doit fonctionner pour recevoir des courses.
- [ ] La mise en ligne seule ne déclenche pas la localisation du téléphone.
- [ ] Se mettre hors ligne.
- [ ] Se reconnecter et vérifier que l'ancienne coordonnée n'est pas réutilisée.

### Prise de course
- [ ] Deux livreurs essaient de prendre la même course au même moment : un seul gagne.
- [ ] Un livreur ne peut pas dépasser la limite de courses actives.
- [ ] Avant retrait, **Itinéraire** ouvre l'adresse du restaurant.
- [ ] À partir de `Prête/En livraison`, **Itinéraire** ouvre l'adresse client.
- [ ] Tester Google Maps sur Android.
- [ ] Tester Apple Plans sur iPhone.

### GPS en livraison
- [ ] Démarrer partage GPS avec permission accordée.
- [ ] Le client voit les mises à jour.
- [ ] Refuser la permission GPS : message explicite.
- [ ] Désactiver GPS système pendant la course : message explicite.
- [ ] Couper Internet puis le remettre.
- [ ] Garder Livrici au premier plan écran allumé pendant 5-10 min.
- [ ] Passer dans Google Maps puis revenir : vérifier reprise du partage.
- [ ] Verrouiller l'écran : noter le comportement réel de l'OS (le web peut être suspendu).
- [ ] Forcer le livreur hors ligne depuis admin : le partage/présence ne doit pas rester considéré actif.

### Livraison
- [ ] Marquer arrivée avec GPS.
- [ ] Tentative de preuve avant 10 minutes refusée.
- [ ] Après 10 minutes, photo valide + GPS acceptés si scénario dépôt autorisé.
- [ ] Photo non-image refusée.
- [ ] Position manifestement trop éloignée du point d'arrivée refusée.
- [ ] Remise avec mauvais code refusée.
- [ ] Remise avec bon code réussie.
- [ ] Gains mis à jour une seule fois.
- [ ] Export CSV des gains.

## 6. Admin

- [ ] Connexion admin + 2FA.
- [ ] Mauvais code 2FA et limite de tentatives.
- [ ] Dashboard/statistiques.
- [ ] Liste/recherche des comptes.
- [ ] Bloquer un client.
- [ ] Débloquer un client.
- [ ] Réinitialiser son mot de passe et tester le nouveau mot de passe.
- [ ] Bloquer un livreur en ligne : il passe hors ligne et anciennes coordonnées effacées.
- [ ] Activer/désactiver super-livreur.
- [ ] Restaurateurs : créer/modifier/supprimer si prévu.
- [ ] Commandes : états et détails.
- [ ] Codes promos.
- [ ] Mode maintenance.
- [ ] État de préparation de sortie officielle.
- [ ] Responsive admin sur téléphone et desktop.

## 7. Socket.io / temps réel

- [ ] Client et restaurant connectés en même temps : nouvelle commande instantanée.
- [ ] Livreur reçoit une nouvelle course sans recharger.
- [ ] Changement de statut visible chez les acteurs autorisés.
- [ ] GPS visible sur le bon suivi seulement.
- [ ] Un utilisateur tente de rejoindre une room d'une autre commande : refus.
- [ ] Coupure WebSocket : le polling de secours maintient l'état.
- [ ] Reconnexion réseau : Socket.io rejoint correctement les rooms nécessaires.

## 8. Stripe — à faire après ajout des clés TEST

- [ ] Utiliser uniquement des clés Stripe TEST pendant cette phase.
- [ ] PaymentIntent réussi.
- [ ] Carte refusée.
- [ ] Authentification 3-D Secure.
- [ ] Abandon checkout.
- [ ] Double soumission du même paiement.
- [ ] Webhook plateforme avec signature valide.
- [ ] Webhook avec signature invalide refusé.
- [ ] Commande payée puis erreur métier : remboursement prévu/constaté.
- [ ] Annulation client/restaurateur selon règles : remboursement correct.
- [ ] Stripe Connect compte restaurateur/livreur selon modèle utilisé.
- [ ] Transfert réussi.
- [ ] Échec de transfert et retry.
- [ ] Reversal lors d'un remboursement après transfert.
- [ ] Vérifier montants commission/net au centime près.
- [ ] Vérifier qu'aucune clé secrète Stripe n'arrive dans le bundle frontend.

## 9. E-mails

Après configuration SMTP :
- [ ] e-mail test ;
- [ ] mot de passe oublié ;
- [ ] confirmations de commande prévues ;
- [ ] échec SMTP n'empêche pas une opération critique de façon incohérente ;
- [ ] expéditeur/SPF/DKIM/DMARC selon le fournisseur.

## 10. Notifications push

Après VAPID :
- [ ] autorisation utilisateur ;
- [ ] refus permission sans blocage de l'app ;
- [ ] push restaurant ;
- [ ] push livreur ;
- [ ] clic notification ouvre la bonne page ;
- [ ] abonnement expiré nettoyé.

## 11. Catalogue réel

- [ ] Carrefour : menu réel complété ou fiche désactivée.
- [ ] Vérifier les 53 catégories actuellement vides.
- [ ] Compléter/remplacer les 78 images manquantes.
- [ ] Héberger localement/CDN les 94 images distantes si possible.
- [ ] Compléter les 145 descriptions manquantes si nécessaires.
- [ ] Vérifier horaires Itamae.
- [ ] Vérifier Food Time.
- [ ] Vérifier Le Dépanneur.
- [ ] Vérifier prix, allergènes et options avec chaque restaurant.

## 12. Juridique / sortie officielle

- [ ] Nom légal/form juridique/capital/SIRET/adresse/directeur publiés.
- [ ] Médiateur consommation.
- [ ] Politique de confidentialité finale.
- [ ] Conditions de commande/livraison/remboursement finales.
- [ ] Page suppression de compte accessible sans connexion.
- [ ] Déclarations Google Play cohérentes avec GPS/paiement/données.
- [ ] Tous les points Release Readiness verts.
- [ ] Seulement alors : `OFFICIAL_RELEASE=true`.
