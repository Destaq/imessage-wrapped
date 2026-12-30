"use strict";
const native = !!window.tellApp;
/* Small drawing helpers shared by every slide. */
const $ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => el.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => [...el.querySelectorAll<T>(s)];
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => (({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }) as Record<string, string>)[c]);
const n0 = (x: number) => Math.round(x).toLocaleString("en-US");
const plural = (n: number, one: string, many = one + "s") => `${n0(n)} ${n === 1 ? one : many}`;
const pct = (x: number) => Math.round(x * 100) + "%";
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;

function dur(s: number) {
  if (s < 90) return plural(Math.max(1, Math.round(s)), "second");
  if (s < 5400) return plural(Math.round(s / 60), "minute");
  const h = s / 3600;
  return h < 10 ? `${h.toFixed(1).replace(".0", "")} hours` : `${Math.round(h)} hours`;
}
const durShort = (s: number) => s < 60 ? `${Math.max(1, Math.round(s))}s` : s < 5400 ? `${Math.round(s / 60)}m` : `${(s / 3600).toFixed(1).replace(".0", "")}h`;

/* Seeded randomness, so a slide looks the same every time you come back to it. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
const ramp = (stops: string[], t: number) => { const p = clamp(t, 0, 1) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(p)); return mix(stops[i], stops[i + 1], p - i); };

const TAIL = `<svg class="tail" viewBox="0 0 56 40" aria-hidden="true"><path d="M0 0H40V10C40 27 45 36 56 39.5C45 41.5 34 39 27 33.5C20 38 10 40 0 40Z"/></svg>`;
const bubble = (side: "me" | "them", html: string, cls = "", style = "") => `<div class="bubble ${side} ${cls}" style="${style}">${html}${TAIL}</div>`;

/* People. Blue always means you, so nobody else gets it. */
const HUES = ["#ff4d8d", "#ff8f1f", "#12b5a6", "#8f5bff", "#ff4a32", "#22b84c", "#e0a800", "#d63fd0", "#5b6b8c", "#a05a2c", "#0fa3c7", "#c22f5b"];
const state: { data: Year; years?: number[]; city?: string; hide: boolean; shared?: boolean; demo?: boolean; order: Map<string, number> } = { data: null!, hide: false, order: new Map() };
const clip = (s: string, n: number) => { const c = [...s]; if (c.length <= n) return s; const cut = c.slice(0, n).join(""), sp = cut.lastIndexOf(" "); return (sp > n * .5 ? cut.slice(0, sp) : cut.trimEnd()) + "…"; };
/* "Maya Lindqvist" becomes ML, as in Messages. */
const initials = (p: Person) => {
  const w = (p.name || p.first).split(/[\s@]+/).map(w => [...w].find(c => /\p{L}/u.test(c)) || "").filter(Boolean);
  return ((p.name || p.first).includes("@") ? w.slice(0, 1) : [...new Set([0, w.length - 1])].map(i => w[i] || "")).join("").toUpperCase();
};
function person(id: Id): Person & { mono: string; color: string } {
  const known = state.data.people[id], p: Person = known?.first ? { ...known } : { name: "Someone", first: "Someone" };
  const rank = state.order.get(String(id)) ?? 0;
  const color = HUES[rank % HUES.length];
  if (state.hide) return { name: `Friend ${rank + 1}`, first: `Friend ${rank + 1}`, mono: String(rank + 1), color };
  p.first = clip(p.first.includes("@") ? p.first.split("@")[0] : p.first, 17);
  return { ...p, mono: p.letters || initials(p) || "#", color };
}
const nm = (id: Id) => esc(person(id).first);
const groupName = (i: number) => state.hide ? `Group ${i + 1}` : esc(clip(state.data.groups[i].name, 30));
function face(id: Id, d: number, cls = "") {
  const p = person(id);
  return `<div class="face ${cls}" style="--d:${d}px;--c:${p.color}">${esc(p.mono)}${p.photo ? `<img src="${p.photo}" alt="">` : ""}</div>`;
}

/* Shrinks one line of text until it fits. */
function fit(el: HTMLElement, width: number, max: number) {
  el.style.transition = "none";      // otherwise "Reduce motion" measures the old size
  el.style.whiteSpace = "nowrap"; el.style.display = "inline-block"; el.style.width = "max-content"; el.style.flexShrink = "0"; el.style.fontSize = max + "px";
  const w = el.offsetWidth;
  if (w > width) el.style.fontSize = Math.floor(max * width / w) + "px";
}

function countUp(el: HTMLElement, to: number, ms = 1500) {
  if (still) { el.textContent = n0(to); return; }
  const t0 = performance.now();
  (function step(now: number) {
    if (!el.isConnected) return;
    const t = clamp((now - t0) / ms, 0, 1);
    el.textContent = n0(to * (1 - Math.pow(1 - t, 4)));
    if (t < 1) requestAnimationFrame(step);
  })(t0);
}

/* Runs until the slide leaves the page. */
function loop(el: Element, draw: (dt: number, t: number) => unknown) {
  let last = performance.now();
  (function step(now: number) {
    if (!el.isConnected) return;
    const dt = Math.min(.033, (now - last) / 1000); last = now;
    if (draw(dt, now / 1000) !== false) requestAnimationFrame(step);
  })(last);
}
function canvas2d(c: HTMLCanvasElement, w: number, h: number) {
  const r = Math.min(3, (window.devicePixelRatio || 1) * (window.__scale || 1));
  c.width = w * r; c.height = h * r;
  const x = c.getContext("2d")!; x.scale(r, r);
  return x;
}
/* One emoji on a 140-point square. Some, like the red heart, carry an invisible extra character that throws off
   the browser's own centering, so find the painted pixels first and center those. */
function emojiSprite(k: string, scale: number) {
  const paint = (w: number, h: number, s: number, x: number, y: number) => {
    const c = document.createElement("canvas"); c.width = w * s; c.height = h * s;
    const g = c.getContext("2d", { willReadFrequently: s === 1 })!; g.scale(s, s);
    g.font = "112px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'"; g.fillText(k, x, y);
    return c;
  };
  const px = paint(400, 200, 1, 60, 140).getContext("2d")!.getImageData(0, 0, 400, 200).data;
  let l = 400, r = 0, t = 200, b = 0;
  for (let y = 0, i = 3; y < 200; y++) for (let x = 0; x < 400; x++, i += 4) if (px[i] > 20) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  return paint(140, 140, scale, r ? 60 + 70 - (l + r + 1) / 2 : 14, r ? 140 + 70 - (t + b + 1) / 2 : 110);
}

/* The narrator, and the twelve characters it turns into. */
const LOOKS: Record<Look, { c: string; bg: string; fg: string; name: string }> = {
  hello:      { c: "#0a7cff", bg: "#fff", fg: "#0c0d12", name: "Hello" },
  owl:        { c: "#5140d8", bg: "#120d3d", fg: "#fff", name: "The Night Owl" },
  lark:       { c: "#ffb627", bg: "#ffe9b8", fg: "#0c0d12", name: "The Early Bird" },
  novelist:   { c: "#2b6b4f", bg: "#cdeedd", fg: "#0c0d12", name: "The Novelist" },
  rapid:      { c: "#ff4a32", bg: "#ffd8cf", fg: "#0c0d12", name: "The Rapid Firer" },
  hype:       { c: "#ff4d8d", bg: "#ffe0ec", fg: "#0c0d12", name: "The Hype Friend" },
  ringleader: { c: "#ff8f1f", bg: "#ffe3c4", fg: "#0c0d12", name: "The Ringleader" },
  poet:       { c: "#ffd426", bg: "#0a7cff", fg: "#fff", name: "The Emoji Poet" },
  icebreaker: { c: "#38bdf0", bg: "#d6f3ff", fg: "#0c0d12", name: "The Icebreaker" },
  loyalist:   { c: "#e8325f", bg: "#ffd1db", fg: "#0c0d12", name: "The Loyalist" },
  sprinter:   { c: "#30d15b", bg: "#0c0d12", fg: "#fff", name: "The Sprinter" },
  ghost:      { c: "#ffffff", bg: "#aeb8c9", fg: "#0c0d12", name: "The Ghost" },
};
function mascot(id: Look, w: number, cls = "") {
  const { c } = LOOKS[id], dark = "#0c0d12", W = "#fff";
  const eyes = (l = 74, r = 126, y = 78, s = 15) => [l, r].map(x => `<ellipse cx="${x}" cy="${y}" rx="${s}" ry="${s * 1.18}" fill="${W}"/><circle cx="${x + 3}" cy="${y + 2}" r="${s * .55}" fill="${dark}"/><circle cx="${x + 6}" cy="${y - 3}" r="${s * .2}" fill="${W}"/>`).join("");
  const line = (d: string, k = dark, sw = 7) => `<path d="${d}" fill="none" stroke="${k}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const smile = line("M82 108Q100 126 118 108");
  const heart = (x: number, y: number, s: number, k: string) => `<path transform="translate(${x} ${y}) scale(${s})" fill="${k}" d="M0 7C-3 1-14-1-14-10-14-19-3-19 0-11 3-19 14-19 14-10 14-1 3 1 0 7Z"/>`;
  const star = (x: number, y: number, s: number, k: string) => `<path transform="translate(${x} ${y}) scale(${s})" fill="${k}" d="M0-14Q2-2 14 0 2 2 0 14-2 2-14 0-2-2 0-14Z"/>`;
  let back = "", front = "", look = eyes(), mouth = smile;
  if (id === "owl") {
    back = `<path d="M42 40L34 4 78 26ZM158 40L166 4 122 26Z" fill="${c}"/>`;
    look = `<circle cx="70" cy="76" r="29" fill="#ffd426"/><circle cx="130" cy="76" r="29" fill="#ffd426"/><circle cx="70" cy="76" r="16" fill="${dark}"/><circle cx="130" cy="76" r="16" fill="${dark}"/><circle cx="76" cy="69" r="5" fill="${W}"/><circle cx="136" cy="69" r="5" fill="${W}"/>`;
    mouth = `<path d="M90 98H110L100 116Z" fill="#ff8f1f"/>`;
    front = `<path transform="translate(24 -30)" d="M178 6A20 20 0 1 0 196 34 16 16 0 0 1 178 6Z" fill="#ffe9a3"/>`;
  } else if (id === "lark") {
    back = [...Array(9)].map((_, i) => `<rect x="96" y="-22" width="8" height="24" rx="4" fill="#ff8f1f" transform="rotate(${-80 + i * 20} 100 86)"/>`).join("");
    mouth = `<path d="M82 98H118L100 122Z" fill="#ff4a32"/>`;
    look = line("M58 80Q74 62 90 80") + line("M110 80Q126 62 142 80");
  } else if (id === "novelist") {
    look = eyes(72, 128) + `<circle cx="72" cy="78" r="25" fill="none" stroke="#ffd426" stroke-width="7"/><circle cx="128" cy="78" r="25" fill="none" stroke="#ffd426" stroke-width="7"/>` + line("M97 76Q100 72 103 76", "#ffd426");
    mouth = line("M88 116H112");
    front = `<g transform="translate(168 84) rotate(28)"><rect x="-7" y="-52" width="14" height="74" rx="4" fill="#ffd426"/><path d="M-7 22H7L0 38Z" fill="#fff"/><path d="M-3 31H3L0 38Z" fill="${dark}"/><rect x="-7" y="-60" width="14" height="12" rx="4" fill="#ff4d8d"/></g>`;
  } else if (id === "rapid") {
    look = eyes() + line("M54 56L88 66") + line("M146 56L112 66");
    mouth = `<path d="M78 104H122Q120 130 100 130T78 104Z" fill="${dark}"/>`;
    front = [["-16", 60], ["-27", 84], ["-20", 108]].map(([x, y]) => line(`M${x} ${y}h26`, "#ff4a32", 9)).join("");
  } else if (id === "hype") {
    look = [72, 128].map(x => heart(x, 82, 1.45, W)).join("");
    mouth = `<path d="M74 104H126Q124 136 100 136T74 104Z" fill="${dark}"/><path d="M84 124Q100 114 116 124 112 135 100 135T84 124Z" fill="#ff8fb5"/>`;
    front = heart(176, 26, 1.3, "#ff4a32") + heart(22, 14, .9, "#ffd426");
  } else if (id === "ringleader") {
    back = `<g transform="rotate(-9 100 20)"><rect x="66" y="-34" width="68" height="54" rx="7" fill="${dark}"/><rect x="66" y="2" width="68" height="13" fill="#ff4a32"/><rect x="46" y="13" width="108" height="15" rx="7.5" fill="${dark}"/></g>`;
    mouth = line("M70 106Q85 96 100 106Q115 96 130 106", dark, 9) + line("M90 120Q100 128 110 120");
  } else if (id === "poet") {
    look = star(72, 78, 1.7, dark) + star(128, 78, 1.7, dark);
    mouth = `<path d="M80 104H120Q118 128 100 128T80 104Z" fill="${dark}"/>`;
    front = star(180, 22, 1.2, "#fff") + star(16, 18, .9, "#ff4d8d");
  } else if (id === "icebreaker") {
    look = eyes() + `<circle cx="52" cy="102" r="9" fill="#fff" opacity=".6"/><circle cx="148" cy="102" r="9" fill="#fff" opacity=".6"/>`;
    front = `<path d="M40 36Q52-24 100-24T160 36Z" fill="#ff4a32"/><circle cx="100" cy="-26" r="15" fill="#fff"/><rect x="28" y="24" width="144" height="24" rx="12" fill="#fff"/>`;
  } else if (id === "loyalist") {
    look = [74, 126].map(x => `<circle cx="${x}" cy="80" r="17" fill="${dark}"/><circle cx="${x + 5}" cy="73" r="6" fill="${W}"/><circle cx="${x - 5}" cy="87" r="3.4" fill="${W}"/>`).join("");
    front = heart(100, -8, 1.7, "#ffd426");
  } else if (id === "sprinter") {
    look = eyes(82, 136); mouth = line("M94 108Q112 122 128 106");
    front = `<path d="M41 36Q100 26 159 36L171 52Q100 40 29 52Z" fill="#ff4d8d"/>` + [66, 90, 114].map((y, i) => line(`M${-26 + i * 6} ${y}h${28 - i * 5}`, "#30d15b", 9)).join("");
  } else if (id === "ghost") {
    look = [76, 124].map(x => `<ellipse cx="${x}" cy="78" rx="11" ry="16" fill="${dark}"/>`).join("");
    mouth = `<ellipse cx="100" cy="112" rx="9" ry="12" fill="${dark}"/>`;
  }
  const body = id === "ghost"
    ? `<path d="M20 76C20 38 52 18 100 18S180 38 180 76V146Q170 160 160 146T140 146 120 146 100 146 80 146 60 146 40 146Q30 160 20 146Z" fill="${c}"/>`
    : `<path d="M100 18C52 18 18 42 18 82 18 104 28 120 42 130 42 142 36 152 24 158 42 160 58 154 68 144 78 147 89 148 100 148 148 148 182 122 182 82S148 18 100 18Z" fill="${c}"/>`;
  return `<svg class="${cls}" width="${w}" viewBox="-44 -44 288 212" style="overflow:visible;display:block" aria-hidden="true">${back}${body}<g class="blink">${look}</g>${mouth}${front}</svg>`;
}
