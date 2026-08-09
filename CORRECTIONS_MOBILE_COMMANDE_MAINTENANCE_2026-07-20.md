# Livrici — corrections mobile, commande invité et maintenance

## Mode maintenance administrateur

Chemin : **Administration → Paramètres → Écran de maintenance**.

- Bouton ON/OFF.
- Titre et message personnalisables.
- Une fois activé, le site et l’application Web affichent uniquement l’écran de maintenance.
- Il n’y a aucun bouton « Réessayer ».
- Une petite bulle verrouillée apparaît uniquement en bas à droite de cet écran.
- La bulle ouvre une connexion réservée au compte administrateur.
- Une fois connecté, l’administrateur accède normalement à `/admin` pour désactiver le mode maintenance.
- Les paiements et nouvelles commandes sont également bloqués côté serveur pendant la maintenance.

La migration PostgreSQL est idempotente : les nouvelles colonnes sont créées automatiquement au prochain déploiement.

## Commande sans compte

Un visiteur peut commander et payer sans créer de compte. Avant le paiement, il doit obligatoirement renseigner :

- prénom ;
- nom ;
- téléphone valide ;
- adresse complète pour une livraison.

Un bandeau lui propose de créer un compte Livrici, sans l’y obliger. Le panier reste enregistré dans le navigateur. La commande invité est créée dans le même circuit restaurant/livreur/admin qu’une commande avec compte.

## Fenêtre flottante des plats

Un clic sur la carte d’un plat ouvre une fenêtre avec :

- photo agrandie ;
- nom, description, prix et allergènes ;
- options et suppléments éventuels ;
- bouton d’ajout au panier ;
- croix discrète de fermeture.

Le bouton `+` conserve l’ajout rapide pour les plats sans option.

## Affichage téléphone

- largeur verrouillée sur celle du téléphone ;
- suppression des débordements horizontaux ;
- cartes, images, catégories et en-tête restaurant adaptés aux petits écrans ;
- ouverture sans mise à l’échelle automatique de la page Web.

## Association Android

Le fichier suivant est conservé :

`public/.well-known/assetlinks.json`

Il associe `livrici.com` au package Android `com.livrici.app` avec l’empreinte SHA-256 fournie.
