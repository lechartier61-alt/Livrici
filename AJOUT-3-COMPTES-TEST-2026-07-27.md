# Ajout de trois comptes de test Livrici

Cette version ajoute une commande sécurisée pour créer ou mettre à jour :

1. un compte client ;
2. un compte restaurateur lié à un restaurant actif ;
3. un compte livreur.

Commande Railway :

```bash
npm run accounts:test:create
```

Les paramètres sont décrits dans `CREER-3-COMPTES-TEST-LIVRICI.md`.

Sécurité :

- aucun mot de passe réel dans GitHub ;
- 12 caractères minimum ;
- hash bcrypt avec coût 12 ;
- aucun doublon d'adresse e-mail ;
- refus de transformer un compte administrateur ;
- comptes existants débloqués et sessions précédentes invalidées ;
- mot de passe aléatoire généré uniquement si un nouveau compte n'a pas de mot de passe Railway.
