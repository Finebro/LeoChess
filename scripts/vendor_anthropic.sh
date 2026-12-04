#!/usr/bin/env bash
# Rebuilds vendor/anthropic-sdk.js: the official Anthropic SDK bundled for the browser (chat with Claude).
# Needs node + npm and the network (npm registry). Run by hand after an SDK update; build.py only embeds the file.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
cd "$TMP"
npm init -y >/dev/null
npm install --silent @anthropic-ai/sdk esbuild
printf 'import Anthropic from "@anthropic-ai/sdk";\nglobalThis.AnthropicSDK = Anthropic;\n' > entry.mjs
npx esbuild entry.mjs --bundle --format=iife --minify --target=es2019 --platform=browser --legal-comments=none --outfile=out.js
V="$(sed -n 's/.*"version": "\(.*\)".*/\1/p' node_modules/@anthropic-ai/sdk/package.json | head -1)"
{ echo "/* @anthropic-ai/sdk $V — (c) Anthropic, PBC, Apache License 2.0 (vendor/anthropic-sdk.LICENSE; earlier contributions MIT, vendor/anthropic-sdk.LICENSE-MIT). Browser bundle made by scripts/vendor_anthropic.sh (esbuild). */"; cat out.js; } > "$ROOT/vendor/anthropic-sdk.js"
cp node_modules/@anthropic-ai/sdk/LICENSE "$ROOT/vendor/anthropic-sdk.LICENSE"
cp node_modules/@anthropic-ai/sdk/LICENSE-MIT "$ROOT/vendor/anthropic-sdk.LICENSE-MIT"
if grep -q '</script' "$ROOT/vendor/anthropic-sdk.js"; then echo 'bundle contains </script' >&2; exit 1; fi
echo "vendor/anthropic-sdk.js: @anthropic-ai/sdk $V, $(wc -c < "$ROOT/vendor/anthropic-sdk.js") bytes"
