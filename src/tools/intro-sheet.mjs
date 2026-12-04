// Контактный лист вступления: кадры таймлайна + крупные планы (debugCam). Одна страница, sequential seek.
// node tools/intro-sheet.mjs out_prefix
import { chromium } from 'playwright';
const prefix = process.argv[2] || 'tools/v3/s';
const times = process.argv[3] ? process.argv.slice(3).map(Number) : [3.2, 4.2, 5.6, 6.9, 7.2, 9.5, 12.5, 14.6, 16.5, 18.4, 19.3, 21.0];
const closups = [
  ['robb', [0.05, 1.22, 0.30], [0.05, 1.14, -0.45]],
  ['law',  [0.40, 1.22, 0.52], [1.12, 1.17, 0.59]],
  ['hands', [0.05, 1.10, 0.40], [0.05, 0.74, -0.05]],
];
const browser = await chromium.launch({ args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
await page.goto('http://127.0.0.1:8100/hearing/index.html?t=3', { waitUntil: 'load' });
await page.waitForFunction(() => window.__hearing && window.__hearing.scene && window.__hearing.scene.robb, null, { timeout: 90000 });
await page.evaluate(() => window.__hearing.ready);
await page.waitForTimeout(1000);
for (const t of times) {
  await page.evaluate((tt) => window.__hearing.seek(tt), t);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${prefix}_${String(t).replace('.', '_')}.jpg`, type: 'jpeg', quality: 82, timeout: 150000 });
  console.log('shot', t);
}
for (const [name, pos, tgt] of (process.argv[3] ? [] : closups)) {
  await page.evaluate(([p, g]) => window.__hearing.debugCam(p, g), [pos, tgt]);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${prefix}_cu_${name}.jpg`, type: 'jpeg', quality: 85, timeout: 150000 });
  console.log('closeup', name);
}
await browser.close();
if (errors.length) console.log([...new Set(errors)].join('\n'));
