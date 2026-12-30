// Opens every slide with awkward data at several window sizes and reports script errors, stray "NaN"/"undefined",
// and text that leaves the drawing area. Usage: PLAYWRIGHT=... WEBKIT=... node edge.cjs [screenshot folder]
const { webkit } = require(process.env.PLAYWRIGHT || "playwright-core"), out = process.argv[2];
const url = "file://" + require("path").resolve(__dirname, "../web/index.html");
const CASES = {
  full: d => { d.elapsed = d.length; d.partial = false; },
  longnames: d => { const n = ["Maximiliana-Alexandrina von Hohenzollern", "Bartholomew Featherstonehaugh", "+44 7700 900123", "someone.with.a.long.address@example-company.com", "王小明", "Владимир", "محمد", "🌵 Plant Guy"]; Object.values(d.people).forEach((p, i) => { p.first = n[i % n.length]; p.name = p.first; }); d.groups[0].name = "The Extremely Long Group Chat Name That Never Ends 2026 🎉🎉🎉"; d.me = "Maximiliana"; d.tap.hit.text = "x".repeat(20) + " " + "word ".repeat(23); d.signature[1].w = "antidisestablishm"; },
  tiny: d => { d.sent = 12; d.received = 9; d.top = d.top.slice(0, 1); Object.assign(d.top[0], { total: 21, streak: 0, days: 2 }); delete d.top[0].mine; delete d.top[0].emoji; d.groups = []; d.groupCount = 0; d.signature = []; d.laughMine = []; d.emoji = []; d.emojiTotal = 0; d.tap = { given: [0,0,0,0,0,0], got: [0,0,0,0,0,0], givenTotal: 0, gotTotal: 0, custom: [] }; d.sentWords = 30; d.traits = [{ id: "ghost", score: 1 }]; delete d.replyMine; delete d.replyTheirs; delete d.busiest.with; delete d.nightPerson; },
  huge: d => { d.sent = 912345; d.received = 1204567; d.previous = 900000; d.sentWords = 7234567; d.busiest.index = 3; d.busiest.n = 20412; d.iStart = 9; d.theyStart = 91; d.quiet = { days: 9, from: "January 9", to: "January 17" }; d.hours = d.hours.map((_, i) => i === 4 ? 9000 : i); },
  lopsided: d => { d.top = d.top.slice(0, 3); d.top[1].total = 40; d.top[2].total = 9; d.sent = 400; d.received = 90000; delete d.tap.hit; delete d.tap.fan; d.busiest.index = 363 - 1; d.groups = d.groups.slice(0, 1); d.groups[0].members = d.groups[0].members.slice(0, 1); },
  // Only group chats, few of them; and a year typed in another alphabet.
  groupsonly: d => { d.sent = 12; d.received = 9; d.groups = []; d.groupCount = 0; d.signature = []; d.laughMine = []; d.emoji = []; d.emojiTotal = 0; d.tap = { given: [0,0,0,0,0,0], got: [0,0,0,0,0,0], givenTotal: 0, gotTotal: 0, custom: [] }; d.sentWords = 30; d.traits = [{ id: "ghost", score: 1 }]; delete d.replyMine; delete d.replyTheirs; delete d.busiest.with; delete d.nightPerson; d.top = []; d.peopleCount = 0; d.groupCount = 1; d.sent = 40; d.received = 60; d.hours = d.hours.map(() => 1); },
  cyrillic: d => { d.letters = { o: 3 }; d.replyMine = 60; d.top.forEach(t => { delete t.mine; }); d.signature.forEach((w, i) => { w.w = ["привет", "короче", "ладно", "ага", "кстати", "спасибо", "блин", "давай"][i]; }); },
  hidden: () => 0,
  shared: () => 0, "shared-named": () => 0,
};
for (const t of ["owl", "lark", "novelist", "rapid", "hype", "ringleader", "poet", "icebreaker", "loyalist", "sprinter", "ghost"]) CASES["type-" + t] = (d, name) => { d.traits = [{ id: name.slice(5), score: 2 }, { id: "poet", score: 1 }, { id: "ghost", score: 1 }]; };
(async () => {
  const b = await webkit.launch({ headless: true, executablePath: process.env.WEBKIT || undefined });
  const jobs = Object.keys(CASES).flatMap(c => (/^(type|shared)/.test(c) ? [[1280, 800]] : [[1280, 800], [860, 540], [1728, 1050]]).map(s => [c, s])); let bad = 0, seen = 0;
  await Promise.all([...Array(5)].map(async () => {
    for (let job; (job = jobs.shift());) {
      const [name, [w, h]] = job, p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: "reduce" });
      const say = m => { bad++; console.log(`FAIL ${name} ${w}x${h}: ${m}`); };
      p.on("pageerror", e => say(e.message)); p.on("console", m => m.type() === "error" && say(m.text()));
      await p.goto(url); await p.waitForFunction("deck.length");
      const n = await p.evaluate(async ([src, hide, name]) => { const d = structuredClone(window.DEMO); eval("(" + src + ")")(d, name); state.hide = hide; if (name.startsWith("shared")) { const all = name === "shared-named"; state.shared = true; const story = unpackStory(packStory(d, { names: all, words: all })); state.hide = !story.named; app.play(story, [2026]); } else app.play(d, [2026, 2025]); return deck.length; }, [CASES[name].toString(), name === "hidden", name]);
      for (let i = 0; i < n; i++) {
        if (name.startsWith("type-") && i !== n - 2) continue;
        await p.evaluate(i => go(i, true), i); await p.waitForTimeout(120); seen++;
        const found = await p.evaluate(hidden => {
          const s = current.querySelector(".stage"), id = current.dataset.id, r = [], t = s.innerText + [...s.querySelectorAll("[data-tip]")].map(x => x.dataset.tip).join(" ");
          for (const w of ["NaN", "undefined", "null", "Infinity"]) if (t.includes(w)) r.push(`${id} shows "${w}"`);
          if (current.dataset.id === "five" && !state.hide && state.shared && [...s.querySelectorAll(".face")].some(f => !/^(\p{L}{1,2}|#)$/u.test(f.textContent))) r.push("letters are missing");
          if (/NaN|undefined/.test(s.innerHTML)) r.push(`${id} has a broken attribute`);
          if (hidden) for (const p of Object.values(DEMO.people)) if (p.first.length > 3 && t.includes(p.first)) r.push(`${id} leaks a hidden name`);
          const k = window.__scale, W = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
          for (let n; (n = W.nextNode());) { if (!n.textContent.trim() || n.parentElement.closest("style")) continue; const g = document.createRange(); g.selectNodeContents(n); const q = g.getBoundingClientRect(), clip = n.parentElement.closest("[style*='overflow:hidden']"); if (!clip && q.width && (q.left < -2 || q.right > innerWidth + 2 || q.top < -2 || q.bottom > innerHeight + 2)) r.push(`${id} text off screen: ${n.textContent.trim().slice(0, 30)}`); }
          return r;
        }, name === "hidden");
        // A story opened from a link speaks as its sender. On "facts" the reader asks and the sender answers.
        if (name.startsWith("shared")) found.push(...await p.evaluate(() => { const s = current.querySelector(".stage").cloneNode(true); s.querySelectorAll(".noshot").forEach(x => x.remove()); return current.dataset.id === "facts" ? [] : (s.textContent.match(/.{0,25}\b(you|your|yours|you're)\b.{0,25}/gi) || []).map(t => `${current.dataset.id} talks to the reader: ${t}`); }));
        found.forEach(say);
        if (out && w === 1280) await p.screenshot({ path: `${out}/${name}-${await p.evaluate("current.dataset.id")}.png` });
      }
      await p.close();
    }
  }));
  await b.close(); console.log(`${seen} slides checked, ${bad} problems`); process.exit(bad ? 1 : 0);
})();
