#!/usr/bin/env sh
# Starts the Town Studio relay and opens the studio in your browser.
cd "$(dirname "$0")/relay" || exit 1
command -v node >/dev/null 2>&1 || { echo "Node.js is not installed. Get it from https://nodejs.org"; exit 1; }
command -v ffmpeg >/dev/null 2>&1 || { echo "ffmpeg is not installed. macOS: brew install ffmpeg   Linux: sudo apt install ffmpeg"; exit 1; }
[ -d node_modules ] || npm install --no-fund --no-audit
( sleep 1; command -v open >/dev/null 2>&1 && open http://localhost:8090 || xdg-open http://localhost:8090 >/dev/null 2>&1 ) &
exec node server.js
