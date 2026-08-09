#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
git add .
git commit -m "Ajoute le pack UX Premium complet Livrici"
git push origin main
