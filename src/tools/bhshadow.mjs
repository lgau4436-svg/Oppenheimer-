// сравнить: тень трассировки vs сфера — кадры с разным радиусом сферы
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
await page.goto('http://127.0.0.1:8000/?v=' + Date.now(), { waitUntil: 'load' });
await page.waitForFunction(() => window.__sky && window.__sky.bh, null, { timeout: 60000 });
await page.evaluate(() => document.getElementById('gate')?.remove());
await page.waitForFunction(() => window.__sky.bhModel.state === 'ready', null, { timeout: 90000 });
await page.evaluate(() => { window.__sky.setHole(1); window.__sky.setDisk(1); window.__sky.go(8); });
await page.waitForTimeout(6000);
for (const k of [0, 2.3, 2.45, 2.6]) {
  await page.evaluate((k) => { for (const m of window.__sky.bhModel.api.group.children) if (m.material && m.material.type === 'MeshBasicMaterial') { m.visible = k > 0; const s = k * 28 / window.__sky.bhModel.api.sphereR0 / (window.__sky.bhModel.api.scale); m.scale.setScalar(k > 0 ? k * 28 / window.__sky.bhModel.api.sphereR0 : 1); } }, k);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `tools/v3/bsh_${k}.jpg`, type: 'jpeg', quality: 85, clip: { x: 700, y: 150, width: 560, height: 320 } });
}
await browser.close();
