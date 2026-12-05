// Проверка свободного обзора (v4.5): прототип ?t=19.7&free=1 → состояние free → перетаскивания (мышь) → тап → closing → closed → openLids → done.
// usage: node tools/freelook.mjs <prefix>   (кадры: <prefix>_a_front/left/right/up/down/back/closing/done.jpg)
import { chromium } from 'playwright';
const prefix = process.argv[2] || '/home/user/uploads/v6/room/fl';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 430, height: 932 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error' || /Shader Error|GL_INVALID/i.test(m.text())) console.log('CONSOLE', m.text().slice(0, 300)); });
await page.goto('http://127.0.0.1:8100/hearing/index.html?t=19.7&free=1', { waitUntil: 'load' });
await page.waitForFunction(() => window.__hearing && window.__hearing.scene && window.__hearing.scene.robb, null, { timeout: 120000 });
const st = () => page.evaluate(() => { const h = window.__hearing; const d = h.dbg(); return { state: h.state, t: +d.t.toFixed(2), lid: +d.lid.toFixed(2), fade: +d.fade.toFixed(2), focus: +d.focus.toFixed(2), vig: +d.vig.toFixed(2), blur: +d.blur.toFixed(2), curtain: +d.curtain.toFixed(2), free: d.free, yaw: d.yaw, pitch: d.pitch, hint: +getComputedStyle(document.getElementById('hint')).opacity }; });
console.log('seek:', JSON.stringify(await st()));
await page.waitForFunction(() => window.__hearing.state === 'free', null, { timeout: 30000 });
await page.waitForTimeout(1300);
console.log('free:', JSON.stringify(await st()));
const shot = (n) => page.screenshot({ path: `${prefix}_${n}.jpg`, type: 'jpeg', quality: 85 });
await shot('a_front');
// пальцем вниз → pitch падает (смотрим вниз); вправо → yaw падает (смотрим вправо). dx = Δyaw/0.0032, dy = Δpitch/0.0028
const drag = async (dx, dy) => { await page.mouse.move(215, 466); await page.mouse.down(); await page.mouse.move(215 + dx * 0.4, 466 + dy * 0.4, { steps: 2 }); await page.mouse.move(215 + dx, 466 + dy, { steps: 2 }); await page.mouse.up(); await page.waitForTimeout(200); };
await drag(0, 340); await shot('b_down');  console.log('down:', JSON.stringify(await st()));
await drag(0, -340); await drag(0, -280); await shot('c_up');   console.log('up:', JSON.stringify(await st()));
await drag(0, 280); await drag(300, 0); await shot('d_right');  console.log('right:', JSON.stringify(await st()));
await drag(681, 0); await shot('f_back');   console.log('back:', JSON.stringify(await st()));
// тап без движения → морг
await page.mouse.move(215, 400); await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up();
await page.waitForTimeout(600);
console.log('tap → 0.6 s:', JSON.stringify(await st()));
await shot('g_closing');
await page.waitForFunction(() => window.__hearing.state === 'closed', null, { timeout: 5000 });
console.log('closed:', JSON.stringify(await st()));
await page.evaluate(() => window.__hearing.openLids(1800));
await page.waitForFunction(() => window.__hearing.state === 'done', null, { timeout: 5000 });
console.log('done:', JSON.stringify(await st()));
await browser.close();
