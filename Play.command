#!/bin/zsh
# Double-click to play. Keep this window open while you play; close it to stop the game.
cd "$(dirname "$0")" || exit 1
export PATH="$PWD/.tools/node/bin:$PATH"
URL=http://localhost:5280   # Saves belong to this address, so it must not change.
if curl -s "$URL" | grep -q '<title>Blockhaven'; then open "$URL"; exit 0; fi
[ -f dist/index.html ] || npm run build || { echo "The build failed. See the messages above."; exit 1; }
echo "Blockhaven is running at $URL"
echo "Keep this window open while you play."
npx vite preview --port 5280 --strictPort --open
