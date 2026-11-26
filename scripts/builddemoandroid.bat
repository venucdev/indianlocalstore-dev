@echo off
rem Builds the demo Android app (an .apk named "ILS Demo") with Expo's build service (EAS).
rem
rem   scripts\builddemoandroid.bat [api address]
rem
rem The demo app opens on "I'm a shopper" and "I run a shop": no sign-up, no password. It talks to
rem the server from scripts\demoserver.bat. Without an address it uses this computer's address on
rem the local network, so phones must be on the same Wi-Fi. To demo from anywhere, host the demo
rem server somewhere public and pass its address:
rem
rem   scripts\builddemoandroid.bat https://my-demo.example.com/api/v1
rem
rem It installs beside the real app (a different app id). First time only, sign in with
rem `npx eas-cli login`, then run `npx eas-cli init` inside mobile\.
setlocal
cd /d "%~dp0.."

set "API=%~1"
if "%API%"=="" (
  for /f %%a in ('node scripts\lib\lanip.mjs') do set "API=http://%%a:8000/api/v1"
)
if "%API%"=="" exit /b 1
echo Demo app will talk to %API%

if not exist node_modules (
  call npm install || exit /b 1
)

cd mobile
call npx --yes eas-cli@latest whoami >nul 2>&1
if errorlevel 1 (
  echo You are not signed in to Expo. Run: npx eas-cli login 1>&2
  exit /b 1
)
cd ..

rem The address travels inside eas.json; it is put back afterwards, even if the build fails.
call node scripts\lib\demoprofile.mjs set "%API%" || exit /b 1
cd mobile
call npx --yes eas-cli@latest build --platform android --profile demo
set "RESULT=%ERRORLEVEL%"
cd ..
call node scripts\lib\demoprofile.mjs restore
exit /b %RESULT%
