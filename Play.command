#!/usr/bin/env bash
# Double-click on a Mac to play (on Linux: bash Play.command).
# Keep this window open while you play; close it to stop the game.
cd "$(dirname "$0")" || exit 1
[ -x .tools/node/bin/node ] && export PATH="$PWD/.tools/node/bin:$PATH"
URL=http://localhost:5280   # Saves belong to this address, so it must not change.

if ! command -v node >/dev/null 2>&1; then
  echo "HOLLOWSUN needs Node.js 22 or newer. Get the LTS version from https://nodejs.org, then run this again."
  read -r -p "Press Return to close." _; exit 1
fi
if curl -s "$URL" | grep -q '<title>HOLLOWSUN'; then
  echo "HOLLOWSUN is already running."; (open "$URL" || xdg-open "$URL") >/dev/null 2>&1; exit 0
fi
# First run, or after pulling changes: fetch the libraries and build what is there now.
[ -d node_modules ] && [ node_modules -nt package-lock.json ] || npm install --no-fund --no-audit || { echo "Could not install. See the messages above."; read -r _; exit 1; }
npm run build || { echo "The build failed. See the messages above."; read -r _; exit 1; }
echo "HOLLOWSUN is running at $URL"
echo "Keep this window open while you play."
npx vite preview --port 5280 --strictPort --open
