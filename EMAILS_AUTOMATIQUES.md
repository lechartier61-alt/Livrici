# E-mails automatiques Livrici

Les e-mails sont facultatifs pour démarrer le serveur, mais les variables SMTP
doivent être complètes pour qu'un message soit réellement envoyé. Sans SMTP, le
site reste disponible et journalise seulement le déclenchement en mode démo.

## Notifications incluses

- bienvenue après la création d'un compte client, y compris avec Google ;
- confirmation au restaurateur lorsque son inscription par invitation est terminée ;
- confirmation de commande avec le lien de suivi ;
- nouvelle commande adressée au restaurant ;
- notification client aux statuts `Acceptée`, `En livraison`, `Arrivé`,
  `Déposée`, `Livrée` et `Annulée` ;
- réinitialisation du mot de passe avec un lien valable une heure ;
- message de diagnostic envoyé manuellement par un administrateur.

Les statuts intermédiaires `En préparation` et `Prête` n'envoient volontairement
pas d'e-mail afin de ne pas surcharger le client. Le suivi détaillé reste visible
dans son espace.

## Variables Railway

Dans **service Livrici → Variables**, ajoute les valeurs de ton fournisseur :

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=ton-adresse@gmail.com
SMTP_PASS=TON_MOT_DE_PASSE_APPLICATION
MAIL_FROM=Livrici <ton-adresse@gmail.com>
EMAIL_TEST_TO=ton-adresse@gmail.com
```

Pour Gmail, active la validation en deux étapes puis crée un **mot de passe
d'application**. N'utilise pas le mot de passe normal du compte. Avec un service
SMTP professionnel, remplace simplement l'hôte, le port, l'utilisateur, le mot
de passe et l'expéditeur par les valeurs fournies. Sur le port 465, utilise en
général `SMTP_SECURE=true`; sur le port 587, `SMTP_SECURE=false`.

Ne mets jamais `SMTP_PASS`, `JWT_SECRET`, `ADMIN_PASSWORD` ou une autre vraie clé
dans GitHub. Le ZIP contient uniquement des emplacements à compléter.

## Vérification après déploiement

1. Clique **Deploy Latest Commit** dans Railway après l'ajout des variables.
2. Connecte-toi au compte administrateur.
3. Ouvre **Paramètres → E-mails automatiques**.
4. Clique **Vérifier SMTP**.
5. Entre ton adresse puis clique **Envoyer un test**.
6. Vérifie aussi le dossier des courriers indésirables.

La vérification appelle réellement le serveur SMTP depuis Railway, mais ne
renvoie jamais le mot de passe SMTP au navigateur.

Depuis un terminal où les mêmes variables sont disponibles, le même test peut
être lancé avec :

```bash
npm run email:test
```

Le script termine avec un code d'erreur si la configuration est absente, si la
connexion SMTP échoue ou si le message de test n'est pas accepté.
