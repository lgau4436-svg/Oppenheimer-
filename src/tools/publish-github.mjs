// Публикация одного файла (public/index.html → index.html в корне репозитория) через Git Data API
// и включение GitHub Pages. Токен берётся из переменной окружения GH_TOKEN (в файлы не пишется).
// Запуск: REPO=oppenheimer-sky GH_TOKEN=ghp_xxx node tools/publish-github.mjs
import { readFileSync } from 'node:fs';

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

const html = readFileSync(new URL('../public/index.html', import.meta.url));
// пустой репозиторий не принимает git/blobs (409) — сначала «будим» его крошечным файлом через Contents API
try { await api(`/repos/${owner}/${REPO}/git/ref/heads/main`); }
catch {
  await api(`/repos/${owner}/${REPO}/contents/.keep`, 'PUT', { message: 'init', content: Buffer.from('').toString('base64') });
  console.log('репозиторий инициализирован');
}
const blob = await api(`/repos/${owner}/${REPO}/git/blobs`, 'POST', { content: html.toString('base64'), encoding: 'base64' });
console.log('blob:', blob.sha, (html.length / 1024 / 1024).toFixed(2), 'MB');

const msg = 'site ' + new Date().toISOString();
let head;
try { head = await api(`/repos/${owner}/${REPO}/git/ref/heads/main`); } catch { head = null; }

if (head) {
  const commit = await api(`/repos/${owner}/${REPO}/git/commits/${head.object.sha}`);
  const tree = await api(`/repos/${owner}/${REPO}/git/trees`, 'POST', { base_tree: commit.tree.sha, tree: [{ path: 'index.html', mode: '100644', type: 'blob', sha: blob.sha }] });
  const nc = await api(`/repos/${owner}/${REPO}/git/commits`, 'POST', { message: msg, tree: tree.sha, parents: [commit.sha] });
  await api(`/repos/${owner}/${REPO}/git/refs/heads/main`, 'PATCH', { sha: nc.sha, force: false });
} else {
  const tree = await api(`/repos/${owner}/${REPO}/git/trees`, 'POST', { tree: [{ path: 'index.html', mode: '100644', type: 'blob', sha: blob.sha }] });
  const nc = await api(`/repos/${owner}/${REPO}/git/commits`, 'POST', { message: msg, tree: tree.sha });
  await api(`/repos/${owner}/${REPO}/git/refs`, 'POST', { ref: 'refs/heads/main', sha: nc.sha });
}
console.log('файл залит в main');

// GitHub Pages: уже включён вручную (для включения через API нужен administration=write — его не просим).
// Здесь только проверяем статус и печатаем адрес.
try { pages = await api(`/repos/${owner}/${REPO}/pages`, 'GET'); console.log('pages:', pages.html_url, pages.status || ''); }
catch (e) { console.log('pages: статус недоступен ключу — страница включается в Settings → Pages. Адрес: https://' + owner + '.github.io/' + REPO + '/'); }
console.log('GO');
