// Packs the made-up story into a link, opens it again, and feeds the reader broken and hostile links.
const fs = require("fs"), vm = require("vm"), assert = require("assert"), dir = require("path").resolve(__dirname, "../web") + "/";
const box = { window: {}, matchMedia: () => ({ matches: false }), document: { querySelector() {}, querySelectorAll: () => [] }, TextEncoder, TextDecoder, btoa, atob, console }; vm.createContext(box);
const src = ["kit.js", "slides.js", "link.js", "demo.js"].map(f => fs.readFileSync(dir + f, "utf8").replace('"use strict";', "")).join("\n");
vm.runInContext(src + "\nthis.api = { packStory, unpackStory, storyLink, state, DEMO: window.DEMO };", box);
const { packStory, unpackStory, DEMO: d } = box.api;
const bare = packStory(d), full = packStory(d, { names: true, words: true }), a = unpackStory(bare), b = unpackStory(full);
console.log("link length", bare.length, "with names and words", full.length);
for (const k of ["year", "sent", "received", "elapsed", "activeDays", "peopleCount", "groupCount", "night", "sentWords", "iStart", "theyStart", "emojiTotal", "longestWords"]) assert.equal(a[k], d[k], k);
assert.deepEqual([...a.hours], d.hours); assert.equal(a.busiest.date, d.busiest.date); assert.equal(a.top[0].total, d.top[0].total); assert.equal(a.top[0].streakEnd, d.top[0].streakEnd);
assert.equal(a.emoji[0].k, d.emoji[0].k); assert.equal(a.traits[0].id, d.traits[0].id); assert.equal(b.people[0].first, "Maya"); assert.equal(b.people[1].first, "Theo");
a.days.forEach((n, i) => assert.ok(Math.abs(n - d.days[i]) <= Math.max(6, d.busiest.n * .017), `day ${i}: ${n} vs ${d.days[i]}`));
const everything = JSON.stringify(a), hidden = [...Object.values(d.people).flatMap(p => [p.first, p.name]).filter(n => n !== "Mom" && n !== "Dad"), ...d.groups.map(g => g.name), d.tap.hit.text, "allegedly"];
hidden.forEach(h => assert.ok(!everything.includes(h), "leaked " + h)); assert.ok(!JSON.stringify(b).includes(d.tap.hit.text)); d.groups.forEach(g => assert.ok(!JSON.stringify(b).includes(g.name)));
// The circles get the same letters as in the app. Photos never go in, and links from before 1.4, which had some, still open.
for (const id in d.people) d.people[id].photo = "data:image/jpeg;base64,PHOTO"; assert.equal(packStory(d, { names: true, words: true }), full);
assert.equal(b.people[0].letters, "MO"); assert.ok(!Object.values(b.people).some(p => p.photo)); assert.ok(!Object.values(a.people).some(p => p.letters));
assert.equal(a.me, ""); assert.equal(b.me, d.me);
const strangers = structuredClone(d); [["+1 (415) 555-0134", 0], ["someone.private@example.com", 1], ["Mom & Dad", 2]].forEach(([n, i]) => { strangers.people[i].first = strangers.people[i].name = n; });
const st = unpackStory(packStory(strangers, { names: true })); assert.deepEqual([0, 1, 2].map(i => st.people[i].first), ["Friend 1", "Friend 2", "Mom & Dad"], "phone numbers and addresses stay out of links"); assert.ok(!/555|private/.test(JSON.stringify(st)));
assert.ok(!/[^~]{101}/.test(full), "Messages needs a break now and then"); const start = packStory(d, { names: true }).replace(/~/g, ""); let end = start.length; while (start[end] !== "D" || unpackStory(start.slice(0, end)).people[0].letters) end--; assert.ok(full.length < 2000, "link too long");
for (const flag of ["B", "C"]) for (const rest of ["", "_".repeat(9000), "AAAB64"]) { const old = unpackStory(start.slice(0, end) + flag + rest); assert.equal(old.sent, d.sent); assert.equal(old.people[0].first, "Maya"); }
for (const bad of ["", "B", bare.slice(0, 300), bare.slice(0, -1), "%%%", "_".repeat(5000)]) assert.throws(() => unpackStory(bad), undefined, "accepts " + bad.slice(0, 9));
const evil = structuredClone(d); evil.me = `<img src=x onerror=alert(1)>`; evil.emoji[0].k = `"><b>`; evil.people[0].first = `"<script>`;
const e = unpackStory(packStory(evil, { names: true, words: true })); assert.ok(!/[<>"]/.test(e.me + e.people[0].first + e.emoji.map(x => x.k).join("")), "markup survives");
let threw = 0; for (let i = 0; i < 4000; i++) { const s = [...full]; for (let k = 0; k < 3; k++) s[Math.random() * s.length | 0] = "ABCDEFabcdef0189-_"[Math.random() * 18 | 0]; try { const x = unpackStory(s.join("")); if (/[<>"]/.test(x.me + x.emoji.map(q => q.k) + Object.values(x.people).map(p => p.first))) throw new assert.AssertionError({ message: "markup" }); } catch (err) { if (err instanceof assert.AssertionError) throw err; threw++; } }
console.log(`links ok (${threw} of 4000 damaged links refused)`);
// Shared stories never meet the analytics: not in the page, not in its code, and the page's own rules refuse Google.
const site = dir + "../site/", rules = fs.readFileSync(site + "_headers", "utf8").split(/\n(?=\/)/);
for (const f of [site + "s.html", site + "s.ts", ...["kit", "slides", "link", "app"].map(x => dir + x + ".ts")]) assert.ok(!/google|gtag|stats\.js/i.test(fs.readFileSync(f, "utf8")), "analytics in " + f);
for (const path of ["/s\n", "/play/*\n"]) { const r = rules.find(r => r.startsWith(path)); assert.match(r, /script-src 'self';/); assert.doesNotMatch(r, /google|connect-src/); }
assert.match(fs.readFileSync(site + "stats.ts", "utf8"), /page_location: location\.origin \+ location\.pathname \+ location\.search,/);
console.log("analytics stay on the landing page");
