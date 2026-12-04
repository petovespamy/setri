#!/usr/bin/env bash
# Nahrá letáky, ktoré appka sťahuje, na Cloudflare (data.setri.me). Bez tokenu nerobí nič.
set -euo pipefail
if [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then
  echo "CLOUDFLARE_API_TOKEN nie je nastavený – nahrávanie na Cloudflare preskakujem."
  exit 0
fi
out="$(mktemp -d)"
OUT="$out/public" node -e '
const fs = require("fs"), path = require("path");
const index = JSON.parse(fs.readFileSync("data/index.json", "utf8"));
const files = ["index.json", "translations_en.json", ...index.leaflets.map((l) => l.file)];
for (const f of files) {
  const src = path.join("data", f), dst = path.join(process.env.OUT, f);
  if (f === "translations_en.json" && !fs.existsSync(src)) continue;
  JSON.parse(fs.readFileSync(src, "utf8")); // poškodený alebo chýbajúci súbor zastaví nahrávanie
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}
console.log("Na nahratie:", files.length, "súborov");
'
cat > "$out/wrangler.jsonc" <<'JSON'
{ "name": "setri-data", "compatibility_date": "2026-11-16", "workers_dev": true, "assets": { "directory": "./public" } }
JSON
cd "$out"
npx --yes wrangler@4 deploy
