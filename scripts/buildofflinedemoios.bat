@echo off
rem Builds the OFFLINE demo iPhone app ("ILS Offline Demo") with Expo's build service.
rem
rem   scripts\buildofflinedemoios.bat
rem
rem Same idea as scripts\buildofflinedemoandroid.bat: the server is built into the app, so it needs
rem no network once installed.
rem
rem An iPhone app can only be installed on phones registered with your Apple Developer account.
rem Register each phone once with `npx eas-cli device:create` (run inside mobile\), then build.
rem See docs\NEEDED-FROM-YOU.md, item 1.2.
setlocal
cd /d "%~dp0.."

if not exist node_modules (
  call npm install || exit /b 1
)

cd mobile
call npx --yes eas-cli@latest whoami >nul 2>&1
if errorlevel 1 (
  echo You are not signed in to Expo. Run: npx eas-cli login 1>&2
  exit /b 1
)

call npx --yes eas-cli@latest build --platform ios --profile offlinedemo
