"""Rewrites web/demo.js from the numbers of the invented messages. Usage: python3 tools/make_demo.py stats.json"""
import json, pathlib, sys
d = json.load(open(sys.argv[1]))
for p in d["people"].values(): p.pop("photo", None)
out = pathlib.Path(__file__).parent.parent / "web/demo.js"
out.write_text("/* Made-up people and numbers from tests/make_fixture.py */\nwindow.DEMO = " + json.dumps(d, ensure_ascii=False, separators=(",", ":")) + ";\n")
