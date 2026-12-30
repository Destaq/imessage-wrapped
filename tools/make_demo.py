"""Rewrites web/demo.ts from the numbers of the invented messages. Usage: python3 tools/make_demo.py stats.json"""
import json, pathlib, sys
d = json.load(open(sys.argv[1]))
d["traits"].sort(key=lambda t: t["id"] != "owl")     # the website's pictures show the Night Owl
for p in d["people"].values(): p.pop("photo", None)
out = pathlib.Path(__file__).parent.parent / "web/demo.ts"
out.write_text("/* Made-up people and numbers from tests/make_fixture.py */\nwindow.DEMO = " + json.dumps(d, ensure_ascii=False, separators=(",", ":")) + ";\n")
