// куда проецируется дыра и Сатурн (NDC) — без скриншота; параметры камеры главы
import { chromium } from 'playwright';
const [,, ch = '7', mobile] = process.argv;
const vp = mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: vp, deviceScaleFactor: mobile ? 2 : 1 });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
await page.goto('http://127.0.0.1:8000/?v=' + Date.now(), { waitUntil: 'load' });
await page.waitForFunction(() => window.__sky && window.__sky.bh, null, { timeout: 60000 });
await page.evaluate(() => document.getElementById('gate')?.remove());
await page.waitForFunction(() => window.__sky.bhModel.state === 'ready', null, { timeout: 90000 });
await page.evaluate((c) => { window.__sky.setHole(1); window.__sky.setDisk(1); window.__sky.go(c); }, Number(ch));
await page.waitForTimeout(40000);
const r = await page.evaluate(() => {
  const S = window.__sky, cam = S.camera, out = {};
  cam.updateMatrixWorld(); 
  const V = S.camera.position.constructor;
  const proj = (p) => { const q = p.clone().project(cam); return [+q.x.toFixed(2), +q.y.toFixed(2)]; };
  out.hole = proj(S.bhModel.api.group.position);
  out.saturn = proj(S.saturn.position); out.saturnVisible = S.saturn.visible;
  // edge of shadow: 2.6 Rs up/down/left/right from the hole at the hole's depth
  const up = new V(0, 1, 0).applyQuaternion(cam.quaternion), right = new V(1, 0, 0).applyQuaternion(cam.quaternion);
  const H = S.bhModel.api.group.position, rs = 28;
  out.shadowTop = proj(H.clone().addScaledVector(up, 2.6 * rs)); out.shadowBot = proj(H.clone().addScaledVector(up, -2.6 * rs));
  out.shadowL = proj(H.clone().addScaledVector(right, -2.6 * rs)); out.shadowR = proj(H.clone().addScaledVector(right, 2.6 * rs));
  out.camDist = +(cam.position.distanceTo(H) / rs).toFixed(1); out.fov = cam.fov;
  out.satR = S.saturn.children[0].geometry.parameters.radius; out.ring = S.saturn.children[1].children[0].geometry.parameters;
  return out;
});
console.log(JSON.stringify(r));
await browser.close();
