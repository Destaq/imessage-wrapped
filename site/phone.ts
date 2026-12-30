"use strict";
/* A shared story on a phone: one full screen at a time. Tap for the next, tap the left side to go back, hold to pause.
   Each slide is drawn on a stage 1080 wide and as tall as the screen allows (H, at least 1400), so it always fills the phone. */
const phoneStory = (() => {
  interface Page { id: string; bg: string; fg: string; html: string; under?: string; start?: (el: HTMLElement) => void }
  let pages: Page[] = [], year: Year | null = null, H = 1400, now = -1, held = 0, down = 0, x0 = 0, y0 = 0;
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
    const list = d.top.slice(0, 5), W = 1010, tall = H - 190;
    const text = (name: string, r: number) => Math.min(190, r * 1.62 / Math.max(2.4, [...name].length * .56));
    // Names that don't fit in their circle go underneath it, so those circles need more room.
    const names = list.map(t => clip(person(t.id).first, 12)), below = (r: number, i: number) => text(names[i], r) < 38;
    for (let big = 480; ; big -= 8) {
      const r = list.map(t => Math.max(26, big * Math.sqrt(t.total / list[0].total))), room = r.map((v, i) => below(v, i) ? Math.max(v + 30, [...names[i]].length * 14) : v), at = pack(room);
      const l = Math.min(...at.map(p => p.x - p.r)), t = Math.min(...at.map(p => p.y - p.r)), w = Math.max(...at.map(p => p.x + p.r)) - l, h = Math.max(...at.map(p => p.y + p.r)) - t;
      if ((w > W || h > tall) && big > 120) continue;
      const dx = 540 - w / 2 - l, dy = 170 + (tall - h) / 2 - t;
      return at.map((p, i) => {
        const out = below(r[i], i), a = r[i], x = p.x + dx, y = p.y + dy - (out ? 24 : 0), color = person(list[i].id).color;
        return `<div class="b disc" style="--i:${2 + i};left:${x - a}px;top:${y - a}px;width:${2 * a}px;height:${2 * a}px;background:${color};font-size:${text(names[i], a)}px"><span>${out ? "" : esc(names[i])}${a > 150 ? `<small>${n0(list[i].total)}</small>` : ""}</span></div>${out ? `<div class="r tag" style="--i:${4 + i};left:${x - 200}px;top:${y + a + 4}px">${esc(names[i])}</div>` : ""}`;
      }).join("");
    }
  }

  /** A small calendar for every month. */
  function days(d: Year) {
    const max = [...d.days].sort((a, b) => b - a)[Math.floor(d.days.length * .03)] || 1, top = 370, step = (H - top) / 4, p = Math.min(44, (step - 84) / 6), wide = 306 + (p - 34) * 2, left = 540 - wide - p * 3; let i = 0;
    return `<svg class="r" style="--i:1" viewBox="0 0 1080 ${H}" role="img" aria-label="Every day of the year">${MONTHS.map((m, k) => {
      const x0 = left + k % 3 * wide, y0 = top + Math.floor(k / 3) * step, skip = (d.startWeekday + i) % 7, n = k === 1 ? d.length - 337 : [3, 5, 8, 10].includes(k) ? 30 : 31;
      return `<text x="${x0 - p * .4}" y="${y0 + 26}">${m}</text>` + Array.from({ length: n }, (_, j) => {
        const c = skip + j, v = d.days[i] || 0, loud = i++ === d.busiest.index, q = Math.sqrt(Math.min(1, v / max));
        return `<circle cx="${(x0 + c % 7 * p).toFixed(1)}" cy="${(y0 + 46 + p * (.5 + Math.floor(c / 7))).toFixed(1)}" r="${(loud ? p * .58 : v ? p * (.15 + .31 * q) : p * .1).toFixed(1)}" fill="${loud ? "#ff4d8d" : v ? ramp(["#b9dcff", "#0a7cff", "#0836a8"], q * q) : "#d5d8de"}"/>`;
      }).join("");
    }).join("")}</svg>`;
  }

  function dial(d: Year, late: boolean, peak: number) {
    const R = Math.min(505, (H - 250 - 290) / 2), y = 268 + (H - 250 - 268) / 2, in_ = R * .46, w = R * .108, max = Math.max(1, ...d.hours), low = d.hours.indexOf(Math.min(...d.hours));
    const bars = d.hours.map((v, h) => { const L = w + (R - in_ - w) * v / max; return `<rect transform="rotate(${h * 15 + 7.5} 540 ${y})" x="${540 - w / 2}" y="${y - in_ - L}" width="${w}" height="${L}" rx="${w / 2}" fill="${(late ? h < 5 : h === peak) ? "#ffd426" : "#3b4aa0"}"/>`; }).join(""), a = in_ - 52;
    const fact = (big: string, small: string, side: string) => `<div class="r fact" style="--i:4;${side}:72px;text-align:${side}"><b class="h">${big}</b>${small}</div>`;
    return `<svg class="r" style="--i:1" viewBox="0 0 1080 ${H}" role="img" aria-label="Hours of the day">${bars}${([["12 AM", 540, y - a + 14], ["6 AM", 540 + a - 26, y + 13], ["noon", 540, y + a + 14], ["6 PM", 540 - a + 26, y + 13]] as const).map(([t, x, q]) => `<text x="${x}" y="${q}" text-anchor="middle">${t}</text>`).join("")}</svg><div class="b" style="--i:3;left:${540 - in_ * .48}px;top:${y - in_ * .47}px">${mascot(late ? "owl" : peak < 12 ? "lark" : "hello", in_ * .96)}</div>`
      + (late ? fact(hourName(peak), "my loudest hour", "left") : fact(n0(d.night), "after midnight", "left")) + fact(hourName(low), "my quietest", "right");
  }

  /** Makes the character as big as fits between its name and the text, hats, tails and all. */
  function face(el: HTMLElement) {
    const svg = $<SVGSVGElement>(".face svg", el), box = svg.getBBox(), name = $("#tn", el).parentElement!, top = name.offsetTop + name.offsetHeight + 62, room = $(".why", el).offsetTop - 60 - top;
    const k = Math.min(room / box.height, 910 / box.width), at = svg.parentElement!; at.style.left = `${540 - (box.x + box.width / 2 + 44) * k}px`; at.style.top = `${top + (room - box.height * k) / 2 - (box.y + 44) * k}px`;
    svg.style.width = `${288 * k}px`; svg.style.height = `${212 * k}px`;
  }

  function build(d: Year): Page[] {
    const all = d.sent + d.received, peak = d.hours.indexOf(Math.max(...d.hours)), late = d.night >= 25, type = LOOKS[d.traits[0].id], R = rng(d.sent + 5), list: Page[] = [];
    let bd = 0, bh = 0; d.week.forEach((r, i) => r.forEach((v, h) => { if (v > d.week[bd][bh]) { bd = i; bh = h; } }));
    const buzz = Math.max(1, ...d.week.flat()), row = (H - 290) / 24;

    const float = Array.from({ length: 24 }, (_, i) => `<div class="float" style="left:${2.5 + i % 4 * 24.5 + R() * 3}%;width:${12 + R() * 7}%;${i < 12 ? "top" : "bottom"}:${Math.floor(i % 12 / 4) * 8 + (i < 12 ? 12 : 1) + R() * 2}%;animation-delay:${(R() * .3).toFixed(2)}s"><div class="bubble ${R() < .5 ? "me" : "them"}" style="--c:${["#3a96ff", "#ffffff", "#62abff", "#0b68d6"][Math.floor(R() * 4)]};--r:15px;width:100%;height:${4.3 + R() * 1.2}vh;padding:0">${TAIL}</div></div>`).join("");
    list.push({ id: "total", bg: "#0a7cff", fg: "#fff", under: float, html: `<h2 class="r mid" style="top:${H * .5 - 300}px;font-size:92px">My ${d.year} in texts</h2><div class="r mid" style="--i:1;top:${H * .5 - 190}px"><span class="h num" id="pn">${n0(all)}</span></div><p class="r mid" style="--i:3;top:${H * .5 + 160}px"><b>${n0(d.sent)}</b> from me, <b>${n0(d.received)}</b> to me</p>`,
      start: el => { const n = $("#pn", el); fit(n, 1000, 320); n.textContent = "0"; countUp(n, all, 600); } });

    list.push({ id: "days", bg: "#fff", fg: "#0c0d12", html: title(d.elapsed >= 30 && d.activeDays >= d.elapsed ? "I haven't missed a day" : `${d.busiest.date} was my loudest day`) + `<p class="r under2" style="--i:1"><i class="dot2"></i><b>${plural(d.busiest.n, "text")}</b>${d.activeDays >= d.elapsed && d.elapsed >= 30 ? ` on ${d.busiest.date}` : " in one day"}</p>` + days(d) });
    list.push({ id: "hours", bg: "#0b1130", fg: "#fff", html: title(late ? `${n0(d.night)} texts after midnight` : `I text the most at ${hourName(peak)}`) + dial(d, late, peak) });
    if (d.top.length) list.push({ id: "people", bg: "#ffd426", fg: "#0c0d12", html: title(d.top.length > 1 ? "My people" : "My person") + people(d) });
    list.push({ id: "week", bg: "#d3ebff", fg: "#0c0d12", html: `${title(`${DAYS[bd]}, ${hourName(bh)}`)}<p class="r" style="--i:1;top:136px">The hour my phone buzzes most</p><svg class="r" style="--i:2" viewBox="0 0 1080 ${H}" role="img" aria-label="Every hour of the week">${DAYS.map((x, i) => `<text x="${248 + i * 122}" y="268" text-anchor="middle">${x.slice(0, 3)}</text>`).join("")}${[0, 6, 12, 18].map(h => `<text x="40" y="${288 + (h + .5) * row + 10}">${h === 12 ? "noon" : hourName(h)}</text>`).join("")}${d.week.map((r, i) => r.map((v, h) => `<rect x="${192 + i * 122}" y="${288 + h * row}" width="113" height="${row - 7}" rx="15" fill="${i === bd && h === bh ? "#ff4d8d" : ramp(["#ecf6ff", "#8cc5ff", "#0a7cff", "#0036a8"], Math.sqrt(v / buzz))}"/>`).join("")).join("")}</svg>`, start: el => fit($("h2", el), 936, 118) });
    if (d.replyMine && d.replyTheirs) {
      const said = (a: string, b: string) => `<span class="say">${a}</span><br><span class="h took">${b}</span>`, starts = d.iStart + d.theyStart, mine = d.iStart / Math.max(1, starts), look = "--r:80px;padding:52px 66px 60px";
      list.push({ id: "reply", bg: "#7a4bff", fg: "#fff", html: title(d.replyMine <= d.replyTheirs ? "I'm the faster one" : "They're the faster ones") + `<div class="chat">${[["me", "I reply in", d.replyMine, "#fff", "#5a2be0"], ["them", "They take", d.replyTheirs, "#0c0d12", "#fff"]].map(([side, a, t, c, ink], i) => `<div class="b ${side}" style="--i:${1 + i * 4}">${bubble(side as "me" | "them", said(a as string, dur(t as number)), "", `--c:${c};--t:${ink};${look}`)}</div>`).join("")}${starts > 9 ? `<div class="r first" style="--i:8"><div><span>I text first<b class="h">${pct(mine)}</b></span><span>They do<b class="h">${pct(1 - mine)}</b></span></div><div class="split"><i style="width:${(mine * 100).toFixed(1)}%"></i></div></div>` : ""}</div>`, start: el => $$(".took", el).forEach(x => fit(x, 790, 190)) });
    }
    if (d.signature.length > 2) list.push({ id: "words", bg: "#ff4d8d", fg: "#fff", html: `${title("Words I overuse")}<div class="words">${[[0], [1, 2], [3, 4], [5, 6]].map(row => `<div>${row.filter(i => d.signature[i]).map((i, n) => { const w = d.signature[i].w, size = Math.min([190, 150, 138, 126, 118, 110, 104][i] * Math.min(1.12, H / 1480), 800 / Math.max(1, [...w].length * .6)); return `<div class="b" style="--i:${1 + i};${n ? "margin-left:auto;" : ""}transform-origin:${n * 100}% 100%">${bubble(n ? "me" : "them", esc(w), "h", `--c:${n ? "#fff" : "#0c0d12"};--t:${n ? "#ff4d8d" : "#fff"};--r:.6em;padding:.22em .5em .3em;font-size:${(size / 100).toFixed(3)}em`)}</div>`; }).join("")}</div>`).join("")}</div>`, start: el => { const box = $(".words", el); const tall = () => sum([...box.children].map(r => (r as HTMLElement).offsetHeight + 20)); for (let z = 100; z > 50 && tall() > box.clientHeight; ) box.style.fontSize = `${z -= 4}px`; } });
    if (d.emoji.length) {
      const top = d.emoji[0], drops = Array.from({ length: 34 }, (_, i) => `<i class="drop" style="left:calc((100% - 1.4em) * ${R().toFixed(3)});font-size:${(32 + R() * 46).toFixed(0)}px;animation-duration:${(3 + R() * 3).toFixed(2)}s;animation-delay:-${(R() * 6).toFixed(2)}s;--a:${(R() * 80 - 40).toFixed(0)}deg">${esc(i % 3 ? top.k : d.emoji[Math.floor(R() * Math.min(8, d.emoji.length))].k)}</i>`).join("");
      list.push({ id: "emoji", bg: "#0c0d12", fg: "#fff", under: `${drops}<div class="shade"></div>`, html: `<div class="mid r" style="top:${H * .42 - 190}px"><span class="h num" id="en">${n0(top.n)}</span></div><h2 class="r mid" style="--i:2;top:${H * .42 + 150}px;font-size:104px">${esc(top.k)} this year</h2>${d.emoji.length > 2 ? `<div class="next">${d.emoji.slice(1, 5).map((e, i) => `<div class="b" style="--i:${3 + i}"><span>${esc(e.k)}</span><b class="num">${n0(e.n)}</b></div>`).join("")}</div>` : ""}`, start: el => { const n = $("#en", el); fit(n, 940, 360); countUp(n, top.n, 500); } });
    }
    if (d.laughMine.length) {
      const most = d.laughMine[0].n;
      list.push({ id: "laugh", bg: "#ff4a32", fg: "#fff", html: `${title(`I laughed ${plural(sum(d.laughMine.map(l => l.n)), "time")}`)}<div class="laughs">${d.laughMine.slice(0, 5).map((l, i) => `<div class="r" style="--i:${1 + i}"><span class="h" style="font-size:${(96 + 160 * Math.sqrt(l.n / most)) * Math.min(1.1, H / 1480)}px">${esc(l.k)}</span><b class="num">${n0(l.n)}</b></div>`).join("")}</div>` });
    }
    const also = d.traits.slice(1, 3);
    list.push({ id: "type", bg: type.bg, fg: type.fg, html: `<p class="r mid" style="top:0">My texting type</p><div class="r mid" style="--i:1;top:66px"><span class="h" id="tn">${type.name}</span></div><div class="b face" style="--i:1">${mascot(d.traits[0].id, 288)}</div><p class="r mid why" style="--i:4;bottom:${also.length ? 220 : 60}px">${WHY[d.traits[0].id]?.(d) || ""}</p>${also.length ? `<div class="also">${also.map((t, i) => `<div class="b" style="--i:${5 + i}">${mascot(t.id, 130)}<span>some ${LOOKS[t.id].name.replace("The ", "")}</span></div>`).join("")}</div>` : ""}`, start: el => { fit($("#tn", el), 960, 170); face(el); } });
    const tile = (H - 290 - 390) / 3;
    list.push({ id: "end", bg: "#fff", fg: "#0c0d12", html: `<h2 class="r mid" style="top:0">What's your<br>texting type?</h2>${(["owl", "sprinter", "poet", "loyalist", "ghost", "lark", "hype", "rapid", "icebreaker"] as Look[]).map((id, i) => `<div class="b tile" style="--i:${1 + i * .6};left:${60 + i % 3 * 326}px;top:${290 + Math.floor(i / 3) * tile}px;height:${tile - 18}px;background:${LOOKS[id].bg}">${mascot(id, Math.min(265, tile * 1.05))}</div>`).join("")}<div class="r mid" style="--i:5;bottom:160px"><a class="go" href="/?utm_source=story">Make your own</a></div><div class="r mid" style="--i:6;bottom:10px"><button type="button" class="again">Watch again</button></div>` });
    return list;
  }

  function size() {
    const bar = 86, room = innerHeight - bar - 18, k = Math.min(innerWidth / 1080, room / 1400);
    H = Math.round(room / k); root().style.setProperty("--k", String(k)); root().style.setProperty("--y", `${bar}px`); root().style.setProperty("--h", `${H}px`);
  }
  /** Titles get smaller until they take two lines. */
  const tidy = (el: HTMLElement) => $$("h2:not(.mid)", el).forEach(t => { for (let s = 118; s > 60 && t.offsetHeight > s * 2.2; ) t.style.fontSize = `${s -= 4}px`; });

  /** The page behind the slide has its color too, for browsers that color their bars after it. */
  function paint(bg: string) {
    document.body.style.background = document.documentElement.style.background = bg;
    let tint = $<HTMLMetaElement>("meta[name=theme-color]"); if (!tint) { tint = document.createElement("meta"); tint.name = "theme-color"; document.head.append(tint); } tint.content = bg || "#e9e9eb";
  }

  function go(to: number, again = false) {
    if (to < 0 || to >= pages.length || to === now && !again) return;
    const s = pages[to], back = to < now, old = $$(".page", root()), el = document.createElement("section");
    now = to; el.className = "page"; el.dataset.id = s.id; el.style.cssText = `--bg:${s.bg};--fg:${s.fg};background:${s.bg};color:${s.fg}`;
    el.innerHTML = `${s.under ? `<div class="under" aria-hidden="true">${s.under}</div>` : ""}<div class="inner">${s.html}</div>`;
    if (again) el.classList.add("still");
    $(".screen", root()).append(el); tidy(el); s.start?.(el); el.offsetWidth; el.classList.add("in");
    // It grows out of a small bubble, like the slides in the app.
    const w = innerWidth, h = innerHeight, x = back ? 20 : w - 104, clear = () => old.forEach(o => o.remove());
    if (old.length && !still && !again) el.animate([{ clipPath: `inset(${h - 74}px ${w - x - 84}px 26px ${x}px round 24px)` }, { clipPath: "inset(0px 0px 0px 0px round 0px)" }], { duration: 260, easing: "cubic-bezier(.2,.7,.2,1)" }).finished.then(clear, clear); else clear();
    if (again) return;
    paint(s.bg);
    const top = $(".top", root()); top.style.color = s.fg; $$(".bars i", top).forEach((b, i) => { b.className = i < to ? "done" : i === to ? (to === pages.length - 1 || still ? "done" : "on") : ""; });
  }

  function open(d: Year) {
    year = d; size(); pages = build(d); now = -1;
    root().innerHTML = `<div class="screen" aria-live="polite"></div><div class="top"><div class="bars">${pages.map(() => "<i><b></b></i>").join("")}</div><div class="who"><span>${d.me ? `${esc(clip(d.me, 14))}'s ${d.year}` : `${d.year} in texts`}</span><a href="/?utm_source=story">Make yours</a></div></div>`;
    go(0);
    document.fonts.load("20px Bagel").then(() => { const el = $(".page", root()); if (el && now >= 0) { tidy(el); if (now === 0) fit($("#pn", el), 1000, 320); } });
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
  addEventListener("resize", () => { if (!pages.length || !year) return; const was = H; size(); if (H !== was) { pages = build(year); go(now, true); } });
  return { open, close, go, count: () => pages.length };
})();
