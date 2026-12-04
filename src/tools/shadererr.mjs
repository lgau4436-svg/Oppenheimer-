import { chromium } from 'playwright';
// проверка компиляции шейдеров (8–16 с, без скриншотов): трассировка, меши диска, Сатурн (он виден только при holeOn > 0.5 → идём в «Вспышку»)
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('console', (m) => { const t = m.text(); if (/Shader Error|ERROR:|error|THREE\.WebGL/.test(t)) console.log('[console]', t.slice(0, 3000)); });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
await page.goto('http://127.0.0.1:8000/?v=' + Date.now(), { waitUntil: 'load' });
await page.waitForFunction(() => window.__sky && window.__sky.bh, null, { timeout: 60000 });
await page.evaluate(() => { document.getElementById('gate')?.remove(); window.__sky.setDisk(1); window.__sky.go(5); });
await page.waitForFunction(() => window.__sky.bhModel.state === 'ready' || window.__sky.bhModel.state === 'error', null, { timeout: 90000 }).catch(() => {}); await page.waitForTimeout(5000);
const r = await page.evaluate(() => ({ model: window.__sky.bhModel.state, saturn: window.__sky.saturn.visible, camR: Math.round(window.__sky.camera.position.distanceTo(window.__sky.saturn.position)) }));
console.log('state', JSON.stringify(r));
await browser.close();
