// реальный кадр сайта с панелью текста (без удаления оверлеев): глава, ждём набор текста
import { chromium } from 'playwright';
const [,, ch = '7', out = 'tools/v3/real_7.jpg', mobile] = process.argv;
const vp = mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: vp, deviceScaleFactor: mobile ? 2 : 1 });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
await page.goto('http://127.0.0.1:8000/?v=' + Date.now(), { waitUntil: 'load' });
await page.waitForFunction(() => window.__sky && window.__sky.bh, null, { timeout: 60000 });
await page.evaluate(() => document.getElementById('gate')?.remove());
await page.waitForFunction(() => window.__sky.bhModel.state === 'ready', null, { timeout: 90000 });
await page.evaluate((c) => { window.__sky.setHole(1); window.__sky.setDisk(1); window.__sky.go(c); }, Number(ch));
await page.waitForTimeout(12000);
await page.screenshot({ path: out, type: 'jpeg', quality: 85 });
console.log('shot', out);
await browser.close();
