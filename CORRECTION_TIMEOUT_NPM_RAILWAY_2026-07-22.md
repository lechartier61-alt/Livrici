# Correction du crash Railway — 22 juillet 2026

## Cause trouvée

Le fichier `server/package-lock.json` contenait une URL privée et inaccessible depuis Railway pour télécharger `body-parser@1.20.6` :

`packages.applied-caas-gateway1.internal.api.openai.org/...`

Cela provoquait l'erreur `ETIMEDOUT` pendant le `postinstall`.

## Corrections appliquées

- remplacement de l'URL privée par l'URL publique officielle `registry.npmjs.org` ;
- utilisation de `npm ci` pour le serveur au lieu de `npm install` ;
- ajout d'un fichier `.npmrc` imposant le registre npm public et des délais/réessais réseau plus robustes ;
- aucun changement fonctionnel dans l'application.

## Déploiement

Pousser cette version sur GitHub, puis lancer un nouveau déploiement Railway. Utiliser **Clear build cache / Redeploy** si Railway réutilise un ancien cache.
