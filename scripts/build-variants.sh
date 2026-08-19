#!/bin/sh
# Build the base design to public/ and each design variant to public/N/,
# all with localhost base URLs, for side-by-side review.
set -e
cd "$(dirname "$0")/.."
PORT="${PORT:-1314}"
rm -rf public
hugo --quiet -e development --baseURL "http://localhost:$PORT/" -d public
for dir in variants/*/; do
  n="$(basename "$dir")"
  hugo --quiet -e development --config "hugo.toml,variants/$n/hugo.toml" \
    --baseURL "http://localhost:$PORT/$n/" -d "public/$n"
done
# Variant index for convenience.
{
  echo '<!doctype html><meta charset="utf-8"><title>Design variants</title>'
  echo '<body style="font:16px/1.5 system-ui;padding:2rem;max-width:40rem"><h1>Design variants</h1><ul>'
  echo '<li><a href="/index.html">Base (unstyled-ish default)</a></li>'
  for dir in variants/*/; do n="$(basename "$dir")"; t="$(sed -n 's/^# Design variant [0-9]* — //p' "$dir/hugo.toml" | head -1)"; echo "<li><a href=\"/$n/\">/$n/</a> — $(sed -n 's/^# name: //p' "$dir/hugo.toml")</li>"; done
  echo '</ul>'
} > public/variants.html
echo "built: public/ and $(ls -d public/[0-9]* | tr '\n' ' ')"
