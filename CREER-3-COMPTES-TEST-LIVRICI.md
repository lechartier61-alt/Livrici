# Créer les trois comptes de test Livrici

Le projet contient un script sécurisé qui crée ou met à jour :

- un compte **client** ;
- un compte **restaurateur**, lié à un restaurant actif ;
- un compte **livreur**.

Aucun mot de passe n'est enregistré dans GitHub.

## Variables Railway recommandées

```env
TEST_CLIENT_NAME=Client test Livrici
TEST_CLIENT_EMAIL=client.test@livrici.com
TEST_CLIENT_PASSWORD=REMPLACER_PAR_UN_MOT_DE_PASSE_DE_12_CARACTERES_MINIMUM

TEST_RESTAURANT_NAME=Restaurateur test Livrici
TEST_RESTAURANT_EMAIL=restaurant.test@livrici.com
TEST_RESTAURANT_PASSWORD=REMPLACER_PAR_UN_MOT_DE_PASSE_DE_12_CARACTERES_MINIMUM
TEST_RESTAURANT_SLUG=buff-et

TEST_DRIVER_NAME=Livreur test Livrici
TEST_DRIVER_EMAIL=livreur.test@livrici.com
TEST_DRIVER_PASSWORD=REMPLACER_PAR_UN_MOT_DE_PASSE_DE_12_CARACTERES_MINIMUM
```

`TEST_RESTAURANT_SLUG` doit correspondre au slug d'un restaurant actif. S'il est omis, le premier restaurant actif sera utilisé.

## Lancer la création

Dans le terminal Railway du service Livrici :

```bash
npm run accounts:test:create
```

Le script est réexécutable : il ne crée pas de doublon. Il met à jour les trois comptes existants et les débloque.

Si une variable de mot de passe est omise :

- pour un nouveau compte, un mot de passe fort est généré et affiché une seule fois dans les logs ;
- pour un compte existant, son mot de passe actuel est conservé.

Après les essais, supprimez ou bloquez ces comptes depuis l'administration avant une ouverture publique.
