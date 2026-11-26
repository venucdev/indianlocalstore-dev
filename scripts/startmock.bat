@echo off
rem Starts the mock server (fake Razorpay and Cloudinary) on http://localhost:4010.
rem
rem   scripts\startmock.bat
rem
rem Use scripts\startdemo.bat to start it together with the backend and the website.
setlocal
cd /d "%~dp0.."

if not exist node_modules (
  call npm install || exit /b 1
)

call npm run mock
