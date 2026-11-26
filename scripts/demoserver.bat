@echo off
rem Starts the server a demo app talks to: the mock server (fake Razorpay and Cloudinary) and the
rem backend in demo mode, both reachable from phones on the same Wi-Fi.
rem
rem   scripts\demoserver.bat
rem
rem It uses its own database (backend\demo.sqlite3), filled with demo shops that are open around
rem the clock. The demo app then needs no account: it offers "I'm a shopper" and "I run a shop".
rem
rem Windows asks once whether to allow Node and Python on the network. Say yes for private networks.
setlocal
cd /d "%~dp0.."

if not exist node_modules (
  call npm install || exit /b 1
)
if not exist backend\.venv\Scripts\python.exe (
  echo The backend isn't set up yet. See the README, "Backend", then run this again.
  exit /b 1
)

for /f %%a in ('node scripts\lib\lanip.mjs') do set LAN_IP=%%a
if "%LAN_IP%"=="" exit /b 1

set MOCK_URL=http://%LAN_IP%:4010
set MOCK_PUBLIC_URL=%MOCK_URL%
set DEMO_MODE=1
set ALLOWED_HOSTS=*
set SECRET_KEY=demo-only-key-demo-only-key-demo-only-key
set DATABASE_URL=sqlite:///demo.sqlite3
set RAZORPAY_KEY_ID=rzp_test_mock
set RAZORPAY_KEY_SECRET=mock_key_secret
set RAZORPAY_WEBHOOK_SECRET=mock_webhook_secret
set RAZORPAY_API_BASE=%MOCK_URL%/v1
set CLOUDINARY_URL=cloudinary://mock_api_key:mock_api_secret@mockcloud
set CLOUDINARY_API_BASE=%MOCK_URL%/v1_1
set CLOUDINARY_DELIVERY_BASE=%MOCK_URL%/res

cd backend
.venv\Scripts\python manage.py migrate --noinput || exit /b 1
.venv\Scripts\python manage.py createcachetable || exit /b 1
.venv\Scripts\python manage.py seed_demo --always-open || exit /b 1
cd ..

start "ILS mock server" cmd /k "npm run mock"

echo.
echo Demo server is starting.
echo   API for the demo app   http://%LAN_IP%:8000/api/v1
echo   Build the app with     scripts\builddemoandroid.bat
echo   Phones must be on the same Wi-Fi as this computer.
echo.
cd backend
.venv\Scripts\python manage.py runserver 0.0.0.0:8000
