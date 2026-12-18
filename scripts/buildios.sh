#!/usr/bin/env bash
# Builds the iOS app with Expo's build service (EAS). The build runs in Expo's cloud, so this works
# from any computer, but it needs a paid Apple Developer account for devices and the App Store.
#
#   scripts/buildios.sh [profile]
#
# Profiles come from mobile/eas.json:
#   preview      an internal build for registered test devices (default)
#   production   an App Store build
#   development  a development client that talks to a local API
#
# Set LOCAL=1 to build on this machine instead (macOS with Xcode only).
# Set SKIP_CHECKS=1 to skip the type check and tests before the build.
#
# First time only: sign in with `npx eas-cli login`, then run `npx eas-cli init` inside mobile/.
set -euo pipefail
cd "$(dirname "$0")/.."

PROFILE="${1:-preview}"

if [ "${LOCAL:-}" = "1" ] && [ "$(uname -s)" != "Darwin" ]; then
  echo "A local iOS build needs macOS. Leave LOCAL unset to build in Expo's cloud." >&2
  exit 1
fi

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

args=(build --platform ios --profile "$PROFILE")
if [ "${LOCAL:-}" = "1" ]; then
  args+=(--local)
fi

npx --yes eas-cli@28.5.0 "${args[@]}"
