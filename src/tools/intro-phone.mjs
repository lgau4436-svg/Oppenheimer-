// Кадры вступления «как на телефоне» (портрет 430×932, DPR 1): node tools/intro-phone.mjs <prefix> [t…] — таймлайн; затем крупные планы (debugCam)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const prefix = process.argv[2] || 'tools/v3/p'; mkdirSync(prefix.slice(0, prefix.lastIndexOf('/')) || '.', { recursive: true });
const times = process.argv[3] ? process.argv.slice(3).map(Number) : [3.3, 4.0, 5.0, 6.0, 7.5, 10.5, 13.8, 16.8, 18.5];
const closups = [['opp', [0.2, 1.5, -0.05], [0, 1.24, 0.58]], ['robb', [0.05, 1.22, 0.30], [0.05, 1.14, -0.45]], ['law', [0.40, 1.22, 0.52], [1.12, 1.17, 0.59]]];
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || /Shader Error|GL_INVALID|THREE\.WebGLProgram/i.test(m.text())) errors.push('CONSOLE ' + m.text().slice(0, 400)); });
await page.goto('http://127.0.0.1:8100/hearing/index.html?t=3', { waitUntil: 'load' });
await page.waitForFunction(() => window.__hearing && window.__hearing.scene && window.__hearing.scene.robb, null, { timeout: 120000 });
await page.evaluate(() => window.__hearing.ready);
await page.waitForTimeout(800);
for (const t of times) {
  await page.evaluate((tt) => { window.__hearing.seek(tt); }, t);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${prefix}_${String(t).replace('.', '_')}.jpg`, type: 'jpeg', quality: 84, timeout: 150000 });
  console.log('shot', t);
}
for (const [name, pos, tgt] of closups) {
  await page.evaluate(([p, g]) => { window.__hearing.seek(17); window.__hearing.debugCam(p, g); }, [pos, tgt]);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${prefix}_cu_${name}.jpg`, type: 'jpeg', quality: 84, timeout: 150000 });
  console.log('closeup', name);
}
await browser.close();
console.log(errors.length ? [...new Set(errors)].join('\n') : 'no page errors');
