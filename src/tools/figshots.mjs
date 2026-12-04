import { chromium } from 'playwright';
const who=process.argv[2]||'robb'; const views=process.argv[3].split(','); const extra=process.argv[4]||''; const out=process.argv[5]||'tools/v3/fig';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
page.on('console', (m) => { const t=m.text(); if(/BBOX|RIG|error|Error|finger|no bone/.test(t)) console.log(t.slice(0,2000)); });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
for (const v of views) {
  await page.goto(`http://127.0.0.1:8100/tools/figtest.html?who=${who}&v=${v}${extra}&r=${Math.random()}`, { waitUntil: 'load' });
  try { await page.waitForFunction(() => window.__done === true, null, { timeout: 25000 }); } catch (e) { console.log('timeout', v); continue; }
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}_${v}.jpg`, type: 'jpeg', quality: 85, timeout: 150000 });
  console.log('shot', v);
}
await browser.close();
