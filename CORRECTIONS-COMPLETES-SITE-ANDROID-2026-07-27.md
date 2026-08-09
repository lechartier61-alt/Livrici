# Livrici — corrections complètes site et Android

Date : 27 juillet 2026

## Corrections techniques intégrées au site

### Conformité Google Play

- Page publique de confidentialité : `https://www.livrici.com/privacy`
- Page publique de suppression de compte : `https://www.livrici.com/delete-account`
- Formulaire de suppression accessible sans connexion
- Demande enregistrée dans PostgreSQL et remontée dans les signalements administratifs
- Protection anti-abus par limitation de débit, honeypot et réponse non révélatrice
- Empreinte Google Play complète dans `/.well-known/assetlinks.json`

### Sécurité des comptes

- Double authentification par code e-mail pour le compte administrateur lorsque `ADMIN_2FA_REQUIRED=true`
- Changement d’adresse e-mail soumis au mot de passe actuel et à la validation de la nouvelle adresse
- Jetons et codes temporaires stockés sous forme de hash avec expiration et nombre de tentatives limité
- Sessions existantes invalidées après changement de mot de passe

### Confidentialité livreur

- Les livreurs non attribués ne voient plus le nom, le téléphone, l’adresse exacte, les articles ni les notes du client
- Ils voient uniquement la zone approximative et les informations nécessaires pour évaluer la course
- L’adresse exacte et les instructions du client ne sont communiquées qu’au livreur assigné

### Stripe Connect

- Deux routes webhook séparées :
  - plateforme : `/api/payment/webhook`
  - comptes Connect : `/api/payment/connect-webhook`
- Deux secrets de signature indépendants
- Déduplication et nouvelle tentative des événements échoués
- Virements restaurant et livreur liés à la charge d’origine avec `source_transaction`
- Reprise des transferts lors d’un remboursement intégral ou d’un litige
- Suspension financière et alerte administration lorsque la reprise est incomplète
- Contrôle de l’état des comptes Connect et des virements échoués

### Contrôle de sortie officielle

Le serveur bloque une sortie officielle lorsque `OFFICIAL_RELEASE=true` et que des éléments essentiels manquent : Stripe, webhooks, SMTP, double authentification, contact confidentialité ou informations légales.

## Configuration Android intégrée

- Package : `com.livrici.app`
- Version visible : `5.0.0`
- Code de version : `20260725`
- `compileSdk 36`
- `targetSdk 36`
- `minSdk 23`
- Java 17
- Liens vérifiés pour `livrici.com` et `www.livrici.com`
- Empreinte de signature Google Play complète

Le fichier `gradle/wrapper/gradle-wrapper.jar` n’est pas inclus, car il n’était pas présent dans le projet source et n’a pas pu être téléchargé dans l’environnement de préparation. Les scripts `REGENERER-GRADLE-WRAPPER.bat` et `.sh` permettent de le recréer avec une installation locale de Gradle ou Android Studio.

## Variables Railway importantes

Copier et remplir les vraies valeurs depuis `RAILWAY_VARIABLES_A_COPIER.example` :

```env
CLIENT_ORIGIN=https://livrici.com
OFFICIAL_RELEASE=false
ADMIN_2FA_REQUIRED=true
DATA_PRIVACY_EMAIL=privacy@livrici.com
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_CONNECT_WEBHOOK_SECRET=whsec_...
```

Les informations juridiques, clés Stripe, identifiants SMTP et mots de passe restent à fournir par le propriétaire du service. Aucune valeur réelle n’a été inventée ou intégrée dans le ZIP.

## Contrôles effectués

- syntaxe de tous les fichiers JavaScript serveur validée avec Node.js ;
- 60 fichiers frontend JavaScript/JSX contrôlés statiquement lors de la préparation ;
- 318 imports locaux contrôlés ;
- structure CSS contrôlée ;
- 11 fichiers XML Android valides ;
- fichier `assetlinks.json` valide ;
- 40 tests autonomes réussis ;
- 5 groupes de tests n’ont pas démarré dans l’environnement de préparation, uniquement faute de paquets npm installés (`express`, `nodemailer`, `google-auth-library`) ;
- aucun secret, keystore, AAB, APK ni fichier `.env` inclus.

La compilation Vite complète et la compilation Gradle/AAB doivent être exécutées après installation des dépendances sur Railway et dans Android Studio.
