"use strict";
/* Every slide: colours, whether there is enough data for it, its markup, and what moves. */
const SLIDES: Slide[] = [];
const slide = (s: Slide) => SLIDES.push(s);
/** The words for the owner of the story, or for the people they send it to. */
const my = (you: string, me: string) => state.shared ? me : you;
const tipAttr = (t: string) => state.shared ? "" : `data-tip="${esc(t)}"`;   // numbers inside a link are rounded, so they get no exact labels

/* ---------- Opening thread ---------- */
slide({
  id: "hello", bg: "#ffffff", fg: "#0c0d12",
  html: d => `
    ${state.shared ? "" : `<div class="abs r" style="left:0;right:0;top:104px;--i:0">
      <div class="years">${(state.years || [d.year]).slice(0, 8).map(y => `<button type="button" data-year="${y}" class="${y === d.year ? "on" : ""}">${y}</button>`).join("")}</div>
    </div>`}
    <div class="abs b" style="left:44px;bottom:82px;--i:3;transform-origin:50% 100%"><div class="bob">${mascot("hello", 330)}</div></div>
    <div class="abs thread talk" style="left:352px;right:104px;bottom:96px;font-size:66px">
      ${(state.shared ? [d.me ? `it's ${esc(d.me)}` : "hey, it's me", `this was my ${d.year}`, "wanna see?"] : [`hey ${state.hide ? "you" : esc(d.me)}`, `remember ${d.year}?`, "your phone does"]).map((t, i) => bubble("them", t, "b", `--i:${4 + i * 5}`)).join("")}
      <button type="button" class="bubble me b" data-go style="--i:20;font:inherit;line-height:1.14">show me${TAIL}</button>
    </div>`,
});

/* ---------- Total ---------- */
slide({
  id: "total", bg: "#0a7cff", fg: "#ffffff",
  under: `<canvas class="full"></canvas>`,
  html: d => {
    const all = d.sent + d.received, day = all / d.elapsed;
    const vs = d.previous > 200 ? (all - d.previous) / d.previous : null;
    return `
    <div class="abs r p" style="left:80px;top:112px;font-size:32px;font-weight:800">${d.year}, in texts</div>
    <div class="abs r" style="left:72px;top:136px;width:1140px;height:300px;--i:1"><span class="h num" id="big" style="line-height:1.08">${n0(all)}</span></div>
    <div class="abs split r" style="left:80px;right:80px;top:516px;--i:3">
      <div style="background:#fff;color:#0a7cff" data-w="${d.sent}">${n0(d.sent)} from ${my("you", "me")}</div>
      <div style="background:#e9e9eb;color:#0c0d12;justify-content:flex-end" data-w="${d.received}">${n0(d.received)} to ${my("you", "me")}</div>
    </div>
    <div class="abs p r" style="left:80px;top:634px;width:1120px;font-size:30px;--i:5">${day >= .5 ? `That's ${n0(day)} a day${vs !== null && Math.abs(vs) >= .03 && Math.abs(vs) < 9 ? `, ${pct(Math.abs(vs))} ${vs > 0 ? "more" : "fewer"} than ${d.year - 1}` : ""}.` : ""}
      ${my("You", "I")} traded them ${[d.peopleCount && `with ${plural(d.peopleCount, "person", "people")}`, d.groupCount && `in ${plural(d.groupCount, "group chat")}`].filter(Boolean).join(" and ")}.</div>`;
  },
  start(el, d) {
    const big = $("#big", el); fit(big, 1120, 330); countUp(big, d.sent + d.received, 2000);
    $$(".split div", el).forEach(x => x.style.flexGrow = x.dataset.w!);
    const c = $<HTMLCanvasElement>("canvas", el), W = innerWidth, H = innerHeight, x = canvas2d(c, W, H), R = rng(d.sent);
    const share = d.sent / (d.sent + d.received), rows: { h: number; w: number; me: boolean }[] = [];
    const add = () => { const h = 34 + (R() < .3 ? 24 : 0) + (R() < .1 ? 30 : 0); rows.push({ h, w: W * (.06 + R() * R() * .3), me: R() < share }); return h + 9; };
    let total = 0; while (total < H * 5) total += add();
    const t0 = performance.now(), ms = still ? 1 : 3600;
    loop(c, () => {
      const t = clamp((performance.now() - t0) / ms, 0, 1), off = (total - H) * (1 - Math.pow(1 - t, 3.4));
      x.clearRect(0, 0, W, H);
      let y = -off;
      for (const r of rows) {
        if (y > H) break;
        if (y + r.h > 0) { x.fillStyle = r.me ? "rgba(255,255,255,.10)" : "rgba(3,24,96,.13)"; x.beginPath(); x.roundRect(r.me ? W - r.w - 24 : 24, y, r.w, r.h, 17); x.fill(); }
        y += r.h + 9;
      }
      return t < 1;
    });
  },
});

/* ---------- Keyboard ---------- */
const BOOKS: [string, number][] = [["The Great Gatsby", 47000], ["The Hobbit", 95000], ["Pride and Prejudice", 122000], ["Moby-Dick", 206000], ["War and Peace", 587000]];
slide({
  id: "keys", bg: "#cfd3da", fg: "#0c0d12", when: d => d.sentWords > 200 && sum(Object.values(d.letters)) > d.sentWords,     // other alphabets have no keys here
  html: d => {
    const most = Math.max(...Object.values(d.letters)), rows = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
    const book = [...BOOKS].reverse().find(b => b[1] <= d.sentWords) || BOOKS[0], x = d.sentWords / book[1];
    const topL = Object.entries(d.letters).sort((a, b) => b[1] - a[1])[0];
    const keys = rows.map((r, ri) => [...r].map((k, i) => {
      const n = d.letters[k] || 0, t = Math.sqrt(n / most), L = 80 + i * 112 + [0, 56, 168][ri];
      const lite = mix("#ffffff", "#0a7cff", t * t);
      return `<div class="key" ${tipAttr(`${k.toUpperCase()}: ${n0(n)}`)} style="left:${L}px;top:${378 + ri * 122}px;--h:${(3 + n / most * 44).toFixed(1)};--i:${ri * 8 + i};--lite:${lite};--dark:${mix(lite, "#0b1130", .3)};--kt:${t > .62 ? "#fff" : "#0c0d12"}"><div class="side"></div><div class="top">${k.toUpperCase()}</div></div>`;
    }).join("")).join("");
    return `
    <div class="abs h r fit" style="left:80px;top:104px;width:1120px">${my("You", "I")} typed ${n0(d.sentWords)} words.</div>
    <div class="abs p r" style="left:80px;top:206px;width:820px;--i:1">${x >= 1 ? `That's ${x < 1.15 ? "all of" : (x < 10 ? x.toFixed(1).replace(".0", "") : n0(x)) + " times"} <b>${book[0]}</b>, written with ${my("your", "my")} thumbs.` : `About ${pct(x)} of <b>${book[0]}</b>, written with ${my("your", "my")} thumbs.`} The letter ${topL[0].toUpperCase()} took the worst of it: ${n0(topL[1])} taps.</div>
    ${keys}`;
  },
});

/* ---------- Signature words ---------- */
const signature = (d: Year) => d.signature.slice(0, 8).sort((a, b) => b.x - a.x);
const times = (x: number) => x >= 20 ? "20×+" : `${x < 10 ? x.toFixed(1).replace(".0", "") : n0(x)}×`;
slide({
  id: "words", bg: "#ff8f1f", fg: "#0c0d12", when: d => signature(d).length >= 3,
  html: d => {
    const w = signature(d), a = w[0], size = [212, 138, 122, 96, 84, 74, 66, 58];
    return `
    <div class="abs p r" style="left:80px;top:104px;width:900px;font-size:30px"><b>Words that give ${my("you", "me")} away.</b></div>
    <div class="abs h" id="said" style="left:76px;right:70px;top:176px;height:440px;display:flex;flex-wrap:wrap;align-content:center;align-items:baseline;gap:18px 44px">
      ${w.map((x, i) => `<span class="word r" style="font-size:calc(${size[i] * Math.min(1, 10 / x.w.length)}px * var(--k, 1));color:${i === 0 ? "#fff" : "#0c0d12"};--i:${i + 2}"><span class="pop">${esc(x.w)}<small><i>${times(x.x)}</i><u>${n0(x.n)}<br>times</u></small></span></span>`).join("")}
    </div>
    <div class="abs p r" style="left:80px;bottom:78px;width:940px;--i:12">${my("You", "I")} say <b>${esc(a.w)}</b> ${a.x >= 20 ? `constantly. ${my("Your", "My")} friends almost never do.` : `${times(a.x).slice(0, -1)} times as often as ${my("your", "my")} friends do.`}</div>`;
  },
  start(el) {
    const box = $("#said", el), all = $$(".word", el), last = all[all.length - 1];
    for (let k = 1; k > .5 && last.offsetTop + last.offsetHeight - all[0].offsetTop > box.clientHeight; k -= .04) box.style.setProperty("--k", String(k));
  },
});

/* ---------- The year, day by day ---------- */
const dayOf = (year: number, i: number) => new Date(Date.UTC(year, 0, 1 + i));
slide({
  id: "days", bg: "#ffffff", fg: "#0c0d12", when: d => d.activeDays > 5,
  html: d => {
    const sorted = d.days.filter(Boolean).sort((a, b) => a - b), cap = sorted[Math.floor(sorted.length * .985)] || 1;
    let dots = "", hot = null;
    d.days.forEach((n, i) => {
      const t = dayOf(d.year, i), m = t.getUTCMonth(), k = t.getUTCDate() - 1, x = 98 + k * 37, y = 256 + m * 41;
      if (i >= d.elapsed) { dots += `<circle cx="${x}" cy="${y}" r="3" fill="none" stroke="#c9ccd3" stroke-width="1.5"/>`; return; }
      const v = Math.min(1, n / cap), peak = i === d.busiest.index, r = n ? 4 + Math.sqrt(v) * 14.5 : 2.5;
      const fill = peak ? "#ff4d8d" : n ? ramp(["#bfe0ff", "#4ba3ff", "#0a7cff", "#0a3fb8"], v) : "#d9dbe0";
      if (peak) hot = { x, y };
      dots += `<circle class="dot" style="--i:${(m * 42 + k * 24)}" cx="${x}" cy="${y}" r="${peak ? 21 : r.toFixed(1)}" fill="${fill}" ${tipAttr(`${DAYS[(d.startWeekday + i) % 7]}, ${MONTHS[m]} ${k + 1}: ${plural(n, "text")}`)}/>`;
    });
    const w = d.busiest.with, right = hot!.x > 760, q = d.quiet;
    const rest = q.days >= 2 ? `${my("Your", "My")} longest silence was ${q.days} days, from ${q.from} to ${q.to}.`
      : q.days === 1 ? `${my("You", "I")} only went a single day without texting at a time.` : `${my("You", "I")} didn't take a single day off.`;
    return `
    <div class="abs h r fit" style="left:80px;top:96px;width:1130px;font-size:72px">${d.busiest.date} was ${my("your", "my")} loudest day.</div>
    <div class="abs p r" style="left:80px;top:180px;width:1130px;--i:1">${rest} ${my("You", "I")} texted on ${d.activeDays} of ${d.elapsed} days.</div>
    <svg class="abs" style="left:0;top:0" width="1280" height="800">
      ${MONTHS.map((m, i) => `<text x="70" y="${262 + i * 41}" text-anchor="end" font-size="17" fill="#7a7f8c">${m}</text>`).join("")}${dots}
    </svg>
    <div class="abs b" style="${right ? `right:${1280 - hot!.x + 14}px;transform-origin:100% 100%` : `left:${hot!.x + 14}px;transform-origin:0 100%`};top:${hot!.y < 290 ? hot!.y + 26 : hot!.y - 68}px;--i:12;pointer-events:none">
      <div class="bubble ${right ? "me" : "them"}" style="--c:#ff4d8d;--t:#fff;font-size:21px;font-weight:800;white-space:nowrap">${n0(d.busiest.n)} texts${w ? `, ${n0(w.n)} with ${nm(w.id)}` : ""}${hot!.y < 290 ? "" : TAIL}</div>
    </div>`;
  },
});

/* ---------- 24 hour dial ---------- */
const SKY = ["#5a55e8", "#4a46cf", "#4740c4", "#5146c8", "#7a55cf", "#c065c0", "#ff7fa3", "#ff9f7a", "#ffb95e", "#ffcf4a", "#ffdc4a", "#ffe45c", "#ffe96e", "#ffe45c", "#ffdc4a", "#ffcf4a", "#ffbd45", "#ff9f45", "#ff7f5c", "#f0628c", "#b858c8", "#8a55dd", "#6f56e6", "#6156ea"];
slide({
  id: "dial", bg: "#0b1130", fg: "#ffffff", when: d => d.sent > 30,
  under: `<canvas class="full"></canvas>`,
  html: d => {
    const max = Math.max(...d.hours), peak = d.hours.indexOf(max), cx = 870, cy = 428;
    const petals = d.hours.map((n, h) => {
      const L = 26 + n / max * 200;
      return `<g transform="translate(${cx} ${cy}) rotate(${h * 15 + 180})" ${tipAttr(`${hourName(h)}: ${plural(n, "text")}`)}><rect x="-15" y="96" width="30" height="230" fill="transparent"/><rect class="petal" style="--i:${h};transform-origin:0 100px" x="-13.5" y="100" width="27" height="${L.toFixed(1)}" rx="13.5" fill="${SKY[h]}"/></g>`;
    }).join("");
    const lab = [[0, "midnight", 0, 78], [6, "6 AM", 64, 0], [12, "noon", 0, -66], [18, "6 PM", -64, 0]] as const;
    const share = d.night / d.sent, np = d.nightPerson;
    return `
    <div class="abs" style="left:80px;top:0;height:800px;width:430px;display:flex;flex-direction:column;justify-content:center;gap:30px"><div class="h r" style="font-size:92px">${my("You", "I")} peak at ${hourName(peak)}.</div>
    <div class="p r" style="width:400px;--i:2">${d.night < 5 ? `Almost nothing went out after midnight. Good for ${my("you", "me")}.` :
      `${my("You", "I")} sent <b>${n0(d.night)}</b> texts between midnight and 5 AM${share > .02 ? `, ${pct(share)} of everything ${my("you", "I")} wrote` : ""}.${np ? ` ${nm(np.id)} was usually the one still up.` : ""}`}</div></div>
    <svg class="abs" style="left:0;top:0;overflow:visible" width="1280" height="800">
      ${petals}
      ${lab.map(([, t, x, y]) => `<text x="${cx + x}" y="${cy - y + 5}" text-anchor="middle" font-size="16" fill="#aab3dd">${t}</text>`).join("")}
      <g transform="translate(${cx} ${cy + 4})"><path d="M-6-22A24 24 0 1 0 22 6 19 19 0 0 1-6-22Z" fill="#ffe9a3"/></g>
    </svg>
    ${state.city ? `<div class="abs r zone noshot" style="left:80px;bottom:36px;--i:8">${esc(state.city)} time · <button type="button" data-cmd="clock">Change</button></div>` : ""}`;
  },
  start(el, d) {
    const c = $<HTMLCanvasElement>("canvas", el), W = innerWidth, H = innerHeight, x = canvas2d(c, W, H), R = rng(d.night + 7);
    const stars = [...Array(150)].map(() => ({ x: R() * W, y: R() * H, r: .5 + R() * R() * 1.8, p: R() * 6, s: .5 + R() }));
    loop(c, (dt, t) => {
      x.clearRect(0, 0, W, H);
      for (const s of stars) { x.globalAlpha = .25 + .45 * Math.abs(Math.sin(t * s.s * .6 + s.p)); x.fillStyle = "#cfd7ff"; x.beginPath(); x.arc(s.x, s.y, s.r, 0, 7); x.fill(); }
      return !still;
    });
  },
});

/* ---------- Week by hour heatmap ---------- */
slide({
  id: "heat", bg: "#d3ebff", fg: "#0c0d12", when: d => d.sent + d.received > 200,
  html: d => {
    const flat = d.week.flat(), max = Math.max(...flat), at = flat.indexOf(max), hd = Math.floor(at / 24), hh = at % 24;
    const dayTotals = d.week.map(sum), quietDay = dayTotals.indexOf(Math.min(...dayTotals)), hourTotals = d.week[0].map((_, h) => sum(d.week.map(r => r[h])));
    const X = 148, Y = 292, cw = 43, ch = 54, stops = ["#e8f4ff", "#a5d3ff", "#4ba3ff", "#0a7cff", "#0a49c4", "#0b1f6b"];
    const topDay = Math.max(...dayTotals), topHour = Math.max(...hourTotals);
    const cells = d.week.map((r, y) => r.map((n, h) => {
      const hot = y === hd && h === hh;
      return `<rect class="dot" style="--i:${Math.round(Math.hypot(h - hh, (y - hd) * 1.6) * 42)}" x="${X + h * cw}" y="${Y + y * ch}" width="${cw - 4}" height="${ch - 4}" rx="13" fill="${hot ? "#ff4d8d" : ramp(stops, Math.pow(n / max, .8))}" ${tipAttr(`${DAYS[y]}, ${hourName(h)}: ${plural(n, "text")}`)}/>`;
    }).join("")).join("");
    return `
    <div class="abs h r fit" style="left:80px;top:96px;width:1120px;font-size:78px">${DAYS[hd]}, ${hourName(hh)}.</div>
    <div class="abs p r" style="left:80px;top:184px;width:1120px;--i:1">The hour ${my("your", "my")} phone buzzes most: ${n0(max)} texts in ${d.year}. ${DAYS[quietDay]} is ${my("your", "my")} quietest day.</div>
    <svg class="abs" style="left:0;top:0" width="1280" height="800">
      ${DAYS.map((n, i) => `<text x="${X - 16}" y="${Y + i * ch + 31}" text-anchor="end" font-size="17" fill="${i === hd ? "#d1185b" : "#41597a"}">${n.slice(0, 3)}</text>
        <rect class="grow" style="--i:${i + 6};transform-box:fill-box" x="${X + 24 * cw + 8}" y="${Y + i * ch + 14}" width="${dayTotals[i] / topDay * 58}" height="22" rx="11" fill="${i === hd ? "#ff4d8d" : "#0a7cff"}" ${tipAttr(`${n}s: ${plural(dayTotals[i], "text")}`)}/>`).join("")}
      ${cells}
      ${hourTotals.map((n, h) => `<rect class="down" style="--i:${h * .5 + 6};transform-box:fill-box" x="${X + h * cw + 9}" y="${Y + 7 * ch + 4}" width="21" height="${Math.max(6, n / topHour * 40)}" rx="${Math.min(10.5, Math.max(6, n / topHour * 40) / 2)}" fill="${h === hh ? "#ff4d8d" : "#0a7cff"}" ${tipAttr(`${hourName(h)}: ${plural(n, "text")}`)}/>`).join("")}
      ${[0, 6, 12, 18].map(h => `<text x="${X + h * cw + (cw - 4) / 2}" y="${Y + 7 * ch + 70}" text-anchor="middle" font-size="17" fill="#41597a">${["midnight", "6 AM", "noon", "6 PM"][h / 6]}</text>`).join("")}
    </svg>`;
  },
});

/* ---------- Top five ---------- */
slide({
  id: "five", bg: "#ffd426", fg: "#0c0d12", when: d => d.top.length >= 3,
  html: d => {
    const five = d.top.slice(0, 5), all = sum(d.top.map(t => t.total)), max = five[0].total;
    let size = five.map(t => 96 + 224 * Math.sqrt(t.total / max));
    const k = Math.min(1, 1010 / sum(size)); size = size.map(s => s * k);
    const order = [3, 1, 0, 2, 4].filter(i => i < five.length), gap = (1140 - sum(size)) / Math.max(1, five.length - 1);
    let x = 70;
    const balls = order.map(i => {
      const D = size[i], left = x; x += D + Math.min(gap, 40);
      return { i, D, left };
    });
    const shift = (1280 - (balls.at(-1)!.left + balls.at(-1)!.D) - 70) / 2;
    const share = sum(five.map(t => t.total)) / Math.max(1, d.sent + d.received - (d.groupTotal ?? sum(d.groups.map(g => g.total))));
    return `
    <div class="abs h r fit" style="left:80px;top:100px;width:1100px">${my("Your", "My")} people.</div>
    <div class="abs p r" style="left:80px;top:196px;width:760px;--i:1">${five.length === 5 && share < 1 ? `These five got ${pct(share)} of ${my("your", "my")} one-to-one texts.` : `The ones ${my("you", "I")} kept coming back to.`}</div>
    <div class="abs" style="left:${shift}px;top:0;width:1280px;height:622px">
      ${balls.map(b => `<div class="ball" style="left:${b.left}px;--i:${five.length - b.i};transform-origin:50% 100%">${face(five[b.i].id, b.D, "ring")}</div>`).join("")}
    </div>
    ${balls.map(b => `<div class="abs r" style="left:${b.left + shift - 60}px;width:${b.D + 120}px;top:642px;text-align:center;--i:${(five.length - b.i) * 2.6 + 5}">
      <div class="h five-n" data-w="${Math.max(b.D + 26, 158)}" data-m="${b.i ? 34 : 48}">${b.i + 1}. ${nm(five[b.i].id)}</div>
      <div class="p num" style="font-size:20px;margin-top:4px">${n0(five[b.i].total)}</div></div>`).join("")}`;
  },
  start(el) { $$(".five-n", el).forEach(x => fit(x, +x.dataset.w!, +x.dataset.m!)); },
});

/* ---------- Number one ---------- */
slide({
  id: "one", bg: "#ff4d8d", fg: "#ffffff", when: d => d.top.length >= 1 && d.top[0].total > 40,
  html: d => {
    const t = d.top[0], p = nm(t.id), max = Math.max(1, ...t.months.flat());
    const lines = [];
    lines.push(`${my("You two", "We")} talked on <b>${t.days}</b> of ${d.elapsed} days.`);
    if (t.streak >= 3) lines.push(`${my("Your", "Our")} longest streak ran <b>${t.streak} days</b> in a row, up to ${t.streakEnd}.`);
    if (t.mine && t.theirs) lines.push(dur(t.mine) === dur(t.theirs) ? `${my("You", "We")} both answer in about ${dur(t.mine)}.` : t.mine < t.theirs * .8 ? `${my("You", "I")} answer in ${dur(t.mine)}. ${p} takes ${dur(t.theirs)}.` : t.theirs < t.mine * .8 ? `${p} answers in ${dur(t.theirs)}. ${my("You", "I")} take ${dur(t.mine)}.` : `${my("You", "We")} both answer in about ${dur((t.mine + t.theirs) / 2)}.`);
    if (t.since) lines.push(`${my("You", "We")} first texted on ${t.since}.`);
    const X = 560, W = 640, bw = W / 12;
    return `
    <div class="abs b" style="left:76px;top:150px;--i:1;transform-origin:20% 90%">
      <div class="bob" style="position:relative"><div class="face" style="--d:410px;--c:#fff;color:#ff4d8d">${esc(person(t.id).mono)}${person(t.id).photo ? `<img src="${person(t.id).photo}" alt="" style="inset:16px;width:378px;height:378px;border-radius:50%">` : ""}</div>
        ${t.emoji ? `<div class="abs" style="left:50%;bottom:-20px;transform:translateX(-50%);display:flex;align-items:center;gap:14px;height:92px;padding:0 30px 0 20px;border-radius:46px;background:#0c0d12;box-shadow:0 0 0 9px #ff4d8d;white-space:nowrap;font-size:21px;font-weight:800;line-height:1.2"><span style="font-size:54px;line-height:1">${t.emoji}</span>the emoji ${my("you<br>two", "we<br>both")} send most</div>` : ""}</div></div>
    <div class="abs p r" style="left:${X}px;top:112px;font-size:28px;font-weight:800;--i:2">Number one</div>
    <div class="abs r" style="left:${X - 4}px;top:142px;width:660px;height:150px;display:flex;align-items:center;--i:3"><span class="h" id="nm">${p}</span></div>
    <div class="abs p r" style="left:${X}px;top:314px;width:680px;font-size:24px;--i:5"><b style="font-size:34px">${n0(t.total)} texts</b><br>${lines.slice(0, 3).join("<br>")}</div>
    <svg class="abs" style="left:0;top:0" width="1280" height="800">
      ${t.months.map(([a, b], i) => `<g ${tipAttr(`${MONTHS[i]}: ${n0(a)} from you, ${n0(b)} from ${person(t.id).first}`)}><rect x="${X + i * bw}" y="500" width="${bw}" height="220" fill="transparent"/>
        ${a ? `<rect class="up" style="--i:${i + 6};transform-box:fill-box" x="${X + i * bw + 4}" y="${608 - Math.max(12, a / max * 92)}" width="${bw - 10}" height="${Math.max(12, a / max * 92)}" rx="12" fill="#fff"/>` : ""}
        ${b ? `<rect class="down" style="--i:${i + 6};transform-box:fill-box" x="${X + i * bw + 4}" y="612" width="${bw - 10}" height="${Math.max(12, b / max * 92)}" rx="12" fill="#0c0d12"/>` : ""}
        <text x="${X + i * bw + bw / 2 - 1}" y="736" text-anchor="middle" font-size="16" fill="#fff">${MONTHS[i][0]}</text></g>`).join("")}
    </svg>
    <div class="abs p r" style="left:92px;top:616px;font-size:20px;width:360px;line-height:1.7;--i:9"><span style="display:inline-block;width:17px;height:17px;border-radius:6px;background:#fff;margin-right:10px;vertical-align:-2px"></span>from ${my("you", "me")}<br><span style="display:inline-block;width:17px;height:17px;border-radius:6px;background:#0c0d12;margin-right:10px;vertical-align:-2px"></span>from ${p}</div>`;
  },
  start(el) { fit($("#nm", el), 650, 150); },
});

/* ---------- Seasons of people: streamgraph ---------- */
slide({
  id: "seasons", bg: "#0c0d12", fg: "#ffffff", when: d => d.top.length >= 3 && d.elapsed > 60,
  html: d => {
    const who = d.top.slice(0, 8), n = Math.min(52, Math.ceil(d.elapsed / 7)), K = [1, 3, 5, 3, 1];
    const smooth = (w: number[]) => [...Array(n)].map((_, i) => { let a = 0, b = 0; K.forEach((k, j) => { const q = i + j - 2; if (q >= 0 && q < n) { a += k * w[q]; b += k; } }); return a / b; });
    const S = who.map(t => smooth(t.weeks)), mass = S.map((s, i) => ({ i, c: sum(s.map((v, x) => v * x)) / Math.max(1, sum(s)) })).sort((a, b) => a.c - b.c);
    const order: number[] = []; mass.forEach((m, i) => i % 2 ? order.push(m.i) : order.unshift(m.i));
    const tot = S[0].map((_, x) => sum(S.map(s => s[x]))), H = 420, k = H / Math.max(...tot), L = 40, W = 1200, mid = 458, px = (x: number) => L + x * W / (n - 1);
    const base = tot.map(t => mid - t * k / 2);
    let paths = "", labels = "";
    const curve = (pts: number[][]) => pts.map((p, i) => { if (!i) return `${p[0].toFixed(1)} ${p[1].toFixed(1)}`; const q = pts[i - 1], m = (q[0] + p[0]) / 2; return `C${m.toFixed(1)} ${q[1].toFixed(1)} ${m.toFixed(1)} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }).join("");
    for (const i of order) {
      const a = base.map((y, x) => [px(x), y]), b = base.map((y, x) => [px(x), y + S[i][x] * k]);
      b.forEach((p, x) => base[x] = p[1]);
      const pr = person(who[i].id);
      paths += `<path data-s="${i}" d="M${curve(a)}L${curve([...b].reverse())}Z" fill="${pr.color}" stroke="#0c0d12" stroke-width="2.5"/>`;
      let best = 0, bx = 0;
      for (let x = 2; x < n - 2; x++) { const t = Math.min(b[x - 2][1] - a[x - 2][1], b[x][1] - a[x][1], b[x + 2][1] - a[x + 2][1]); if (t > best) { best = t; bx = x; } }
      if (best > 24) { const fs = clamp(best * .5, 17, 54), half = pr.first.length * fs * .3; labels += `<text class="fat" pointer-events="none" x="${clamp(px(bx), L + half + 6, L + W - half - 6).toFixed(0)}" y="${((a[bx][1] + b[bx][1]) / 2 + fs * .33).toFixed(0)}" text-anchor="middle" font-size="${fs.toFixed(0)}" fill="#fff">${esc(pr.first)}</text>`; }
    }
    /* Who took over the most from the first half of the year to the second */
    const half = Math.floor(n / 2), part = (s: number[], a: number, b: number) => sum(s.slice(a, b)) / Math.max(1, sum(tot.slice(a, b)));
    const delta = S.map((s, i) => ({ i, v: part(s, half, n) - part(s, 0, half) })).sort((a, b) => b.v - a.v), up = delta[0], down = delta.at(-1);
    return `
    <div class="abs h r fit" style="left:80px;top:96px;width:1120px;font-size:72px">Who ${my("you", "I")} talked to, and when.</div>
    <div class="abs p r" style="left:80px;top:180px;width:1100px;--i:1">${up.v > .04 && down!.v < -.04 ? `More ${nm(who[up.i].id)} as the year went on, and less ${nm(who[down!.i].id)}.` : `Each band is a person. The wider it gets, the more ${my("you", "we")} texted.`}</div>
    <svg class="abs stream" style="left:0;top:0;overflow:visible" width="1280" height="800" data-l="${L}" data-w="${W}" data-n="${n}">
      <defs><clipPath id="wipe"><rect id="wiper" x="0" y="200" width="0" height="560"/></clipPath></defs>
      <g clip-path="url(#wipe)">${paths}${labels}</g>
      ${MONTHS.map((m, i) => { const x = L + (dayNo(d.year, i) / 7) * W / (n - 1); return x < L + W - 20 ? `<text x="${x}" y="712" font-size="17" fill="#a3a9ba">${m}</text>` : ""; }).join("")}
    </svg>`;
  },
  start(el, d) {
    const r = $("#wiper", el), t0 = performance.now(), svg = $(".stream", el), who = d.top.slice(0, 8);
    loop(r, () => { const t = clamp((performance.now() - t0) / (still ? 1 : 2200), 0, 1); r.setAttribute("width", String(1280 * (1 - Math.pow(1 - t, 3)))); return t < 1; });
    svg.addEventListener("pointermove", e => {
      const p = under(e).closest<SVGElement>("[data-s]");
      svg.classList.toggle("focus", !!p); $$("path.on", svg).forEach(x => x.classList.remove("on"));
      if (!p) return;
      p.classList.add("on");
      const b = svg.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 1280, w = clamp(Math.round((x - +svg.dataset.l!) / +svg.dataset.w! * (+svg.dataset.n! - 1)), 0, +svg.dataset.n! - 1);
      const day = dayOf(d.year, w * 7), t = who[+p.dataset.s!];
      p.dataset.tip = `${person(t.id).first}, week of ${MONTHS[day.getUTCMonth()]} ${day.getUTCDate()}: ${plural(t.weeks[w], "text")}`;
    });
    svg.addEventListener("pointerleave", () => svg.classList.remove("focus"));
  },
});
const dayNo = (y: number, m: number) => (Date.UTC(y, m, 1) - Date.UTC(y, 0, 1)) / 864e5;

/* ---------- Who texts first ---------- */
slide({
  id: "first", bg: "#0a7cff", fg: "#ffffff", when: d => d.iStart + d.theyStart >= 20,
  under: `<div class="full" id="other" style="background:#e9e9eb;left:auto;right:0;width:50%;transition:width 1.4s cubic-bezier(.16,1,.3,1) .2s"></div>`,
  html: d => {
    const me = d.iStart / (d.iStart + d.theyStart);
    const rows = d.startRows.map(r => ({ ...r, s: r.me / (r.me + r.them) })).sort((a, b) => b.s - a.s);
    const chase = rows.filter(r => r.s > .5).slice(0, 3), chased = rows.filter(r => r.s < .5).reverse().slice(0, 3);
    const list = (rs: (StartRow & { s: number })[], mine: boolean) => rs.map((r, i) => `<div class="b" style="display:flex;align-items:center;gap:16px;margin-top:14px;--i:${i + 7};transform-origin:${mine ? 0 : 100}% 50%;${mine ? "" : "flex-direction:row-reverse"}">${face(r.id, 58)}<div style="${mine ? "" : "text-align:right"}"><b style="font-size:25px">${nm(r.id)}</b><div style="font-size:18px" class="quiet">${mine ? my("you", "I") : "they"} start ${pct(mine ? r.s : 1 - r.s)} of the time</div></div></div>`).join("");
    return `
    <div class="abs r" style="left:80px;top:110px"><div class="h" style="font-size:60px">${my("You", "I")} text first</div><div class="h num" style="font-size:210px;line-height:1">${Math.round(me * 100)}%</div></div>
    <div class="abs r" style="right:80px;top:110px;text-align:right;color:#0c0d12;--i:2"><div class="h" style="font-size:60px">They do</div><div class="h num" style="font-size:210px;line-height:1">${100 - Math.round(me * 100)}%</div></div>
    <div class="abs" style="left:80px;top:420px;width:500px">${chase.length ? `<div class="p r" style="--i:6"><b>${my("You", "I")} reach out to</b></div>` : ""}${list(chase, true)}</div>
    <div class="abs" style="right:80px;top:420px;width:500px;color:#0c0d12">${chased.length ? `<div class="p r" style="text-align:right;--i:6"><b>They reach out to ${my("you", "me")}</b></div>` : ""}${list(chased, false)}</div>`;
  },
  start(el, d) { const m = d.iStart / (d.iStart + d.theyStart); $("#other", el).offsetWidth; $("#other", el).style.width = clamp((1 - m) * 100, 38, 62) + "%"; },
});

/* ---------- Reply time: dumbbells on a log axis ---------- */
slide({
  id: "reply", bg: "#30d15b", fg: "#0c0d12", when: d => d.replyMine && d.replyTheirs && d.top.some(t => t.mine && t.theirs),
  html: d => {
    const rows = d.top.filter(t => t.mine && t.theirs).slice(0, 7), a = d.replyMine, b = d.replyTheirs;
    const vals = rows.flatMap(r => [r.mine, r.theirs]), ticks = [10, 30, 60, 300, 900, 3600, 10800, 43200];
    const lo = Math.max(5, Math.min(...vals) * .7), hi = Math.max(...vals) * 1.4, X = 330, W = 860, Y = 326, rh = Math.min(56, 392 / Math.max(1, rows.length));
    const px = (v: number) => X + Math.log(v / lo) / Math.log(hi / lo) * W;
    const quick = [...rows].sort((x, y) => x.theirs - y.theirs)[0], slow = [...rows].sort((x, y) => y.theirs - x.theirs)[0];
    return `
    <div class="abs h r fit" style="left:80px;top:96px;width:1120px;font-size:76px">${my("You", "I")} reply in ${dur(a)}.<br>They take ${dur(b)}.</div>
    <div class="abs p r" style="left:80px;top:258px;width:1120px;--i:1">${rows.length > 2 ? `${nm(quick.id)} is the quickest to get back to ${my("you", "me")}. ${nm(slow.id)} makes ${my("you", "me")} wait.` : "Half of all replies came faster than that."}</div>
    <svg class="abs" style="left:0;top:0" width="1280" height="800">
      ${ticks.filter(t => t >= lo && t <= hi).map(t => `<line x1="${px(t)}" x2="${px(t)}" y1="${Y}" y2="${Y + rows.length * rh}" stroke="#0c0d12" stroke-opacity=".16" stroke-width="2" stroke-dasharray="1 8" stroke-linecap="round"/><text x="${px(t)}" y="${Y + rows.length * rh + 24}" text-anchor="middle" font-size="16" fill="#0b4f20">${durShort(t)}</text>`).join("")}
      ${rows.map((r, i) => { const y = Y + i * rh + rh / 2, x1 = px(r.mine), x2 = px(r.theirs); return `<rect class="grow" style="--i:${i + 3};transform-box:fill-box" x="${Math.min(x1, x2)}" y="${y - 5}" width="${Math.abs(x1 - x2)}" height="10" rx="5" fill="#0c0d12" fill-opacity=".22"/>
        <circle class="dot" style="--i:${i * 90 + 500}" cx="${x1}" cy="${y}" r="15" fill="#0a7cff" stroke="#fff" stroke-width="4" ${tipAttr(`You answer ${person(r.id).first} in ${dur(r.mine)}`)}/>
        <circle class="dot" style="--i:${i * 90 + 600}" cx="${x2}" cy="${y}" r="15" fill="#fff" stroke="#0c0d12" stroke-width="4" ${tipAttr(`${person(r.id).first} answers you in ${dur(r.theirs)}`)}/>`; }).join("")}
    </svg>
    ${rows.map((r, i) => `<div class="abs r" style="left:80px;top:${Y + i * rh + rh / 2 - 21}px;display:flex;align-items:center;gap:15px;font-size:23px;font-weight:800;--i:${i + 2}">${face(r.id, 40, "ring")}<span style="max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${nm(r.id)}</span></div>`).join("")}
    <div class="abs p r" style="right:90px;top:112px;font-size:21px;display:flex;gap:26px;--i:12"><span><i class="lg" style="background:#0a7cff;box-shadow:0 0 0 3px #fff"></i>${my("you", "me")}</span><span><i class="lg" style="background:#fff;box-shadow:0 0 0 3px #0c0d12"></i>them</span></div>`;
  },
});

/* ---------- Group chats: constellation ---------- */
/** Someone you share group chats with: gs are the chats, the rest is where they sit in the drawing. */
interface Member { id: Id; n: number; gs: number[]; r: number; a: number; x: number; y: number }
slide({
  id: "groups", bg: "#101a4a", fg: "#ffffff", when: d => d.groups.length >= 1 && d.groups[0].total > 30,
  html: d => {
    const gs = d.groups.slice(0, 5).map((g, i) => ({ ...g, i, color: ["#ffd426", "#ff4d8d", "#30d15b", "#ff8f1f", "#8fd3ff"][i] }));
    const C = [872, 420], nodes = new Map<Id, Member>();
    gs.forEach((g, gi) => g.members.slice(0, 8).forEach(m => {
      const o = nodes.get(m.id) || { id: m.id, n: 0, gs: [], r: 0, a: 0, x: 0, y: 0 }; o.n += m.n; o.gs.push(gi); nodes.set(m.id, o);
    }));
    /* People sit on a ring around you, ordered so that friends who share a chat are neighbours. */
    const list = [...nodes.values()].sort((a, b) => b.n - a.n).slice(0, 16), max = Math.max(...list.map(o => o.n));
    const ang = (gi: number) => gi / gs.length * Math.PI * 2;
    for (const o of list) {
      const w = o.gs.map(g => 1 / gs[g].members.length);
      o.r = 22 + 26 * Math.sqrt(o.n / max);
      o.a = Math.atan2(sum(o.gs.map((g, k) => Math.sin(ang(g)) * w[k])), sum(o.gs.map((g, k) => Math.cos(ang(g)) * w[k])));
    }
    list.sort((a, b) => a.a - b.a || b.n - a.n).forEach((o, i) => {
      const t = i / list.length * Math.PI * 2 - Math.PI * .72, far = list.length > 11 && i % 2 ? .74 : 1;
      o.x = C[0] + Math.cos(t) * 282 * far; o.y = C[1] + Math.sin(t) * 232 * far;
    });
    const hull = (pts: number[][]) => {
      if (pts.length < 3) return pts;
      const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const half = (q: number[][]) => { const h: number[][] = []; for (const p of q) { while (h.length > 1 && cr(h.at(-2)!, h.at(-1)!, p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
      return [...half(s), ...half([...s].reverse())];
    };
    const halos = gs.map((g, gi) => {
      const pts = hull([...list.filter(o => o.gs.includes(gi)).map(o => [o.x, o.y]), C]);
      if (!pts.length) return "";
      const D = `M${pts.map(p => p.map(v => v.toFixed(1)).join(" ")).join("L")}Z`;
      return `<path class="dot" style="--i:${gi * 180 + 250}" d="${D}" fill="${g.color}" stroke="${g.color}" stroke-width="${124 - gi * 13}" stroke-linejoin="round" stroke-linecap="round" opacity=".25" ${tipAttr(`${state.hide ? "Group " + (gi + 1) : g.name}: ${plural(g.total, "text")}`)}/>`;
    }).join("");
    const g0 = gs[0], share = g0.me / g0.total, loud = g0.members[0];
    return `
    <div class="abs" style="left:80px;top:0;height:800px;width:400px;display:flex;flex-direction:column;justify-content:center"><div class="h r" style="font-size:58px">${my("Your", "My")} group chats</div>
    <div class="p r" style="margin:22px 0 34px;font-size:23px;--i:1"><b>${groupName(0)}</b> was the loudest. ${loud && loud.n > g0.me ? `${nm(loud.id)} talked most, and ${pct(share)} of it was ${my("you", "me")}.` : `So ${my("were you", "was I")}: ${pct(share)} of it was ${my("yours", "mine")}.`}</div>
    <div>
      ${gs.map((g, i) => `<div class="r" style="--i:${i + 3};margin-bottom:12px"><div style="display:flex;justify-content:space-between;gap:16px;font-size:19px;font-weight:700"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${groupName(i)}</span><span class="num">${n0(g.total)}</span></div>
        <div class="grow" style="--i:${i + 5};height:14px;border-radius:7px;margin-top:5px;background:${g.color};width:${Math.max(4, g.total / g0.total * 100)}%"></div></div>`).join("")}
    </div></div>
    <svg class="abs" style="left:0;top:0;overflow:visible" width="1280" height="800">
      <g style="mix-blend-mode:screen">${halos}</g>
      ${list.map((o, i) => `<line x1="${C[0]}" y1="${C[1]}" x2="${o.x.toFixed(1)}" y2="${o.y.toFixed(1)}" stroke="#fff" stroke-opacity=".34" stroke-width="${(1.5 + o.n / max * 6).toFixed(1)}" stroke-linecap="round"/>`).join("")}
    </svg>
    <div class="abs b" style="left:${C[0] - 56}px;top:${C[1] - 56}px;--i:2"><div class="face ring" style="--d:112px;--c:#0a7cff">${my("you", "me")}</div></div>
    ${list.map((o, i) => `<div class="abs b" style="left:${o.x - o.r}px;top:${o.y - o.r}px;--i:${i * .7 + 5}" ${tipAttr(`${person(o.id).first}: ${plural(o.n, "text")} in these groups`)}>${face(o.id, o.r * 2)}</div>
      <div class="abs r" style="left:${o.x - 80}px;width:160px;top:${o.y + o.r + 3}px;text-align:center;font-size:16px;font-weight:800;--i:${i * .7 + 8};pointer-events:none">${nm(o.id)}</div>`).join("")}`;
  },
});

/* ---------- Emoji pile ---------- */
/** One emoji in the pile. px and py are where it was a moment ago. */
interface Falling { e: string; r: number; x: number; y: number; px: number; py: number; a: number }
const pileSize = (d: Year) => Math.min(120, sum(d.emoji.map(e => e.n)));
slide({
  id: "emoji", bg: "#ffc4da", fg: "#0c0d12", when: d => d.emojiTotal >= 20,
  under: `<canvas class="full"></canvas>`,
  html: d => {
    const a = d.emoji[0], t = d.theirEmoji[0];
    return `
    <div class="abs h r fit" style="left:80px;top:100px;width:900px">${n0(d.emojiTotal)} emoji</div>
    <div class="abs p r" style="left:80px;top:198px;width:1100px;--i:1">${d.emojiKinds > 9 ? `${n0(d.emojiKinds)} different ones. ` : ""}${my("You", "I")} sent ${a.k} the most, ${n0(a.n)} times.${t && t.k !== a.k ? ` ${my("Your", "My")} friends' favorite is ${t.k}.` : t ? ` It's ${my("your", "my")} friends' favorite too.` : ""}</div>`;
  },
  start(el, d) {
    // Apple draws 🫡 with one side cut off flat, which looks broken when it tumbles.
    const c = $<HTMLCanvasElement>("canvas", el), W = innerWidth, H = innerHeight, x = canvas2d(c, W, H), R = rng(d.emojiTotal), u = Math.min(W / 1280, H / 800);
    // Every emoji in the pile stands for the same number of sends, so the mix is the real mix: walk along all of them
    // in order of use and take one at every even step. Rare ones share the last few places.
    const top = d.emoji.filter(e => e.k !== "🫡"), N = pileSize(d), bodies: Falling[] = [], sprites = new Map<string, HTMLCanvasElement>(), picked: string[] = [];
    for (let j = 0, k = 0, upTo = top[0]?.n || 0; j < N && top.length; j++) { while ((j + .5) / N * sum(top.map(e => e.n)) > upTo && k < top.length - 1) upTo += top[++k].n; picked.push(top[k].k); }
    const size = Math.min(48 * u, Math.sqrt(.36 * W * H / Math.max(1, N) / Math.PI));
    picked.map((e): [number, string] => [R(), e]).sort((a, b) => a[0] - b[0]).forEach(([, e]) => bodies.push({ e, r: size, x: 0, y: 0, px: 0, py: 0, a: 0 }));
    const q = 2 * Math.min(2, devicePixelRatio || 1);
    const sprite = (k: string) => { if (!sprites.has(k)) sprites.set(k, emojiSprite(k, q)); return sprites.get(k)!; };
    new Set(picked).forEach(sprite);
    bodies.forEach((b, i) => { b.x = b.r + R() * (W - 2 * b.r); b.y = -b.r - i * 17 * u; b.px = b.x - (R() - .5) * 3; b.py = b.y; b.a = R() * 6 - 3; });
    const mouse = { x: -999, y: -999 };
    el.addEventListener("pointermove", e => { mouse.x = e.clientX; mouse.y = e.clientY; });
    let calm = 0;
    const stepSim = () => {
      for (const b of bodies) {
        const vx = (b.x - b.px) * .992, vy = (b.y - b.py) * .992; b.px = b.x; b.py = b.y; b.x += vx; b.y += vy + .42 * u; b.a += vx / b.r;
        const dx = b.x - mouse.x, dy = b.y - mouse.y, L = Math.hypot(dx, dy), w = b.r + 46 * u; if (L < w && L > 0) { b.x += dx / L * (w - L) * .3; b.y += dy / L * (w - L) * .3; }
      }
      for (let k = 0; k < 5; k++) {
        for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i], b = bodies[j], dx = b.x - a.x, dy = b.y - a.y, m = (a.r + b.r) * .94, q2 = dx * dx + dy * dy;
          if (q2 < m * m && q2 > 0) { const L = Math.sqrt(q2), o = (m - L) / L * .5, ma = b.r * b.r / (a.r * a.r + b.r * b.r); a.x -= dx * o * ma * 1.7; a.y -= dy * o * ma * 1.7; b.x += dx * o * (1 - ma) * 1.7; b.y += dy * o * (1 - ma) * 1.7; }
        }
        for (const b of bodies) { if (b.x < b.r) b.x = b.r; if (b.x > W - b.r) b.x = W - b.r; if (b.y > H - b.r) { b.y = H - b.r; b.px += (b.x - b.px) * .12; } }
      }
    };
    if (still) for (let i = 0; i < 900; i++) stepSim();
    let acc = 0;
    loop(c, dt => {
      if (!still) { acc += dt; while (acc > 1 / 90) { stepSim(); acc -= 1 / 90; } }
      x.clearRect(0, 0, W, H);
      for (const b of bodies) { const s = b.r * 2.5; x.save(); x.translate(b.x, b.y); x.rotate(b.a); x.drawImage(sprite(b.e), -s / 2, -s / 2, s, s); x.restore(); }
    });
  },
});

/* ---------- Reactions ---------- */
const TAPS = [["❤️", "hearts"], ["👍", "thumbs up"], ["👎", "thumbs down"], ["HA", "Haha"], ["‼️", "emphasis"], ["❓", "questions"]];
slide({
  id: "taps", bg: "#ffffff", fg: "#0c0d12", when: d => d.tap.givenTotal + d.tap.gotTotal >= 10,
  html: d => {
    const t = d.tap, h = t.hit, more = [t.givenTotal - sum(t.given), t.gotTotal - sum(t.got)];     // any other emoji
    const kinds = TAPS.map(([e, name], i) => ({ e, name, a: t.given[i], b: t.got[i] })).concat(more[0] + more[1] > 0 ? [{ e: "other", name: "other emoji", a: more[0], b: more[1] }] : []);
    const max = Math.max(1, ...kinds.flatMap(k => [k.a, k.b])), bw = h ? 560 / kinds.length : 1120 / kinds.length, w = h ? bw * .37 : 58, Hh = h ? 150 : 330, y = 700, X = h ? 640 : 80 + (bw - w * 2 - 4) / 2;
    const text = h ? (state.hide ? "(your secret)" : esc(h.text)) : "", len = h ? h.text.length : 0, fs = len < 30 ? 64 : len < 95 ? 44 : 34;
    const icons = h ? h.icons.slice(0, 7) : [];
    const chart = `<svg class="abs" style="left:0;top:0" width="1280" height="800">
      ${kinds.map(({ e, name, a, b }, i) => { const x = X + i * bw, ha = Math.max(8, a / max * Hh), hb = Math.max(8, b / max * Hh);
        return `<g ${tipAttr(`${name}: ${n0(a)} given, ${n0(b)} received`)}><rect x="${x - 4}" y="${y - Hh - 10}" width="${w * 2 + 12}" height="${Hh + 60}" fill="transparent"/><rect class="up" style="--i:${i + 6};transform-box:fill-box" x="${x}" y="${y - ha}" width="${w}" height="${ha}" rx="${Math.min(12, ha / 2)}" fill="#0a7cff"/><rect class="up" style="--i:${i + 7};transform-box:fill-box" x="${x + w + 4}" y="${y - hb}" width="${w}" height="${hb}" rx="${Math.min(12, hb / 2)}" fill="#d3d4da"/>${e === "HA" ? [30, 47].map(up => `<text x="${x + w + 2}" y="${y + up}" text-anchor="middle" font-size="18" font-weight="900" fill="#0a7cff" transform="rotate(-8 ${x + w + 2} ${y + 36})">HA</text>`).join("") : `<text x="${x + w + 2}" y="${y + 36}" text-anchor="middle" font-size="${e === "other" ? 19 : 26}" font-weight="700" fill="#0c0d12">${e}</text>`}</g>`; }).join("")}</svg>`;
    const notes = [`${my("You", "I")} reacted <b>${n0(t.givenTotal)}</b> times <span style="color:#0a7cff">■</span> and got <b>${n0(t.gotTotal)}</b> back <span style="color:#c3c5cd">■</span>.`];
    const same = t.fan && t.funniest && t.fan.id === t.funniest.id;
    if (t.fan) notes.push(`${nm(t.fan.id)} reacted to ${my("you", "me")} the most, ${n0(t.fan.n)} times${same ? `, and got the most Hahas from ${my("you", "me")} too` : ""}.`);
    if (t.funniest && !same) notes.push(`${nm(t.funniest.id)} got the most Hahas from ${my("you", "me")}.`);
    return h ? `
    <div class="abs h r fit" style="left:80px;top:100px;width:1100px;font-size:68px">${my("Your", "My")} biggest hit</div>
    <div class="abs" style="right:104px;top:248px;width:1060px;display:flex;justify-content:flex-end">
      <div class="b" style="--i:3;transform-origin:100% 100%;position:relative">${bubble("me", text, "", `font-size:${fs}px;font-weight:700;max-width:1000px`)}
        <div style="position:absolute;left:-30px;top:-46px;display:flex">${icons.map((e, i) => `<span class="b" style="--i:${7 + i * 1.4};width:62px;height:62px;border-radius:50%;background:#e9e9eb;box-shadow:0 0 0 4px #fff;display:grid;place-items:center;font-size:32px;margin-right:-14px">${e === "HA" ? `<b style="font-size:18px;line-height:.92;font-weight:900;color:#0a7cff;transform:rotate(-8deg)">HA<br>HA</b>` : esc(e)}</span>`).join("")}</div>
      </div></div>
    <div class="abs p r" style="left:80px;top:486px;width:440px;font-size:23px;line-height:1.42;--i:6">${plural(h.n, "reaction")} ${h.group ? "in" : "from"} ${state.hide ? (h.group ? "a group chat" : "a friend") : esc(clip(h.where, 30))}, ${h.date}.<br><br>${notes.join(" ")}</div>${chart}`
    : `<div class="abs h r fit" style="left:80px;top:100px;width:1100px">${n0(t.givenTotal + t.gotTotal)} reactions</div><div class="abs p r" style="left:80px;top:206px;width:900px;--i:1">${notes.join(" ")}</div>${chart}`;
  },
});

/* ---------- Laughing ---------- */
const LAUGH: Record<string, string> = { lol: "lol", lmao: "lmao", haha: "haha", hehe: "hehe", rofl: "rofl", xd: "xd" };
slide({
  id: "laugh", bg: "#ff4a32", fg: "#ffffff", when: d => sum(d.laughMine.map(x => x.n)) >= 20,
  under: `<div class="full" id="ha"></div>`,
  html: d => {
    const t = d.laughMine, total = sum(t.map(x => x.n)), a = t[0], theirs = d.laughTheirs[0];
    return `
    <div class="abs h r fit" style="left:80px;top:96px;width:1120px;font-size:72px">${my("You", "I")} laughed ${n0(total)} times.</div>
    <div class="abs p r" style="left:80px;top:178px;width:1150px;--i:1">${total / d.elapsed >= 1 ? `That's ${n0(total / d.elapsed)} a day, assuming` : "Assuming"} ${my("you", "I")} really laughed every time. Mostly ${esc(a.k)}${theirs && theirs.k !== a.k ? `. ${my("Your", "My")} friends go for ${esc(theirs.k)}` : ""}.</div>`;
  },
  start(el, d) {
    const t = d.laughMine.slice(0, 5), max = t[0].n, box = $("#ha", el), s = Math.min(innerWidth / 1280, innerHeight / 800), left = (innerWidth - 1280 * s) / 2, topY = (innerHeight - 800 * s) / 2 + 246 * s;
    const sizes = t.map(x => 46 + 118 * Math.sqrt(x.n / max)), k = Math.min(1, 436 / sum(sizes.map(z => z * .98)));
    let y = topY;
    t.forEach((l, i) => {
      const fs = sizes[i] * k * s, word = LAUGH[l.k], x = left + 80 * s, room = (1280 - 330) * s * l.n / max;
      const halves = word === "haha" || word === "hehe", unit = halves ? word.slice(0, 2) : word || l.k, gap = word && !halves ? "\u00a0" : "";
      const row = document.createElement("div");
      row.style.cssText = `position:absolute;top:${y}px;left:${x}px;height:${fs}px;font:400 ${fs * (word ? 1 : .8)}px/${fs}px var(--fat);white-space:nowrap;color:${i ? "#0c0d12" : "#fff"};clip-path:inset(0 100% 0 0);transition:clip-path ${still ? 0 : 1.5}s cubic-bezier(.3,.6,.2,1) ${i * .16}s`;
      // Only whole words, so no row is cut through a letter
      const fill = (times: number) => { row.textContent = Array(times).fill(unit).join(gap); return row.offsetWidth; };
      box.append(row);
      const one = fill(1), step = fill(2) - one;
      const end = x + fill(Math.max(halves ? 2 : 1, 1 + Math.floor((room - one) / step)));
      row.dataset.tip = `${l.k}: ${n0(l.n)}`;
      const n = document.createElement("div");
      n.textContent = n0(l.n);
      n.style.cssText = `position:absolute;top:${y}px;left:${end + 18 * s}px;font:800 ${26 * s}px/${fs}px var(--round);opacity:0;transition:opacity .4s ${still ? 0 : 1.1 + i * .16}s`;
      box.append(n); row.offsetWidth;
      row.style.clipPath = "inset(0 0 0 0)"; n.style.opacity = "1";
      y += fs * .98;
    });
  },
});

/* ---------- Small print, as a conversation ---------- */
slide({
  id: "facts", bg: "#eceef2", fg: "#0c0d12", when: d => d.sent > 50,
  html: d => {
    const f = d.facts, q: string[][] = [], add = (n: number, ask: string, say: string) => n > 0 && q.push([ask, say]);
    add((f.edited || 0) + (f.unsent || 0), "any regrets?", [f.edited && `${n0(f.edited)} edited`, f.unsent && `${n0(f.unsent)} unsent`].filter(Boolean).join(", "));
    add(f.doubles, "ever double text?", plural(f.doubles, "time"));
    add(f.sorry, "said sorry?", plural(f.sorry, "time"));
    add(f.love, "and love you?", plural(f.love, "time"));
    add(f.caps, "did you yell?", `${plural(f.caps, "text")} IN CAPS`);
    add((f.photos || 0) + (f.videos || 0), "send any pics?", [f.photos && plural(f.photos, "photo"), f.videos && plural(f.videos, "video")].filter(Boolean).join(", "));
    add(f.codes, "who else texted?", `robots, with ${plural(f.codes, "login code")}`);
    add(d.longestTo && d.longestWords > 25 ? 1 : 0, "longest text?", `${n0(d.longestWords)} words${d.longestTo && d.longestTo.id !== undefined ? ` to ${nm(d.longestTo.id)}` : ""}`);
    add(f.questions, "ask a lot of questions?", n0(f.questions || 0));
    add(f.thanks, "say thank you?", plural(f.thanks || 0, "time"));
    add(f.voice, "voice messages?", n0(f.voice || 0));
    const cols = [q.slice(0, 8).filter((_, i) => i % 2 === 0), q.slice(0, 8).filter((_, i) => i % 2 === 1)];
    const S = "font-size:28px;font-weight:700;white-space:nowrap";
    return `
    <div class="abs h r fit" style="left:80px;top:96px;width:1120px;font-size:68px">A few quick questions.</div>
    ${cols.map((c, k) => `<div class="abs thread" style="left:${80 + k * 580}px;width:540px;top:190px;gap:6px">${c.map(([a, b], i) => `${bubble("them", a, "b", `--c:#fff;${S};--i:${(i * 2 + k) * 2.4 + 2}`)}${bubble("me", b, "b", `${S};margin-bottom:7px;--i:${(i * 2 + k) * 2.4 + 4}`)}`).join("")}</div>`).join("")}`;
  },
});

/* ---------- Which texter are you ---------- */
const WHY: Partial<Record<Look, (d: Year) => string>> = {
  owl: d => `${pct(d.night / d.sent)} of ${my("your", "my")} texts went out between midnight and 5 AM.`,
  lark: d => `${n0(sum(d.hours.slice(5, 8)))} of ${my("your", "my")} texts were out before 8 in the morning.`,
  novelist: d => `${my("Your", "My")} average text runs ${n0(d.sentWords / d.sent)} words. Some people send letters shorter than that.`,
  rapid: () => `Why send one text when the same thought fits in four?`,
  hype: d => `${my("You", "I")} handed out ${n0(d.tap.givenTotal)} reactions. Nobody texts ${my("you", "me")} into silence.`,
  ringleader: d => `${pct(d.groupSent / d.sent)} of what ${my("you", "I")} sent went to a group chat.`,
  poet: d => `${n0(d.emojiTotal)} emoji. Words were only ever part of it.`,
  icebreaker: d => `${my("You", "I")} start ${pct(d.iStart / (d.iStart + d.theyStart))} of ${my("your", "my")} conversations. People hear from ${my("you", "me")}.`,
  loyalist: d => `So many people to text, and ${my("you", "I")} kept going back to ${nm(d.top[0].id)}.`,
  sprinter: d => `${my("You", "I")} usually reply within ${dur(d.replyMine)}. ${my("Is the phone ever down?", "The phone is never down.")}`,
  ghost: d => `${my("You", "I")} usually take ${dur(d.replyMine)} to reply. ${my("They know you're alive. Mostly.", "I'm alive. Mostly.")}`,
};
// Your type, and up to two more habits that are unusual enough to mention.
function habits(d: Year) { return d.traits.slice(0, 3).filter((t, i) => !i || (t.score ?? 1) > 0); }
slide({
  id: "type", bg: d => LOOKS[d.traits[0].id].bg, fg: d => LOOKS[d.traits[0].id].fg, when: d => d.sent > 50,
  html: d => {
    const [a, ...also] = habits(d);
    return `
    <div class="abs b" style="left:-6px;top:120px;--i:1;transform-origin:30% 90%"><div class="bob">${mascot(a.id, 720)}</div></div>
    <div class="abs p r" style="left:690px;top:170px;font-size:30px;font-weight:800;--i:4">${my("Your", "My")} texting type</div>
    <div class="abs h r" style="left:686px;top:216px;width:540px;font-size:104px;--i:5">${LOOKS[a.id].name}</div>
    <div class="abs p r" style="left:690px;top:446px;width:500px;font-size:27px;--i:7">${WHY[a.id]!(d)}</div>
    <div class="abs r" style="left:690px;top:612px;display:flex;gap:34px;align-items:center;--i:9">
      ${also.map(t => `<div style="display:flex;align-items:center;gap:10px" ${tipAttr(LOOKS[t.id].name)}>${mascot(t.id, 104)}<div style="font-size:19px;font-weight:700;width:120px;line-height:1.2">some ${LOOKS[t.id].name.replace("The ", "")}</div></div>`).join("")}
    </div>`;
  },
});

/* ---------- The poster ---------- */
slide({
  id: "poster", bg: "#0c0d12", fg: "#ffffff",
  html: d => {
    const t = d.top.slice(0, 5), look = LOOKS[d.traits[0].id], peak = d.hours.indexOf(Math.max(...d.hours)), streak = d.top.reduce((a, b) => b.streak > a.streak ? b : a, { streak: 0 } as Partial<Friend> & { streak: number });
    const B = (x: number, y: number, w: number, h: number, c: string, k: string, side: string, i: number, inner: string, extra = "") => `<div class="abs b" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;--i:${i};transform-origin:${side === "me" ? 100 : 0}% 100%"><div class="bubble ${side}" style="--c:${c};--t:${k};width:100%;height:100%;--r:42px;padding:22px 28px;display:block;${extra}">${inner}${TAIL}</div></div>`;
    const cap = (s: string) => `<div style="font-size:19px;font-weight:700;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${s}</div>`;
    return `
    <div class="abs" id="card" style="left:110px;top:88px;width:1060px;height:606px;background:#fff;border-radius:46px;color:#0c0d12">
      ${B(34, 32, 560, 204, "#0a7cff", "#fff", "me", 1, `${cap(`${(state.hide && !state.shared) || !d.me ? "My" : esc(d.me) + "'s"} ${d.year} in texts`)}<div class="h num" id="pn" style="font-size:134px;line-height:1.05">${n0(d.sent + d.received)}</div>`)}
      ${B(34, 252, 270, 322, "#ffd426", "#0c0d12", "them", 2, !t.length ? `${cap("Group chats")}<div class="h num" data-fit="210 120" style="margin-top:60px">${n0(d.groupCount)}</div>` : `${cap("My people")}<div style="margin-top:9px">${t.map(x => `<div style="display:flex;align-items:center;gap:11px;margin-bottom:8px">${face(x.id, 40)}<span class="h pp" style="font-size:25px">${nm(x.id)}</span></div>`).join("")}</div>`)}
      ${B(326, 252, 268, 150, "#ff4d8d", "#fff", "me", 3, streak.streak < 2 ? `${cap("Loudest day")}<div class="h" data-fit="208 48" style="margin-top:10px">${d.busiest.date}</div>` : `${cap(streak.id !== undefined ? `Streak with ${nm(streak.id)}` : "Longest streak")}<div class="h" data-fit="208 54" style="margin-top:6px">${plural(streak.streak, "day")}</div>`)}
      ${B(326, 420, 268, 154, "#0b1130", "#fff", "me", 4, `${cap("Loudest at")}<div class="h" data-fit="208 60" style="margin-top:6px">${hourName(peak)}</div>`)}
      ${B(630, 32, 396, 346, look.bg, look.fg, "them", 5, `${cap("My texting type")}<div class="h pt" style="font-size:44px;margin-top:4px">${look.name}</div><div class="abs" style="left:22px;top:92px">${mascot(d.traits[0].id, 344)}</div>`, "overflow:visible;")}
      ${d.emoji.length >= 3 ? B(630, 396, 396, 178, "#ffc4da", "#0c0d12", "them", 6, `${cap("Most used")}<div style="font-size:66px;line-height:1.2;margin-top:12px;display:flex;justify-content:space-between">${d.emoji.slice(0, 4).map(e => `<span>${e.k}</span>`).join("")}</div>`)
        : B(630, 396, 396, 178, "#30d15b", "#0c0d12", "them", 6, `${cap("Words typed")}<div class="h num" data-fit="336 72" style="margin-top:10px">${n0(d.sentWords)}</div>`)}
      <div class="abs" style="left:0;right:0;bottom:7px;text-align:center;font-size:15px;font-weight:700;color:#7a7f8c">messages.simonilincev.com</div>
    </div>
    <div class="abs noshot r" style="left:0;right:0;top:718px;display:flex;justify-content:center;gap:12px;--i:10">
      ${state.demo ? `<button type="button" class="choice" data-cmd="retry">Use my own texts</button>` : native ? `<button type="button" class="choice" data-share>Share</button><button type="button" class="choice" data-save>Save image</button>` : state.shared ? `<a class="choice blue" href="/?utm_source=story">Make your own</a>` : `<a class="choice" href="/" target="_top">Make yours</a>`}<button type="button" class="choice" data-again>Watch again</button>
    </div>`;
  },
  start(el) { fit($("#pn", el), 500, 134); $$(".pp", el).forEach(x => fit(x, 166, 25)); fit($(".pt", el), 340, 44);
    $$("[data-fit]", el).forEach(x => { const [width, size] = x.dataset.fit!.split(" ").map(Number); fit(x, width, size); }); },
  shot: "#card",
});
