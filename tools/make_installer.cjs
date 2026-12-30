// Draws the background of the download window. Usage: PLAYWRIGHT=... WEBKIT=... node tools/make_installer.cjs [folder for a mock-up]
// Finder puts the app at 300,265 (dmg/DS_Store).
const { webkit } = require(process.env.PLAYWRIGHT || "playwright-core"), { execFileSync: run } = require("child_process"), fs = require("fs"), path = require("path"), os = require("os");
const root = path.resolve(__dirname, ".."), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "installer-")), W = 600, H = 420;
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
          ${dot(-40, 18, 130, 30, .3)}${dot(430, -8, 210, 30, .3)}${dot(520, 34, 140, 30, .38)}${dot(-60, 300, 170, 30, .34)}${dot(-30, 342, 200, 30, .26)}${dot(500, 310, 160, 30, .3)}
          ${say("them", "double-click me", "left:72px;top:52px;font-size:56px;padding:17px 38px 23px;--c:#0a7cff;--t:#fff")}
        </div>`;
    });
    await p.evaluate("document.fonts.ready"); await p.waitForTimeout(400);
    files.push(`${tmp}/background${scale === 2 ? "@2x" : ""}.png`); await p.screenshot({ path: files.at(-1) });
    if (scale === 2 && process.argv[2]) {
      run("sips", ["-s", "format", "png", "-Z", "256", `${root}/AppIcon.icns`, "--out", `${tmp}/app.png`]);
      const icon = `data:image/png;base64,${fs.readFileSync(tmp + "/app.png").toString("base64")}`;
      await p.evaluate(icon => { const put = (x, img, name) => document.body.insertAdjacentHTML("beforeend", `<div style="position:fixed;left:${x - 90}px;top:201px;width:180px;text-align:center;font:500 13px -apple-system;color:#000">${img}<div style="margin-top:4px">${name}</div></div>`); put(300, `<img src="${icon}" width="128">`, "iMessage Wrapped"); }, icon);
      await p.waitForTimeout(300); await p.screenshot({ path: process.argv[2] + "/window.png" });
    }
  }
  run("tiffutil", ["-cathidpicheck", ...files, "-out", root + "/dmg/background.tiff"]);
  await b.close(); fs.rmSync(tmp, { recursive: true });
})().catch(e => { console.log("FAIL", e.message); process.exit(1); });
