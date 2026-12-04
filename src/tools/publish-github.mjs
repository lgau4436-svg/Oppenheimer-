// Публикация сайта (public/index.html → index.html в корне репозитория) + модель дыры (public/models/*.glb → models/)
// одним коммитом через Git Data API. Токен берётся из переменной окружения GH_TOKEN (в файлы не пишется).
// Запуск: REPO=Oppenheimer- GH_TOKEN=github_pat_xxx node tools/publish-github.mjs
// Большие файлы (17 МБ) — только если изменились: сравниваем git-blob sha с текущим деревом.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const FILES = [['public/index.html', 'index.html'], ['public/models/bh_full.glb', 'models/bh_full.glb'], ['public/models/bh_mid.glb', 'models/bh_mid.glb'],
  ['public/audio/hole_nasa.mp3', 'audio/hole_nasa.mp3'], ['public/audio/hole_turn.mp3', 'audio/hole_turn.mp3'], ['public/audio/hole_rumble.mp3', 'audio/hole_rumble.mp3'], ['public/audio/hole_shudder.mp3', 'audio/hole_shudder.mp3']];
const blobSha = (buf) => { const h = createHash('sha1'); h.update(`blob ${buf.length}\0`); h.update(buf); return h.digest('hex'); };

const REPO = process.env.REPO || 'oppenheimer-sky';
const TOKEN = process.env.GH_TOKEN;
if (!TOKEN) { console.error('нет GH_TOKEN'); process.exit(1); }

const H = { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'publish-script' };
async function api(path, method = 'GET', body) {
  const r = await fetch(`https://api.github.com${path}`, { method, headers: { ...H, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${text.slice(0, 300)}`);
  return json;
}

const me = await api('/user');
const owner = me.login;
console.log('пользователь:', owner);

// репозитория может ещё не быть — создаём пустой
let repo;
try { repo = await api(`/repos/${owner}/${REPO}`); }
catch (e) {
  repo = await api('/user/repos', 'POST', { name: REPO, description: 'Внутреннее небо — Роберт Оппенгеймер в собственных словах', private: false, auto_init: false });
  console.log('репозиторий создан');
}
console.log('репозиторий:', repo.html_url);

// пустой репозиторий не принимает git/blobs (409) — сначала «будим» его крошечным файлом через Contents API
let head = null;
try { head = await api(`/repos/${owner}/${REPO}/git/ref/heads/main`); }
catch {
  await api(`/repos/${owner}/${REPO}/contents/.keep`, 'PUT', { message: 'init', content: Buffer.from('').toString('base64') });
  console.log('репозиторий инициализирован');
  head = await api(`/repos/${owner}/${REPO}/git/ref/heads/main`);
}
const commit = await api(`/repos/${owner}/${REPO}/git/commits/${head.object.sha}`);
const rootTree = await api(`/repos/${owner}/${REPO}/git/trees/${commit.tree.sha}`);
const modelsTree = rootTree.tree.find((e) => e.path === 'models');
const existing = { 'index.html': rootTree.tree.find((e) => e.path === 'index.html')?.sha };
if (modelsTree) for (const e of (await api(`/repos/${owner}/${REPO}/git/trees/${modelsTree.sha}`)).tree) existing['models/' + e.path] = e.sha;
const audioTree = rootTree.tree.find((e) => e.path === 'audio');
if (audioTree) for (const e of (await api(`/repos/${owner}/${REPO}/git/trees/${audioTree.sha}`)).tree) existing['audio/' + e.path] = e.sha;

const entries = [];
for (const [src, dst] of FILES) {
  let buf; try { buf = readFileSync(new URL('../' + src, import.meta.url)); } catch { console.log('нет файла — пропускаю:', src); continue; }
  const sha = blobSha(buf);
  if (existing[dst] === sha) { console.log('без изменений:', dst, (buf.length / 1024 / 1024).toFixed(2), 'MB'); entries.push({ path: dst, mode: '100644', type: 'blob', sha }); continue; }
  const t0 = Date.now();
  const blob = await api(`/repos/${owner}/${REPO}/git/blobs`, 'POST', { content: buf.toString('base64'), encoding: 'base64' });
  console.log('blob:', dst, blob.sha.slice(0, 8), (buf.length / 1024 / 1024).toFixed(2), 'MB', ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  entries.push({ path: dst, mode: '100644', type: 'blob', sha: blob.sha });
}

const msg = 'site v4.5 hearing room: even faces, eyes, necks, no haze; free look before the blink ' + new Date().toISOString();
const tree = await api(`/repos/${owner}/${REPO}/git/trees`, 'POST', { base_tree: commit.tree.sha, tree: entries });
const nc = await api(`/repos/${owner}/${REPO}/git/commits`, 'POST', { message: msg, tree: tree.sha, parents: [commit.sha] });
await api(`/repos/${owner}/${REPO}/git/refs/heads/main`, 'PATCH', { sha: nc.sha, force: false });
console.log('залито в main, commit', nc.sha.slice(0, 8));

// GitHub Pages: уже включён вручную (для включения через API нужен administration=write — его не просим).
// Здесь только проверяем статус и печатаем адрес.
try { pages = await api(`/repos/${owner}/${REPO}/pages`, 'GET'); console.log('pages:', pages.html_url, pages.status || ''); }
catch (e) { console.log('pages: статус недоступен ключу — страница включается в Settings → Pages. Адрес: https://' + owner + '.github.io/' + REPO + '/'); }
console.log('GO');
