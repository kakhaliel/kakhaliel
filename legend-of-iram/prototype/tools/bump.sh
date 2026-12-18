#!/usr/bin/env bash
# Raise the build number before each update so players get fresh files, not cached ones.
set -euo pipefail
cd "$(dirname "$0")/.."
old=$(grep -oP 'export const BUILD = \K\d+' src/config.js)
new=$((old + 1))
sed -i "s/export const BUILD = $old;/export const BUILD = $new;/" src/config.js
sed -i "s/\.js?v=$old'/.js?v=$new'/g" src/*.js
sed -i "s/main\.js?v=$old\"/main.js?v=$new\"/" index.html
echo "build $old -> $new"
