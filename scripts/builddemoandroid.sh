#!/usr/bin/env bash
# Builds the demo Android app (an .apk named "ILS Demo") with Expo's build service (EAS).
#
#   scripts/builddemoandroid.sh [api address]
#
# The demo app opens on "I'm a shopper" and "I run a shop": no sign-up, no password. It talks to the
# server from scripts/demoserver.sh. Without an address it uses this computer's address on the local
# network, so phones must be on the same Wi-Fi. To demo from anywhere, host the demo server somewhere
# public and pass its address:
#
#   scripts/builddemoandroid.sh https://my-demo.example.com/api/v1
#
# It installs beside the real app (a different app id). First time only, sign in with
# `npx eas-cli login`, then run `npx eas-cli init` inside mobile/.
set -euo pipefail
cd "$(dirname "$0")/.."

API="${1:-http://$(node scripts/lib/lanip.mjs):8000/api/v1}"
echo "Demo app will talk to $API"

[ -d node_modules ] || npm install

if ! (cd mobile && npx --yes eas-cli@28.5.0 whoami >/dev/null 2>&1); then
  echo "You are not signed in to Expo. Run: npx eas-cli login" >&2
  exit 1
fi

# The address travels inside eas.json; it is put back afterwards, even if the build fails.
node scripts/lib/demoprofile.mjs set "$API"
trap 'node scripts/lib/demoprofile.mjs restore' EXIT
cd mobile
npx --yes eas-cli@28.5.0 build --platform android --profile demo
