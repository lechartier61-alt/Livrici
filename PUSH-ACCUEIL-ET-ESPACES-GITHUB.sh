#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
git add .
git commit -m "Ameliore accueil et espaces admin client livreur restaurant"
git push origin main
