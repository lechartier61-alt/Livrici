#!/usr/bin/env bash
set +e

REPO_URL="https://github.com/lechartier61-alt/Livrici.git"
BRANCH="main"

echo "Correction Railway : migration PostgreSQL et diagnostic DATABASE_URL"
echo "Depot cible : $REPO_URL"
echo

if [ ! -d .git ]; then
  git init
fi

git checkout -B "$BRANCH"
git add railway.toml .railwayignore CORRECTION_CRASH_RAILWAY.txt CORRECTIONS_2026-07-19.md RAILWAY_DEPLOIEMENT.md PUSH-GITHUB.md GIT_BASH_ENVOI_GITHUB.txt package.json package-lock.json server/package.json server/package-lock.json src server vite.config.js index.html .gitignore README.md 2>/dev/null

git commit -m "Fix Railway PostgreSQL deployment" || echo "Aucun nouveau changement a committer."

git remote remove origin 2>/dev/null
git remote add origin "$REPO_URL"

echo
echo "Push normal..."
git push -u origin "$BRANCH"
STATUS=$?

if [ $STATUS -ne 0 ]; then
  echo
  echo "Le push normal a echoue. Tentative en --force-with-lease..."
  git push -u origin "$BRANCH" --force-with-lease
  STATUS=$?
fi

echo
if [ $STATUS -eq 0 ]; then
  echo "OK : correction envoyee sur GitHub. Retourne sur Railway puis Redeploy."
else
  echo "ECHEC : copie les lignes d'erreur ci-dessus."
fi

echo
read -p "Appuie sur Entree pour fermer..."
exit $STATUS
