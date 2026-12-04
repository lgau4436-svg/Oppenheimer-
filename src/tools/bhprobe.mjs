// живая сцена: что реально построено из GLB (радиусы мешей в Rs) + кадр
import { chromium } from 'playwright';
const [,, ch = '8', out = 'tools/v3/bp_probe.jpg', mobile] = process.argv;
const vp = mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: vp, deviceScaleFactor: mobile ? 2 : 1 });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
page.on('console', (m) => { const t = m.text(); if (/Shader Error|ERROR:/.test(t)) console.log('[console]', t.slice(0, 1500)); });
await page.goto('http://127.0.0.1:8000/?v=' + Date.now(), { waitUntil: 'load' });
await page.waitForFunction(() => window.__sky && window.__sky.bh, null, { timeout: 60000 });
await page.evaluate(() => document.getElementById('gate')?.remove());
await page.waitForFunction(() => window.__sky.bhModel.state === 'ready' || window.__sky.bhModel.state === 'error', null, { timeout: 90000 });
await page.evaluate((c) => { document.getElementById('gate')?.remove(); window.__sky.setHole(1); window.__sky.setDisk(1); window.__sky.go(c); }, Number(ch));
await page.waitForTimeout(45000);
const info = await page.evaluate(() => {
  const S = window.__sky; const api = S.bhModel.api; const out = [];
  const rs = 28;
  api.group.updateWorldMatrix(true, true);
  for (const m of api.group.children) {
    const g = m.geometry; const p = g.attributes.position; let rmin = 1e9, rmax = 0, ymin = 1e9, ymax = -1e9;
    for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 4000))) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const r = Math.hypot(x, z);
      if (r < rmin) rmin = r; if (r > rmax) rmax = r;
      if (y < ymin) ymin = y; if (y > ymax) ymax = y;
    }
    out.push({ name: m.name || m.type, mat: m.material?.type, verts: p.count, rminR: +(rmin / rs).toFixed(2), rmaxR: +(rmax / rs).toFixed(2), yminR: +(ymin / rs).toFixed(2), ymaxR: +(ymax / rs).toFixed(2), vis: m.visible, ro: m.renderOrder, blending: m.material?.blending, depth: m.material?.depthWrite });
  }
  return { state: S.bhModel.state, ready: S.bhModel.ready, children: out, planet: api.planet ? { pos: api.planet.getWorldPosition(new (api.planet.position.constructor)()).toArray().map((v) => +(v / rs).toFixed(2)), vis: api.planet.visible } : null, cam: S.camera.position.toArray().map((v) => Math.round(v)), camDistRs: +(S.camera.position.distanceTo(api.group.position) / rs).toFixed(1) };
});
console.log(JSON.stringify(info, null, 1));
await page.screenshot({ path: out, type: 'jpeg', quality: 85 });
await browser.close();
