@echo off
rem Builds the OFFLINE demo Android app (an .apk named "ILS Offline Demo") with Expo's build service.
rem
rem   scripts\buildofflinedemoandroid.bat
rem
rem This app has the server built in: it needs no computer, no Wi-Fi and no internet to run. It opens
rem on "I'm a shopper" and "I run a shop", and everything works with demo data. Changes (orders,
rem messages, stock) are forgotten when the app is closed.
rem
rem It installs beside the real app and beside "ILS Demo" (a different app id). The build itself
rem runs in Expo's cloud; nothing is sent anywhere once the app is installed.
rem
rem First time only, sign in with `npx eas-cli login`, then run `npx eas-cli init` inside mobile\.
setlocal
cd /d "%~dp0.."

if not exist node_modules (
  call npm install || exit /b 1
)

cd mobile
call npx --yes eas-cli@28.5.0 whoami >nul 2>&1
if errorlevel 1 (
  echo You are not signed in to Expo. Run: npx eas-cli login 1>&2
  exit /b 1
)

call npx --yes eas-cli@28.5.0 build --platform android --profile offlinedemo
