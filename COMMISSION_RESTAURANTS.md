# Commission des restaurants

## Modifier un taux

1. Ouvrir **Admin → Restaurants**.
2. Le taux actuel est affiché sous chaque restaurant.
3. Cliquer sur **Modifier**.
4. Renseigner **Commission Livrici (%)**, de 0 à 50 %.
5. Vérifier l'exemple de répartition affiché, puis cliquer sur **Enregistrer**.

Le message de confirmation reprend le taux réellement renvoyé par le serveur.

## Règle de calcul

La commission est calculée sur le sous-total des articles, options comprises, et
arrondie au centime. Exemple avec un taux de 17,5 % :

- articles : 100,00 € ;
- commission Livrici : 17,50 € ;
- net restaurant : 82,50 €.

Les frais de livraison, le pourboire et les frais de service ne rentrent pas dans
la commission restaurant.

## Traçabilité

Le taux et le montant sont figés dans la commande au moment de sa création. Un
changement de contrat s'applique donc aux nouvelles commandes sans modifier les
anciennes commandes, statistiques ou virements.

Pour contrôler une commande, ouvrir **Admin → Commandes → Voir le détail**. Le
bloc « Répartition financière figée à la création » affiche :

- le taux utilisé ;
- la commission Livrici ;
- le net restaurant ;
- la part livreur actuelle ;
- le revenu plateforme estimé.

L'export CSV admin et l'export des statistiques incluent également ces colonnes.

## Paiement livreur actuel

Avant la future règle kilométrique, le livreur reçoit
100 % des frais de livraison, 100 % du pourboire et, s'il est super-livreur, le
bonus Livrici de 1,50 € par livraison.
