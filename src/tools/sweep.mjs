import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message.slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
await page.goto('http://127.0.0.1:8000/', { waitUntil: 'load' });
await page.waitForTimeout(600);
await page.evaluate(() => { window.__m = []; const o = new MutationObserver(() => window.__m.push([Math.round(performance.now()), document.body.className, !!document.querySelector('#prologue'), document.querySelectorAll('#progress i').length])); o.observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true }); });
await page.click('#btn-enter');
await page.waitForTimeout(11000);
const m = await page.evaluate(() => window.__m.filter((x, i, a) => i === 0 || x[1] !== a[i - 1][1] || x[2] !== a[i - 1][2]).slice(-12));
console.log('prologue marks:', JSON.stringify(m));
console.log('dots:', await page.evaluate(() => document.querySelectorAll('#progress i').length), 'sources:', await page.evaluate(() => document.querySelectorAll('#sources-list li').length));
for (let c = 1; c <= 13; c++) {
  await page.evaluate((x) => window.__sky.go(x), c);
  await page.waitForTimeout(c === 5 ? 6000 : 2200);
  const st = await page.evaluate(() => ({ cur: window.__sky.current, id: document.querySelector('.chapter.active h2')?.textContent?.slice(0, 14), hole: window.__sky.bh.uniforms.uHole.value.toFixed(2) }));
  console.log('глава', c, JSON.stringify(st));
}
await page.waitForTimeout(3000);
await page.evaluate(() => { document.body.classList.add('lobby'); });
await page.waitForTimeout(300);
await page.mouse.wheel(0, 120);
await page.waitForTimeout(3600);
console.log('после свайпа в лобби: url =', page.url(), '| body class =', await page.evaluate(() => document.body.className).catch(() => 'navigated'));
console.log('errors:', errors.length ? '\n' + errors.join('\n') : 'none');
await browser.close();
