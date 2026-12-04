// DOM-проверка без рендеров: экран входа (body.pre) → «Войти» → классы/прозрачность HUD и точек, CSS переходов глав
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 1.5 });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
await page.goto('http://127.0.0.1:8000/?v=' + Date.now(), { waitUntil: 'load' });
await page.waitForFunction(() => window.__sky && window.__sky.bh, null, { timeout: 60000 });
const q = async (label) => console.log(label, JSON.stringify(await page.evaluate(() => {
  const op = (sel) => { const e = document.querySelector(sel); return e ? +getComputedStyle(e).opacity : null; };
  const ch = document.querySelector('.chapter'); const cs = ch ? getComputedStyle(ch) : null;
  return { body: document.body.className, hud: op('#hud'), progress: op('#progress'), hint: op('#hint-next'),
    chapterTransition: cs ? cs.transition : null, hasInstantRule: [...document.styleSheets].some((ss) => { try { return [...ss.cssRules].some((r) => r.selectorText && r.selectorText.includes('.instant')); } catch (e) { return false; } }) };
})));
await q('LOBBY:');
await page.evaluate(() => document.getElementById('btn-enter-silent').click());
await page.waitForTimeout(300);
await q('AFTER ENTER (0.3 s):');
await page.waitForTimeout(2500);
await q('AFTER ENTER (2.8 s):');
await browser.close();
