// Скриншоты прототипа hearing в заданные моменты таймлайна (через ?t=SECONDS).
// node tools/hearing-shots.mjs out_prefix t1 t2 ...
import { chromium } from 'playwright';
import http from 'http';
import fs from 'fs';
import path from 'path';

const [,, prefix = 'tools/v3/h', ...ts] = process.argv;
const times = ts.length ? ts.map(Number) : [1, 4, 6, 8, 11, 14, 16, 18, 21];
const BASE = 'http://127.0.0.1:8100/hearing/index.html';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type().toUpperCase() + ' ' + m.text().slice(0, 300)); });
await page.goto(BASE + '?t=' + times[0], { waitUntil: 'load' });
await page.waitForTimeout(1500);
for (const t of times) {
  await page.evaluate((tt) => window.__hearing && window.__hearing.seek(tt), t);
  await page.waitForTimeout(700);
  const file = `${prefix}_${String(t).replace('.', '_')}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 80, timeout: 150000 });
  console.log('shot', file);
}
await browser.close();
if (errors.length) { console.log('--- console ---'); for (const e of [...new Set(errors)].slice(0, 30)) console.log(e); }
void http; void fs; void path;
