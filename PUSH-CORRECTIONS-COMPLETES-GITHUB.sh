#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
git add .
git commit -m "Livrici: conformité Google Play, sécurité comptes, confidentialité livreurs et Stripe Connect" || true
git push origin main
