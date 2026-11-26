#!/usr/bin/env bash
# Starts everything for a demo with no real accounts: the mock server, the backend pointed at it,
# and the website. Press Ctrl+C to stop all three.
#
#   scripts/startdemo.sh
#
# First time only, set up the database and some shops:
#   cd backend
#   .venv/bin/python manage.py migrate
#   .venv/bin/python manage.py createcachetable
#   .venv/bin/python manage.py seed_demo
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d node_modules ] || npm install
if [ ! -x backend/.venv/bin/python ]; then
  echo "The backend isn't set up yet. See the README, \"Backend\", then run this again."
  exit 1
fi

# These make the backend and the website talk to the mock server instead of Razorpay and
# Cloudinary. The values match the mock server's defaults.
export MOCK_URL=http://localhost:4010
export RAZORPAY_KEY_ID=rzp_test_mock
export RAZORPAY_KEY_SECRET=mock_key_secret
export RAZORPAY_WEBHOOK_SECRET=mock_webhook_secret
export RAZORPAY_API_BASE="$MOCK_URL/v1"
export CLOUDINARY_URL=cloudinary://mock_api_key:mock_api_secret@mockcloud
export CLOUDINARY_API_BASE="$MOCK_URL/v1_1"
export CLOUDINARY_DELIVERY_BASE="$MOCK_URL/res"
export VITE_RAZORPAY_SCRIPT_URL="$MOCK_URL/mock/razorpay/checkout.js"

trap 'kill 0' EXIT
npm run mock &
(cd backend && .venv/bin/python manage.py runserver 8000) &
npm run dev:web &

echo
echo "Mock server  $MOCK_URL"
echo "Backend      http://localhost:8000"
echo "Website      http://localhost:5173"
echo
echo "Pay online at checkout: the fake payment sheet opens, and \"Pay\" completes it."
wait
