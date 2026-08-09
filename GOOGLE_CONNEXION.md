# Connexion Google pour les clients Livrici

Livrici utilise **Google Identity Services** avec le bouton officiel Google en
mode **popup**. La connexion Google est proposée uniquement aux comptes clients.
Les accès administrateur, restaurateur et livreur conservent leur connexion
professionnelle habituelle.

## Ce qu'il faut mettre dans les variables Railway

Dans **Railway → service Livrici → Variables**, ajoute :

```env
GOOGLE_CLIENT_ID=123456789-abcdef.apps.googleusercontent.com
CLIENT_ORIGIN=https://livrici.com
```

- `GOOGLE_CLIENT_ID` est l'identifiant du client OAuth Web créé dans Google
  Cloud. Il se termine par `.apps.googleusercontent.com`.
- `CLIENT_ORIGIN` doit être l'adresse HTTPS publique exacte utilisée par les
  clients, par exemple `https://livrici.com` ou
  `https://www.livrici.com` selon ton domaine principal.
- Il ne faut **pas** ajouter de `GOOGLE_CLIENT_SECRET` pour cette intégration.
- Il ne faut pas non plus créer de variable `VITE_GOOGLE_CLIENT_ID` : le
  frontend récupère automatiquement le client ID public depuis le serveur.

Après l'ajout ou la modification d'une variable, relance un déploiement Railway.

## Créer le client Google

1. Ouvre **Google Cloud Console → Google Auth Platform**.
2. Configure la rubrique **Branding** :
   - nom de l'application : `Livrici` ;
   - e-mail d'assistance ;
   - page d'accueil ;
   - conditions générales ;
   - politique de confidentialité ;
   - logo carré Livrici.
3. Dans **Audience**, choisis une application externe pour permettre la
   connexion de clients particuliers.
4. Dans **Clients**, crée un client OAuth de type **Application Web**.
5. Dans **Origines JavaScript autorisées**, ajoute chaque origine exacte sur
   laquelle le bouton Google peut apparaître, sans chemin :

```text
https://livrici.com
https://www.livrici.com
https://livrici-production.up.railway.app
http://localhost:5173
```

Garde seulement les domaines que tu utilises réellement. Si ton domaine Railway
est différent, remplace l'exemple par l'adresse exacte affichée dans Railway.

Le code Livrici utilise `ux_mode: popup` avec un callback JavaScript. Pour ce
fonctionnement, aucune URL de redirection OAuth supplémentaire n'est nécessaire.

## Mode test puis ouverture au public

Pendant les essais, laisse l'application en mode **Testing** et ajoute ton
adresse Gmail dans **Audience → Test users**. Une application en test n'accepte
que les utilisateurs ajoutés à cette liste.

Quand tout fonctionne, passe l'application en production. La connexion Livrici
ne demande que l'identité de base fournie par Google ; aucun accès à Gmail,
Drive, Contacts ou Calendar n'est demandé.

## Fonctionnement de sécurité déjà présent dans Livrici

- Google remet un jeton d'identité signé au navigateur.
- Livrici transmet ce jeton à son propre serveur via HTTPS.
- Le serveur vérifie la signature, l'émetteur, l'expiration et la correspondance
  avec `GOOGLE_CLIENT_ID` grâce à la bibliothèque officielle Google.
- Une première connexion crée seulement un compte avec le rôle `client`.
- Une adresse liée à un compte administrateur, restaurateur ou livreur n'est pas
  transformée en compte client Google.
- Si `GOOGLE_CLIENT_ID` est vide, le bouton Google est automatiquement masqué.

## Vérification rapide après déploiement

Ouvre cette adresse dans le navigateur :

```text
https://ton-domaine/api/auth/google/config
```

Le résultat attendu est proche de :

```json
{"enabled":true,"clientId":"123456789-abcdef.apps.googleusercontent.com"}
```

Si `enabled` vaut `false`, la variable `GOOGLE_CLIENT_ID` n'est pas présente dans
le service Railway qui exécute Livrici, ou le dernier déploiement n'a pas encore
repris la nouvelle variable.

## Association de l'application Android avec livrici.com

Le projet contient maintenant le fichier officiel Android Digital Asset Links :

```text
public/.well-known/assetlinks.json
```

Il associe :

- le domaine `https://livrici.com` ;
- le package Android `com.livrici.app` ;
- le certificat SHA-256 fourni par Google Play Console ;
- l'ouverture des liens Livrici dans l'application ;
- le partage des identifiants entre le site et l'application.

Après le déploiement Railway, vérifie que cette adresse affiche directement le
JSON, sans page HTML ni erreur :

```text
https://livrici.com/.well-known/assetlinks.json
```

Ensuite, retourne dans Google Play Console et clique sur **Créer une association
de site Web**.

Si le package ou le certificat de signature change, il faut aussi actualiser ce
fichier avant de relancer la vérification.
