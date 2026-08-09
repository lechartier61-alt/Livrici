# Pousser Livrici sur GitHub (Git Bash)

Dépôt : https://github.com/lechartier61-alt/Livrici.git

## Premier envoi

Dézippe le projet, ouvre Git Bash DANS le dossier `livrici`, puis colle :

```bash
git init
git add .
git commit -m "Livrici - application complete"
git branch -M main
git remote add origin https://github.com/lechartier61-alt/Livrici.git
git push -u origin main
```

Au moment du push, GitHub demandera de t'identifier (fenêtre de connexion
ou token). Si le terminal demande un mot de passe : utilise un
**Personal Access Token** (GitHub → Settings → Developer settings →
Personal access tokens), pas ton mot de passe de compte.

## Si le push est refusé (« rejected »)

Ça veut dire que le dépôt GitHub contient déjà quelque chose
(par exemple un README créé à l'initialisation). Deux options :

```bash
# Option A — récupérer ce qui est sur GitHub puis pousser
git pull --rebase origin main
git push -u origin main
```

```bash
# Option B — ÉCRASER le contenu du dépôt par ta version locale
# (seulement si tu es sûr que rien d'important n'est sur GitHub)
git push -u origin main --force
```

## Mises à jour suivantes

```bash
git add .
git commit -m "description des changements"
git push
```

## Rappels
- Ne committe JAMAIS un fichier `.env` réel (le `.gitignore` les exclut déjà).
- Variables à configurer en production (Railway) : `DATABASE_URL`, `JWT_SECRET`,
  `CLIENT_ORIGIN`, et en option `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`,
  `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.
- Les migrations SQL s'appliquent automatiquement pendant le pre-déploiement Railway.
- Dans le service applicatif Railway, crée la référence
  `DATABASE_URL=${{Postgres.DATABASE_URL}}` (nom `Postgres` à adapter si besoin).
