@echo off
rem Builds the website into web\build\client, ready to host as static files.
rem
rem   scripts\buildweb.bat
rem
rem Set SKIP_CHECKS=1 to skip the type check and tests before the build.
setlocal
cd /d "%~dp0.."

if not exist node_modules (
  call npm install || exit /b 1
)

if not "%SKIP_CHECKS%"=="1" (
  call npm run typecheck --workspace web || exit /b 1
  call npm test --workspace web || exit /b 1
)

call npm run build --workspace web || exit /b 1
echo Website built: web\build\client
