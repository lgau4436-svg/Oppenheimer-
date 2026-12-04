import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
await page.goto('http://127.0.0.1:8000/?v=' + Date.now(), { waitUntil: 'load' });
await page.waitForFunction(() => window.__sky && window.__sky.bh, null, { timeout: 60000 });
await page.evaluate(() => document.getElementById('gate')?.remove());
await page.waitForFunction(() => window.__sky.bhModel.state === 'ready', null, { timeout: 90000 });
const r = await page.evaluate(() => {
  const api = window.__sky.bhModel.api, rs = 28; const out = [];
  for (const m of api.group.children) {
    const g = m.geometry, p = g.attributes.position; let rmin = 1e9, rmax = 0, ymin = 1e9, ymax = -1e9;
    for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 3000))) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const r = Math.hypot(x, z); if (r < rmin) rmin = r; if (r > rmax) rmax = r; if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
    const s = m.scale.x;
    out.push(`${m.material.type} blend=${m.material.blending} ro=${m.renderOrder} vis=${m.visible} r=[${(rmin*s/rs).toFixed(1)},${(rmax*s/rs).toFixed(1)}]Rs y=[${(ymin*s/rs).toFixed(1)},${(ymax*s/rs).toFixed(1)}] color=${m.material.color ? m.material.color.getHexString() : '-'} gain=${m.material.uniforms?.uGain?.value}`);
  }
  return out;
});
console.log(r.join('\n'));
await browser.close();
