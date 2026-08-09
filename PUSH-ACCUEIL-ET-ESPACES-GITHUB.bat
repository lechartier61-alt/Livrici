@echo off
cd /d "%~dp0"
git add .
git commit -m "Ameliore accueil et espaces admin client livreur restaurant"
git push origin main
pause
