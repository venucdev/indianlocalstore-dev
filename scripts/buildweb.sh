#!/usr/bin/env bash
# Builds the website into web/build/client, ready to host as static files.
#
#   scripts/buildweb.sh
#
# Set SKIP_CHECKS=1 to skip the type check and tests before the build.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d node_modules ] || npm install

if [ "${SKIP_CHECKS:-}" != "1" ]; then
  npm run typecheck --workspace web
  npm test --workspace web
fi

npm run build --workspace web
echo "Website built: web/build/client"
