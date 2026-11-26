#!/usr/bin/env bash
# Builds the website, then the Android app, then the iOS app.
#
#   scripts/buildall.sh [mobile-profile]
#
# The profile (default: preview) is passed to both mobile builds. SKIP_CHECKS and LOCAL work as
# they do in the individual scripts.
set -euo pipefail
here="$(dirname "$0")"

"$here/buildweb.sh"
"$here/buildandroid.sh" "${1:-preview}"
"$here/buildios.sh" "${1:-preview}"
