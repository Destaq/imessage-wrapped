// Opens every slide with awkward data at several window sizes and reports script errors, stray "NaN"/"undefined",
// and text that leaves the drawing area. Usage: PLAYWRIGHT=... WEBKIT=... node edge.cjs [screenshot folder]
const { webkit } = require(process.env.PLAYWRIGHT || "playwright-core"), out = process.argv[2];
const url = "file://" + require("path").resolve(__dirname, "../web/index.html");
const CASES = require("./cases.cjs");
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
          for (const h of s.querySelectorAll('.fit')) if (parseFloat(getComputedStyle(h).fontSize) < 52) r.push(`${id} has a tiny title`);
          const k = window.__scale, W = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
          for (let n; (n = W.nextNode());) { if (!n.textContent.trim() || n.parentElement.closest("style")) continue; const g = document.createRange(); g.selectNodeContents(n); const q = g.getBoundingClientRect(), clip = n.parentElement.closest("[style*='overflow:hidden']"); if (!clip && q.width && (q.left < -2 || q.right > innerWidth + 2 || q.top < -2 || q.bottom > innerHeight + 2)) r.push(`${id} text off screen: ${n.textContent.trim().slice(0, 30)}`); }
          // Text stays inside its own bubble, pill or circle.
          for (const c of s.querySelectorAll(".bubble, .choice, .face, .years button")) {
            const f = c.getBoundingClientRect(), D = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
            for (let n; (n = D.nextNode());) {
              const e = n.parentElement; if (!n.textContent.trim() || getComputedStyle(e).textOverflow === "ellipsis") continue;
              const g = document.createRange(); g.selectNodeContents(n);
              for (const q of g.getClientRects()) { const m = q.height * .2; if (q.width > 1 && (q.left < f.left - 1 || q.right > f.right + 1 || q.top + m < f.top || q.bottom - m > f.bottom)) r.push(`${id} text leaves its bubble: "${n.textContent.trim().slice(0, 24)}"`); }
            }
          }
          // No two pieces of text may touch. Line boxes are taller than their letters, so only the middle of each line counts.
          const lines = [], T = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
          for (let n; (n = T.nextNode());) {
            const el = n.parentElement; if (!n.textContent.trim() || el.closest("style, #ha, .pop u, .key") || getComputedStyle(el).visibility === "hidden") continue;
            const g = document.createRange(); g.selectNodeContents(n);
            for (const q of g.getClientRects()) if (q.width > 1) lines.push({ n, t: n.textContent.trim().slice(0, 24), l: q.left + 1, r: q.right - 1, a: q.top + q.height * .28, b: q.bottom - q.height * .28 });
          }
          for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) { const x = lines[i], y = lines[j]; if (x.n !== y.n && x.l < y.r && y.l < x.r && x.a < y.b && y.a < x.b) r.push(`${id} text overlaps: "${x.t}" and "${y.t}"`); }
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
