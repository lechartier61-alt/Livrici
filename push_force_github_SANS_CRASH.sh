#!/usr/bin/env bash
# PUSH FORCE GITHUB — VERSION SANS CRASH
# Accepte oui/OUI, garde la fenêtre ouverte, et écrit un log.

set -u

cd "$(dirname "$0")" || exit 1

REPO_URL="https://github.com/lechartier61-alt/Livrici.git"
BRANCH="main"
COMMIT_MESSAGE="feat: hero dynamique — video/image admin, suppression filigrane, upload video"
LOG_FILE="push_force_log.txt"

# Enregistre tout dans un fichier log ET affiche à l'écran.
exec > >(tee -a "$LOG_FILE") 2>&1

pause_end() {
  status=$?
  echo ""
  echo "------------------------------------------------------------"
  if [ "$status" -eq 0 ]; then
    echo "TERMINE : le script est arrivé au bout."
  else
    echo "ERREUR : le script s'est arrêté avec le code $status."
    echo "Regarde les lignes juste au-dessus, ou envoie-moi le fichier : $LOG_FILE"
  fi
  echo "Log enregistré dans : $LOG_FILE"
  echo "------------------------------------------------------------"
  read -r -p "Appuie sur ENTREE pour fermer... " _
  exit "$status"
}
trap pause_end EXIT

run() {
  echo ""
  echo "> $*"
  "$@"
}

echo "============================================================"
echo " PUSH FORCE GITHUB — SANS CRASH"
echo "============================================================"
echo "Dossier actuel : $(pwd)"
echo "Depot cible   : $REPO_URL"
echo "Branche       : $BRANCH"
echo ""
echo "ATTENTION : un push force peut remplacer ce qui existe deja sur GitHub."
read -r -p "Continuer ? Tape oui : " CONFIRM

CONFIRM_LC="$(printf '%s' "$CONFIRM" | tr '[:upper:]' '[:lower:]')"
if [ "$CONFIRM_LC" != "oui" ] && [ "$CONFIRM_LC" != "o" ]; then
  echo "Annule par l'utilisateur."
  exit 0
fi

if ! command -v git >/dev/null 2>&1; then
  echo "Git n'est pas trouve. Installe Git for Windows puis relance."
  exit 2
fi

# Configuration locale minimale pour éviter l'erreur 'Author identity unknown'.
if ! git config user.name >/dev/null 2>&1; then
  run git config user.name "Cisco Les Maquisards"
fi
if ! git config user.email >/dev/null 2>&1; then
  run git config user.email "lesmaquisards611@gmail.com"
fi

run git init

# Crée ou force la branche main, compatible selon versions de Git.
if git checkout -B "$BRANCH"; then
  echo "Branche $BRANCH prete."
else
  run git branch -M "$BRANCH"
fi

run git add -A

if git diff --cached --quiet; then
  echo "Aucun nouveau changement a committer."
else
  run git commit -m "$COMMIT_MESSAGE"
fi

# Configure le remote origin proprement.
if git remote get-url origin >/dev/null 2>&1; then
  run git remote set-url origin "$REPO_URL"
else
  run git remote add origin "$REPO_URL"
fi

echo ""
echo "Remote configure :"
run git remote -v

echo ""
echo "Tentative de push force securise : --force-with-lease"
if git push -u origin "$BRANCH" --force-with-lease; then
  echo ""
  echo "SUCCES : projet envoye sur GitHub."
  exit 0
fi

echo ""
echo "Le push securise a echoue."
echo "Si l'erreur dit 'stale info' ou 'fetch first', on recupere les infos distantes puis on retente."
run git fetch origin "$BRANCH" || true

if git push -u origin "$BRANCH" --force-with-lease; then
  echo ""
  echo "SUCCES : projet envoye sur GitHub apres fetch."
  exit 0
fi

echo ""
echo "Le push securise refuse encore."
echo "Derniere option : push FORCE total."
read -r -p "Vraiment ecraser le depot distant ? Tape FORCE : " FORCE_CONFIRM

if [ "$FORCE_CONFIRM" = "FORCE" ]; then
  run git push -u origin "$BRANCH" --force
  echo ""
  echo "SUCCES : push force total termine."
else
  echo "Push force total non lance."
  exit 3
fi
