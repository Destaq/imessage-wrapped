// Draws the background of the download window. Usage: PLAYWRIGHT=... WEBKIT=... node tools/make_installer.cjs [folder for a mock-up]
// Finder puts the app at 190,250 and the Applications folder at 570,250 (dmg/DS_Store).
const { webkit } = require(process.env.PLAYWRIGHT || "playwright-core"), { execFileSync: run } = require("child_process"), fs = require("fs"), path = require("path"), os = require("os");
const root = path.resolve(__dirname, ".."), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "installer-")), W = 760, H = 520;
(async () => {
  const b = await webkit.launch({ headless: true, executablePath: process.env.WEBKIT || undefined }), files = [];
  for (const scale of [1, 2]) {
    const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: scale });
    await p.goto(`file://${root}/web/index.html`); await p.waitForFunction("deck.length");
    await p.evaluate(() => {
      const say = (side, html, css) => `<div class="abs bubble ${side}" style="position:absolute;font-family:var(--fat);font-weight:400;white-space:nowrap;opacity:1;transform:none;${css}">${html}${TAIL}</div>`;
      const dot = (x, y, w, h, o) => `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${h / 2}px;background:#fff;opacity:${o}"></div>`;
      document.body.className = ""; document.body.innerHTML = `<style>*{animation:none!important;transition:none!important}</style>
        <div style="position:fixed;inset:0;background:#ffc4da;overflow:hidden">
          ${dot(-40, 18, 150, 30, .3)}${dot(520, -8, 210, 30, .3)}${dot(640, 34, 180, 30, .38)}${dot(-60, 380, 170, 30, .34)}${dot(-30, 422, 220, 30, .26)}${dot(690, 372, 130, 30, .3)}
          ${say("them", "drag me onto the folder", "left:70px;top:52px;font-size:50px;padding:17px 36px 22px;--c:#0a7cff;--t:#fff")}
          <svg class="abs" style="left:0;top:0" width="760" height="520" fill="none" stroke="#0c0d12" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M290 262C340 212 412 210 466 250" stroke-dasharray="1 17"/><path d="M462 212l8 42-41 0"/></svg>
          ${say("me", "then double-click me in there", "left:auto;right:64px;top:392px;font-size:31px;padding:13px 28px 17px;--c:#0c0d12;--t:#fff")}
        </div>`;
    });
    await p.evaluate("document.fonts.ready"); await p.waitForTimeout(400);
    files.push(`${tmp}/background${scale === 2 ? "@2x" : ""}.png`); await p.screenshot({ path: files.at(-1) });
    if (scale === 2 && process.argv[2]) {
      run("sips", ["-s", "format", "png", "-Z", "256", `${root}/AppIcon.icns`, "--out", `${tmp}/app.png`]);
      const icon = `data:image/png;base64,${fs.readFileSync(tmp + "/app.png").toString("base64")}`;
      await p.evaluate(icon => { const put = (x, img, name) => document.body.insertAdjacentHTML("beforeend", `<div style="position:fixed;left:${x - 90}px;top:186px;width:180px;text-align:center;font:500 13px -apple-system;color:#000">${img}<div style="margin-top:4px">${name}</div></div>`); put(190, `<img src="${icon}" width="128">`, "iMessage Wrapped"); put(570, `<div style="width:112px;height:92px;margin:18px auto;border-radius:12px;background:#4fb3f0"></div>`, "Applications"); }, icon);
      await p.waitForTimeout(300); await p.screenshot({ path: process.argv[2] + "/window.png" });
    }
  }
  run("tiffutil", ["-cathidpicheck", ...files, "-out", root + "/dmg/background.tiff"]);
  await b.close(); fs.rmSync(tmp, { recursive: true });
})().catch(e => { console.log("FAIL", e.message); process.exit(1); });
