@echo off
cd /d "%~dp0"
git add .
git commit -m "Ajoute le pack UX Premium complet Livrici"
git push origin main
pause
