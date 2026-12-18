#!/usr/bin/env bash
# Builds the Android app with Expo's build service (EAS).
#
#   scripts/buildandroid.sh [profile]
#
# Profiles come from mobile/eas.json:
#   preview      an installable .apk to share with testers (default)
#   production   an .aab for the Play Store
#   development  a development client that talks to a local API
#
# Set LOCAL=1 to build on this machine instead (needs the Android SDK; Linux or macOS only).
# Set SKIP_CHECKS=1 to skip the type check and tests before the build.
#
# First time only: sign in with `npx eas-cli login`, then run `npx eas-cli init` inside mobile/.
set -euo pipefail
cd "$(dirname "$0")/.."

PROFILE="${1:-preview}"

[ -d node_modules ] || npm install

if [ "${SKIP_CHECKS:-}" != "1" ]; then
  npm run typecheck --workspace mobile
  npm test --workspace mobile
fi

cd mobile

if ! npx --yes eas-cli@28.5.0 whoami >/dev/null 2>&1; then
  echo "You are not signed in to Expo. Run: npx eas-cli login" >&2
  exit 1
fi

args=(build --platform android --profile "$PROFILE")
if [ "${LOCAL:-}" = "1" ]; then
  args+=(--local)
fi

npx --yes eas-cli@28.5.0 "${args[@]}"
