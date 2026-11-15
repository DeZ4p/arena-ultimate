#!/usr/bin/env bash
# Build Arena Ultimate userscript from modular sources
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p release
cat src/01-header.js src/02-css.js src/03-core.js src/04-modules.js src/05-pro.js src/05b-labs.js src/06-boot.js > release/Arena-Ultimate.user.js
node --check release/Arena-Ultimate.user.js
cp release/Arena-Ultimate.user.js ../Arena-Ultimate.user.js
echo "✔ built release/Arena-Ultimate.user.js ($(wc -l < release/Arena-Ultimate.user.js) lines)"
