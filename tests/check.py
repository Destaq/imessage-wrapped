"""Compares the app's numbers with the independent counts from make_fixture.py.
Usage: python3 check.py stats.json truth.json"""
import json, sys
from datetime import date, timedelta
s, t = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))
bad = 0
def same(name, a, b):
    global bad
    ok = a == b
    bad += not ok
    print("ok  " if ok else "FAIL", name, a if ok else f"app={a} expected={b}")
same("sent", s["sent"], t["sent"]); same("received", s["received"], t["received"])
same("last year", s["previous"], 901)
same("days", {(date(2026,1,1)+timedelta(i)).isoformat(): n for i, n in enumerate(s["days"]) if n} == t["days"], True)
same("hours", s["hours"], t["hours"])
same("week grid", sum(map(sum, s["week"])), t["sent"] + t["received"])
same("services", sum(map(sum, s["service"])), t["sent"] + t["received"])
people = {s["people"][str(p["id"])]["name"]: p["total"] for p in s["top"]}
for name, n in t["person"].items(): same("with " + name, people.get(name), n)
same("people", len(people), len(t["person"]))
same("two Sams told apart", sorted(p["first"] for p in s["people"].values() if p["first"].startswith("Sam")), ["Sam O.", "Sam W."])
same("edited", s["facts"].get("edited"), t["edited"]); same("unsent", s["facts"].get("unsent"), t["unsent"])
same("robots", s["facts"]["robots"], t["robots"]); same("codes", s["facts"]["codes"], 143)
same("tapbacks given", s["tap"]["givenTotal"], t["given"]); same("tapbacks got", s["tap"]["gotTotal"], t["got"])
same("groups", s["groupCount"], 4); same("greatest hit", s["tap"]["hit"]["n"], 6)
same("group split over two rows", s["groups"][0]["name"], "dumpling committee")
sys.exit(bad > 0)
