// кадры GLB-дыры: node tools/bhshots.mjs "<query>" edge,q34,top [out] [w h]
import { chromium } from 'playwright';
const query = process.argv[2] || 'u=/assets/models/bh/bh_hi.glb'; const views = (process.argv[3] || 'edge,q34,top').split(','); const out = process.argv[4] || 'tools/v3/bht'; const [W, H] = [+(process.argv[5] || 1280), +(process.argv[6] || 720)];
const browser = await chromium.launch({ args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('console', (m) => { const t = m.text(); if (/MESHES|centerR|loadfail|Error|SHAPE|^ +r\\ang|^ +[0-9]+-[0-9]+ /.test(t)) console.log(t.slice(0, 2500)); });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
for (const v of views) {
  await page.goto(`http://127.0.0.1:8100/tools/bhtest.html?${query}&v=${v}&w=${W}&h=${H}&r=${Math.random()}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__done === true, null, { timeout: 180000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}_${v}.jpg`, type: 'jpeg', quality: 86, timeout: 150000 });
  console.log('shot', v);
}
await browser.close();
