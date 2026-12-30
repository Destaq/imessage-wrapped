// Clicks and types through the story like a person would. Usage: PLAYWRIGHT=... WEBKIT=... node flow.cjs [screenshot folder]
const { webkit } = require(process.env.PLAYWRIGHT || "playwright-core"), out = process.argv[2] || ".", assert = require("assert");
const url = "file://" + require("path").resolve(__dirname, "../web/index.html");
// The page forbids eval, which waitForFunction needs, so poll from out here.
const until = async (p, what) => { for (let i = 0; i < 200; i++) { if (await p.evaluate(what)) return; await p.waitForTimeout(25); } throw new Error(`timed out: ${what} at ${await p.evaluate("JSON.stringify([at, !!busy, busy && busy.over, busy && busy.anims.map(a => a.playState + a.pending), document.querySelectorAll('.layer').length])")}`); };
(async () => {
  const b = await webkit.launch({ headless: true, executablePath: process.env.WEBKIT || undefined }), errors = [];
  const open = async (q, app) => { const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); if (app) await p.addInitScript(() => { window.sent = []; window.tellApp = m => sent.push(JSON.parse(m)); }); p.on("pageerror", e => { errors.push(e.message); console.log("page error:", e.message); }); await p.goto(url + (q || "")); if (!q && !app) await until(p, "deck.length"); return p; };
  const story = async () => {
    const p = await open(), at = () => p.evaluate("at"), settle = () => until(p, "!busy");
    await p.waitForTimeout(2600); await p.click("[data-go]"); await settle(); assert.equal(await at(), 1, "show me opens the first slide");
    await p.mouse.click(900, 700); await p.waitForTimeout(420); await p.screenshot({ path: out + "/typing.png" }); await p.waitForTimeout(400); await p.screenshot({ path: out + "/swell.png" }); await settle(); assert.equal(await at(), 2, "click goes forward");
    await p.mouse.click(60, 400); await settle(); assert.equal(await at(), 1, "click on the left goes back");
    for (let i = 0; i < 6; i++) await p.keyboard.press("ArrowRight"); await settle(); assert.equal(await at(), 7, "fast key presses are all honoured");
    assert.equal(await p.evaluate("document.querySelectorAll('.layer').length"), 1, "old slides are cleaned up");
    await p.keyboard.press("h"); assert.ok(await p.evaluate("current.innerText.includes('Friend 1') && !current.innerText.includes('Maya')"), "h hides names");
    await p.keyboard.press("h"); assert.ok(await p.evaluate("current.innerText.includes('Maya')"), "h shows them again");
    // Hiding names, jumping or going back while the next slide is still "typing" must not bring the old slide back.
    for (const key of ["h", "End", "ArrowLeft"]) {
      await p.evaluate("state.hide = false; go(6, true)"); await p.keyboard.press("ArrowRight"); await p.waitForTimeout(200); await p.keyboard.press(key); await p.waitForTimeout(1900);
      assert.deepEqual(await p.evaluate("[document.querySelectorAll('.layer').length, document.querySelector('.layer') === current, !!busy, typing.classList.contains('on')]"), [1, true, false, false], key + " while a slide is coming");
      if (key === "h") assert.ok(await p.evaluate("!layers.innerText.includes('Maya')"), "names stay hidden");
    }
    await p.evaluate("state.hide = false"); await p.keyboard.press("End"); assert.equal(await p.evaluate("current.dataset.id"), "poster"); assert.ok(await p.evaluate("document.querySelector('#next').hidden"), "no next on the last slide");
    await p.click("[data-again]"); assert.equal(await at(), 0, "watch again");
    await p.setViewportSize({ width: 1000, height: 620 }); await p.waitForTimeout(400); assert.equal(await at(), 0, "resizing keeps the place");
    await p.goto(url + "?slide=6"); await p.waitForTimeout(2500); await p.hover("[data-tip^='Saturday, 10 PM']"); await p.waitForTimeout(200); await p.screenshot({ path: out + "/tip.png" });
    assert.ok(await p.evaluate("tip.classList.contains('on')"), "hover shows a number");
  };
  // The same page as the app sees it, with a stand-in for the app's side of the conversation.
  const inApp = async () => {
    const p = await open("", true), sent = () => p.evaluate("sent.map(m => m.cmd).join()"), settle = () => until(p, "!busy");
    assert.equal(await sent(), "ready"); await p.addScriptTag({ url: "demo.js" }); await p.evaluate("app.play(JSON.stringify(DEMO), [2026, 2025], 'New York')"); await p.evaluate("go(deck.findIndex(s => s.id === 'dial'), true)"); await p.waitForTimeout(1900); await p.screenshot({ path: out + "/zone.png" });
    assert.ok(await p.evaluate("current.innerText.includes('New York time')")); await p.click(".zone button"); assert.equal(await p.evaluate("sent.at(-1).cmd"), "clock"); await p.evaluate("go(2, true)");
    await p.click("#hide"); assert.ok(await p.evaluate("state.hide")); await p.click("#hide");
    await p.click("#share"); await p.waitForTimeout(500); await p.screenshot({ path: out + "/share.png" });
    await p.keyboard.press("ArrowRight"); assert.equal(await p.evaluate("at"), 2, "keys leave the story alone while sharing");
    await p.click("[data-link=copy]"); await until(p, "sent.at(-1).cmd === 'link'"); const m = await p.evaluate("sent.at(-1)"); assert.equal(m.cmd, "link"); assert.ok(m.url.startsWith("https://messages.simonilincev.com/s#"));
    assert.ok(await p.evaluate(u => { const d = unpackStory(u.split("#")[1]); return d.named && d.sent === DEMO.sent; }, m.url), "the link opens again");
    await p.keyboard.press("Escape"); assert.ok(await p.evaluate("document.querySelector('#sheet').hidden"));
    await p.click("#share"); await p.click("[data-hide]"); assert.ok(await p.evaluate("state.hide && document.querySelector('#seen').innerText.includes('are hidden')"), "the share box can hide names"); await p.click("[data-link=copy]"); await until(p, `sent.at(-1).url !== ${JSON.stringify(m.url)}`); assert.ok(await p.evaluate("!unpackStory(sent.at(-1).url.split('#')[1]).named"), "hidden friends stay out of the link"); await p.click("[data-pic=share]"); await until(p, "sent.at(-1).cmd === 'shoot'"); await p.evaluate("app.shot()");
    // The made-up story cannot be shared as your own, and leads back to the real one.
    await p.evaluate("state.hide = false; app.play(JSON.stringify(DEMO), [2026], '', true)"); await p.evaluate("go(deck.length - 1, true)"); assert.ok(await p.evaluate("document.querySelector('#share').hidden && !current.querySelector('[data-share]')"), "the demo has no share button");
    await p.waitForTimeout(1800); await p.click("[data-cmd=retry]"); assert.equal(await p.evaluate("sent.at(-1).cmd"), "retry");
  };
  const screens = ["locked", "loading", "empty", "error"].map(async s => { const p = await open("?screen=" + s); await p.waitForTimeout(2600); await p.screenshot({ path: `${out}/screen-${s}.png` }); });
  await Promise.all([story(), inApp(), ...screens]);
  await b.close(); assert.deepEqual(errors, []); console.log("story flow ok");
})().catch(e => { console.log("FAIL", e.message); process.exit(1); });
