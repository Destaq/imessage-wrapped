"use strict";
/* A whole story inside a link. Everything sits after the "#", which browsers never send to a server.
   Never in it: message text and group names. Left out when friends are hidden: their names and photos, and signature words.
   Each character carries 6 bits. Whole numbers use 5 bits per character plus a "more follows" bit; long series are rounded to 64 steps. */
const SITE = "https://messages.simonilincev.com/", ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const FACTS = ["edited", "unsent", "doubles", "sorry", "love", "caps", "photos", "videos", "codes", "questions", "thanks", "voice"];
const TYPES: Look[] = ["owl", "lark", "novelist", "rapid", "hype", "ringleader", "poet", "icebreaker", "loyalist", "sprinter", "ghost"];
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dayIndex = (s: string | undefined, y: number) => { const m = /^([A-Z][a-z]+) (\d+)/.exec(s || ""), k = m ? LONG.indexOf(m[1]) : -1; return k < 0 ? 0 : 1 + (Date.UTC(y, k, +m![2]) - Date.UTC(y, 0, 1)) / 864e5; };
const dayName = (i: number, y: number) => { const t = new Date(Date.UTC(y, 0, i)); return `${LONG[t.getUTCMonth()]} ${t.getUTCDate()}`; };

/* Photos come in three sizes: your number one, the rest of your five, and everyone else. */
const SIZES = [{ upTo: 1, size: 128, coarse: 26 }, { upTo: 5, size: 80, coarse: 22 }, { upTo: 40, size: 48, coarse: 20 }];
const sizeOf = (i: number) => SIZES.findIndex(s => i < s.upTo);
/** One photo, as pixels in each of the SIZES. */
type Pixels = Uint8ClampedArray[];
interface Extras { names?: boolean; words?: boolean; photos?: Map<string, Pixels>; order?: Id[] }
const digits = (n: number) => { let s = ""; n = Math.max(0, Math.round(n || 0)); do { const low = n % 32; n = Math.floor(n / 32); s += ABC[low + (n ? 32 : 0)]; } while (n); return s; };

/** `order` is filled with everyone in the link, in the order their names and photos follow. */
function packStory(d: Year, { names = false, words = false, photos, order: ids = [] }: Extras = {}) {
  let out = "";
  const int = (n: unknown) => put(Number(n));
  const put = (n: number) => { out += digits(n); };
  const str = (s?: string) => { const b = base64(new TextEncoder().encode(s || "")); int(b.length); out += b; };
  const series = (a: number[]) => { const m = Math.max(1, ...a); int(a.length); int(m); for (const v of a) out += ABC[Math.round(Math.sqrt(v / m) * 63)]; };
  const ref = (id?: Id | null) => { if (id === undefined || id === null) return 0; let i = ids.indexOf(id); if (i < 0) i = ids.push(id) - 1; return i + 1; };
  const top = d.top.slice(0, 5), starts = d.startRows.map(r => ({ ...r, s: r.me / Math.max(1, r.me + r.them) })).sort((a, b) => b.s - a.s);
  const rows = starts.length > 6 ? [...starts.slice(0, 3), ...starts.slice(-3)] : starts, y = d.year;
  top.forEach(t => ref(t.id));
  int(1); int(y); str(clip(d.me || "", 17));
  [d.sent, d.received, d.previous, d.elapsed, d.length, d.activeDays, d.startWeekday, d.peopleCount, d.groupCount, sum(d.groups.map(g => g.total)), d.groupSent, d.night, d.sentWords, d.iStart, d.theyStart, d.replyMine, d.replyTheirs, d.longestWords].forEach(int);
  int(d.busiest.index); int(d.busiest.n); int(ref(d.busiest.with?.id)); int(d.busiest.with?.n);
  int(d.quiet.days); int(dayIndex(d.quiet.from, y)); int(dayIndex(d.quiet.to, y));
  int(ref(d.nightPerson?.id)); d.hours.forEach(int);
  series(d.days); series(d.week.flat()); series(ABC.slice(26, 52).split("").map(k => d.letters[k] || 0));
  int(d.emojiTotal); int(d.emojiKinds); int(Math.min(20, d.emoji.length)); d.emoji.slice(0, 20).forEach(e => { str(e.k); int(e.n); }); str(d.theirEmoji[0]?.k);
  int(Math.min(5, d.laughMine.length)); d.laughMine.slice(0, 5).forEach(e => { str(e.k); int(e.n); }); str(d.laughTheirs[0]?.k);
  const sig = words ? signature(d) : []; int(sig.length); sig.forEach((w: Word) => { str(clip(w.w, 20)); int(w.n); int(w.x * 10); });
  d.tap.given.forEach(int); d.tap.got.forEach(int); int(d.tap.givenTotal); int(d.tap.gotTotal); int(ref(d.tap.fan?.id)); int(d.tap.fan?.n); int(ref(d.tap.funniest?.id));
  FACTS.forEach(k => int(d.facts[k])); const tr = d.traits.slice(0, 3); int(tr.length); tr.forEach(t => int(TYPES.indexOf(t.id)));
  int(top.length);
  top.forEach(t => { [t.total, t.days, t.streak, dayIndex(t.streakEnd, y), t.mine, t.theirs, dayIndex(t.since, y)].forEach(int); str(t.emoji); series(t.months.flat()); series(t.weeks); });
  int(rows.length); rows.forEach(r => { int(ref(r.id)); int(r.me); int(r.them); });
  int(names ? ids.length : 0); if (names) ids.forEach(id => { const p = d.people[id]?.first || "Someone"; str(clip(p.includes("@") ? p.split("@")[0] : p, 17)); });
  if (names && photos) {
    const has = ids.slice(0, 40).map(id => photos.get(String(id)));
    has.forEach(p => int(p ? 1 : 0));
    SIZES.forEach((k, n) => { const px = has.flatMap((p, i) => p && sizeOf(i) === n ? [p[n]] : []), s = px.length ? base64(packPhotos(px, k.size, k.coarse)) : ""; int(s.length); out += s; });
  }
  return out;
}
const base64 = (bytes: Iterable<number>) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const unbase64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));

/* Anyone can write a link, so nothing in it is trusted: numbers come out as numbers, text is cut short and loses anything that could be markup. */
function unpackStory(s: string): Year {
  let at = 0;
  const char = () => { const v = ABC.indexOf(s[at++] || "!"); if (v < 0) throw new Error("This link is cut short."); return v; };
  const int = () => { let n = 0, k = 1, c = 0; do { c = char(); n += (c % 32) * k; k *= 32; if (k > 2 ** 45) throw new Error("bad number"); } while (c > 31); return n; };
  const upTo = (m: number) => { const n = int(); if (n > m) throw new Error("bad length"); return n; };
  const str = () => { const n = upTo(400), b = s.slice(at, at += n); if (b.length < n) throw new Error("This link is cut short."); return clip(new TextDecoder().decode(unbase64(b)).replace(/[<>&"`\\\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, "").trim(), 24); };
  const emoji = () => { const t = str(); return /[A-Za-z' ]/.test(t) ? "" : t; };
  const series = (m: number) => { const n = upTo(m), max = int(); return [...Array(n)].map(() => Math.round((char() / 63) ** 2 * max)); };
  const many = <T>(m: number, f: (x: unknown, i: number) => T): T[] => [...Array(upTo(m))].map(f), who = () => { const i = int(); return i ? { id: Math.min(i, 40) - 1 } : null; };
  if (int() !== 1) throw new Error("This link needs a newer page.");
  const y = clamp(int(), 2000, 2100), d = { year: y, me: str(), groups: [], partial: false, people: {} } as unknown as Year;
  for (const k of ["sent", "received", "previous", "elapsed", "length", "activeDays", "startWeekday", "peopleCount", "groupCount", "groupTotal", "groupSent", "night", "sentWords", "iStart", "theyStart", "replyMine", "replyTheirs", "longestWords"] as const) d[k] = int();
  d.elapsed = clamp(d.elapsed, 1, 366);
  const bi = Math.min(int(), 365), bn = int(), bw = who(), bwn = int();
  d.busiest = { index: bi, n: bn, date: dayName(bi + 1, y), with: bw && { ...bw, n: bwn } };
  const q = int(), a = int(), b = int(); d.quiet = { days: q, from: dayName(a, y), to: dayName(b, y) };
  d.nightPerson = who(); d.hours = [...Array(24)].map(int);
  d.days = series(366); const w = series(168); d.week = [...Array(7)].map((_, i) => [...Array(24)].map((_, h) => w[i * 24 + h] || 0));
  const l = series(26); d.letters = Object.fromEntries(l.map((n, i) => [ABC[26 + i], n]));
  d.emojiTotal = int(); d.emojiKinds = int(); d.emoji = many(20, () => ({ k: emoji(), n: int() })).filter(e => e.k); const te = emoji(); d.theirEmoji = te ? [{ k: te, n: 1 }] : [];
  d.laughMine = many(5, () => ({ k: str(), n: int() })).filter(e => e.k); const tl = str(); d.laughTheirs = tl ? [{ k: tl, n: 1 }] : [];
  d.signature = many(8, () => ({ w: str(), n: int(), x: int() / 10 })).filter(e => e.w);
  d.tap = { given: [...Array(6)].map(int), got: [...Array(6)].map(int), givenTotal: int(), gotTotal: int(), custom: [] };
  const fan = who(), fn = int(), fun = who(); if (fan) d.tap.fan = { ...fan, n: fn }; if (fun) d.tap.funniest = fun;
  d.facts = Object.fromEntries(FACTS.map(k => [k, int()])); d.traits = many(3, () => ({ id: TYPES[int()] || "owl" })); if (!d.traits.length) d.traits = [{ id: "owl" }];
  d.top = many(5, (_, i) => { const t = { id: i, total: int(), days: int(), streak: int() } as Friend, e = int(); t.streakEnd = dayName(e, y); t.mine = int(); t.theirs = int(); const f = int(); if (f) t.since = dayName(f, y); t.emoji = emoji(); const m = series(24); t.months = [...Array(12)].map((_, k) => [m[k * 2] || 0, m[k * 2 + 1] || 0]); const wk = series(54); t.weeks = [...Array(54)].map((_, k) => wk[k] || 0); return t; });
  d.startRows = many(6, () => ({ id: (who() || { id: 0 }).id, me: int(), them: int() }));
  const names = many(40, str); d.named = names.length > 0;
  for (let i = 0; i < 40; i++) d.people[i] = { first: names[i] || `Friend ${i + 1}`, name: names[i] || `Friend ${i + 1}` };
  /* Photos come last, so a link that an app cut short still opens, just without them. */
  if (d.named && at < s.length) try {
    const has = names.map(int);
    if (has.includes(2)) has.forEach((h, i) => {
      if (h !== 2) return;
      const side = Math.min(int(), 1024), n = upTo(60000), b = s.slice(at, at += n); if (b.length < n) throw new Error("cut short");
      const file = unbase64(b); d.people[i].photo = "data:image/avif;base64," + btoa(String.fromCharCode(...side ? avif(file, side) : file));
    }); else
    SIZES.forEach((k, size) => {
      const who = has.flatMap((h, i) => h && sizeOf(i) === size ? [i] : []), n = upTo(60000), b = s.slice(at, at += n); if (b.length < n) throw new Error("cut short");
      unpackPhotos(unbase64(b), who.length, k.size, k.coarse).forEach((p, i) => d.people[who[i]].photo = p);
    });
  } catch { /* the initials are underneath */ }
  if (!d.emoji.length) d.emojiTotal = 0; if (d.elapsed > d.days.length) d.elapsed = d.days.length;
  return d;
}

/* Shrinks everyone's photo to the sizes a link uses. */
async function linkPhotos(d: Year) {
  const out = new Map<string, Pixels>();
  await Promise.all(Object.entries(d.people).map(async ([id, p]) => {
    if (!p.photo) return;
    const img = new Image(), ok = new Promise<boolean>(r => { img.onload = () => r(true); img.onerror = () => r(false); });
    img.src = p.photo; if (!await ok) return;
    const w = img.naturalWidth, h = img.naturalHeight, side = Math.min(w, h);
    const at = (n: number) => {
      const c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d")!;
      x.fillStyle = "#fff"; x.fillRect(0, 0, n, n); x.imageSmoothingQuality = "high"; x.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, n, n);
      return x.getImageData(0, 0, n, n).data;
    };
    out.set(id, SIZES.map(s => at(s.size)));
  }));
  return out;
}
/* The same as sharp AVIFs, made by the app. The most bytes each may take keep a whole link under 20,000 characters, the longest macOS still treats as a link. */
const SHARP = [{ side: 360, most: 4800 }, { side: 208, most: 1800 }, { side: 72, most: 560 }];
async function sharpPhotos(d: Year, order: Id[]) {
  if (!window.shrinkPhoto) return "";
  const files: string[] = [];
  for (const [i, id] of order.slice(0, 40).entries()) { const p = d.people[id]?.photo, k = SHARP[sizeOf(i)]; files.push(p ? await window.shrinkPhoto(p, k.side, k.most) : ""); }
  if (!files.some(Boolean)) return "";
  return files.map(f => digits(f ? 2 : 0)).join("") + files.filter(Boolean).map(f => { const { side, body } = avifBody(unbase64(f)), b = base64(body); return digits(side) + digits(b.length) + b; }).join("");
}
/* A link holds what is on the screen. */
async function storyLink() {
  const d = state.data; if (state.hide) return `${SITE}s#${packStory(d)}`;
  const order: Id[] = [], story = packStory(d, { names: true, words: true, order }), photos = await sharpPhotos(d, order);
  return `${SITE}s#${photos ? story + photos : packStory(d, { names: true, words: true, photos: await linkPhotos(d) })}`;
}
