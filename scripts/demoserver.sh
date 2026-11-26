#!/usr/bin/env bash
# Starts the server a demo app talks to: the mock server (fake Razorpay and Cloudinary) and the
# backend in demo mode, both reachable from phones on the same Wi-Fi.
#
#   scripts/demoserver.sh
#
# It uses its own database (backend/demo.sqlite3), filled with demo shops that are open around the
# clock. The demo app then needs no account: it offers "I'm a shopper" and "I run a shop".
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d node_modules ] || npm install
if [ ! -x backend/.venv/bin/python ]; then
  echo "The backend isn't set up yet. See the README, \"Backend\", then run this again."
  exit 1
fi

LAN_IP="$(node scripts/lib/lanip.mjs)"
export MOCK_URL="http://$LAN_IP:4010"
export MOCK_PUBLIC_URL="$MOCK_URL"
export DEMO_MODE=1
export ALLOWED_HOSTS='*'
export SECRET_KEY=demo-only-key-demo-only-key-demo-only-key
export DATABASE_URL=sqlite:///demo.sqlite3
export RAZORPAY_KEY_ID=rzp_test_mock
export RAZORPAY_KEY_SECRET=mock_key_secret
export RAZORPAY_WEBHOOK_SECRET=mock_webhook_secret
export RAZORPAY_API_BASE="$MOCK_URL/v1"
export CLOUDINARY_URL=cloudinary://mock_api_key:mock_api_secret@mockcloud
export CLOUDINARY_API_BASE="$MOCK_URL/v1_1"
export CLOUDINARY_DELIVERY_BASE="$MOCK_URL/res"

(
  cd backend
  .venv/bin/python manage.py migrate --noinput
  .venv/bin/python manage.py createcachetable
  .venv/bin/python manage.py seed_demo --always-open
)

trap 'kill 0' EXIT
npm run mock &

echo
echo "Demo server is starting."
echo "  API for the demo app   http://$LAN_IP:8000/api/v1"
echo "  Build the app with     scripts/builddemoandroid.sh"
echo "  Phones must be on the same Wi-Fi as this computer."
echo
cd backend
.venv/bin/python manage.py runserver 0.0.0.0:8000
