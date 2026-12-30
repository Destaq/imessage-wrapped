"""Builds a made-up chat.db and Contacts store with Apple's table layout, including the awkward cases.

Usage: python3 make_fixture.py OUT_DIR
Writes chat.db, AddressBook/AddressBook-v22.abcddb and truth.json (an independent count to check against).
"""
import json, os, random, re, sqlite3, struct, sys, uuid, zlib
from collections import Counter
from datetime import datetime, timedelta

out = sys.argv[1]
os.makedirs(out + "/AddressBook", exist_ok=True)
for f in ("/chat.db", "/AddressBook/AddressBook-v22.abcddb"):
    if os.path.exists(out + f): os.remove(out + f)
R = random.Random(26)
db = sqlite3.connect(out + "/chat.db")
db.executescript("""
CREATE TABLE message (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT UNIQUE NOT NULL, text TEXT, handle_id INTEGER DEFAULT 0,
 attributedBody BLOB, service TEXT, date INTEGER, date_read INTEGER, is_from_me INTEGER DEFAULT 0, cache_has_attachments INTEGER DEFAULT 0,
 item_type INTEGER DEFAULT 0, associated_message_guid TEXT, associated_message_type INTEGER DEFAULT 0, associated_message_emoji TEXT,
 balloon_bundle_id TEXT, expressive_send_style_id TEXT, is_audio_message INTEGER DEFAULT 0, destination_caller_id TEXT,
 date_retracted INTEGER DEFAULT 0, date_edited INTEGER DEFAULT 0, thread_originator_guid TEXT);
CREATE TABLE chat (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT UNIQUE NOT NULL, style INTEGER, chat_identifier TEXT, service_name TEXT, display_name TEXT);
CREATE TABLE handle (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, country TEXT, service TEXT NOT NULL, UNIQUE(id, service));
CREATE TABLE chat_message_join (chat_id INTEGER, message_id INTEGER, message_date INTEGER DEFAULT 0, PRIMARY KEY(chat_id, message_id));
CREATE TABLE chat_handle_join (chat_id INTEGER, handle_id INTEGER, UNIQUE(chat_id, handle_id));
CREATE TABLE attachment (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT, mime_type TEXT, transfer_name TEXT, is_sticker INTEGER DEFAULT 0);
CREATE TABLE message_attachment_join (message_id INTEGER, attachment_id INTEGER, UNIQUE(message_id, attachment_id));
""")
ab = sqlite3.connect(out + "/AddressBook/AddressBook-v22.abcddb")
ab.executescript("""
CREATE TABLE ZABCDRECORD (Z_PK INTEGER PRIMARY KEY, ZFIRSTNAME VARCHAR, ZLASTNAME VARCHAR, ZNICKNAME VARCHAR, ZORGANIZATION VARCHAR, ZTHUMBNAILIMAGEDATA BLOB, ZIMAGEDATA BLOB);
CREATE TABLE ZABCDPHONENUMBER (Z_PK INTEGER PRIMARY KEY, ZOWNER INTEGER, ZFULLNUMBER VARCHAR);
CREATE TABLE ZABCDEMAILADDRESS (Z_PK INTEGER PRIMARY KEY, ZOWNER INTEGER, ZADDRESS VARCHAR);
""")

EPOCH = datetime(2001, 1, 1)
UTC_OFF = datetime.now().astimezone().utcoffset
def stamp(local):  # local wall time -> Apple nanoseconds
    return int((local.astimezone().timestamp() - 978307200) * 1e9)

def body(s):
    raw = s.encode()
    n = len(raw)
    size = bytes([n]) if n < 0x80 else b"\x81" + struct.pack("<H", n) if n < 0x8000 else b"\x82" + struct.pack("<I", n)
    return (b"\x04\x0bstreamtyped\x81\xe8\x03\x84\x01@\x84\x84\x84\x12NSAttributedString\x00\x84\x84\x08NSObject\x00\x85\x92"
            b"\x84\x84\x84\x08NSString\x01\x94\x84\x01+" + size + raw + b"\x86\x84\x02iI\x01" + bytes([min(n, 127)]) + b"\x92\x84\x84\x84\x0cNSDictionary\x00")

T = dict(sent=0, received=0, robots=0, days={}, hours=[0]*24, person={}, edited=0, unsent=0, given=0, got=0, tapsRemoved=0)
handles = {}
def handle(i, service="iMessage"):
    if (i, service) not in handles:
        handles[i, service] = db.execute("INSERT INTO handle(id,service) VALUES(?,?)", (i, service)).lastrowid
    return handles[i, service]
def chat(ident, style, members, name=None, service="iMessage"):
    c = db.execute("INSERT INTO chat(guid,style,chat_identifier,service_name,display_name) VALUES(?,?,?,?,?)",
                   (f"{service};{'+' if style==43 else '-'};{ident}", style, ident, service, name)).lastrowid
    for m in members: db.execute("INSERT INTO chat_handle_join VALUES(?,?)", (c, m))
    return c

ME = "+16505550100"
# Words that come up now and then, added at random: (how often I say them, how often friends do). Friends also borrow my few lines above, or every word in them would look like a habit of mine.
HABITS = {"ngl": (.018, .004), "literally": (.03, .012), "iconic": (.012, .002), "lowkey": (.007, .0008), "chaos": (.009, .003), "okay": (0, .009), "idk": (.01, .011), "bruh": (.004, .012)}
W, WORDS = random.Random(5), [Counter(), Counter()]
def habit(text, me):
    if not me and W.random() < .6: text += " " + W.choice([m for m in MINE if m.isascii() and not any(w in m for w in ("honestly", "allegedly", "dumplings", "okay", "haha"))])
    for w, rate in HABITS.items():
        if W.random() < rate[not me] and " " in text and w not in text.lower(): text += " " + w
    return text

def msg(c, when, text, me, h, service="iMessage", who=None, count=True, rich=None, **kw):
    g = str(uuid.UUID(int=R.getrandbits(128))).upper()
    if text and count and rich is None: text = habit(text, me)
    if text and count and when.year == YEAR: WORDS[me].update(w for w in re.findall(r"[^\W\d_]+(?:'[^\W\d_]+)*", re.sub(r"https?://\S+", "", text).lower().replace("’", "'")) if 3 <= len(w) <= 18)
    rich = R.random() < .8 if rich is None else rich
    cols = dict(guid=g, text=None if rich else text, attributedBody=body(text) if rich and text is not None else None,
                handle_id=h if not me else (h if R.random() < .5 else 0), service=service, date=stamp(when), is_from_me=int(me), destination_caller_id=ME)
    cols.update(kw)
    i = db.execute(f"INSERT INTO message({','.join(cols)}) VALUES({','.join('?'*len(cols))})", list(cols.values())).lastrowid
    db.execute("INSERT INTO chat_message_join VALUES(?,?,?)", (c, i, cols["date"]))
    if count and when.year == YEAR:
        T["sent" if me else "received"] += 1
        k = when.strftime("%Y-%m-%d"); T["days"][k] = T["days"].get(k, 0) + 1
        if me: T["hours"][when.hour] += 1
        if who: T["person"][who] = T["person"].get(who, 0) + 1
    return g, i

YEAR = 2026
START, END = datetime(2026, 1, 1), datetime(2026, 12, 29, 20)
FRIENDS = [  # name, last, handles, weight, monthly shape, my pace, their pace, I start, tone
    ("Maya", "Okafor", ["+14155550101", "maya.okafor@example.com"], 17, [3,4,5,6,7,8,9,9,8,8,9,10], 150, 95, .42, "warm"),
    ("Theo", "Lindqvist", ["+14155550102"], 11, [9,9,8,7,5,3,2,2,3,4,4,4], 420, 1600, .74, "dry"),
    ("Mom", "", ["+14155550103"], 8, [5,5,5,5,5,5,6,5,5,5,5,8], 1500, 240, .28, "mom"),
    ("Priya", "Raman", ["+14155550104"], 8, [1,1,1,2,4,8,10,9,6,4,3,3], 200, 180, .5, "warm"),
    ("Jonáš", "Dvořák", ["+420777555105"], 6, [2,2,3,3,3,6,8,8,3,3,2,5], 900, 2400, .55, "dry"),
    ("Bea", "Castellanos", ["+14155550106"], 5, [6,5,4,4,4,3,3,3,4,4,5,5], 300, 50, .35, "loud"),
    ("Sam", "Whitlock", ["+14155550107"], 4, [0,0,0,0,0,0,0,3,9,9,8,7], 260, 500, .6, "warm"),
    ("Dad", "", ["+14155550108"], 3, [4]*12, 2600, 5200, .5, "mom"),
    ("Sam", "Oyelaran", ["+14155550109"], 2, [5,5,4,3,2,1,1,1,1,1,1,1], 800, 900, .5, "dry"),
    ("Inès", "Moreau", ["+33655550110"], 2, [1,1,1,1,1,1,1,1,3,4,4,4], 1200, 700, .4, "loud"),
]
LINES = {
 "warm": ["omg yes", "wait tell me everything", "literally obsessed with this", "haha stop", "ok i'm on my way", "miss you!!", "that's so good ❤️", "can we get dumplings tonight", "hahaha i can't", "love you 🥹", "are you home?", "this song is so you", "crying 😭", "ok but honestly same", "good luck today!! 🍀"],
 "dry": ["sure", "lol", "allegedly", "no comment", "that tracks", "ten minutes", "lmao", "bold of you", "who's driving", "running late sorry", "noted", "fine", "i'll believe it when i see it", "💀"],
 "mom": ["Call me when you can", "Did you eat?", "Love you ❤️", "Your cousin says hi", "Take a jacket please", "Thank you 😊", "What time is your flight?", "Look at the dog 🐶", "So proud of you"],
 "loud": ["STOP IT RIGHT NOW", "HAHAHAHA", "no way!!!", "I AM SCREAMING", "🔥🔥🔥", "you have to see this", "when are you free??", "lmaooo", "iconic", "😂😂"],
}
MINE = ["honestly yeah", "haha", "haha ok", "on my way", "leaving now", "wait really?", "hahaha", "that's amazing!!", "allegedly", "ok ok ok", "sorry just saw this", "dumplings?", "honestly no idea", "lol", "love you ❤️", "10 min", "where are you", "sounds good", "deal", "😭😭", "🫠", "absolutely not", "okay this is unreal", "i'm downstairs", "thank you!!", "tomorrow works", "can you send me the photos from saturday", "haha allegedly", "honestly the best day", "💀", "hmm", "yes please 🙏", "did you see that", "call you after dinner?", "unreal", "🥹", "✨", "LETS GO",
 "i finally finished the book and i need to talk to someone about the ending because i have been staring at the wall for an hour"]
HOURS = [5,3,1.5,.6,.3,.4,1,3,5,6,6,7,8,7,6,6,7,8,9,10,12,13,12,9]
SUPER = {datetime(2026,7,18).date(): 9, datetime(2026,3,7).date(): 4, datetime(2026,10,31).date(): 5, datetime(2026,12,25).date(): 4}

# A long tail of emoji: a few all the time, many only now and then.
TAIL = "😂 🥺 🔥 👀 🤝 😤 🎉 🥲 😍 🙄 💅 🤠 🍜 🥟 ☕️ 🫶 💙 🌞 🏃‍♀️ 🤷‍♀️ 😮‍💨 🐶 🍀 🌧️ 🎧 🚲 🍕 🤯 🫣 🥳 🌊 📚 🪩 🍓 🦆 🧀".split()
def tail(text): return text + " " + TAIL[int(len(TAIL) * R.random() ** 1.7)] if len(text) > 3 and R.random() < .05 else text

z = 0
def contact(first, last, hs, org=None, photo=None):
    global z; z += 1
    ab.execute("INSERT INTO ZABCDRECORD VALUES(?,?,?,?,?,?,?)", (z, first, last, None, org, photo, None))
    for h in hs:
        if "@" in h: ab.execute("INSERT INTO ZABCDEMAILADDRESS(ZOWNER,ZADDRESS) VALUES(?,?)", (z, h))
        else:  # stored the messy way people type them
            d = h[2:] if h.startswith("+1") else h
            ab.execute("INSERT INTO ZABCDPHONENUMBER(ZOWNER,ZFULLNUMBER) VALUES(?,?)", (z, f"({d[:3]}) {d[3:6]}-{d[6:]}" if h.startswith("+1") else h))

guids = []
def tap(c, when, target, me, h, kind=None, emoji=None, removed=False, part="p:0/"):
    kind = R.choices([0,1,2,3,4,5], [9,6,.3,8,2,.8])[0] if kind is None else kind
    msg(c, when, "Reacted to a message", me, h, count=False, associated_message_guid=part + target, associated_message_type=2000 + kind, associated_message_emoji=emoji)
    if removed:
        msg(c, when + timedelta(seconds=5), "Removed", me, h, count=False, associated_message_guid=part + target, associated_message_type=3000 + kind)
        T["tapsRemoved"] += 1
    else: T["given" if me else "got"] += 1

def portrait(i):
    """A drawn head and shoulders, as a PNG."""
    n, rows = 160, b""
    skin, hair, shirt, wall = [((k * 67 + i * 41) % 90 + a, (k * 31 + i * 59) % 90 + b, (k * 83 + i * 23) % 90 + c) for k, (a, b, c) in enumerate([(160, 120, 90), (20, 20, 20), (60, 90, 120), (150, 160, 150)])]
    for y in range(n):
        rows += b"\0"
        for x in range(n):
            u, v = (x - 80) / 80, (y - 80) / 80
            eye = min((abs(u) - .14) ** 2 + (v + .08) ** 2, 1) < .002
            c = (20, 20, 30) if eye else skin if u * u / .11 + (v + .02) ** 2 / .17 < 1 else hair if u * u / .17 + (v + .16) ** 2 / .2 < 1 else shirt if u * u / .6 + (v - 1) ** 2 / .3 < 1 else tuple(int(k * (1 - .25 * v)) for k in wall)
            rows += bytes(min(255, max(0, k)) for k in c)
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return b"\1\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")

for fi, (first, last, hs, weight, shape, myPace, theirPace, istart, tone) in enumerate(FRIENDS):
    contact(first, last, hs, photo=portrait(fi) if fi != 2 else None)   # one friend has no photo
    hid = [handle(h) for h in hs]
    cs = [chat(h, 45, [i]) for h, i in zip(hs, hid)]
    who = f"{first} {last}".strip()
    sms = None
    if first in ("Theo", "Dad"):  # the same number again over SMS, as its own handle and chat row
        hs2 = handle(hs[0], "SMS"); sms = (chat(hs[0], 45, [hs2], service="SMS"), hs2)
    day = START
    while day < END:
        lvl = weight * shape[day.month - 1] / 5 * SUPER.get(day.date(), 1) * (1.35 if day.weekday() >= 4 else 1)
        if R.random() < min(.97, .25 + lvl / 14):
            for _ in range(1 + (lvl > 12) + (R.random() < .3)):
                t = day + timedelta(hours=R.choices(range(24), HOURS)[0], seconds=R.random() * 3600)
                me = R.random() < istart
                k = R.randrange(len(cs)) if R.random() < .15 else 0
                c, h, sv = cs[k], hid[k], "iMessage"
                if sms and R.random() < (.9 if first == "Dad" else .1): c, h, sv = sms[0], sms[1], "SMS"
                for _ in range(max(1, int(R.expovariate(1 / (1.6 + lvl * .62))))):
                    if t >= END: break
                    text = tail(R.choice(MINE if me else LINES[tone]))
                    kw = {}
                    if me and R.random() < .012: kw["date_edited"] = stamp(t + timedelta(seconds=40)); T["edited"] += 1
                    if me and R.random() < .004: kw["expressive_send_style_id"] = "com.apple.messages.effect.CKConfettiEffect"
                    g, i = msg(c, t, text, me, h, sv, who, **kw)
                    if R.random() < .03:
                        a = db.execute("INSERT INTO attachment(guid,mime_type,transfer_name) VALUES(?,?,?)", (g, "image/heic" if R.random() < .85 else "video/quicktime", "IMG.HEIC")).lastrowid
                        db.execute("INSERT INTO message_attachment_join VALUES(?,?)", (i, a)); db.execute("UPDATE message SET cache_has_attachments=1 WHERE ROWID=?", (i,))
                    if sv == "iMessage" and R.random() < (.2 if not me else .12):
                        tap(c, t + timedelta(seconds=20), g, not me, h, removed=R.random() < .05, part=R.choice(["p:0/", "bp:"]))
                    if R.random() < .45: t += timedelta(seconds=R.uniform(3, 60))
                    else:
                        me = not me
                        t += timedelta(seconds=min(R.lognormvariate(0, 1.1) * (myPace if me else theirPace), 11 * 3600))
        day += timedelta(days=1)

# Groups. The first one changed members, so Messages keeps two rows for it.
def group(name, idx, n, shape, extra_rows=1, unnamed=False):
    hs = [handle(FRIENDS[i][2][0]) for i in idx]
    rows = [chat(f"chat{R.randrange(10**9)}", 43, hs[: len(hs) - (k == 1)], None if unnamed else name) for k in range(extra_rows)]
    w = [R.uniform(.5, 3) for _ in idx] + [2.2]
    for _ in range(n):
        m = R.choices(range(1, 13), shape)[0]
        t = datetime(2026, m, R.randint(1, 28), R.choices(range(24), HOURS)[0], R.randrange(60), R.randrange(60))
        if t >= END: continue
        k = R.choices(range(len(w)), w)[0]
        me = k == len(idx)
        text = R.choice(MINE) if me else R.choice(LINES[FRIENDS[idx[k]][8]])
        g, _ = msg(R.choice(rows), t, text, me, hs[k] if not me else 0)
        if R.random() < .16:
            r = R.randrange(len(idx))
            if me: tap(rows[0], t + timedelta(seconds=9), g, False, hs[r])
            elif R.random() < .4: tap(rows[0], t + timedelta(seconds=9), g, True, 0)
    return rows, hs
rows, hs = group("dumpling committee", [0, 1, 3, 5, 6, 9], 5200, [2,2,3,3,4,5,7,6,6,6,6,7], 2)
g, _ = msg(rows[0], datetime(2026, 9, 12, 21, 14), "i told the waiter it was my birthday. it was not my birthday. we have free cake", True, 0)
for h, k in zip(hs, (3, 3, 0, 3, 4, 0)): tap(rows[0], datetime(2026, 9, 12, 21, 15), g, False, h, k)
group("Family ❤️", [2, 7], 1500, [4]*11 + [9])
group("lake house '26", [0, 3, 4, 8], 1100, [0,0,0,1,3,8,12,4,0,0,0,0])
group(None, [1, 6, 8, 5], 240, [1]*12, unnamed=True)

# Awkward rows that must not be counted as messages, or need care.
c, h = 1, handle(FRIENDS[0][2][0])
noon = datetime(2026, 5, 4, 12)
msg(rows[0], noon, None, False, hs[0], count=False, item_type=2, rich=False)                                 # someone renamed the group
msg(c, noon, "", False, h, count=False, rich=False)                                                           # empty row
for k in range(7): msg(c, noon + timedelta(days=k), None, True, h, who="Maya Okafor", rich=False, date_edited=stamp(noon)); T["unsent"] += 1
msg(c, noon, "x" * 300 + " é 🎉", True, h, who="Maya Okafor", rich=True)                                      # two-byte length
g, i = msg(c, noon, "in two chats", True, h, who="Maya Okafor"); db.execute("INSERT INTO chat_message_join VALUES(?,?,0)", (2, i))
g, i = msg(c, noon + timedelta(minutes=3), "joined to no chat", False, h, who="Maya Okafor"); db.execute("DELETE FROM chat_message_join WHERE message_id=?", (i,))
g, i = msg(c, noon, "https://example.com/very/long", True, h, who="Maya Okafor", balloon_bundle_id="com.apple.messages.URLBalloonProvider")
g, _ = msg(c, noon + timedelta(minutes=9), "emoji tapback here", False, h, who="Maya Okafor"); tap(c, noon + timedelta(minutes=10), g, True, h, 6, "🫶")
tap(c, noon + timedelta(minutes=11), g, True, h, 0); T["given"] -= 1                                          # swapped for a heart: still one
edge = msg(c, datetime(2026, 1, 1, 0, 0, 3), "happy new year", False, h, who="Maya Okafor")
msg(c, datetime(2025, 12, 31, 23, 59, 58), "almost", False, h)
for d in range(900): msg(c, datetime(2025, 1, 1) + timedelta(hours=d * 9.6), "last year", d % 2 == 0, h)
self_h = handle(ME); self_c = chat(ME, 45, [self_h])
for k in range(25): msg(self_c, noon + timedelta(days=k), "note to self", k % 2 == 0, self_h, count=False)
for k in range(143):
    n = R.choice(["72975", "22395", "AMZN", "urn:biz:0d6f"]); hh = handle(n, "SMS")
    cid = db.execute("SELECT ROWID FROM chat WHERE chat_identifier=?", (n,)).fetchone()
    cid = cid[0] if cid else chat(n, 45, [hh], service="SMS")
    msg(cid, START + timedelta(days=R.uniform(0, 360)), f"Your verification code is {R.randrange(100000, 999999)}", False, hh, "SMS", count=False); T["robots"] += 1
spam = handle("+18335550199", "SMS"); sc = chat("+18335550199", 45, [spam], service="SMS")
for k in range(6): msg(sc, noon + timedelta(days=k), "You have an unpaid toll", False, spam, "SMS", count=False); T["robots"] += 1

db.commit(); ab.commit()
T["words"] = WORDS
json.dump(T, open(out + "/truth.json", "w"))
print({k: v for k, v in T.items() if not isinstance(v, (dict, list))}, len(T["days"]))
