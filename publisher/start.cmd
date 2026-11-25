@echo off
setlocal
cd /d "%~dp0"

set "NODE_CMD="
set "NPM_CLI="
set "CAND="

rem ---- 1) node already in PATH ----
where node >nul 2>nul
if not errorlevel 1 (
  set "NODE_CMD=node"
  goto :found
)

rem ---- 2) common install locations ----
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
echo.
echo   Node: %NODE_CMD%

if not exist "node_modules" (
  echo.
  echo   First run, installing dependencies...
  if defined NPM_CLI (
    "%NODE_CMD%" "%NPM_CLI%" install
  ) else (
    call npm install
  )
  if errorlevel 1 (
    echo.
    echo   [ERROR] Installing dependencies failed.
    echo   Check your network connection, or run "npm install" manually in this folder.
    echo.
    if not defined NO_PAUSE pause
    exit /b 1
  )
)

echo.
echo   Starting on http://localhost:4400
echo   Close this window to stop.
echo.
"%NODE_CMD%" src/preview/server.mjs

echo.
echo   Stopped.
if not defined NO_PAUSE pause
exit /b 0

:nonode
echo.
echo   [ERROR] Node.js not found.
echo.
echo   Looked in PATH and in these folders:
echo     C:\Program Files\nodejs
echo     %%LOCALAPPDATA%%\Programs\nodejs
echo     %%APPDATA%%\nvm
echo     %%USERPROFILE%%\.workbuddy\binaries\node\versions
echo.
echo   Install Node.js 18 or newer from https://nodejs.org/
echo   If it is already installed somewhere else, add that folder to PATH
echo   and run this file again.
echo.
if not defined NO_PAUSE pause
exit /b 1
