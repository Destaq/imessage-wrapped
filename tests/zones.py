"""The same messages counted in Tokyo and in Honolulu, exactly 19 hours apart all year. Usage: zones.py tokyo.json honolulu.json"""
import json, sys
tokyo, honolulu = (json.load(open(p)) for p in sys.argv[1:3])
def share(d, a, b): return sum(d["hours"][a:b]) / sum(d["hours"])
def score(d, k): return next(t["score"] for t in d["traits"] if t["id"] == k)
off = sum(abs(tokyo["hours"][(h + 19) % 24] - honolulu["hours"][h]) for h in range(24)) / sum(tokyo["hours"])
assert off < .02, f"hours did not move with the clock: {off:.1%} differ"   # a few texts change year at New Year
night = lambda d: d["night"] / d["sent"]
early = lambda d: share(d, 5, 8)
assert (night(tokyo) > night(honolulu)) == (score(tokyo, "owl") > score(honolulu, "owl")) and night(tokyo) != night(honolulu), "the night owl ignores the time zone"
assert (early(tokyo) > early(honolulu)) == (score(tokyo, "lark") > score(honolulu, "lark")) and early(tokyo) != early(honolulu), "the early bird ignores the time zone"
# However friends behave, a type needs a habit that is unusual in itself.
needs = {"owl": lambda d: night(d) > .055, "lark": lambda d: early(d) > .03, "novelist": lambda d: d["sentWords"] / d["sent"] > 7,
         "sprinter": lambda d: d["replyMine"] < 90, "ghost": lambda d: d["replyMine"] > 180}
for d in (tokyo, honolulu):
    for k, enough in needs.items(): assert score(d, k) <= 0 or enough(d), f"{k} without the habit for it"
for name, d in (("Tokyo", tokyo), ("Honolulu", honolulu)): print(f"{name}: {night(d):.1%} sent at night, {early(d):.1%} early, owl {score(d, 'owl'):.2f}, early bird {score(d, 'lark'):.2f}, type {d['traits'][0]['id']}")
print("time zones ok")
