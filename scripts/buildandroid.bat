@echo off
rem Builds the Android app with Expo's build service (EAS).
rem
rem   scripts\buildandroid.bat [profile]
rem
rem Profiles come from mobile\eas.json:
rem   preview      an installable .apk to share with testers (default)
rem   production   an .aab for the Play Store
rem   development  a development client that talks to a local API
rem
rem Set SKIP_CHECKS=1 to skip the type check and tests before the build.
rem A local build (LOCAL=1) is not offered on Windows: EAS cannot build Android locally here.
rem
rem First time only: sign in with `npx eas-cli login`, then run `npx eas-cli init` inside mobile\.
setlocal
cd /d "%~dp0.."

set "PROFILE=%~1"
if "%PROFILE%"=="" set "PROFILE=preview"

if "%LOCAL%"=="1" (
  echo A local Android build is not supported on Windows. Leave LOCAL unset to build in Expo's cloud. 1>&2
  exit /b 1
)

if not exist node_modules (
  call npm install || exit /b 1
)

if not "%SKIP_CHECKS%"=="1" (
  call npm run typecheck --workspace mobile || exit /b 1
  call npm test --workspace mobile || exit /b 1
)

cd mobile

call npx --yes eas-cli@latest whoami >nul 2>&1
if errorlevel 1 (
  echo You are not signed in to Expo. Run: npx eas-cli login 1>&2
  exit /b 1
)

call npx --yes eas-cli@latest build --platform android --profile %PROFILE% || exit /b 1
