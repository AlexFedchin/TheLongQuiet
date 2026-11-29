@echo off
title The Long Quiet - build exe
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 20+ is required: https://nodejs.org & pause & exit /b 1)
if not exist node_modules (
  echo Installing dependencies...
  call npm install || (pause & exit /b 1)
)
call npm run dist || (echo Build failed. & pause & exit /b 1)
echo.
echo Done. Your files are in the "release" folder:
echo   TheLongQuiet.exe            - single portable exe, send this to anyone
echo   TheLongQuiet-Setup-1.0.0.exe - optional installer
explorer release
pause
