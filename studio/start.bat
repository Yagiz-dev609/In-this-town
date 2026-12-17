@echo off
title Town Studio relay
cd /d "%~dp0relay"
where node >nul 2>nul || (
  echo Node.js is not installed. Download the LTS version from https://nodejs.org
  echo Then open start.bat again.
  pause
  exit /b 1
)
where ffmpeg >nul 2>nul || (
  echo ffmpeg is not installed. Open a terminal and run:  winget install Gyan.FFmpeg
  echo Then close this window and open start.bat again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installing the relay, one time only...
  call npm install --no-fund --no-audit
)
start "" http://localhost:8090
node server.js
pause
