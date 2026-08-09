# Livrici — corrections de préparation à la sortie officielle

Date : 21 juillet 2026

## Corrections techniques intégrées

- Commande sans compte : e-mail, nom, prénom, téléphone et adresse de livraison obligatoires.
- Consentement aux CGV obligatoire avant paiement, avec enregistrement de la version acceptée et de la date.
- Bouton de paiement explicite : « Commander et payer ».
- Confirmation de commande enrichie et envoyée sur un support durable par e-mail.
- File d'e-mails transactionnelle avec reprises automatiques, temporisation et récupération après interruption du serveur.
- Webhook Stripe signé et idempotent pour paiements, remboursements, litiges, virements échoués et comptes Connect.
- Suspension automatique des virements d'une commande en litige.
- Contrôle de configuration officielle au démarrage et via `/api/ready`.
- Contrôle visible dans **Administration → Paramètres → Contrôle sortie officielle**.
- Contrôle du catalogue : catégories vides, descriptions, images et allergènes à vérifier.
- Accessibilité mobile : suppression du blocage du zoom utilisateur.
- Découpage du JavaScript par page pour réduire le chargement initial.
- Harmonisation du domaine et des exemples e-mail sur `livrici.com`.
- Dépendances corrigées : audit de production à 0 vulnérabilité connue au moment de la génération.

## Vérifications effectuées

```text
Compilation Vite : réussie
Tests serveur : 47/47 réussis
Syntaxe JavaScript serveur : réussie
Audit dépendances production (racine) : 0 vulnérabilité
Audit dépendances production (serveur) : 0 vulnérabilité
```

## Verrou de sécurité avant ouverture

Laisser dans Railway :

```env
OFFICIAL_RELEASE=false
```

Après avoir complété les variables, Stripe, SMTP, les mentions légales et tous les menus :

```bash
npm run release:check
```

Le contrôle doit terminer sans erreur. Ensuite seulement :

```env
OFFICIAL_RELEASE=true
```

Avec ce verrou actif, le serveur refuse de démarrer si une configuration obligatoire manque.

## Éléments réels encore à fournir

Le code ne peut pas inventer ces informations :

- forme juridique, capital, SIRET, adresse du siège et directeur de publication ;
- médiateur de la consommation choisi par l'entreprise ;
- clés Stripe live et secret du webhook ;
- compte SMTP réellement vérifié ;
- descriptions, photos dont les droits sont détenus et informations d'allergènes de chaque produit ;
- validation par le comptable/juriste du modèle d'encaissement et de facturation ;
- projet Android natif, AAB signé et manifeste Android pour un audit Play Store complet.

## Tests réels obligatoires avant ouverture

- paiement réussi et 3-D Secure ;
- carte refusée et paiement abandonné ;
- double clic et actualisation après paiement ;
- remboursement total ;
- ouverture et clôture d'un litige Stripe ;
- échec de virement Connect ;
- confirmation e-mail invitée et client connecté ;
- restauration d'une sauvegarde PostgreSQL ;
- conservation des images après redéploiement Railway ;
- parcours complet sur Android, iPhone, tablette et ordinateur.
