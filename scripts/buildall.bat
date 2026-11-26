@echo off
rem Builds the website, then the Android app, then the iOS app.
rem
rem   scripts\buildall.bat [mobile-profile]
rem
rem The profile (default: preview) is passed to both mobile builds. SKIP_CHECKS works as it does in
rem the individual scripts.
setlocal

set "PROFILE=%~1"
if "%PROFILE%"=="" set "PROFILE=preview"

call "%~dp0buildweb.bat" || exit /b 1
call "%~dp0buildandroid.bat" %PROFILE% || exit /b 1
call "%~dp0buildios.bat" %PROFILE% || exit /b 1
