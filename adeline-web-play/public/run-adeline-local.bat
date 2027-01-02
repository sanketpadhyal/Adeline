@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  start "" "https://nodejs.org/en/download"
  echo Install Node.js, then double-click this setup file again.
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  start "" "https://nodejs.org/en/download"
  echo Install Node.js, then double-click this setup file again.
  pause
  exit /b 1
)
set "WORKING_DIR=%TEMP%\adeline-local-%RANDOM%"
mkdir "%WORKING_DIR%"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; Invoke-WebRequest -Uri 'https://github.com/sanketpadhyal/Adeline/archive/refs/heads/main.zip' -OutFile '%WORKING_DIR%\source.zip'; Expand-Archive -Force -LiteralPath '%WORKING_DIR%\source.zip' -DestinationPath '%WORKING_DIR%'"
if errorlevel 1 (
  echo Download or extraction failed.
  pause
  exit /b 1
)
pushd "%WORKING_DIR%\Adeline-main\adeline-web-play"
call npm.cmd ci
if errorlevel 1 (
  popd
  pause
  exit /b 1
)
call npm.cmd run build
if errorlevel 1 (
  popd
  pause
  exit /b 1
)
node server.mjs --local --open
popd
