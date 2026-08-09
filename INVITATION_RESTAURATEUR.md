# Invitation d'un restaurateur

## Depuis l'administration

1. Ouvre **Admin → Restaurants → Nouveau**.
2. Crée le restaurant normalement.
3. Après l'enregistrement, Livrici affiche automatiquement un lien sécurisé et
   son QR code.
4. Utilise **Copier le lien** pour l'envoyer par message ou **Télécharger le QR**
   pour l'imprimer ou le montrer au restaurateur.

Pour un restaurant déjà créé, ouvre **Modifier → Invitation restaurateur**.
Le bouton **Renouveler** crée une nouvelle invitation et désactive immédiatement
la précédente.

## Informations demandées au restaurateur

- raison sociale de l'entreprise ;
- nom du responsable ;
- e-mail qui servira à la connexion ;
- téléphone et adresse de l'établissement ;
- SIRET à 14 chiffres avec contrôle de sa clé ;
- mot de passe personnel de 12 caractères minimum ;
- acceptation des CGU, de la confidentialité et des attestations d'hygiène et de
  représentation de l'établissement.

Une fois le formulaire validé, le compte est directement rattaché au restaurant.
Le responsable peut se connecter et gérer ses commandes, horaires, menus et
médias. Un e-mail de confirmation lui est envoyé si SMTP est configuré.

## Sécurité

- validité de 7 jours ;
- une seule utilisation possible ;
- 32 octets aléatoires générés par le serveur ;
- seul le hash SHA-256 du jeton est stocké en base ;
- QR code créé localement, sans transmettre le lien à un site tiers ;
- ancien lien révoqué lors d'un renouvellement ;
- e-mail et SIRET uniques ;
- création du compte, enregistrement du dossier et consommation du lien dans une
  seule transaction PostgreSQL.

La migration Railway crée automatiquement la table et les nouveaux champs avant
le redéploiement. Aucune manipulation manuelle de PostgreSQL n'est nécessaire.
