// Rebuilds overview.pdf from overview-brief.html next to this file (headless Chromium via Playwright).
// Run: node contracts/docs/build-overview.cjs
const path = require("path");
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto("file://" + path.resolve(__dirname, "overview-brief.html"), { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: path.resolve(__dirname, "../../overview.pdf"), format: "A4", printBackground: true, preferCSSPageSize: true });
  await b.close();
  console.log("wrote overview.pdf");
})();
