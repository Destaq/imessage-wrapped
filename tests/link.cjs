// Packs the made-up story into a link, opens it again, and feeds the reader broken and hostile links.
const fs = require("fs"), vm = require("vm"), assert = require("assert"), dir = require("path").resolve(__dirname, "../web") + "/";
const box = { window: {}, matchMedia: () => ({ matches: false }), document: { querySelector() {}, querySelectorAll: () => [] }, TextEncoder, TextDecoder, btoa, atob, console }; vm.createContext(box);
const src = ["kit.js", "slides.js", "photos.js", "link.js", "demo.js"].map(f => fs.readFileSync(dir + f, "utf8").replace('"use strict";', "")).join("\n");
vm.runInContext(src + "\nthis.api = { packStory, unpackStory, storyLink, state, DEMO: window.DEMO };", box);
const { packStory, unpackStory, DEMO: d } = box.api;
const bare = packStory(d), full = packStory(d, { names: true, words: true }), a = unpackStory(bare), b = unpackStory(full);
console.log("link length", bare.length, "with names and words", full.length);
for (const k of ["year", "me", "sent", "received", "elapsed", "activeDays", "peopleCount", "groupCount", "night", "sentWords", "iStart", "theyStart", "emojiTotal", "longestWords"]) assert.equal(a[k], d[k], k);
assert.deepEqual([...a.hours], d.hours); assert.equal(a.busiest.date, d.busiest.date); assert.equal(a.top[0].total, d.top[0].total); assert.equal(a.top[0].streakEnd, d.top[0].streakEnd);
assert.equal(a.emoji[0].k, d.emoji[0].k); assert.equal(a.traits[0].id, d.traits[0].id); assert.equal(b.people[0].first, "Maya"); assert.equal(b.people[1].first, "Theo");
a.days.forEach((n, i) => assert.ok(Math.abs(n - d.days[i]) <= Math.max(6, d.busiest.n * .017), `day ${i}: ${n} vs ${d.days[i]}`));
const everything = JSON.stringify(a), hidden = [...Object.values(d.people).flatMap(p => [p.first, p.name]).filter(n => n !== "Mom" && n !== "Dad"), ...d.groups.map(g => g.name), d.tap.hit.text, "allegedly"];
hidden.forEach(h => assert.ok(!everything.includes(h), "leaked " + h)); assert.ok(!JSON.stringify(b).includes(d.tap.hit.text)); d.groups.forEach(g => assert.ok(!JSON.stringify(b).includes(g.name)));
// Photos: off unless asked for, only pixels come back, and a link cut short inside them still opens.
const px = (n, k) => { const a = new Uint8ClampedArray(n * n * 4); for (let i = 0; i < a.length; i += 4) { const x = i / 4 % n / n, y = (i / 4 / n | 0) / n; a.set([200 * x + 9 * k, 200 * y, 120 + 80 * Math.sin(6 * x * y + k), 255], i); } return a; };
const photos = new Map(Object.keys(d.people).filter(id => id !== "2").map((id, k) => [id, [128, 80, 48].map(n => px(n, k))])), rich = packStory(d, { names: true, photos }), c = unpackStory(rich);
const isPhoto = p => /^data:image\/bmp;base64,[A-Za-z0-9+/=]+$/.test(p); console.log("with photos", rich.length);
assert.equal(packStory(d, { photos }), bare); assert.ok(!Object.values(b.people).some(p => p.photo)); assert.ok(isPhoto(c.people[0].photo));
for (const p of Object.values(c.people)) assert.equal(!!p.photo, !/^(Mom|Friend \d+)$/.test(p.first), p.first);
const bmp = Buffer.from(c.people[0].photo.split(",")[1], "base64"), n = 512, was = px(128, 0); let off = 0; assert.equal(bmp.length, 54 + n * n * 3);
for (let y = 2; y < n; y += 4) for (let x = 2; x < n; x += 4) for (let k = 0; k < 3; k++) off += Math.abs(bmp[54 + ((n - 1 - y) * n + x) * 3 + 2 - k] - was[((y >> 2) * 128 + (x >> 2)) * 4 + k]); assert.ok(off / 128 / 128 / 3 < 8, "photo looks wrong: " + off / 128 / 128 / 3);
const cut = unpackStory(rich.slice(0, -300)); assert.equal(cut.people[0].first, "Maya"); assert.equal(cut.sent, d.sent);
for (let i = 0; i < 12; i++) { const s = [...rich]; for (let k = 0; k < 3; k++) s[bare.length + 100 + Math.random() * (s.length - bare.length - 100) | 0] = "ABCDEFabcdef0189-_"[Math.random() * 18 | 0]; for (const p of Object.values(unpackStory(s.join("")).people)) assert.ok(!p.photo || isPhoto(p.photo)); }
// Sharp photos from the app come back byte for byte, whether or not the file starts the usual way. Cut short, the earlier ones stay.
const AVIF = "AAAAIGZ0eXBhdmlmAAAAAE1pUHJhdmlmbWlhZm1pZjEAAAEhbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAkZGluZgAAABxkcmVmAAAAAAAAAAEAAAAMdXJsIAAAAAEAAAAOcGl0bQAAAAAAAQAAACNpaW5mAAAAAAABAAAAFWluZmUCAAAAAAEAAGF2MDEAAAAAgWlwcnAAAABgaXBjbwAAABNjb2xybmNseAACAAIABoAAAAAMY2xsaQDLAEAAAAAUaXNwZQAAAAAAAABIAAAASAAAAAlpcm90AAAAABBwaXhpAAAAAAMICAgAAAAMYXYxQ4EADAAAAAAZaXBtYQAAAAAAAAABAAEGgQIDBYaEAAAAHmlsb2MAAAAARAAAAQABAAAAAQAAAVEAAADcAAAAAW1kYXQAAAAAAAAA7BIACg0AAAADNHjn/8CBAQNCMsgBEAGZAFNNNIrdK1akJ6nPBDklgMDPnHG+B5AlvdHbNucsBSWR290mbnCnk80AgnFVKkpd3NyWespN2nj5ZdWHyj1Xto3eH34tkRMhkvVlMuOUnhc4HSGxsznM5rv3zqIIu/SIrKU9kXufglpjAaJZPowymA6tDyfGNDOL8huzja+z77nLmsKE6E7+Tk7+gOXwaFQy+J8Y90WhhZRRS3UlempCXq7JGxt2VNW31JJTVVwzXGnkqmG0oanfbbdS+94jvZvjikDQtLQ=", odd = Buffer.concat([Buffer.from(AVIF, "base64"), Buffer.from("more")]).toString("base64");
const sharp = async () => {
  const asked = [], fresh = structuredClone(d); Object.entries(fresh.people).forEach(([id, p]) => { if (id !== "2") p.photo = "photo " + id; }); box.state_ = fresh; vm.runInContext("state.data = state_; state.hide = false", box);
  box.window.shrinkPhoto = async (uri, side, most) => { asked.push(side); return asked.length === 2 ? odd : AVIF; };
  const link = (await box.api.storyLink()).split("#")[1], x = Object.values(unpackStory(link).people).filter(p => p.photo).map(p => p.photo);
  assert.equal(asked[0], 360); assert.ok(x.length > 5 && x.length === asked.length); x.forEach((p, i) => assert.equal(p, "data:image/avif;base64," + (i === 1 ? odd : AVIF)));
  const short = Object.values(unpackStory(link.slice(0, -40)).people).filter(p => p.photo); assert.equal(short.length, x.length - 1);
  for (let i = 0; i < 400; i++) { const s = [...link]; for (let k = 0; k < 3; k++) s[bare.length + Math.random() * (s.length - bare.length) | 0] = "ABCDEFabcdef0189-_"[Math.random() * 18 | 0]; try { for (const p of Object.values(unpackStory(s.join("")).people)) assert.ok(!p.photo || /^data:image\/(avif|bmp);base64,[A-Za-z0-9+/=]*$/.test(p.photo)); } catch (e) { if (e instanceof assert.AssertionError) throw e; } }
  box.state_ = null; vm.runInContext("state.hide = true", box); assert.equal((await box.api.storyLink()).split("#")[1], packStory(fresh), "hidden photos stay out"); console.log("sharp photos ok");
};
sharp().catch(e => { console.log("FAIL", e.message); process.exit(1); });
for (const bad of ["", "B", bare.slice(0, 300), bare.slice(0, -1), "%%%", "_".repeat(5000)]) assert.throws(() => unpackStory(bad), undefined, "accepts " + bad.slice(0, 9));
const evil = structuredClone(d); evil.me = `<img src=x onerror=alert(1)>`; evil.emoji[0].k = `"><b>`; evil.people[0].first = `"<script>`;
const e = unpackStory(packStory(evil, { names: true, words: true })); assert.ok(!/[<>"&]/.test(e.me + e.people[0].first + e.emoji.map(x => x.k).join("")), "markup survives");
let threw = 0; for (let i = 0; i < 4000; i++) { const s = [...full]; for (let k = 0; k < 3; k++) s[Math.random() * s.length | 0] = "ABCDEFabcdef0189-_"[Math.random() * 18 | 0]; try { const x = unpackStory(s.join("")); if (/[<>"]/.test(x.me + x.emoji.map(q => q.k) + Object.values(x.people).map(p => p.first))) throw new assert.AssertionError({ message: "markup" }); } catch (err) { if (err instanceof assert.AssertionError) throw err; threw++; } }
console.log(`links ok (${threw} of 4000 damaged links refused)`);
// Shared stories never meet the analytics: not in the page, not in its code, and the page's own rules refuse Google.
const site = dir + "../site/", rules = fs.readFileSync(site + "_headers", "utf8").split(/\n(?=\/)/);
for (const f of [site + "s.html", site + "s.ts", ...["kit", "slides", "link", "app"].map(x => dir + x + ".ts")]) assert.ok(!/google|gtag|stats\.js/i.test(fs.readFileSync(f, "utf8")), "analytics in " + f);
for (const path of ["/s\n", "/play/*\n"]) { const r = rules.find(r => r.startsWith(path)); assert.match(r, /script-src 'self';/); assert.doesNotMatch(r, /google|connect-src/); }
assert.match(fs.readFileSync(site + "stats.ts", "utf8"), /page_location: location\.origin \+ location\.pathname \+ location\.search,/);
console.log("analytics stay on the landing page");
