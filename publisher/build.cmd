@echo off
setlocal
cd /d "%~dp0"

set "NODE_CMD="
set "NPM_CLI="
set "CAND="

where node >nul 2>nul
if not errorlevel 1 (
  set "NODE_CMD=node"
  goto :found
)

if exist "C:\Program Files\nodejs\node.exe" set "CAND=C:\Program Files\nodejs\node.exe"
if not defined CAND if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "CAND=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined CAND if exist "%APPDATA%\nvm\current\node.exe" set "CAND=%APPDATA%\nvm\current\node.exe"
if not defined CAND (
  for /d %%D in ("%USERPROFILE%\.workbuddy\binaries\node\versions\*") do (
    if exist "%%D\node.exe" set "CAND=%%D\node.exe"
  )
)
if not defined CAND (
  for /d %%D in ("%APPDATA%\nvm\v*") do (
    if exist "%%D\node.exe" set "CAND=%%D\node.exe"
  )
)

if not defined CAND goto :nonode

set "NODE_CMD=%CAND%"
for %%P in ("%CAND%") do set "NDIR=%%~dpP"
if exist "%NDIR%node_modules\npm\bin\npm-cli.js" set "NPM_CLI=%NDIR%node_modules\npm\bin\npm-cli.js"

:found
if not exist "node_modules" (
  echo   Installing dependencies...
  if defined NPM_CLI (
    "%NODE_CMD%" "%NPM_CLI%" install
  ) else (
    call npm install
  )
  if errorlevel 1 (
    echo.
    echo   [ERROR] Installing dependencies failed.
    if not defined NO_PAUSE pause
    exit /b 1
  )
)

"%NODE_CMD%" src/cli.mjs build
echo.

if exist "out" (
  echo   Opening output folder...
  explorer out
)

if not defined NO_PAUSE pause
exit /b 0

:nonode
echo.
echo   [ERROR] Node.js not found. Install Node.js 18+ from https://nodejs.org/
echo.
if not defined NO_PAUSE pause
exit /b 1
