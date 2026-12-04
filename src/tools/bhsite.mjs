// Кадры дыры из САЙТА (сборка на :8000): трассировка + текстура/планета из GLB-модели.
// node tools/bhsite.mjs [главы через запятую: 6,8,10,12,13] [префикс tools/v3/bs] [W H] [url]
import { chromium } from 'playwright';
import fs from 'node:fs';
const chapters = (process.argv[2] || '6,8,10,12,13').split(',').map(Number);
const out = process.argv[3] || 'tools/v3/bs';
const [W, H] = [+(process.argv[4] || 1280), +(process.argv[5] || 720)];
const url = process.argv[6] || 'http://127.0.0.1:8000/?v=' + Date.now();
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const mobile = process.argv[8] === 'mobile';     // телефон: узкий экран, касание → coarse → сжатая модель и другие пороги
const ctx = await browser.newContext(mobile ? { viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' } : { viewport: { width: W, height: H } });
const page = await ctx.newPage();
page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || m.type() === 'warning' || /модель дыры|шейдер/.test(t)) console.log('[console.' + m.type() + ']', t.slice(0, 400)); });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__sky && window.__sky.bh, null, { timeout: 60000 });
// ждём модель (до 90 с: 17 МБ локально — быстро)
let st = null; for (let i = 0; i < 90; i++) { st = await page.evaluate(() => window.__sky.bhModel.state); if (st !== 'idle' && st !== 'loading') break; await page.waitForTimeout(1000); }
console.log('модель:', st, await page.evaluate(() => [window.__sky.bh.textured, window.__sky.bh.quality, window.__sky.bh.uniforms.uSteps.value, !!window.__bhPlanet].join(' ')));
await page.evaluate(() => { const g = document.getElementById('gate'); if (g) g.remove(); document.querySelectorAll('.chapter').forEach((a) => a.classList.remove('active', 'text')); document.getElementById('hud').style.display = 'none'; window.__sky.bh.uniforms.uTexMix.value = 1; });
// переопределение uniform'ов: 7-й аргумент — JSON {"uInner":2.0,"uSteps":700}
const ov = process.argv[7] ? JSON.parse(process.argv[7]) : {};
if (Object.keys(ov).length) { await page.evaluate((o) => { for (const k in o) window.__sky.bh.uniforms[k].value = o[k]; }, ov); console.log('uniforms ←', JSON.stringify(ov)); }
for (const c of chapters) {
  if (c < 0) await page.evaluate(() => { window.__sky.eyeView(); window.__sky.setHole(1); window.__sky.setDisk(1); });   // −1 = пролог: камера у глаза, дыра в зрачке
  else await page.evaluate((x) => { window.__sky.setHole(1); window.__sky.setDisk(1); window.__sky.go(x); document.querySelectorAll('.chapter').forEach((a) => a.classList.remove('active', 'text')); }, c);
  await page.evaluate(() => { document.querySelectorAll('.chapter').forEach((a) => a.classList.remove('active', 'text')); document.getElementById('hint-next').style.display = 'none'; });
  await page.waitForTimeout(600);
  await page.evaluate(() => { window.__sky.snap(); });
  await page.waitForTimeout(4500);                 // swiftshader ~1 fps — даём дорисовать 3–4 кадра
  const f = `${out}_${c}.jpg`;
  await page.screenshot({ path: f, type: 'jpeg', quality: 88, timeout: 150000 });
  const info = await page.evaluate(() => { const u = window.__sky.bh.uniforms; const p = window.__bhPlanet; let pp = '-'; if (p) { const v = p.position.clone().project(window.__sky.camera); pp = `планета vis=${p.visible} ndc=(${v.x.toFixed(2)},${v.y.toFixed(2)})`; } return `hole=${u.uHole.value.toFixed(2)} tex=${u.uTexDisc.value ? 'Y' : 'N'} ${pp}`; });
  console.log('shot', c, info);
}
await browser.close();
