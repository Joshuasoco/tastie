// Renders og.html to outputs/site/og.png at 1200x630, served from the site's origin so its imports resolve.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const site = process.env.SITE ?? "http://127.0.0.1:48717";
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.route(`${site}/__og`, route => route.fulfill({ contentType: "text/html", body: fs.readFileSync(path.join(__dirname, "og.html"), "utf8") }));
  await page.goto(`${site}/__og`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1600);
  await page.screenshot({ path: path.join(__dirname, "../outputs/site/og.png") });
  await browser.close();
  console.log("wrote outputs/site/og.png");
})();
