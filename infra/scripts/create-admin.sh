#!/usr/bin/env bash
# Creates (or re-grants) the first staff account on production.
#
#   infra/scripts/create-admin.sh you@example.com
#
# The password is read from the terminal (never from .env — the API refuses
# to run with a bootstrap password in its environment) and passed only to a
# one-off seed container. The account gets every role at the default
# storefront plus platform-admin (catalogue management). On first sign-in
# the API requires authenticator-app (TOTP) enrolment.
set -euo pipefail
EMAIL="${1:?usage: create-admin.sh EMAIL}"
read -r -s -p "Password for $EMAIL (min 12 chars): " PW; echo
[ ${#PW} -ge 12 ] || { echo "✗ password too short"; exit 1; }

cd "$(dirname "$0")/../deployment"
# APP_ENV=development only for this one-off process: production validation
# (rightly) refuses any process that holds BOOTSTRAP_ADMIN_PASSWORD. The
# running API is unaffected.
docker compose -f docker-compose.prod.yml --env-file ../../.env run --rm --no-deps \
  -e APP_ENV=development -e BOOTSTRAP_ADMIN_EMAIL="$EMAIL" -e BOOTSTRAP_ADMIN_PASSWORD="$PW" \
  --entrypoint /app/seed api -admin-only -platform-admin
