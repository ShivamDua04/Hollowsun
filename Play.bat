@echo off
rem Double-click on Windows to play. Keep this window open while you play; close it to stop the game.
cd /d "%~dp0"
where node >nul 2>nul || (
  echo HOLLOWSUN needs Node.js 22 or newer. Get the LTS version from https://nodejs.org, then run this again.
  pause & exit /b 1
)
rem First run, or after pulling changes: fetch the libraries and build what is there now.
if not exist node_modules (
  call npm install --no-fund --no-audit || (echo Could not install. See the messages above. & pause & exit /b 1)
)
call npm run build || (echo The build failed. See the messages above. & pause & exit /b 1)
echo HOLLOWSUN is running at http://localhost:5280
echo Keep this window open while you play.
call npx vite preview --port 5280 --strictPort --open
