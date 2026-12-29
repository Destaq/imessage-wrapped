// Clicks and types through the story like a person would. Usage: PLAYWRIGHT=... WEBKIT=... node flow.cjs [screenshot folder]
const { webkit } = require(process.env.PLAYWRIGHT || "playwright-core"), out = process.argv[2] || ".", assert = require("assert");
const url = "file://" + require("path").resolve(__dirname, "../web/index.html");
// The page forbids eval, which waitForFunction needs, so poll from out here.
const until = async (p, what) => { for (let i = 0; i < 200; i++) { if (await p.evaluate(what)) return; await p.waitForTimeout(25); } throw new Error(`timed out: ${what} at ${await p.evaluate("JSON.stringify([at, !!busy, busy && busy.over, busy && busy.anims.map(a => a.playState + a.pending), document.querySelectorAll('.layer').length])")}`); };
(async () => {
  const b = await webkit.launch({ headless: true, executablePath: process.env.WEBKIT || undefined }), errors = [];
  const open = async q => { const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on("pageerror", e => { errors.push(e.message); console.log("page error:", e.message); }); await p.goto(url + (q || "")); if (!q) await until(p, "deck.length"); return p; };
  const story = async () => {
    const p = await open(), at = () => p.evaluate("at"), settle = () => until(p, "!busy");
    await p.waitForTimeout(2600); await p.click("[data-go]"); await settle(); assert.equal(await at(), 1, "show me opens the first slide");
    await p.mouse.click(900, 700); await p.waitForTimeout(420); await p.screenshot({ path: out + "/typing.png" }); await p.waitForTimeout(400); await p.screenshot({ path: out + "/swell.png" }); await settle(); assert.equal(await at(), 2, "click goes forward");
    await p.mouse.click(60, 400); await settle(); assert.equal(await at(), 1, "click on the left goes back");
    for (let i = 0; i < 6; i++) await p.keyboard.press("ArrowRight"); await settle(); assert.equal(await at(), 7, "fast key presses are all honoured");
    assert.equal(await p.evaluate("document.querySelectorAll('.layer').length"), 1, "old slides are cleaned up");
    await p.keyboard.press("h"); assert.ok(await p.evaluate("current.innerText.includes('Friend 1') && !current.innerText.includes('Maya')"), "h hides names");
    await p.click("#hide"); assert.ok(await p.evaluate("current.innerText.includes('Maya')"), "button shows them again");
    await p.keyboard.press("End"); assert.equal(await p.evaluate("current.dataset.id"), "poster"); assert.ok(await p.evaluate("document.querySelector('#next').hidden"), "no next on the last slide");
    await p.click("[data-again]"); assert.equal(await at(), 0, "watch again");
    await p.setViewportSize({ width: 1000, height: 620 }); await p.waitForTimeout(400); assert.equal(await at(), 0, "resizing keeps the place");
    await p.goto(url + "?slide=6"); await p.waitForTimeout(2500); await p.hover("[data-tip^='Saturday, 10 PM']"); await p.waitForTimeout(200); await p.screenshot({ path: out + "/tip.png" });
    assert.ok(await p.evaluate("tip.classList.contains('on')"), "hover shows a number");
  };
  const screens = ["locked", "loading", "empty", "error"].map(async s => { const p = await open("?screen=" + s); await p.waitForTimeout(2600); await p.screenshot({ path: `${out}/screen-${s}.png` }); });
  await Promise.all([story(), ...screens]);
  await b.close(); assert.deepEqual(errors, []); console.log("story flow ok");
})().catch(e => { console.log("FAIL", e.message); process.exit(1); });
