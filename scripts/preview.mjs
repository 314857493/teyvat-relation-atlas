import { chromium } from 'playwright-core';
const executablePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ headless: true, executablePath, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
await page.goto('http://127.0.0.1:5178/?v=preview', { waitUntil: 'networkidle' });
await page.waitForTimeout(2600);
await page.evaluate(() => {
  document.querySelector('#node-tooltip').hidden = true;
  document.querySelectorAll('.node').forEach(n => { n.style.animation = 'none'; n.style.opacity = '1'; });
});
await page.screenshot({ path: 'docs/preview.png' });
await browser.close();
