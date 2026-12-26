#!/bin/sh
# tools/play.sh <game> serves one game with its own relay. HOST=0.0.0.0 lets other machines in the house join.
set -e
site="${SITE_FOLDER:-$HOME/Documents/julicher-games}"
here="$(cd "$(dirname "$0")/.." && pwd)"
game="${1:-math-gator}"
relay_port="${RELAY_PORT:-3631}"
node "$here/tools/dist.mjs"
(cd "$site/relay" && PORT="$relay_port" exec node server.mjs) &
trap 'kill $!' EXIT INT TERM
PORT="${PORT:-8093}" RELAY="127.0.0.1:$relay_port" node "$site/tools/preview.mjs" "$here/dist/$game" "$game"
