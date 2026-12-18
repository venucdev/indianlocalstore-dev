@echo off
rem Builds the demo iPhone app ("ILS Demo") with Expo's build service (EAS).
rem
rem   scripts\builddemoios.bat [api address]
rem
rem Same idea as scripts\builddemoandroid.bat: the app opens on "I'm a shopper" and "I run a shop",
rem and talks to the server from scripts\demoserver.bat (or to the address you pass).
rem
rem An iPhone app can only be installed on phones registered with your Apple Developer account.
rem Register each phone once with `npx eas-cli device:create` (run inside mobile\), then build.
rem See docs\NEEDED-FROM-YOU.md, item 1.2.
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
call npx --yes eas-cli@28.5.0 whoami >nul 2>&1
if errorlevel 1 (
  echo You are not signed in to Expo. Run: npx eas-cli login 1>&2
  exit /b 1
)
cd ..

call node scripts\lib\demoprofile.mjs set "%API%" || exit /b 1
cd mobile
call npx --yes eas-cli@28.5.0 build --platform ios --profile demo
set "RESULT=%ERRORLEVEL%"
cd ..
call node scripts\lib\demoprofile.mjs restore
exit /b %RESULT%
