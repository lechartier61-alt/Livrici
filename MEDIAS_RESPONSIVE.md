# Médias PC et téléphone/tablette

Livrici sélectionne automatiquement la création adaptée à l'appareil. Les
écrans jusqu'à 1024 px et les appareils tactiles sans survol utilisent la
version téléphone/tablette. Si cette version n'est pas renseignée, la version
PC est affichée : les médias déjà présents continuent donc de fonctionner.

## Fond principal de l'accueil

Connecte-toi en administrateur puis ouvre **Paramètres → Fond de la page
d'accueil** :

- version PC : image ou vidéo, format conseillé `1920 × 900 px` ;
- version téléphone/tablette : image ou vidéo, format conseillé `900 × 1400 px`.

Les vidéos sont silencieuses, en boucle et limitées à 30 Mo.

## Médias des restaurants

L'administrateur les trouve dans **Restaurants → Modifier → Médias**. Chaque
restaurateur retrouve les mêmes champs dans **Infos → Médias responsive du
restaurant** :

- logo unique : image carrée ;
- carte d'accueil PC : image `1200 × 700 px` ;
- carte d'accueil téléphone/tablette : image `900 × 600 px` ;
- fiche restaurant PC : photo ou vidéo `1600 × 700 px` ;
- fiche restaurant téléphone/tablette : photo ou vidéo `900 × 1200 px`.

Les images envoyées sont redimensionnées et converties en WebP lorsque le
navigateur le permet. Les fichiers restent stockés dans le volume Railway prévu
par `UPLOAD_DIR=/data/uploads`.

## Mise en ligne

La commande de migration Railway ajoute automatiquement les nouveaux champs
PostgreSQL avant le démarrage. Après l'envoi sur GitHub, utilise **Deploy Latest
Commit**. Aucun changement manuel de la base n'est nécessaire.
