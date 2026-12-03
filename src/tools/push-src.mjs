// Заливает исходники под src/ и HANDOFF.md в корень — одним коммитом через Git Data API. Токен только из GH_TOKEN.
import { readFileSync, readdirSync, statSync } from 'node:fs';
const REPO = 'Oppenheimer-', OWNER = 'lgau4436-svg';
const TOKEN = process.env.GH_TOKEN; if (!TOKEN) { console.error('нет GH_TOKEN'); process.exit(1); }
const H = { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'push-src' };
async function api(path, method = 'GET', body) {
  const r = await fetch(`https://api.github.com${path}`, { method, headers: { ...H, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${text.slice(0, 300)}`);
  return json;
}
const INCLUDE = [
  'index.html', 'style.css', 'content.js', 'audio.js', 'blackhole.js', 'main.js', 'package.json', 'REFERENCES.md', 'serve.py', 'HANDOFF.md',
  'vendor/three.module.js', 'vendor/three.core.js',
  'assets/chalkboard.jpg', 'assets/mesa.jpg', 'assets/pro-wide.jpg', 'assets/pro-eye.jpg', 'assets/field.jpg',
  'assets/fonts/caveat-embedded.css', 'assets/fonts/caveat.css',
  'assets/voice/sample-epilogue.mp3', 'assets/voice/sample-epilogue-2.mp3',
  'tools/build-single.mjs', 'tools/publish-github.mjs', 'tools/push-src.mjs', 'tools/shot17.mjs', 'tools/shot20.mjs', 'tools/shot23.mjs', 'tools/shot24.mjs', 'tools/sweep.mjs', 'tools/lobby.mjs',
];
const head = await api(`/repos/${OWNER}/${REPO}/git/ref/heads/main`);
const commit = await api(`/repos/${OWNER}/${REPO}/git/commits/${head.object.sha}`);
const tree = [];
let total = 0;
for (const f of INCLUDE) {
  const buf = readFileSync(f); total += buf.length;
  const blob = await api(`/repos/${OWNER}/${REPO}/git/blobs`, 'POST', { content: buf.toString('base64'), encoding: 'base64' });
  tree.push({ path: f === 'HANDOFF.md' ? 'HANDOFF.md' : 'src/' + f, mode: '100644', type: 'blob', sha: blob.sha });
  console.log('blob', f, (buf.length / 1024).toFixed(0) + ' KB');
}
const t = await api(`/repos/${OWNER}/${REPO}/git/trees`, 'POST', { base_tree: commit.tree.sha, tree });
const c = await api(`/repos/${OWNER}/${REPO}/git/commits`, 'POST', { message: 'sources v3.0 + HANDOFF', tree: t.sha, parents: [commit.sha] });
await api(`/repos/${OWNER}/${REPO}/git/refs/heads/main`, 'PATCH', { sha: c.sha, force: false });
console.log('залито файлов:', tree.length, 'всего', (total / 1024 / 1024).toFixed(2), 'MB → commit', c.sha.slice(0, 8));
