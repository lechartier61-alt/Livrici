@echo off
setlocal
cd /d "%~dp0"
echo Verification Git...
git status >nul 2>&1 || (
  echo Ce dossier n'est pas encore un depot Git. Clonez votre depot puis copiez ces fichiers dedans.
  pause
  exit /b 1
)
git add .
git commit -m "Livrici: conformite Google Play, securite comptes, confidentialite livreurs et Stripe Connect"
if errorlevel 1 echo Aucun nouveau changement a valider ou erreur Git.
git push origin main
pause
