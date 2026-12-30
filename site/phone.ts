"use strict";
/* A shared story on a phone: one full screen at a time. Tap for the next, tap the left side to go back, hold to pause.
   Each slide is drawn on a stage of 1080 by 1400, scaled to fit under the bar at the top. */
const phoneStory = (() => {
  interface Page { id: string; bg: string; fg: string; html: string; under?: string; start?: (el: HTMLElement) => void }
  let pages: Page[] = [], now = -1, held = 0, down = 0, x0 = 0, y0 = 0;
  const root = () => $("#cards");
  const say = (side: "me" | "them", html: string, css: string, i: number, look = "") => `<div class="b" style="--i:${i};transform-origin:${side === "me" ? 100 : 0}% 100%;${css}">${bubble(side, html, "", look)}</div>`;
  const title = (t: string, css = "") => `<h2 class="r" style="${css}">${t}</h2>`;

  /** Circles sized by how much you text, each one placed as close to the middle as it fits. */
  function pack(sizes: number[]) {
    const put: { x: number; y: number; r: number }[] = [];
    for (const r of sizes) {
      if (!put.length) { put.push({ x: 0, y: 0, r }); continue; }
      let best = { x: 0, y: 0, r }, far = Infinity;
      for (const p of put) for (let a = 0; a < 360; a += 4) {
        const x = p.x + Math.cos(a * Math.PI / 180) * (p.r + r + 8), y = p.y + Math.sin(a * Math.PI / 180) * (p.r + r + 8);
        if (put.some(q => Math.hypot(q.x - x, q.y - y) < q.r + r + 7)) continue;
        const away = Math.hypot(x * 1.25, y - put[0].r * .5);      // a little below the middle, and taller than wide
        if (away < far) { far = away; best = { x, y, r }; }
      }
      put.push(best);
    }
    return put;
  }

  function people(d: Year) {
    const list = d.top.slice(0, 5), W = 960, H = 1130;
    const text = (name: string, r: number) => Math.min(150, r * 1.62 / Math.max(2.4, [...name].length * .56));
    // Names that don't fit in their circle go underneath it, so those circles need more room.
    const names = list.map(t => clip(person(t.id).first, 12)), below = (r: number, i: number) => text(names[i], r) < 38;
    for (let big = 372; ; big -= 8) {
      const r = list.map(t => Math.max(26, big * Math.sqrt(t.total / list[0].total))), room = r.map((v, i) => below(v, i) ? Math.max(v + 30, [...names[i]].length * 14) : v), at = pack(room);
      const l = Math.min(...at.map(p => p.x - p.r)), t = Math.min(...at.map(p => p.y - p.r)), w = Math.max(...at.map(p => p.x + p.r)) - l, h = Math.max(...at.map(p => p.y + p.r)) - t;
      if ((w > W || h > H) && big > 120) continue;
      const dx = 540 - w / 2 - l, dy = 210 + (H - h) / 2 - t;
      return at.map((p, i) => {
        const out = below(r[i], i), a = r[i], x = p.x + dx, y = p.y + dy - (out ? 24 : 0), color = person(list[i].id).color;
        return `<div class="b ball" style="--i:${2 + i};left:${x - a}px;top:${y - a}px;width:${2 * a}px;height:${2 * a}px;background:${color};font-size:${text(names[i], a)}px"><span>${out ? "" : esc(names[i])}${a > 150 ? `<small>${n0(list[i].total)}</small>` : ""}</span></div>${out ? `<div class="r tag" style="--i:${4 + i};left:${x - 200}px;top:${y + a + 4}px">${esc(names[i])}</div>` : ""}`;
      }).join("");
    }
  }

  function days(d: Year) {
    const max = [...d.days].sort((a, b) => b - a)[Math.floor(d.days.length * .03)] || 1, p = 49, cols = 20, X = (i: number) => 75 + i % cols * p, Y = (i: number) => 446 + Math.floor(i / cols) * p, loud = d.busiest.index;
    const dots = d.days.map((n, i) => { const k = Math.sqrt(Math.min(1, n / max)), r = i === loud ? 30 : n ? 7 + 16 * k : 5; return `<circle cx="${X(i)}" cy="${Y(i)}" r="${r}" fill="${i === loud ? "#ff4d8d" : n ? ramp(["#b9dcff", "#0a7cff", "#0836a8"], k * k) : "#d5d8de"}"/>`; }).join("");
    const left = loud % cols < 12;
    return `<svg class="r" style="--i:1" viewBox="0 0 1080 1400" role="img" aria-label="Every day of the year">${dots}</svg>${say(left ? "them" : "me", `<b class="num">${plural(d.busiest.n, "text")}</b><br>${d.busiest.date}`, `${left ? `left:${X(loud) + 22}px` : `right:${1080 - X(loud) + 22}px`};bottom:${1400 - Y(loud) + 14}px`, 9, "--c:#ff4d8d;--t:#fff;--r:46px;font-size:42px;line-height:1.2")}`;
  }

  function dial(d: Year, late: boolean, peak: number) {
    const max = Math.max(1, ...d.hours), bars = d.hours.map((v, h) => { const L = 46 + 184 * v / max; return `<rect transform="rotate(${h * 15 + 7.5} 540 800)" x="517" y="${585 - L}" width="46" height="${L}" rx="23" fill="${(late ? h < 5 : h === peak) ? "#ffd426" : "#3b4aa0"}"/>`; }).join("");
    return `<svg class="r" style="--i:1" viewBox="0 0 1080 1400" role="img" aria-label="Hours of the day">${bars}${([["12 AM", 540, 640], ["6 AM", 696, 812], ["noon", 540, 984], ["6 PM", 384, 812]] as const).map(([t, x, y]) => `<text x="${x}" y="${y}" text-anchor="middle">${t}</text>`).join("")}</svg><div class="b" style="--i:4;left:420px;top:682px">${mascot(late ? "owl" : peak < 12 ? "lark" : "hello", 240)}</div>`;
  }

  function build(d: Year): Page[] {
    const all = d.sent + d.received, peak = d.hours.indexOf(Math.max(...d.hours)), late = d.night >= 25, type = LOOKS[d.traits[0].id], R = rng(d.sent + 5), list: Page[] = [];
    let bd = 0, bh = 0; d.week.forEach((r, i) => r.forEach((v, h) => { if (v > d.week[bd][bh]) { bd = i; bh = h; } }));
    const best = d.top.reduce<Friend | null>((a, t) => !a || t.streak > a.streak ? t : a, null), buzz = Math.max(1, ...d.week.flat());

    const float = Array.from({ length: 16 }, (_, i) => `<div class="float" style="left:${(i % 4) * 27 - 8 + R() * 12}%;${i < 8 ? "top" : "bottom"}:${Math.floor(i % 8 / 4) * 9 + (i < 8 ? 13 : 2) + R() * 3}%;animation-delay:${(R() * .9).toFixed(2)}s"><div class="bubble ${R() < .5 ? "me" : "them"}" style="--c:${["#3a96ff", "#ffffff", "#62abff", "#0b68d6"][Math.floor(R() * 4)]};--r:15px;width:${44 + R() * 50}px;height:${30 + R() * 10}px;padding:0">${TAIL}</div></div>`).join("");
    list.push({ id: "total", bg: "#0a7cff", fg: "#fff", under: float, html: `<h2 class="r mid" style="top:420px;font-size:84px">My ${d.year} in texts</h2><div class="r mid" style="--i:1;top:520px"><span class="h num" id="pn">${n0(all)}</span></div><p class="r mid" style="--i:4;top:865px"><b>${n0(d.sent)}</b> from me, <b>${n0(d.received)}</b> to me</p>`,
      start: el => { const n = $("#pn", el); fit(n, 960, 300); n.textContent = "0"; countUp(n, all, 1300); } });

    list.push({ id: "days", bg: "#fff", fg: "#0c0d12", html: title(d.elapsed >= 30 && d.activeDays >= d.elapsed ? "I haven't missed a day" : `${d.busiest.date} was my loudest day`) + days(d) });
    list.push({ id: "hours", bg: "#0b1130", fg: "#fff", html: title(late ? `${n0(d.night)} texts after midnight` : `I text the most at ${hourName(peak)}`) + dial(d, late, peak) });
    if (d.top.length) list.push({ id: "people", bg: "#ffd426", fg: "#0c0d12", html: title(d.top.length > 1 ? "My people" : "My person") + people(d) });
    list.push({ id: "week", bg: "#d3ebff", fg: "#0c0d12", html: `${title(`${DAYS[bd]}, ${hourName(bh)}`)}<p class="r" style="--i:1;top:136px">The hour my phone buzzes most</p><svg class="r" style="--i:2" viewBox="0 0 1080 1400" role="img" aria-label="Every hour of the week">${DAYS.map((x, i) => `<text x="${248 + i * 122}" y="268" text-anchor="middle">${x.slice(0, 3)}</text>`).join("")}${[0, 6, 12, 18].map(h => `<text x="40" y="${319 + h * 45}">${h === 12 ? "noon" : hourName(h)}</text>`).join("")}${d.week.map((r, i) => r.map((v, h) => `<rect x="${192 + i * 122}" y="${288 + h * 45}" width="112" height="39" rx="14" fill="${i === bd && h === bh ? "#ff4d8d" : ramp(["#ecf6ff", "#8cc5ff", "#0a7cff", "#0036a8"], Math.sqrt(v / buzz))}"/>`).join("")).join("")}</svg>`, start: el => fit($("h2", el), 936, 118) });
    if (d.replyMine && d.replyTheirs) {
      const said = (a: string, b: string) => `<span class="say">${a}</span><br><span class="h took">${b}</span>`, starts = d.iStart + d.theyStart;
      list.push({ id: "reply", bg: "#fff", fg: "#0c0d12", html: say("me", said("I reply in", dur(d.replyMine)), "right:70px;top:270px", 0, "--r:62px;padding:40px 56px 44px") + say("them", said("They take", dur(d.replyTheirs)), "left:70px;top:630px", 7, "--r:62px;padding:40px 56px 44px") + (starts > 9 ? say("me", `I text first ${pct(d.iStart / starts)} of the time`, "right:70px;top:990px", 14, "--r:50px;padding:30px 48px 34px;font-size:50px") : ""), start: el => $$(".took", el).forEach(x => fit(x, 780, 138)) });
    }
    if (d.signature.length > 2) list.push({ id: "words", bg: "#ff4d8d", fg: "#fff", html: `${title("Words I overuse")}<div class="words">${d.signature.slice(0, 7).map((w, i) => { const mine = i % 2 > 0, size = Math.min([150, 122, 112, 104, 98, 92, 88][i], 820 / Math.max(1, [...w.w].length * .6)); return `<div class="b" style="--i:${2 + i * 1.5};position:relative;transform-origin:${mine ? 100 : 0}% 100%">${bubble(mine ? "me" : "them", esc(w.w), "h", `--c:${mine ? "#fff" : "#0c0d12"};--t:${mine ? "#ff4d8d" : "#fff"};--r:.6em;padding:.22em .5em .3em;font-size:${size}px`)}</div>`; }).join("")}</div>` });
    if (d.emoji.length) {
      const top = d.emoji[0], drops = Array.from({ length: 34 }, (_, i) => `<i class="drop" style="left:${(R() * 100 - 6).toFixed(1)}%;font-size:${(32 + R() * 46).toFixed(0)}px;animation-duration:${(3 + R() * 3).toFixed(2)}s;animation-delay:-${(R() * 6).toFixed(2)}s;--a:${(R() * 80 - 40).toFixed(0)}deg">${esc(i % 3 ? top.k : d.emoji[Math.floor(R() * Math.min(8, d.emoji.length))].k)}</i>`).join("");
      list.push({ id: "emoji", bg: "#0c0d12", fg: "#fff", under: `${drops}<div class="shade"></div>`, html: `<div class="mid r" style="top:480px"><span class="h num" id="en">${n0(top.n)}</span></div><h2 class="r mid" style="--i:2;top:800px;font-size:92px">${esc(top.k)} this year</h2>`, start: el => { const n = $("#en", el); fit(n, 860, 300); countUp(n, top.n, 900); } });
    }
    if (d.laughMine.length) {
      const most = d.laughMine[0].n;
      list.push({ id: "laugh", bg: "#ff4a32", fg: "#fff", html: `${title(`I laughed ${plural(sum(d.laughMine.map(l => l.n)), "time")}`)}<div class="laughs">${d.laughMine.slice(0, 5).map((l, i) => `<div class="r" style="--i:${2 + i * 2}"><span class="h" style="font-size:${84 + 130 * Math.sqrt(l.n / most)}px">${esc(l.k)}</span><b class="num">${n0(l.n)}</b></div>`).join("")}</div>` });
    }
    list.push({ id: "type", bg: type.bg, fg: type.fg, html: `<p class="r mid" style="top:40px">My texting type</p><div class="r mid" style="--i:1;top:105px"><span class="h" id="tn">${type.name}</span></div><div class="b" style="--i:3;left:170px;top:330px">${mascot(d.traits[0].id, 740)}</div>${best && best.streak > 1 ? `<h2 class="r mid" style="--i:8;top:1130px;font-size:66px">${best.streak} days in a row<br>with ${nm(best.id)}</h2>` : ""}`, start: el => fit($("#tn", el), 940, 150) });
    list.push({ id: "end", bg: "#fff", fg: "#0c0d12", html: `<h2 class="r mid" style="top:20px">What's your<br>texting type?</h2>${(["owl", "sprinter", "poet", "loyalist", "ghost", "lark", "hype", "rapid", "icebreaker"] as Look[]).map((id, i) => `<div class="b tile" style="--i:${2 + i};left:${105 + i % 3 * 300}px;top:${315 + Math.floor(i / 3) * 214}px;background:${LOOKS[id].bg}">${mascot(id, 215)}</div>`).join("")}<div class="r mid" style="--i:12;top:1010px"><a class="go" href="/?utm_source=story">Make your own</a></div><div class="r mid" style="--i:13;top:1240px"><button type="button" class="again">Watch again</button></div>` });
    return list;
  }

  function size() {
    const bar = 78, k = Math.min(innerWidth / 1080, (innerHeight - bar - 22) / 1400);
    root().style.setProperty("--k", String(k)); root().style.setProperty("--y", `${bar + Math.max(0, innerHeight - bar - 22 - 1400 * k) / 2}px`);
  }
  /** Titles get smaller until they take two lines. */
  const tidy = (el: HTMLElement) => $$("h2:not(.mid)", el).forEach(t => { for (let s = 118; s > 60 && t.offsetHeight > s * 2.2; ) t.style.fontSize = `${s -= 4}px`; });

  /** The page behind the slide has its color too, for browsers that color their bars after it. */
  function paint(bg: string) {
    document.body.style.background = document.documentElement.style.background = bg;
    let tint = $<HTMLMetaElement>("meta[name=theme-color]"); if (!tint) { tint = document.createElement("meta"); tint.name = "theme-color"; document.head.append(tint); } tint.content = bg || "#e9e9eb";
  }

  function go(to: number) {
    if (to < 0 || to >= pages.length || to === now) return;
    const s = pages[to], back = to < now, old = $$(".page", root()), el = document.createElement("section");
    now = to; el.className = "page"; el.dataset.id = s.id; el.style.cssText = `--bg:${s.bg};--fg:${s.fg};background:${s.bg};color:${s.fg}`;
    el.innerHTML = `${s.under ? `<div class="under" aria-hidden="true">${s.under}</div>` : ""}<div class="inner">${s.html}</div>`;
    $(".screen", root()).append(el); tidy(el); s.start?.(el); el.offsetWidth; el.classList.add("in");
    // It grows out of a small bubble, like the slides in the app.
    const w = innerWidth, h = innerHeight, x = back ? 20 : w - 104, clear = () => old.forEach(o => o.remove());
    if (old.length && !still) el.animate([{ clipPath: `inset(${h - 74}px ${w - x - 84}px 26px ${x}px round 24px)` }, { clipPath: "inset(0px 0px 0px 0px round 0px)" }], { duration: 420, easing: "cubic-bezier(.6,0,.2,1)" }).finished.then(clear, clear); else clear();
    paint(s.bg);
    const top = $(".top", root()); top.style.color = s.fg; $$(".bars i", top).forEach((b, i) => { b.className = i < to ? "done" : i === to ? (to === pages.length - 1 || still ? "done" : "on") : ""; });
  }

  function open(d: Year) {
    pages = build(d); now = -1;
    root().innerHTML = `<div class="screen" aria-live="polite"></div><div class="top"><div class="bars">${pages.map(() => "<i><b></b></i>").join("")}</div><div class="who"><span>${d.me ? `${esc(clip(d.me, 14))}'s ${d.year}` : `${d.year} in texts`}</span><a href="/?utm_source=story">Make yours</a></div></div>`;
    size(); go(0);
    document.fonts.load("20px Bagel").then(() => { const el = $(".page", root()); if (el && now >= 0) { tidy(el); if (now === 0) fit($("#pn", el), 960, 300); } });
  }
  function close() { pages = []; now = -1; root().innerHTML = ""; root().classList.remove("held"); paint(""); }

  const on = (e: Event) => pages.length > 0 && !(e.target as Element).closest?.("a, button");
  addEventListener("pointerdown", e => { if (!on(e) || !e.isPrimary) return; down = e.timeStamp; x0 = e.clientX; y0 = e.clientY; held = window.setTimeout(() => root().classList.add("held"), 180); });
  const lift = () => { clearTimeout(held); root().classList.remove("held"); };
  addEventListener("pointercancel", () => { lift(); down = 0; });
  addEventListener("pointerup", e => {
    lift(); if (!down || !on(e)) { down = 0; return; }
    const dx = e.clientX - x0, long = e.timeStamp - down > 350; down = 0;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(e.clientY - y0)) go(now + (dx < 0 ? 1 : -1)); else if (!long) go(now + (e.clientX < innerWidth * .3 ? -1 : 1));
  });
  addEventListener("contextmenu", e => { if (on(e)) e.preventDefault(); });
  addEventListener("keydown", e => { if (pages.length) { if (e.key === "ArrowRight" || e.key === " ") go(now + 1); else if (e.key === "ArrowLeft") go(now - 1); } });
  addEventListener("click", e => { if (pages.length && (e.target as Element).closest?.(".again")) go(0); });
  addEventListener("animationend", e => { if (pages.length && e.animationName === "fill") go(now + 1); });
  addEventListener("resize", () => { if (pages.length) size(); });
  return { open, close, go, count: () => pages.length };
})();
