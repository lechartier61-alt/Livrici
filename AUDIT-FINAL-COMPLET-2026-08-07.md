# Livrici — Audit final complet du 7 août 2026

## Verdict

Cette version a été auditée et durcie sur les comptes client, restaurateur, livreur et administrateur, le cycle de commande, la carte, le GPS, le temps réel, la sécurité, PostgreSQL, le déploiement et la préparation Stripe.

**Le code peut servir de version finale candidate**, mais `OFFICIAL_RELEASE` doit rester à `false` tant que les vraies clés Stripe/SMTP/VAPID, les informations légales et les tests sur appareils réels ne sont pas terminés. Aucun audit statique ne permet d'affirmer qu'un service externe ou un GPS mobile fonctionnera à 100 % dans toutes les conditions réseau/OS.

## Résultats des contrôles exécutés

- 60 fichiers JavaScript serveur/tests passés dans `node --check` : **0 erreur de syntaxe**.
- 6 fichiers JSON analysés : **0 JSON invalide**.
- 304 imports relatifs de `src/` et `server/src/` contrôlés : **0 fichier manquant**.
- Seed réel exécuté avec `--dry` : **lecture réussie, aucune écriture DB**.
- Tests de durcissement ajoutés : **8/8 réussis**.
- Suite Node complète : **53 tests détectés, 48 réussis, 5 impossibles à charger dans l'environnement d'audit** faute de dépendances installables (`express`, `google-auth-library`, `nodemailer`). Les cinq ne sont pas des assertions fonctionnelles échouées : Node s'arrête avant leur exécution car le registre npm accessible dans l'environnement d'audit renvoie des paquets indisponibles.
- Le journal brut est conservé dans `AUDIT/tests-node-2026-08-07.tap`.

### Limite de l'environnement d'audit

`npm ci` n'a pas pu être terminé à cause du registre de paquets disponible dans l'environnement d'analyse (notamment paquets introuvables). Par conséquent, le build Vite complet, les cinq tests dépendants de modules externes et un E2E navigateur réel ne sont pas revendiqués comme exécutés. Ils doivent être relancés sur GitHub Actions/Railway ou une machine disposant de npm normal.

## Corrections finales intégrées

### GPS / navigation livreur

- Avant récupération de la commande, le bouton **Itinéraire** utilise maintenant l'adresse du restaurant.
- Après passage à `Prête` / `En livraison` / `Arrivé`, il utilise l'adresse du client.
- Une adresse de restaurant est maintenant jointe au modèle de commande retourné par l'API.
- La simple mise **En ligne** d'un livreur ne collecte plus sa position GPS toutes les 30 secondes.
- La position précise n'est envoyée que lors du partage GPS explicite pendant une livraison active.
- Passage hors ligne, déconnexion, blocage ou forçage hors ligne par un admin : les anciennes latitude/longitude de présence sont effacées.
- Le partage GPS affiche les erreurs de permission/réseau/API au lieu de prétendre continuer.
- Tentative de Wake Lock pendant le partage afin de réduire les interruptions lorsque l'écran reste actif.
- La carte client indique quand la dernière position reçue date de plus d'une minute.

**Limite importante :** Livrici reste une application web/PWA/TWA. Android/iOS peuvent suspendre JavaScript et la géolocalisation quand l'application passe réellement en arrière-plan, quand l'écran est verrouillé ou lorsque Google Maps prend le premier plan. La version actuelle améliore fortement le suivi au premier plan mais ne peut pas garantir un suivi GPS continu en arrière-plan sans composant natif de localisation en arrière-plan.

### Vie privée du suivi

- Le lien de suivi partageable ne renvoie plus le nom du client ni son adresse exacte.
- Les données privées utiles au destinataire restent disponibles via le suivi privé autorisé.
- Les rooms Socket.io sont autorisées côté serveur avant l'entrée du client dans une room.

### Déploiement / cache

- Les documents HTML sont servis avec `Cache-Control: no-store, max-age=0`.
- Les assets hashés restent en cache longue durée.
- Le frontend écoute `vite:preloadError` et recharge une seule fois de façon contrôlée lorsqu'un ancien onglet référence un chunk supprimé après déploiement.
- Cette protection cible notamment les erreurs « Failed to fetch dynamically imported module » lors d'un changement de build.

### API / réseau mobile

- Limite générale `/api` portée à 1200 requêtes / 15 min afin de ne pas casser GPS + polling + heartbeat derrière certains réseaux mobiles partagés.
- Les limites spécifiques de connexion, 2FA et mot de passe restent beaucoup plus strictes.
- `CLIENT_ORIGIN` d'exemple est harmonisé sur `https://www.livrici.com`.

### Admin

- Réinitialiser le mot de passe d'un compte réactive la connexion par mot de passe, y compris pour un compte auparavant Google-only.
- L'admin peut forcer un livreur hors ligne et ses coordonnées de présence sont effacées.
- Blocage/déblocage, super-livreur, suivi des comptes et indicateurs précédemment ajoutés sont conservés.

## Contrôle par espace

### Client

Vérifié dans le code :
- inscription client avec rôle imposé côté serveur ;
- connexion mot de passe / Google ;
- cookie de session `httpOnly`, sécurisé en production ;
- panier persistant local sans stockage du token d'authentification ;
- calcul des prix refait côté serveur ;
- minimum de commande ;
- restaurant ouvert / plateforme disponible / disponibilité livreur ;
- limitation du double clic de commande ;
- code de livraison à 6 chiffres ;
- suivi privé + Socket.io + polling de secours ;
- export/suppression de compte ;
- page publique de suppression de compte ;
- carte Leaflet/OSM sans exposition inutile de l'adresse sur le lien partageable.

À tester après mise en ligne : paiement Stripe réel/test, Google OAuth avec le vrai Client ID, e-mails et push.

### Restaurateur

Vérifié dans le code :
- accès limité au restaurant associé ;
- commandes restaurant et temps réel ;
- transitions de statut encadrées ;
- gestion menu/catégories/produits/options ;
- horaires et indisponibilités ;
- uploads contrôlés côté serveur ;
- statistiques et net estimé ;
- centre d'actions/retards ;
- données des autres restaurants protégées par les contrôles d'autorisation.

À tester avec de vraies données : notification sonore sur plusieurs téléphones/tablettes, impression/ticket si utilisé, horaires réels, produits épuisés et Stripe Connect.

### Livreur

Vérifié dans le code :
- présence en ligne/hors ligne ;
- récupération atomique d'une course ;
- refus de l'attribution à plusieurs livreurs simultanément ;
- maximum de deux courses actives ;
- course associée au livreur vérifiée côté serveur ;
- navigation restaurant puis client ;
- GPS partagé uniquement sur livraison active ;
- arrivée avec géolocalisation ;
- délai de 10 min avant preuve de dépôt sans remise en main propre ;
- photo de preuve limitée et contrôlée ;
- position de preuve vérifiée à proximité de la position d'arrivée enregistrée ;
- code client avant remise ;
- gains limités aux propres courses du livreur ;
- courses test exclues des gains ;
- export CSV ;
- nettoyage de l'ancienne position GPS hors ligne.

Attention : la vérification de distance du dépôt se base sur le point d'arrivée déclaré par GPS, pas sur un géocodage indépendant et infalsifiable de l'adresse client. Le GPS d'un navigateur reste en outre falsifiable sur un appareil compromis. Pour un niveau anti-fraude supérieur, il faudrait une couche native/attestation plus poussée.

### Administrateur

Vérifié dans le code :
- rôle admin réévalué depuis PostgreSQL à chaque requête authentifiée ;
- 2FA admin en production si activée ;
- gestion des comptes ;
- blocage/déblocage ;
- reset mot de passe ;
- super-livreur ;
- mise hors ligne livreur ;
- commandes/statistiques ;
- restaurants/menu ;
- codes promotionnels ;
- préparation des transferts/paiements ;
- état de préparation de la sortie officielle.

## Commandes / concurrence / fraude

- Les produits et prix ne sont pas acceptés tels quels depuis le navigateur : ils sont reconstruits depuis le catalogue serveur.
- Les transitions de statut sont validées.
- L'acceptation d'une course utilise transaction/verrouillage pour éviter les doubles attributions.
- Les paiements déjà utilisés sont protégés contre la réutilisation.
- Un verrou de checkout et une protection anti double-clic sont présents.
- Si une opération échoue après paiement, la logique de remboursement est prévue.
- Les annulations/remboursements et transferts Stripe Connect possèdent une logique dédiée.

Ces chemins Stripe doivent être validés avec les clés **TEST** et les webhooks avant passage en officiel.

## Stripe — état avant ajout des clés

La version doit rester :

`OFFICIAL_RELEASE=false`

Variables à fournir ultérieurement :
- `STRIPE_SECRET_KEY`
- `STRIPE_PUBLISHABLE_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_CONNECT_WEBHOOK_SECRET`

Le backend refuse une vraie commande carte en production si Stripe n'est pas correctement configuré plutôt que de simuler silencieusement un paiement.

## E-mails / notifications

À fournir ultérieurement :
- SMTP (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, etc.) ;
- VAPID (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`).

La politique CSP prévoit les services utilisés et le service worker ne met pas en cache arbitrairement les réponses API.

## Sécurité

Points contrôlés :
- Helmet + CSP + HSTS en production ;
- CORS sur le frontend officiel ;
- contrôle d'origine pour les écritures navigateur ;
- cookies sécurisés ;
- secret JWT minimal en production ;
- rôle/état de blocage/session relus depuis la DB ;
- rate limiting général + limites strictes auth/2FA/reset ;
- uploads vérifiés par type réel/magic bytes ;
- preuve de livraison privée en base ;
- aucun `dangerouslySetInnerHTML`, `eval` ou `new Function` trouvé dans `src`/`server/src` ;
- fichier de variables fourni avec placeholders, sans vraie clé Stripe ;
- `.gitignore` prévu pour secrets, dépendances et builds.

Ne jamais mettre les vraies clés Stripe, JWT, SMTP ou VAPID dans GitHub.

## Base de données

Le seed réel est lisible et la migration était déjà fonctionnelle dans les logs Railway fournis. Les avertissements PostgreSQL de requêtes concurrentes sur un même client ont été corrigés dans la version améliorée précédente.

Le mode `seed:reel --missing-only` protège les restaurants existants mais **ne met pas à jour automatiquement un restaurant déjà présent**. Pour corriger une fiche/menu déjà en production, utiliser le back-office ou une migration de catalogue dédiée.

## Qualité du catalogue actuel

Données source analysées :
- 12 restaurants actifs + 2 « à venir » ;
- 86 catégories ;
- 172 produits ;
- 53 catégories sans produit ;
- 78 produits sans image ;
- 94 images distantes/hotlinkées ;
- 145 produits sans description ;
- 0 prix invalide détecté ;
- 0 identifiant produit/catégorie dupliqué détecté.

Exemples à vérifier humainement : Carrefour n'a pas de menu dans le seed ; plusieurs catégories Food Time/Le Dépanneur sont incomplètes ; l'horaire Itamae est très limité dans les données fournies. Ces éléments n'ont pas été inventés ou remplacés automatiquement.

## Conditions avant `OFFICIAL_RELEASE=true`

1. Déployer cette version et laisser `OFFICIAL_RELEASE=false`.
2. Faire tourner `npm ci`, `npm test` et `npm run build` dans GitHub/Railway avec accès normal à npm.
3. Effectuer la checklist manuelle `CHECKLIST-TESTS-MANUELS-FINAUX.md` sur Android + iPhone + desktop.
4. Ajouter Stripe en **mode TEST**, configurer les deux webhooks et tester succès/échec/remboursement/Connect.
5. Ajouter SMTP et tester les e-mails.
6. Ajouter VAPID et tester les notifications push.
7. Compléter les mentions légales, médiateur et informations société.
8. Corriger/valider les menus et horaires réels.
9. Vérifier `https://www.livrici.com/.well-known/assetlinks.json` après déploiement si l'association Android reste utilisée.
10. Seulement ensuite passer `OFFICIAL_RELEASE=true`.

