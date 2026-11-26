@echo off
rem Starts everything for a demo with no real accounts: the mock server, the backend pointed at it,
rem and the website. Each opens in its own window; close the windows to stop.
rem
rem   scripts\startdemo.bat
rem
rem First time only, set up the database and some shops:
rem   cd backend
rem   .venv\Scripts\python manage.py migrate
rem   .venv\Scripts\python manage.py createcachetable
rem   .venv\Scripts\python manage.py seed_demo
setlocal
cd /d "%~dp0.."

if not exist node_modules (
  call npm install || exit /b 1
)
if not exist backend\.venv\Scripts\python.exe (
  echo The backend isn't set up yet. See the README, "Backend", then run this again.
  exit /b 1
)

rem These make the backend and the website talk to the mock server instead of Razorpay and
rem Cloudinary. The values match the mock server's defaults.
set MOCK_URL=http://localhost:4010
set RAZORPAY_KEY_ID=rzp_test_mock
set RAZORPAY_KEY_SECRET=mock_key_secret
set RAZORPAY_WEBHOOK_SECRET=mock_webhook_secret
set RAZORPAY_API_BASE=%MOCK_URL%/v1
set CLOUDINARY_URL=cloudinary://mock_api_key:mock_api_secret@mockcloud
set CLOUDINARY_API_BASE=%MOCK_URL%/v1_1
set CLOUDINARY_DELIVERY_BASE=%MOCK_URL%/res
set VITE_RAZORPAY_SCRIPT_URL=%MOCK_URL%/mock/razorpay/checkout.js

start "ILS mock server" cmd /k "npm run mock"
start "ILS backend" cmd /k "cd backend && .venv\Scripts\python manage.py runserver 8000"
start "ILS website" cmd /k "npm run dev:web"

echo.
echo Mock server  %MOCK_URL%
echo Backend      http://localhost:8000
echo Website      http://localhost:5173
echo.
echo Pay online at checkout: the fake payment sheet opens, and "Pay" completes it.
