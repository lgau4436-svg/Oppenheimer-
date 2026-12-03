import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
async function mk(w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
  await page.goto('http://127.0.0.1:8000/', { waitUntil: 'load' });
  await page.waitForTimeout(600);
  return page;
}
// пролог — статично: кадр, глаз, зрачок-окно
let page = await mk(1280, 800);
await page.evaluate(() => { document.getElementById('gate').remove(); window.__sky.eyeView(); window.__sky.snap(); document.getElementById('prologue').classList.add('on'); });
await page.waitForTimeout(3500); await page.screenshot({ path: 'tools/v3/s1.png', timeout: 150000 });
await page.evaluate(() => { const w = document.getElementById('pro-wide'), e = document.getElementById('pro-eye'); w.style.transition = 'none'; e.style.transition = 'none'; w.style.opacity = '0'; e.style.opacity = '1'; });
await page.waitForTimeout(1500); await page.screenshot({ path: 'tools/v3/s2.png', timeout: 150000 });
await page.evaluate(() => { window.__sky.setHole(1); window.__sky.snap(); const [px, py] = window.__sky.coverOrigin(document.getElementById('pro-eye'), 0.49, 0.46); const cx = (px * 100).toFixed(2), cy = (py * 100).toFixed(2); const m = `radial-gradient(circle at ${cx}% ${cy}%, transparent 15vmax, #000 21vmax)`; const p = document.getElementById('prologue'); p.style.webkitMaskImage = m; p.style.maskImage = m; document.getElementById('pro-eye').style.transformOrigin = `${cx}% ${cy}%`; document.getElementById('pro-eye').style.transform = 'scale(1.9)'; });
await page.waitForTimeout(3500); await page.screenshot({ path: 'tools/v3/s3.png', timeout: 150000 });
await page.evaluate(() => { document.getElementById('prologue').remove(); });
await page.waitForTimeout(1500); await page.screenshot({ path: 'tools/v3/s4.png', timeout: 150000 });
await page.close();
// мобила: глава у дыры
page = await mk(390, 844);
await page.click('#btn-enter-silent');
await page.waitForTimeout(11000);
await page.evaluate(() => window.__sky.go(10));
await page.waitForTimeout(5000); await page.screenshot({ path: 'tools/v3/m10.png', timeout: 150000 });
await page.evaluate(() => window.__sky.go(6));
await page.waitForTimeout(14000); await page.screenshot({ path: 'tools/v3/m6.png', timeout: 150000 });
console.log('errors:', errors.length ? '\n' + errors.join('\n') : 'none');
await browser.close();
