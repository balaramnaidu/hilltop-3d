// Renders brochure/brochure.html into assets/docs/hilltop-district-brochure.pdf
// and a cover thumbnail for the site. Needs Playwright (with Chromium).
//   npm run brochure
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const root = path.resolve(__dirname, '..');
  const src = 'file://' + path.join(root, 'brochure', 'brochure.html');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1056, height: 816 }, deviceScaleFactor: 1 });
  await page.goto(src, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: path.join(root, 'assets', 'docs', 'hilltop-district-brochure.pdf'), width: '11in', height: '8.5in', printBackground: true, preferCSSPageSize: true });
  await page.screenshot({ path: path.join(root, 'brochure', 'cover.png') /* convert to assets/docs/brochure-cover.webp (880x680) */, clip: { x: 0, y: 0, width: 1056, height: 816 } });
  await browser.close();
  console.log('brochure written');
})();
