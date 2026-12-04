// время кадра сайта в главе с дырой: node tools/sitetime.mjs [desktop|mobile] [chapter]
import { chromium } from 'playwright';
const mode = process.argv[2] || 'mobile', ch = +(process.argv[3] || 8);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(mode === 'mobile' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' } : { viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
await page.goto('http://127.0.0.1:8000/?v=' + Date.now(), { waitUntil: 'load' });
await page.waitForFunction(() => window.__sky && window.__sky.bh, null, { timeout: 60000 });
await page.evaluate(() => { document.getElementById('gate')?.remove(); document.getElementById('hud').style.display = 'none'; });
let st = 'loading'; for (let i = 0; i < 60 && (st === 'idle' || st === 'loading'); i++) { st = await page.evaluate(() => window.__sky.bhModel.state); if (st === 'idle' || st === 'loading') await page.waitForTimeout(500); }
await page.evaluate((c) => { window.__sky.setHole(1); window.__sky.setDisk(1); window.__sky.go(c); document.querySelectorAll('.chapter').forEach((a) => a.classList.remove('active', 'text')); }, ch);
await page.waitForTimeout(3000);
const info = await page.evaluate(() => { const b = window.__sky.bh; const r = document.getElementById('sky'); return `dpr=${window.devicePixelRatio} quality=${b.quality} steps=${b.uniforms.uSteps.value} canvas=${r.width}x${r.height} model=${window.__sky.bhModel.file}`; });
const fr = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { if (++n >= 6) r(((performance.now() - t0) / 6).toFixed(0) + ' ms/frame'); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
console.log(mode, 'глава', ch, info, fr);
await browser.close();
