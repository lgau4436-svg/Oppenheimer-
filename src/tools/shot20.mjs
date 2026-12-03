import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
async function run(name, w, h, ch) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => errors.push(name + ' PAGEERROR ' + e.message.slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(name + ' console: ' + m.text().slice(0, 300)); });
  await page.goto('http://127.0.0.1:8000/', { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  await page.click('#btn-enter-silent');
  await page.waitForTimeout(800);
  await page.evaluate(() => { window.__sky.setHole(1); });
  await page.evaluate((c) => window.__sky.go(c), ch);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__sky.snap());
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `tools/v2/${name}.png`, timeout: 150000 });
  await page.close();
}
await run('o8', 1280, 800, 8);
await run('ofin', 1280, 800, 11);
await run('m8', 390, 844, 8);
await run('mfin', 390, 844, 11);
console.log('errors:', errors.length ? '\n' + errors.join('\n') : 'none');
await browser.close();
