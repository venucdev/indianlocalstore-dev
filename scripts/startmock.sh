#!/usr/bin/env bash
# Starts the mock server (fake Razorpay and Cloudinary) on http://localhost:4010.
#
#   scripts/startmock.sh
#
# Use scripts/startdemo.sh to start it together with the backend and the website.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d node_modules ] || npm install

npm run mock
