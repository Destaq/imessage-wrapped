// Photographs the slides and the link preview for the website and README. Usage: PLAYWRIGHT=... WEBKIT=... node tools/make_pictures.cjs [stills|preview]
const { webkit } = require(process.env.PLAYWRIGHT || "playwright-core"), { execFileSync: run } = require("child_process"), fs = require("fs"), path = require("path"), os = require("os");
const root = path.resolve(__dirname, ".."), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pictures-")), want = process.argv[2];
const NAMES = { heat: "heat", days: "days", five: "people", dial: "dial", emoji: "emoji", reply: "reply", words: "words", type: "type", seasons: "seasons", hello: "hello", total: "total", groups: "groups" };
(async () => {
  const b = await webkit.launch({ headless: true, executablePath: process.env.WEBKIT || undefined });
  if (want !== "preview") {
    fs.mkdirSync(root + "/site/img", { recursive: true });
    await Promise.all(Object.entries(NAMES).map(async ([id, name]) => {
      const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.25 });
      await p.goto(`file://${root}/web/index.html`); while (!await p.evaluate("deck.length")) await p.waitForTimeout(50);
      await p.addStyleTag({ content: "#chrome, .turn { display: none !important }" });
      await p.evaluate(id => go(deck.findIndex(s => s.id === id), true), id); await p.waitForTimeout(id === "emoji" ? 9000 : 4500);
      await p.screenshot({ path: `${tmp}/${name}.png` }); await p.close();
      run("cwebp", ["-quiet", "-q", "86", `${tmp}/${name}.png`, "-o", `${root}/site/img/${name}.webp`]);
    }));
  }
  if (want !== "stills") {
    fs.mkdirSync(root + "/site/media", { recursive: true });
    const FPS = 25, open = async scale => { const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: scale }); p.on("pageerror", e => console.log("ERROR", e.message)); await p.goto(`file://${root}/tools/preview.html`); await p.evaluate("document.fonts.load('20px Bagel')"); await p.waitForTimeout(400); return p; };
    const still = await open(1), n = Math.round(await still.evaluate("LEN") * FPS); await still.screenshot({ path: root + "/site/media/preview.png" });
    let next = 0;
    await Promise.all([...Array(5)].map(async () => { const p = await open(1); for (let i; (i = next++) < n;) { await p.evaluate(t => render(t), i / FPS); await p.screenshot({ path: `${tmp}/f${String(i).padStart(4, "0")}.png` }); } }));
    // Messages downloads the whole video before it shows the preview, so it has to be small.
    run("ffmpeg", ["-loglevel", "error", "-y", "-framerate", String(FPS), "-i", tmp + "/f%04d.png", "-vf", "scale=800:-2:flags=lanczos", "-c:v", "libx264", "-preset", "veryslow", "-tune", "animation", "-crf", "30", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", root + "/site/media/preview.mp4"]);
    run("ffmpeg", ["-loglevel", "error", "-y", "-i", root + "/site/media/preview.mp4", "-vf", "fps=2,scale=400:-1,tile=5x4", "-frames:v", "1", process.env.SHEET || tmp + "/sheet.png"]);
  }
  await b.close(); fs.rmSync(tmp, { recursive: true });
})().catch(e => { console.log("FAIL", e.message); process.exit(1); });
