// Draws the app icon with the app's own character. Usage: node make_icon.cjs OUT.png (needs Playwright's WebKit; see README)
const { webkit } = require(process.env.PLAYWRIGHT || "playwright-core");
(async () => {
  const b = await webkit.launch({ headless: true, executablePath: process.env.WEBKIT || undefined });
  const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
  await p.goto("file://" + require("path").resolve(__dirname, "../web/index.html"));
  await p.waitForFunction("deck.length");
  await p.evaluate(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    document.body.innerHTML = `<style>.blink{animation:none!important}</style><div style="position:absolute;left:100px;top:100px;width:824px;height:824px;border-radius:186px;background:#ffd426;overflow:hidden"><div style="position:absolute;left:-88px;top:60px">${mascot("hello", 1000)}</div></div>`;
  });
  await p.screenshot({ path: process.argv[2], omitBackground: true });
  await b.close();
})();
