// Собирает один самодостаточный HTML: стили, шрифт, картинки (base64) и JS-бандл внутри.
// Замены — только через функции: в минифицированном коде встречаются `$&`, `$'` и т.п.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, existsSync } from 'node:fs';

let html = readFileSync('index.html', 'utf8');
let css = readFileSync('style.css', 'utf8');
let js = readFileSync('dist/bundle.js', 'utf8');
const fontCss = readFileSync('assets/fonts/caveat-embedded.css', 'utf8');

const b64 = (p) => readFileSync(p).toString('base64');
css = css.replace(/url\(assets\/chalkboard\.jpg\)/g, () => `url(data:image/jpeg;base64,${b64('assets/chalkboard.jpg')})`);
css = css.replace(/url\(assets\/mesa\.jpg\)/g, () => `url(data:image/jpeg;base64,${b64('assets/mesa.jpg')})`);
for (const f of ['pro-wide.jpg', 'pro-eye.jpg', 'field.jpg']) html = html.replace(`src="assets/${f}"`, () => `src="data:image/jpeg;base64,${b64('assets/' + f)}"`);
// лица для 3D-вступления (hearing/faces.js): в прототипе это файлы '../assets/h/…', рядом с одним HTML их нет — data-URI
for (const f of ['robb_face', 'lawyer_face', 'opp_face']) js = js.split(`../assets/h/${f}.jpg`).join(`data:image/jpeg;base64,${b64(`assets/h/${f}.jpg`)}`);
if (/assets\/h\//.test(js)) throw new Error('в бандле остался внешний путь к лицам (assets/h/)');
// PBR-текстуры комнаты (hearing/texpaths.js): то же самое — '../assets/tex/NAME.jpg' → data-URI
for (const f of readdirSync('assets/tex').filter((n) => n.endsWith('.jpg'))) js = js.split(`../assets/tex/${f}`).join(`data:image/jpeg;base64,${b64(`assets/tex/${f}`)}`);
if (/assets\/tex\//.test(js)) throw new Error('в бандле остался внешний путь к текстурам комнаты (assets/tex/)');
// люди (hearing/pplpaths.js): '../assets/ppl/out/NAME.jpg|png' и '../assets/models/man.glb' → data-URI
for (const f of readdirSync('assets/ppl/out').filter((n) => /\.(jpg|png|webp)$/.test(n))) { const uri = `data:${f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : 'image/jpeg'};base64,${b64(`assets/ppl/out/${f}`)}`; js = js.split(`../assets/ppl/out/${f}`).join(uri); }
if (/assets\/ppl\//.test(js)) throw new Error('в бандле остался внешний путь к текстурам людей (assets/ppl/)');
js = js.split('../assets/models/man.glb').join(`data:model/gltf-binary;base64,${b64('assets/models/man.glb')}`);
if (/assets\/models\//.test(js)) throw new Error('в бандле остался внешний путь к модели человека (assets/models/)');

if (/<\/script|<\/style|<script|<!--/i.test(js)) throw new Error('в бандле есть недопустимые для inline-скрипта последовательности');

const out = html
  // никаких внешних запросов: шрифт встроен
  .replace(/<link rel="preconnect"[^>]*>\s*/g, () => '')
  .replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>\s*/g, () => '')
  .replace(/<link rel="stylesheet" href="style\.css">\s*/, () => `<style>\n${fontCss}\n${css}\n</style>\n`)
  .replace(/<script type="module" src="main\.js"><\/script>/, () => `<script type="module">\n${js}\n</script>`);

if (/https?:\/\/fonts\./.test(out)) throw new Error('осталась внешняя ссылка на шрифты');
mkdirSync('dist', { recursive: true }); mkdirSync('public', { recursive: true });
writeFileSync('dist/site.html', out);
writeFileSync('public/index.html', out);
// модель дыры лежит рядом с index.html отдельным файлом (main.js: BH_MODEL): компьютеру — полная, телефону — сжатая
mkdirSync('public/models', { recursive: true });
for (const [src, dst] of [['assets/models/bh/bh_full.glb', 'public/models/bh_full.glb'], ['assets/models/bh/bh_hi.glb', 'public/models/bh_mid.glb']]) {
  if (existsSync(src)) { copyFileSync(src, dst); console.log('public/' + dst.slice(7), (readFileSync(dst).length / 1024 / 1024).toFixed(2), 'MB'); }
  else console.log('НЕТ ФАЙЛА', src);
}
// эмбиент дыры — тоже отдельные файлы (main.js/audio.js: AMBIENT)
mkdirSync('public/audio', { recursive: true });
for (const f of readdirSync('assets/audio')) { copyFileSync('assets/audio/' + f, 'public/audio/' + f); console.log('public/audio/' + f, (readFileSync('public/audio/' + f).length / 1024).toFixed(0) + ' KB'); }
console.log('dist/site.html + public/index.html', (out.length / 1024 / 1024).toFixed(2), 'MB');
