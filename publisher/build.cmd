@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist "node_modules" (
  echo Installing dependencies, this takes a minute on first run...
  call npm install
)

node src/cli.mjs build
echo.

if exist "out" (
  echo Opening output folder...
  explorer out
)

pause
