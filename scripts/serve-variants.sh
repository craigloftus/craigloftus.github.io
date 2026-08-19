#!/bin/sh
# Build all design variants then serve public/ statically on $PORT (default 1314).
set -e
cd "$(dirname "$0")/.."
PORT="${PORT:-1314}"
PORT="$PORT" sh scripts/build-variants.sh
exec python3 -m http.server "$PORT" -d public
