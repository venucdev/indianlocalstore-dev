#!/usr/bin/env bash
# Builds the OFFLINE demo Android app (an .apk named "ILS Offline Demo") with Expo's build service.
#
#   scripts/buildofflinedemoandroid.sh
#
# This app has the server built in: it needs no computer, no Wi-Fi and no internet to run. It opens
# on "I'm a shopper" and "I run a shop", and everything works with demo data. Changes (orders,
# messages, stock) are forgotten when the app is closed.
#
# It installs beside the real app and beside "ILS Demo" (a different app id). The build itself runs
# in Expo's cloud; nothing is sent anywhere once the app is installed.
#
# First time only, sign in with `npx eas-cli login`, then run `npx eas-cli init` inside mobile/.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d node_modules ] || npm install

if ! (cd mobile && npx --yes eas-cli@latest whoami >/dev/null 2>&1); then
  echo "You are not signed in to Expo. Run: npx eas-cli login" >&2
  exit 1
fi

cd mobile
npx --yes eas-cli@latest build --platform android --profile offlinedemo
