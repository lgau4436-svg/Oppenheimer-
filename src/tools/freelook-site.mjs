// Проверка свободного обзора на СОБРАННОМ сайте (public/index.html, :8000): «Войти» → вступление → seek(19.7) → free →
// настоящие касания (CDP Input.dispatchTouchEvent): горизонтальное/вертикальное перетаскивание меняет yaw/pitch и НЕ листает главу,
// тап → closing → closed (пролог под веками) → opening → done (канвас убран). usage: node tools/freelook-site.mjs [prefix]
import { chromium } from 'playwright';
const prefix = process.argv[2] || '/home/user/uploads/v6/room/fs';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message.slice(0, 200)));
await page.goto('http://127.0.0.1:8000/?v=' + Date.now(), { waitUntil: 'load' });
await page.waitForFunction(() => window.__sky && window.__sky.bh, null, { timeout: 120000 });
await page.evaluate(() => document.getElementById('btn-enter-silent').click());
await page.waitForFunction(() => window.__hearing && window.__hearing.scene && window.__hearing.scene.robb, null, { timeout: 120000 });
const st = () => page.evaluate(() => { const h = window.__hearing; if (!h) return { state: 'gone', body: document.body.className, hearing: !!document.getElementById('hearing') }; const d = h.dbg(); return { state: h.state, t: +d.t.toFixed(2), lid: +d.lid.toFixed(2), curtain: +d.curtain.toFixed(2), yaw: d.yaw, pitch: d.pitch, body: document.body.className, touch: getComputedStyle(document.body).touchAction, hint: +(+getComputedStyle(document.getElementById('hear-hint')).opacity).toFixed(2), prologue: document.getElementById('prologue').classList.contains('on'), chapter: [...document.querySelectorAll('.chapter')].findIndex((c) => c.classList.contains('active')) }; });
console.log('start:', JSON.stringify(await st()));
await page.evaluate(() => { window.__hearing.seek(19.7); window.__hearing.play(); });
await page.waitForFunction(() => window.__hearing.state === 'free', null, { timeout: 40000 });
await page.waitForTimeout(1500);
console.log('free:', JSON.stringify(await st()));
await page.screenshot({ path: prefix + '_free.jpg', type: 'jpeg', quality: 85 });
const client = await ctx.newCDPSession(page);
const touch = (type, x, y) => client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
const swipe = async (x0, y0, x1, y1, n = 6) => { await touch('touchStart', x0, y0); for (let i = 1; i <= n; i++) { await touch('touchMove', x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); await page.waitForTimeout(40); } await touch('touchEnd', x1, y1); await page.waitForTimeout(300); };
await swipe(300, 450, 100, 450);          // палец влево → yaw растёт (смотрим влево)
console.log('swipe left:', JSON.stringify(await st()));
await swipe(215, 300, 215, 600);          // палец вниз → pitch падает (смотрим вниз)
console.log('swipe down:', JSON.stringify(await st()));
await page.screenshot({ path: prefix + '_look.jpg', type: 'jpeg', quality: 85 });
await swipe(215, 600, 215, 300);          // обратно вверх
await page.waitForTimeout(1500);
console.log('after 1.5 s idle:', JSON.stringify(await st()));
// тап: под swiftshader кадр идёт ~3 с, и настоящие pointerdown/pointerup получают штампы времени в разные кадры (проверено tools/tapq.mjs: оба события доходят);
// поэтому сам «тап» шлём синтетическими PointerEvents — логика та же, что и у настоящих
await page.evaluate(() => { const o = { pointerId: 7, clientX: 215, clientY: 400, bubbles: true, isPrimary: true, pointerType: 'touch' }; dispatchEvent(new PointerEvent('pointerdown', o)); dispatchEvent(new PointerEvent('pointerup', o)); });
await page.waitForTimeout(400);
console.log('tap → 0.4 s:', JSON.stringify(await st()));
// дальше кадры под swiftshader ~1.4 с: closing → closed (≈5 с) → opening (сайт: openLids через 450 мс) → done (≈10 с). Скриншоты здесь не делаем —
// после done сайт начинает рисовать дыру (минуты на кадр headless), поэтому закончив — сразу закрываем браузер
await page.waitForFunction(() => !window.__hearing || window.__hearing.state === 'closed', null, { timeout: 30000 });
console.log('closed:', JSON.stringify(await st()));
await page.waitForFunction(() => !document.getElementById('hearing') && !document.body.classList.contains('intro'), null, { timeout: 20000 });
console.log('done:', JSON.stringify(await st()));
await browser.close();
console.log(errors.length ? [...new Set(errors)].join('\n') : 'no page errors');
