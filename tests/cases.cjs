// Stories with awkward data, for every test that looks at slides.
const CASES = {
  full: d => { d.elapsed = d.length; d.partial = false; },
  longnames: d => { const n = ["Maximiliana-Alexandrina von Hohenzollern", "Bartholomew Featherstonehaugh", "+44 7700 900123", "someone.with.a.long.address@example-company.com", "王小明", "Владимир", "محمد", "🌵 Plant Guy"]; Object.values(d.people).forEach((p, i) => { p.first = n[i % n.length]; p.name = p.first; }); d.groups[0].name = "The Extremely Long Group Chat Name That Never Ends 2026 🎉🎉🎉"; d.me = "Maximiliana"; d.tap.hit.text = "x".repeat(20) + " " + "word ".repeat(23); d.signature[1].w = "antidisestablishm"; },
  tiny: d => { d.sent = 12; d.received = 9; d.top = d.top.slice(0, 1); Object.assign(d.top[0], { total: 21, streak: 0, days: 2 }); delete d.top[0].mine; delete d.top[0].emoji; d.groups = []; d.groupCount = 0; d.signature = []; d.laughMine = []; d.emoji = []; d.emojiTotal = 0; d.tap = { given: [0,0,0,0,0,0], got: [0,0,0,0,0,0], givenTotal: 0, gotTotal: 0, custom: [] }; d.sentWords = 30; d.traits = [{ id: "ghost", score: 1 }]; delete d.replyMine; delete d.replyTheirs; delete d.busiest.with; delete d.nightPerson; },
  huge: d => { d.sent = 912345; d.received = 1204567; d.previous = 900000; d.sentWords = 7234567; d.busiest.index = 3; d.busiest.n = 20412; d.iStart = 9; d.theyStart = 91; d.quiet = { days: 9, from: "January 9", to: "January 17" }; d.hours = d.hours.map((_, i) => i === 4 ? 9000 : i); },
  lopsided: d => { d.top = d.top.slice(0, 3); d.top[1].total = 40; d.top[2].total = 9; d.sent = 400; d.received = 90000; delete d.tap.hit; delete d.tap.fan; d.busiest.index = 363 - 1; d.groups = d.groups.slice(0, 1); d.groups[0].members = d.groups[0].members.slice(0, 1); },
  // Only group chats, few of them; and a year typed in another alphabet.
  groupsonly: d => { d.sent = 12; d.received = 9; d.groups = []; d.groupCount = 0; d.signature = []; d.laughMine = []; d.emoji = []; d.emojiTotal = 0; d.tap = { given: [0,0,0,0,0,0], got: [0,0,0,0,0,0], givenTotal: 0, gotTotal: 0, custom: [] }; d.sentWords = 30; d.traits = [{ id: "ghost", score: 1 }]; delete d.replyMine; delete d.replyTheirs; delete d.busiest.with; delete d.nightPerson; d.top = []; d.peopleCount = 0; d.groupCount = 1; d.sent = 40; d.received = 60; d.hours = d.hours.map(() => 1); },
  cyrillic: d => { d.letters = { o: 3 }; d.replyMine = 60; d.top.forEach(t => { delete t.mine; }); d.signature.forEach((w, i) => { w.w = ["привет", "короче", "ладно", "ага", "кстати", "спасибо", "блин", "давай"][i]; }); },
  // The longest dates and numbers a title can get.
  longwords: d => { d.busiest.date = "September 30"; d.busiest.index = 272; d.top.forEach(t => { t.streak = 365; }); d.hours = d.hours.map((_, i) => i === 22 ? 9999 : 5); d.busiest.n = 11888; d.busiest.with && (d.busiest.with.n = 10999); d.sentWords = 8888888; d.laughMine.forEach(l => l.n *= 300); d.emojiTotal = 288888; d.replyMine = 58 * 60; d.replyTheirs = 11.6 * 3600; d.week = d.week.map((r, y) => r.map((v, x) => y === 2 && x === 22 ? 99999 : v)); d.tap.givenTotal = 188888; d.tap.gotTotal = 188888; },
  longwordsnohit: d => { d.tap.givenTotal = 188888; d.tap.gotTotal = 188888; delete d.tap.hit; d.busiest.date = "September 28"; d.top.forEach(t => { t.streak = 1; }); d.emoji = d.emoji.slice(0, 2); d.sentWords = 1888888; },
  streak: d => { d.top.forEach(t => { t.streak = 104; }); },
  hidden: () => 0,
  shared: () => 0, "shared-named": () => 0,
};
for (const t of ["owl", "lark", "novelist", "rapid", "hype", "ringleader", "poet", "icebreaker", "loyalist", "sprinter", "ghost"]) CASES["type-" + t] = (d, name) => { d.traits = [{ id: name.slice(5), score: 2 }, { id: "poet", score: 1 }, { id: "ghost", score: 1 }]; };
module.exports = CASES;
