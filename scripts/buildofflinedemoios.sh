#!/usr/bin/env bash
# Builds the OFFLINE demo iPhone app ("ILS Offline Demo") with Expo's build service.
#
#   scripts/buildofflinedemoios.sh
#
# Same idea as scripts/buildofflinedemoandroid.sh: the server is built into the app, so it needs no
# network once installed.
#
# An iPhone app can only be installed on phones registered with your Apple Developer account.
# Register each phone once with `npx eas-cli device:create` (run inside mobile/), then build.
# See docs/NEEDED-FROM-YOU.md, item 1.2.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d node_modules ] || npm install

if ! (cd mobile && npx --yes eas-cli@28.5.0 whoami >/dev/null 2>&1); then
  echo "You are not signed in to Expo. Run: npx eas-cli login" >&2
  exit 1
fi

cd mobile
npx --yes eas-cli@28.5.0 build --platform ios --profile offlinedemo
