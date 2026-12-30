"use strict";
/* A shared story. Everything shown here is read from the part of the link after the "#", which browsers keep to themselves.
   Wide screens play the same slides as the app. Tall ones get a column of cards to scroll through. */
const tall = () => innerWidth < 760 && innerHeight > innerWidth;
let story: Year | null = null, showing = "";

const dots = (d: Year) => {   // one row per month
  const max = [...d.days].sort((a, b) => a - b)[Math.floor(d.days.length * .97)] || 1, out = [];
  for (let i = 0; i < d.days.length; i++) {
    const t = new Date(Date.UTC(d.year, 0, 1 + i)), v = d.days[i], k = Math.sqrt(Math.min(1, v / max));
    out.push(`<circle cx="${34 + t.getUTCDate() * 10}" cy="${8 + t.getUTCMonth() * 13}" r="${v ? 1.6 + 3 * k : 1}" fill="${i === d.busiest.index ? "#ff4d8d" : v ? ramp(["#a9d2ff", "#0a7cff", "#0036a8"], k) : "#d5d8de"}"/>`);
  }
  return `<svg viewBox="0 0 350 156" role="img" aria-label="Every day of the year">${MONTHS.map((m, i) => `<text x="0" y="${11.5 + i * 13}">${m}</text>`).join("")}${out.join("")}</svg>`;
};
const dial = (d: Year) => {
  const max = Math.max(1, ...d.hours), pt = (h: number, r: number) => { const a = (h / 24 - .25) * 2 * Math.PI; return `${(160 + Math.cos(a) * r).toFixed(1)} ${(160 + Math.sin(a) * r).toFixed(1)}`; };
  return `<svg viewBox="0 0 320 320" role="img" aria-label="Hours of the day">${d.hours.map((v, h) => `<path d="M${pt(h, 66)}L${pt(h, 70 + 82 * v / max)}" stroke="${ramp(["#8f5bff", "#ffd426", "#ff8f1f", "#ff4d8d", "#8f5bff"], h / 23)}" stroke-width="13" stroke-linecap="round"/>`).join("")}
    ${([["midnight", 0], ["6 AM", 6], ["noon", 12], ["6 PM", 18]] as const).map(([t, h]) => { const [x, y] = pt(h, h % 12 ? 32 : 44).split(" "); return `<text x="${x}" y="${+y + 4}" text-anchor="middle">${t}</text>`; }).join("")}</svg>`;
};
const heat = (d: Year) => {
  const max = Math.max(1, ...d.week.flat());
  return `<svg viewBox="0 0 330 520" role="img" aria-label="Every hour of the week">${DAYS.map((x, i) => `<text x="${68 + i * 40}" y="12" text-anchor="middle">${x.slice(0, 3)}</text>`).join("")}
    ${[...Array(24)].map((_, h) => `${h % 6 ? "" : `<text x="0" y="${36 + h * 20.4}">${h === 0 ? "midnight" : h === 12 ? "noon" : hourName(h)}</text>`}${d.week.map((r, i) => `<rect x="${50 + i * 40}" y="${22 + h * 20.4}" width="36" height="17.4" rx="6" fill="${ramp(["#e8f4ff", "#8cc5ff", "#0a7cff", "#0036a8"], Math.sqrt(r[h] / max))}"/>`).join("")}`).join("")}</svg>`;
};

function cards(d: Year) {
  const all = d.sent + d.received, me = d.me ? esc(d.me) : "me", list: string[] = [];
  const card = (side: string, bg: string, fg: string, html: string) => list.push(`<section class="card ${side}" style="--c:${bg};--t:${fg}">${html}${TAIL}</section>`);
  const h = (t: string) => `<h2>${t}</h2>`, p = (t: string) => `<p>${t}</p>`, peak = d.hours.indexOf(Math.max(...d.hours));
  let bd = 0, bh = 0; d.week.forEach((r, i) => r.forEach((v, k) => { if (v > d.week[bd][bh]) { bd = i; bh = k; } }));
  card("me", "#0a7cff", "#fff", `${p(`My ${d.year} in texts`)}<b class="huge" data-fit>${n0(all)}</b><div class="split"><i style="flex:${d.sent || 1}">${n0(d.sent)}<small>from me</small></i><i style="flex:${d.received || 1}">${n0(d.received)}<small>to me</small></i></div>${all / d.elapsed >= .5 ? p(`That's ${n0(all / d.elapsed)} a day.`) : ""}`);
  card("them", "#fff", "#0c0d12", `${h(`${d.busiest.date} was my loudest day.`)}${dots(d)}${p(`${plural(d.busiest.n, "text")} in one day${d.busiest.with && d.named && d.busiest.with.n * 2 > d.busiest.n ? `, mostly ${nm(d.busiest.with.id)}` : ""}.`)}`);
  card("me", "#0b1130", "#fff", `${h(`I peak at ${hourName(peak)}.`)}${dial(d)}${p(`${plural(d.night, "text")} between midnight and 5 AM.`)}`);
  if (d.top.length > 1) card("them", "#ffd426", "#0c0d12", `${h("My people.")}<ol>${d.top.map(t => `<li>${face(t.id, 54, "ring")}<span><b>${nm(t.id)}</b><i style="width:${Math.max(4, 100 * t.total / d.top[0].total)}%"></i></span><em>${n0(t.total)}</em></li>`).join("")}</ol>`);
  card("me", "#d3ebff", "#0c0d12", `${h(`${DAYS[bd]}, ${hourName(bh)}.`)}${p("The hour my phone buzzes most.")}${heat(d)}`);
  if (d.replyMine && d.replyTheirs) card("them", "#30d15b", "#0c0d12", `${h(`I reply in ${dur(d.replyMine)}.`)}${p(`They take ${dur(d.replyTheirs)}.${d.iStart + d.theyStart > 9 ? ` I text first ${pct(d.iStart / (d.iStart + d.theyStart))} of the time.` : ""}`)}`);
  if (d.emoji.length) card("me", "#ffc4da", "#0c0d12", `${h(`${n0(d.emojiTotal)} emoji.`)}<div class="emoji">${d.emoji.slice(0, 12).map(e => `<span style="font-size:${22 + 62 * Math.sqrt(e.n / d.emoji[0].n)}px">${esc(e.k)}</span>`).join("")}</div>`);
  if (d.laughMine.length) card("them", "#ff4a32", "#fff", `${h(`I laughed ${plural(sum(d.laughMine.map(l => l.n)), "time")}.`)}${p(`Mostly ${esc(d.laughMine[0].k)}.`)}`);
  if (d.signature.length > 2) card("me", "#ff8f1f", "#0c0d12", `${p("Words that give me away.")}<div class="words">${d.signature.slice(0, 5).map((w, i) => `<b style="font-size:${[64, 50, 40, 34, 30][i]}px">${esc(w.w)}</b>`).join("")}</div>`);
  const L = LOOKS[d.traits[0].id]; card("them", L.bg, L.fg, `${p("My texting type")}${h(L.name)}${mascot(d.traits[0].id, 300)}`);
  $("#cards").innerHTML = `<div class="open">${mascot("hello", 120)}<div><span class="bubble them">it's ${me}${TAIL}</span><br><span class="bubble them">this was my ${d.year}${TAIL}</span></div></div>${list.join("")}
    <div class="end"><h2>What did yours look like?</h2><a class="make" href="/?utm_source=story">Make your own</a></div>
    <a class="own" href="/?utm_source=story">Make your own</a>`;
  const b = $("[data-fit]"), size = () => fit(b, b.parentElement!.clientWidth - 54, 130);
  size(); document.fonts.load("20px Bagel").then(size);
  const see = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); see.unobserve(e.target); } }), { rootMargin: "0px 0px -12% 0px" });
  $$(".card").forEach(c => see.observe(c));
  // The button at the bottom steps aside for the one that ends the page.
  new IntersectionObserver(([e]) => $("#cards .own").classList.toggle("away", e.isIntersecting)).observe($(".end"));
}

function show(fresh: boolean) {
  const want = tall() ? "cards" : "deck";
  if (!story || (want === showing && !fresh)) return;
  showing = want; document.documentElement.classList.toggle("tall", want === "cards");
  $("#cards").hidden = want !== "cards"; $("#layers").hidden = want === "cards";
  if (want === "cards") { deck = []; at = -1; $("#layers").innerHTML = ""; $("#chrome").hidden = $("#prev").hidden = $("#next").hidden = true; $("#typing").hidden = true; cards(story); scrollTo(0, 0); }
  else { $("#typing").hidden = false; app.play(story, [story.year]); }
}
function read() {
  try { story = unpackStory(location.hash.slice(1)); } catch { story = null; }
  if (!story) {
    showing = "";
    const said = location.hash.length > 1 ? ["this link got cut off", "ask for it again?"] : ["there's no story in this link", "want to make one?"], small = tall();
    document.documentElement.classList.toggle("tall", small); $("#cards").hidden = !small; $("#layers").hidden = small;
    if (small) $("#cards").innerHTML = `<div class="open">${mascot("hello", 110)}<div>${said.map(t => `<span class="bubble them">${t}${TAIL}</span>`).join("<br>")}</div></div><div class="end"><a class="make" href="/?utm_source=story">Make yours</a></div>`;
    else say(thread([bubble("them", said[0], "b", "--i:1"), bubble("them", said[1], "b", "--i:4"), `<a class="choice b dark" style="--i:8;align-self:flex-end" href="/?utm_source=story">Make yours</a>`]));
    return;
  }
  state.shared = true; state.hide = !story.named; state.data = story;
  state.order = new Map(story.top.map((t, i) => [String(t.id), i]));
  if (story.me) document.title = `${story.me}'s ${story.year} in texts`;
  show(true);
}
addEventListener("hashchange", read);
addEventListener("resize", () => show(false));
read();
