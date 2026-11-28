#!/bin/sh
# Screenshot site pages with headless Chrome (SwiftShader, so WebGL2 works).
# Needs the dev server running: hugo server --port 1313 (the "hugo" launch config).
#
# Usage: sh scripts/shot.sh [width] [page...]
#   width defaults to 1280. Headless Chrome will not lay out narrower than
#   about 500px, so check phone widths in a real browser instead.
#   pages: home about archive project recipe, or any path such as "laksa/?p=0.5"
# Output: $SHOTS (default /tmp/site-shots)/<page>-<width>.png
set -e
W="${1:-1280}"; shift 2>/dev/null || true
PAGES="${*:-home about archive project recipe}"
OUT="${SHOTS:-/tmp/site-shots}"
BASE="${BASE:-http://localhost:1313/}"
mkdir -p "$OUT"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
path_for() { case "$1" in home) echo "";; about) echo "about/";; archive) echo "archive/";; project) echo "projects/reading-log/";; recipe) echo "laksa/";; *) echo "$1";; esac; }
for name in $PAGES; do
  profile="$(mktemp -d "${TMPDIR:-/tmp}/shot-profile.XXXXXX")"
  file="$(echo "$name" | tr '/?=&' '----' | sed 's/-*$//')"
  # Chrome often never exits after writing the screenshot, so cap it hard.
  perl -e 'alarm 25; exec @ARGV' -- "$CHROME" --headless=new --hide-scrollbars --no-first-run \
    --use-angle=swiftshader --enable-unsafe-swiftshader \
    --user-data-dir="$profile" --virtual-time-budget=9000 \
    --window-size="$W,${H:-2200}" --screenshot="$OUT/$file-$W.png" \
    "$BASE$(path_for "$name")" >/dev/null 2>&1 || true
  rm -rf "$profile"
done
ls "$OUT"/*-$W.png
