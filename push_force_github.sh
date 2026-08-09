#!/usr/bin/env bash
set -e

REPO_URL="https://github.com/lechartier61-alt/Livrici.git"
BRANCH="main"
COMMIT_MESSAGE="Push force Livrici vers LRST-Panel369"

echo "Dépôt cible : $REPO_URL"
echo "Branche : $BRANCH"
echo "ATTENTION : ce script va faire un push forcé vers GitHub."
read -r -p "Continuer ? Tape OUI : " CONFIRM

if [ "$CONFIRM" != "OUI" ]; then
  echo "Annulé."
  exit 1
fi

git init
git checkout -B "$BRANCH"
git add .
git commit -m "$COMMIT_MESSAGE" || echo "Aucun nouveau changement à committer."
git remote remove origin 2>/dev/null || true
git remote add origin "$REPO_URL"

echo "Push forcé sécurisé avec --force-with-lease..."
git push -u origin "$BRANCH" --force-with-lease

echo "Terminé. Projet envoyé vers : $REPO_URL"
