#!/bin/bash
# Puts the website together in site/public: the pages, plus the app's own slides under play/.
set -euo pipefail
cd "$(dirname "$0")"
(cd .. && { [ -x node_modules/.bin/tsc ] || npm ci --silent; } && npx tsc)
mkdir -p public; rm -rf public/*
rsync -a --exclude "*.ts" ../web/ public/play/
cp index.html s.html site.css s.css site.js phone.js s.js stats.js robots.txt public/
cp -R img media public/
python3 - <<'P'
import pathlib
m = pathlib.Path("shared-meta.html").read_text().strip()
for f in ("index.html", "s.html"):
    p = pathlib.Path("public") / f; t = p.read_text(); assert "<!--SHARED-META-->" in t
    p.write_text(t.replace("<!--SHARED-META-->", m))
P
cp _headers public/_headers
echo "Built $PWD/public"
