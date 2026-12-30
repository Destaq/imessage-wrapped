"use strict";
/* Moves between slides, talks to the Mac app, and handles sharing. */
const tell = (cmd: string, more: object = {}) => window.tellApp?.(JSON.stringify({ cmd, ...more }));
const layers = $("#layers"), typing = $("#typing"), wait = (ms: number) => new Promise(r => setTimeout(r, still ? 0 : ms));
interface Run { over: boolean; anims: Animation[]; skip(): void }
let deck: Slide[] = [], at = -1, busy: Run | null = null, current: HTMLElement | null = null;

const val = (v: Color, d: Year) => typeof v === "function" ? v(d) : v;

function scale() { window.__scale = Math.min(innerWidth / 1280, innerHeight / 800); document.documentElement.style.setProperty("--s", String(window.__scale)); }
scale();
let resizing: ReturnType<typeof setTimeout>;
addEventListener("resize", () => { scale(); clearTimeout(resizing); resizing = setTimeout(() => { if (at >= 0) redraw(); }, 220); });

function build(s: Slide) {
  const d = state.data, el = document.createElement("section");
  el.className = "layer"; el.dataset.id = s.id;
  el.style.setProperty("--bg", val(s.bg, d)); el.style.setProperty("--fg", val(s.fg, d));
  el.innerHTML = `${s.under || ""}<div class="stage">${s.html(d)}</div>`;
  return el;
}
/* A title gets smaller rather than wrap onto the text below it. "September 30" is a lot longer than "May 1". */
function fitTitles(el: HTMLElement) {
  for (const t of $$(".fit", el)) {
    const lines = $$("br", t).length + 1;
    t.style.transition = "none";     // otherwise "Reduce motion" measures the old size
    for (let size = parseFloat(getComputedStyle(t).fontSize); size > 30 && t.offsetHeight > size * .96 * (lines + .5); ) t.style.fontSize = `${size -= 2}px`;
    t.style.transition = "";
  }
}
document.fonts.ready.then(() => { if (current) fitTitles(current); });
function begin(el: HTMLElement, s: Slide) { fitTitles(el); el.classList.add("in"); s.start?.(el, state.data); }

function furniture(s: Slide) {
  const root = document.documentElement.style, bg = val(s.bg, state.data);
  root.setProperty("--chrome", val(s.fg, state.data)); root.setProperty("--chromebg", bg);
  $("#chrome").hidden = false; $("#prev").hidden = at <= 0; $("#next").hidden = at >= deck.length - 1;
  for (const x of [$("#next"), $("#tools")]) for (const [k, v] of [["--chrome", "#0c0d12"], ["--chromebg", "#e9e9eb"]]) s.id === "first" ? x.style.setProperty(k, v) : x.style.removeProperty(k);
  $("#tools").style.color = "var(--chrome)";
  if ($("#share")) $("#share").hidden = !!state.demo;
  $("#tools").style.visibility = s.id === "hello" || (state.shared && at === deck.length - 1) ? "hidden" : "";
  $("#progress").innerHTML = deck.map((x, i) => `<button type="button" aria-label="Slide ${i + 1}" ${i === at ? 'aria-current="true"' : ""} class="${i === at ? "now" : i < at ? "done" : ""}" data-i="${i}"></button>`).join("");
}

/* The next slide arrives as a typing bubble, then swells to fill the window. */
const box = (side: boolean) => { const w = 124, h = 74, m = 88; return { left: side ? innerWidth - w - m : m, top: innerHeight - h - 60, w, h }; };
const inset = (b: { left: number; top: number; w: number; h: number }) => `inset(${b.top}px ${innerWidth - b.left - b.w}px ${innerHeight - b.top - b.h}px ${b.left}px round 37px)`;
const FULL = "inset(0px 0px 0px 0px round 0px)";

async function go(i: number, quick = false) {
  if (i < 0 || i >= deck.length || i === at) return;
  if (busy) { busy.skip(); }
  const back = i < at, s = deck[i], old = current, el = build(s), run: Run = busy = { over: false, anims: [], skip() { this.over = true; this.anims.forEach(a => a.finish()); } };
  at = i; current = el; tip.classList.remove("on");
  if (!old?.isConnected || quick || still) {
    layers.append(el); only(el); closeShare(); furniture(s); begin(el, s); busy = null; return;
  }
  const reply = back ? null : old.querySelector("[data-go]"), rect = reply?.getBoundingClientRect();
  const b = rect ? { left: rect.left, top: rect.top, w: rect.width, h: rect.height } : box(!back && i % 2 === 1);
  if (back) {
    layers.prepend(el); furniture(s); begin(el, s);
    const a = old.animate([{ clipPath: FULL }, { clipPath: inset(b), opacity: 1, offset: .92 }, { clipPath: inset(b), opacity: 0 }], { duration: 520, easing: "cubic-bezier(.6,0,.2,1)", fill: "forwards" });
    run.anims.push(a); await a.finished.catch(() => {});
    old.remove(); if (current === el) only(el); if (busy === run) busy = null; return;
  }
  /* "show me" is already a bubble, so it swells by itself. Every other slide types first. */
  if (!rect) {
  Object.assign(typing.style, { left: b.left + "px", top: b.top + "px" });
  typing.style.setProperty("--c", val(s.bg, state.data)); typing.style.setProperty("--t", val(s.fg, state.data)); typing.classList.add("on");
  const pop = typing.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], { duration: 300, easing: "cubic-bezier(.3,1.55,.5,1)", fill: "forwards" });
  run.anims.push(pop);
  if (!run.over) await wait(560);
  if (current !== el) { if (!busy || busy === run) { busy = null; typing.classList.remove("on"); } return; }     // something else came up meanwhile
  }
  el.style.clipPath = inset(b); layers.append(el);
  const open = el.animate([{ clipPath: inset(b), easing: "cubic-bezier(.65,0,.3,1)" }, { clipPath: FULL.replace("round 0px", "round 190px"), offset: .78, easing: "ease-out" }, { clipPath: FULL }], { duration: 700, fill: "forwards" });
  run.anims.push(open);
  if (run.over) open.finish();
  if (!rect) typing.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }).finished.then(() => { if (busy && busy !== run) return; typing.getAnimations().forEach(a => a.cancel()); typing.classList.remove("on"); }).catch(() => {});
  if (!run.over) await wait(330);
  if (current === el) furniture(s);
  begin(el, s);
  await open.finished.catch(() => {});
  open.cancel(); el.style.clipPath = "";
  old.remove(); if (current === el) only(el); if (busy === run) busy = null;
}

const only = (el: HTMLElement) => $$(".layer", layers).forEach(x => x !== el && x.remove());

/* Same slide again, already settled: used after a resize or when names are hidden. */
function redraw() {
  const s = deck[at], el = build(s);
  if (busy) { busy.skip(); busy = null; } typing.classList.remove("on");
  layers.append(el); only(el); current = el; furniture(s); begin(el, s);
}

document.fonts.load("20px Bagel", "aš");
function play(data: Year, years?: number[], city?: string, demo = false) {
  if (at > 0 && !state.demo && !demo) left = deck[at].id;     // the same story in a new time zone
  state.data = data; state.demo = demo; state.city = city; if (years) state.years = years;
  state.order = new Map();
  const seen = (id: Id | string) => { const k = String(id); if (!state.order.has(k)) state.order.set(k, state.order.size); };
  data.top.forEach(t => seen(t.id)); data.groups.forEach(g => g.members.forEach(m => seen(m.id))); Object.keys(data.people).forEach(seen);
  deck = SLIDES.filter(s => !s.when || s.when(data));
  layers.innerHTML = ""; current = null; at = -1;
  const back = deck.findIndex(s => s.id === left); left = "";
  go(back > 0 ? back : clamp(+(new URLSearchParams(location.search).get("slide") || 0), 0, deck.length - 1), true);
}

/* ---------- Screens before the story ---------- */
let left = "";     // the slide on screen when the app went back to reading, after a new time zone
function say(html: string) {
  if (at > 0) left = deck[at].id;
  at = -1; current = null; $("#chrome").hidden = $("#prev").hidden = $("#next").hidden = true;
  layers.innerHTML = `<section class="layer" style="--bg:#fff;--fg:#0c0d12"><div class="stage">${html}</div></section>`;
  const el = layers.firstElementChild as HTMLElement; el.offsetWidth; el.classList.add("in");
}
const thread = (rows: string[], who: Look = "hello") => `<div class="abs b" style="left:92px;bottom:92px;transform-origin:50% 100%"><div class="bob">${mascot(who, 250)}</div></div>
  <div class="abs thread talk" style="left:330px;right:92px;bottom:104px;font-size:44px">${rows.join("")}</div>`;
const SCREENS: Record<string, (more?: string) => void> = {
  loading: () => say(thread([bubble("them", "reading your texts", "b", "--i:1"), bubble("them", `<span class="dots"><i></i><i></i><i></i></span>`, "b", "--i:5")])),
  locked: () => say(thread([
    bubble("them", "i can't read your texts yet", "b", "--i:1"),
    bubble("them", "your Mac wants you to say it's OK", "b", "--i:4"),
    `<div class="b" style="--i:7;transform-origin:0 100%;font:600 23px/1.5 var(--round);background:var(--grey);border-radius:36px;padding:24px 34px;max-width:820px">
      1. Click <b>Open the list</b>.<br>2. Drag the icon that pops up onto that list.<br>3. Make sure its switch is on. If your Mac asks, choose Quit &amp; Reopen.
      <div style="margin-top:8px;font-size:19px;opacity:.7">macOS blocks this app from the internet, and it can only read, never change anything.</div></div>`,
    `<div class="b" style="--i:10;align-self:flex-end;display:flex;gap:12px;transform-origin:100% 100%"><button type="button" class="choice" data-cmd="demo">Try it with made-up texts</button><button type="button" class="choice dark" data-cmd="settings">Open the list</button></div>`])),
  empty: () => say(thread([bubble("them", "there aren't enough texts on this Mac", "b", "--i:1"), bubble("them", "turn on Messages in iCloud, let it sync, then come back", "b", "--i:4"),
    `<button type="button" class="choice b" style="--i:7;align-self:flex-end" data-cmd="demo">Try it with made-up texts</button>`])),
  error: m => say(thread([bubble("them", "something went wrong", "b", "--i:1"), m ? `<div class="b" style="--i:4;font:600 21px/1.5 var(--round);background:var(--grey);border-radius:30px;padding:18px 28px;max-width:820px">${esc(m)}</div>` : "",
    `<button type="button" class="choice b dark" style="--i:7;align-self:flex-end" data-cmd="retry">Try again</button>`])),
};

/* ---------- Input ---------- */
const tip = $("#tip");
const under = (e: Event) => e.target instanceof Element ? e.target : document.documentElement;
addEventListener("pointermove", e => {
  const t = under(e).closest<HTMLElement>("[data-tip]");
  tip.classList.toggle("on", !!t); if (!t) return;
  tip.textContent = t.dataset.tip!;
  tip.style.transform = `translate(${clamp(e.clientX - tip.offsetWidth / 2, 8, innerWidth - tip.offsetWidth - 8)}px, ${e.clientY > 70 ? e.clientY - 48 : e.clientY + 26}px)`;
});
document.addEventListener("click", e => {
  const hit = under(e);
  if (hit.closest("a")) return;
  if (hit.id === "sheet") return closeShare();
  const b = hit.closest("button");
  if (!b && hit.closest("#sheet")) return;
  if (!b) { if (at > 0 && !hit.closest("[data-tip]")) go(at + (e.clientX < innerWidth * .3 ? -1 : 1)); return; }
  b.blur();
  if (b.dataset.i !== undefined) go(+b.dataset.i);
  else if (b.dataset.year) { if (+b.dataset.year !== state.data.year) { if (native) { SCREENS.loading(); tell("year", { year: +b.dataset.year }); } } else go(1); }
  else if (b.dataset.cmd) { if (b.dataset.cmd === "retry" || b.dataset.cmd === "demo") SCREENS.loading(); tell(b.dataset.cmd); }
  else if ("go" in b.dataset || b.id === "next") go(at + 1);
  else if (b.id === "prev") go(at - 1);
  else if ("again" in b.dataset) go(0, true);
  else if (b.id === "hide" || "hide" in b.dataset) hideNames();
  else if (b.id === "save" || "save" in b.dataset) shoot("save");
  else if (b.id === "share" || "share" in b.dataset) openShare();
  else if (b.dataset.pic) { closeShare(); shoot(b.dataset.pic); }
  else if (b.dataset.link) sendLink(b, b.dataset.link);
  else if ("close" in b.dataset) closeShare();
});
addEventListener("keydown", e => {
  if (at < 0 || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (!$("#sheet").hidden) { if (k === "Escape") closeShare(); return; }
  if ((k === " " || k === "Enter") && under(e).closest("button")) return;
  if (["ArrowRight", "ArrowDown", " ", "Enter"].includes(k)) go(at + 1);
  else if (["ArrowLeft", "ArrowUp", "Backspace"].includes(k)) go(at - 1);
  else if (k === "Home") go(0, true); else if (k === "End") go(deck.length - 1, true);
  else if (k === "h") hideNames(); else if (k === "s") shoot("save");
  else return;
  e.preventDefault();
});
const hideLabel = () => state.hide ? "Show names and photos" : "Hide names and photos";
function hideNames() {
  state.hide = !state.hide;
  const h = $("#hide"); if (h) { h.setAttribute("aria-pressed", String(state.hide)); h.textContent = hideLabel(); }
  redraw(); whatTheySee();
}
/* ---------- Sharing ---------- */
function whatTheySee() {
  if (!$("#seen")) return;     // a shared story has no share box
  $("#seen span").textContent = state.hide ? "Anyone with the link can watch it. Names are hidden, and your messages aren't in it."
    : `Anyone with the link can watch it. Your friends' first names are in it, your messages and photos aren't.`;
  $("#seen button").textContent = hideLabel();
}
function openShare() {
  if (state.demo) return;
  if (at < 0) return;
  whatTheySee(); $("#sheet").hidden = false;
}
function closeShare() { $("#sheet").hidden = true; }
async function sendLink(b: HTMLElement, how: string) {
  const url = await storyLink();
  if (native) tell("link", { how, url }); else navigator.clipboard?.writeText(url).catch(() => {});
  if (how === "copy") { b.textContent = "Copied"; setTimeout(() => b.textContent = "Copy link", 1600); }
}
async function shoot(how: string) {
  if (at < 0) return;
  document.body.classList.add("shooting");
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const s = deck[at], el = s.shot ? $(s.shot, current!) : null, r = el ? el.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
  if (native) tell("shoot", { how, x: r.left, y: r.top, w: r.width, h: r.height, name: `iMessage Wrapped ${state.data.year} ${s.id}` });
  else setTimeout(() => app.shot(), 50);
}
/* A photo the page cannot decode falls back to the initial underneath it. */
addEventListener("error", e => { if (e.target instanceof HTMLImageElement) e.target.remove(); else if (e.message) tell("oops", { where: deck[at]?.id || "start", what: `${e.message} (${(e.filename || "").split("/").pop()}:${e.lineno})` }); }, true);
addEventListener("unhandledrejection", e => { const r = e.reason; tell("oops", { where: deck[at]?.id || "start", what: `${r?.message || r}` }); setTimeout(() => { throw r; }); });
window.app = {
  play: (json, years, city, demo) => play(typeof json === "string" ? JSON.parse(json) : json, years, city, demo),
  show: (name, more) => SCREENS[name](more),
  shot: () => document.body.classList.remove("shooting"),
};
if (!native) $("#tools").innerHTML = document.documentElement.dataset.mode === "shared" ? `<a class="own" href="/?utm_source=story">Make your own</a>` : `<a href="/" target="_top">Make yours</a>`;
if (native) { SCREENS.loading(); tell("ready"); }
else if (document.documentElement.dataset.mode !== "shared") {
  const s = document.createElement("script"), q = new URLSearchParams(location.search);
  s.src = "demo.js";
  s.onload = () => {
    if (q.has("screen")) return SCREENS[q.get("screen")!]();
    app.play(window.DEMO, [2026, 2025]);
    if (q.has("auto") && !still) autoplay();
  };
  document.body.append(s);
}
/* On the website the demo plays by itself until somebody touches it. */
function autoplay() {
  $("#tools").innerHTML = "";
  const id = setInterval(() => { if (!document.hidden) at >= deck.length - 1 ? go(0, true) : go(at + 1); }, 4300);
  for (const e of ["pointerdown", "keydown"]) addEventListener(e, () => clearInterval(id), { once: true, capture: true });
}
