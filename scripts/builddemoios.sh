#!/usr/bin/env bash
# Builds the demo iPhone app ("ILS Demo") with Expo's build service (EAS).
#
#   scripts/builddemoios.sh [api address]
#
# Same idea as scripts/builddemoandroid.sh: the app opens on "I'm a shopper" and "I run a shop", and
# talks to the server from scripts/demoserver.sh (or to the address you pass).
#
# An iPhone app can only be installed on phones registered with your Apple Developer account.
# Register each phone once with `npx eas-cli device:create` (run inside mobile/), then build.
# See docs/NEEDED-FROM-YOU.md, item 1.2.
set -euo pipefail
cd "$(dirname "$0")/.."

API="${1:-http://$(node scripts/lib/lanip.mjs):8000/api/v1}"
echo "Demo app will talk to $API"

[ -d node_modules ] || npm install

if ! (cd mobile && npx --yes eas-cli@28.5.0 whoami >/dev/null 2>&1); then
  echo "You are not signed in to Expo. Run: npx eas-cli login" >&2
  exit 1
fi

node scripts/lib/demoprofile.mjs set "$API"
trap 'node scripts/lib/demoprofile.mjs restore' EXIT
cd mobile
npx --yes eas-cli@28.5.0 build --platform ios --profile demo
