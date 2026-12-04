// кадр главы на телефоне при разных quality/steps/texMix — найти источник «пиксельности»
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
await page.goto('http://127.0.0.1:8000/?v=' + Date.now(), { waitUntil: 'load' });
await page.waitForFunction(() => window.__sky && window.__sky.bh, null, { timeout: 60000 });
await page.evaluate(() => document.getElementById('gate')?.remove());
await page.waitForFunction(() => window.__sky.bhModel.state === 'ready', null, { timeout: 90000 });
await page.evaluate(() => { window.__sky.setHole(1); window.__sky.setDisk(1); window.__sky.go(13); });
await page.waitForTimeout(6000);
const variants = [['q60', { q: 0.6, steps: 300, mix: 1 }], ['q85', { q: 0.85, steps: 300, mix: 1 }], ['q85s600', { q: 0.85, steps: 600, mix: 1 }], ['q60notex', { q: 0.6, steps: 300, mix: 0 }]];
for (const [name, v] of variants) {
  await page.evaluate((v) => { const S = window.__sky; S.bh.setQuality(v.q); S.bh.uniforms.uSteps.value = v.steps; S.bh.uniforms.uTexMix.value = v.mix; }, v);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `tools/v3/bhq_${name}.jpg`, type: 'jpeg', quality: 90, clip: { x: 0, y: 250, width: 390, height: 300 } });
  console.log('shot', name);
}
await browser.close();
