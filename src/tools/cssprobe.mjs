import { chromium } from 'playwright';
const [,, ch = '5'] = process.argv;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await page.goto('http://127.0.0.1:8000/?v=' + Date.now(), { waitUntil: 'load' });
await page.waitForFunction(() => window.__sky && window.__sky.bh, null, { timeout: 60000 });
await page.evaluate((c) => { document.getElementById('gate')?.remove(); window.__sky.go(c); }, Number(ch));
await page.waitForTimeout(60000);
const r = await page.evaluate(() => {
  const a = document.querySelector('.chapter.active'); const p = a.querySelector('.panel'); const cs = getComputedStyle(p); const ca = getComputedStyle(a);
  return { kind: a.dataset.kind, cls: a.className, panelOpacity: cs.opacity, panelBg: cs.backgroundImage.slice(0, 60), panelBgColor: cs.backgroundColor, backdrop: cs.backdropFilter || cs.webkitBackdropFilter, chapterOpacity: ca.opacity, chapterVis: ca.visibility, panelVis: cs.visibility, panelBoxShadow: cs.boxShadow.slice(0, 80), textCls: a.classList.contains('text') };
});
console.log(JSON.stringify(r));
await browser.close();
