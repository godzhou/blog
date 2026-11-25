@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist "node_modules" (
  echo [1/2] Installing dependencies, this takes a minute on first run...
  call npm install
  if errorlevel 1 (
    echo.
    echo Install failed. Check your network connection and run this again.
    pause
    exit /b 1
  )
)

echo [2/2] Starting preview server...
echo.
node src/preview/server.mjs

echo.
echo Server stopped.
pause
