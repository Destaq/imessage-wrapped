// Opens shared stories at phone sizes with awkward data: nothing may break, overlap, leave the screen or its bubble, or tell more
// than the link does. Then it taps through one. Usage: PLAYWRIGHT=... WEBKIT=... node phone.cjs [screenshot folder]
const { webkit } = require(process.env.PLAYWRIGHT || "playwright-core"), fs = require("fs"), http = require("http"), path = require("path"), out = process.argv[2];
const CASES = require("./cases.cjs"), root = path.resolve(__dirname, "../site/public"), TYPE = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".png": "image/png" };
CASES.even = d => { d.top.forEach(t => { t.total = 900; }); }; CASES.two = d => { d.top = d.top.slice(0, 2); d.busiest.index = 211; }; CASES["last day"] = d => { d.busiest.index = 361; d.activeDays = 200; d.night = 3; };
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/s") p = "/s.html"; fs.readFile(path.join(root, p), (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": TYPE[path.extname(p)] || "text/plain" }); r.end(b || ""); }); });
srv.listen(0, "127.0.0.1", async () => {
  const b = await webkit.launch({ headless: true, executablePath: process.env.WEBKIT || undefined }), url = `http://127.0.0.1:${srv.address().port}/s`; let bad = 0, seen = 0;
  const open = async (w, h, reducedMotion) => { const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion, hasTouch: true }); p.on("pageerror", e => { bad++; console.log("FAIL", e.message); }); return p; };
  // Links are made by the app's own code, from its made-up story.
  const maker = await open(1280, 800, "reduce"); await maker.goto("file://" + path.resolve(__dirname, "../web/index.html")); await maker.waitForFunction("deck.length");
  const link = (name, names) => maker.evaluate(([src, name, names]) => { const d = structuredClone(DEMO); eval("(" + src + ")")(d, name); return packStory(d, { names, words: names }); }, [CASES[name].toString(), name, names]);
  const jobs = Object.keys(CASES).flatMap(c => ([[393, 660], [375, 553], [320, 460], [430, 790]]).map(s => [c, s, c !== "hidden"]));
  await Promise.all([...Array(5)].map(async () => {
    const p = await open(393, 660, "reduce");
    for (let job; (job = jobs.shift());) {
      const [name, [w, h], names] = job, say = m => { bad++; console.log(`FAIL ${name} ${w}x${h}: ${m}`); };
      await p.setViewportSize({ width: w, height: h }); await p.goto("about:blank"); await p.goto(url + "#" + await link(name, names)); await p.waitForFunction("phoneStory.count()"); await p.evaluate(() => document.fonts.ready);
      for (let i = 0, n = await p.evaluate("phoneStory.count()"); i < n; i++) {
        if (name.startsWith("type-") && i !== n - 2) continue;
        if (i) await p.evaluate(i => phoneStory.go(i), i); await p.waitForTimeout(60); await p.evaluate(() => document.querySelectorAll(".r, .b").forEach(x => { x.style.transition = "none"; })); seen++;
        (await p.evaluate(hidden => {
          const all = document.querySelectorAll(".page"), el = all[all.length - 1], id = el.dataset.id, r = [], t = el.innerText, k = innerWidth / 1080;
          if (all.length > 1) r.push(id + " leaves the old slide behind");
          if (/NaN|undefined|null|Infinity/.test(el.innerHTML)) r.push(id + " has a broken value");
          if (hidden) for (const x of ["Maya", "Theo", "Priya", "Simon"]) if (document.body.innerText.includes(x)) r.push(id + " leaks " + x);
          const said = t.match(/\b(you|you're)\b/i); if (said) r.push(id + " talks to the reader");
          const lines = [], W = document.createTreeWalker(document.querySelector("#cards"), NodeFilter.SHOW_TEXT);
          for (let n; (n = W.nextNode());) {
            const e = n.parentElement; if (!n.textContent.trim() || e.closest(".under")) continue;
            const g = document.createRange(); g.selectNodeContents(n); const f = e.closest(".bubble, .disc, .go")?.getBoundingClientRect(), s = n.textContent.trim().slice(0, 26);
            for (const q of g.getClientRects()) {
              if (q.width < 1) continue; const a = q.top + q.height * .26, z = q.bottom - q.height * .26;
              if (q.left < 2 || q.right > innerWidth - 2 || a < 0 || z > innerHeight) r.push(`${id} text off screen: ${s}`);
              if (q.height < 11) r.push(`${id} text too small: ${s} ${q.height.toFixed(1)}`);
              if (f && (q.left < f.left || q.right > f.right || a < f.top || z > f.bottom)) r.push(`${id} text leaves its bubble: ${s}`);
              lines.push({ n, s, l: q.left + 1, r: q.right - 1, a, z });
            }
          }
          for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) { const x = lines[i], y = lines[j]; if (x.n !== y.n && x.l < y.r && y.l < x.r && x.a < y.z && y.a < x.z) r.push(`${id} text overlaps: "${x.s}" and "${y.s}"`); }
          if (id === "words" && lines.some(t => t.z - t.a < 9)) r.push("words are tiny");
          for (const f of el.querySelectorAll(".float")) { const q = f.firstElementChild.getBoundingClientRect(); if (q.width < 30 || q.left < 0 || q.right > innerWidth) { r.push("a background bubble is cut off or empty"); break; } }
          // Characters may touch neither the text nor the edge of the screen.
          const drawn = [...el.querySelectorAll(".face svg *")].filter(x => x.tagName !== "g").map(x => x.getBoundingClientRect());
          for (const q of drawn) { if (q.left < 0 || q.right > innerWidth) { r.push(id + " character is cut off"); break; } const hit = lines.find(t => q.left < t.r && t.l < q.right && q.top < t.z && t.a < q.bottom); if (hit) { r.push(`${id} character touches "${hit.s}"`); break; } }
          const head = el.querySelector("h2:not(.mid)")?.getBoundingClientRect(); if (head) for (const c of el.querySelectorAll(".bubble, .disc")) { const q = c.getBoundingClientRect(); if (q.top < head.bottom - 14 * k && q.left < head.right) { r.push(id + " something covers the title"); break; } }
          return r;
        }, name === "hidden")).forEach(say);
        if (out && w === 393) await p.screenshot({ path: `${out}/${name.replace(" ", "-")}-${i}.png` });
      }
    }
    await p.close();
  }));
  // Fingers: right goes on, left goes back, a long press only pauses, and it moves on by itself.
  const p = await open(393, 660, "no-preference"), id = () => p.evaluate(() => [...document.querySelectorAll(".page")].at(-1).dataset.id), check = (what, ok) => { if (!ok) { bad++; console.log("FAIL", what); } };
  await p.goto(url + "#" + await link("full", true)); await p.waitForFunction("phoneStory.count()"); await p.waitForTimeout(600);
  await p.touchscreen.tap(300, 400); await p.waitForTimeout(600); check("a tap goes on", await id() === "days");
  await p.touchscreen.tap(40, 400); await p.waitForTimeout(600); check("a tap on the left goes back", await id() === "total");
  await p.mouse.move(300, 400); await p.mouse.down(); await p.waitForTimeout(700); check("holding pauses", await p.evaluate(() => getComputedStyle(document.querySelector(".bars .on b")).animationPlayState) === "paused"); await p.mouse.up(); await p.waitForTimeout(500); check("letting go stays on the slide", await id() === "total");
  await p.evaluate(() => { for (const a of document.getAnimations()) if (a.animationName === "fill") a.finish(); }); await p.waitForTimeout(600); check("it moves on by itself", await id() === "days");
  // Every slide has to be there soon after the tap. Only the bar at the top, the rain of emoji and blinking go on.
  for (let i = 0, n = await p.evaluate("phoneStory.count()"); i < n; i++) {
    await p.evaluate(i => phoneStory.go(i), i ? i : 1); if (!i) await p.evaluate(() => phoneStory.go(0));
    const ms = await p.evaluate(() => Math.max(0, ...document.getAnimations().filter(a => !["fill", "drop"].includes(a.animationName)).map(a => a.effect.getComputedTiming().endTime).filter(Number.isFinite)));
    check(`slide ${i} settles in time (${Math.round(ms)} ms)`, ms <= 800);
  }
  await p.evaluate(() => phoneStory.go(phoneStory.count() - 1)); await p.waitForTimeout(1800); await p.locator(".again").tap(); await p.waitForTimeout(600); check("watch again starts over", await id() === "total"); check("the button leads to the website", await p.locator(".who a").getAttribute("href") === "/?utm_source=story");
  await p.setViewportSize({ width: 800, height: 393 }); await p.waitForTimeout(700); check("sideways plays the wide slides", await p.evaluate("deck.length > 5 && phoneStory.count() === 0")); await p.setViewportSize({ width: 393, height: 660 }); await p.waitForTimeout(700); check("and upright again", await p.evaluate("phoneStory.count() > 5"));
  await p.goto("about:blank"); await p.goto(url + "#Bq_broken"); await p.waitForTimeout(500); check("a broken link says so", (await p.innerText("#cards")).includes("cut off"));
  await b.close(); srv.close(); console.log(`${seen} phone slides checked, ${bad} problems`); process.exit(bad ? 1 : 0);
});
