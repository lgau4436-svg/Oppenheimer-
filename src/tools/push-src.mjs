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
  'index.html', 'style.css', 'content.js', 'audio.js', 'blackhole.js', 'bhmodel.js', 'saturn.js', 'main.js', 'package.json', 'REFERENCES.md', 'serve.py', 'HANDOFF.md',
  'assets/models/bh/bh_lo.glb', 'tools/glb_specgloss.py', 'tools/glbinfo.mjs', 'tools/glbshape.mjs', 'tools/bhtest.html', 'tools/bhshots.mjs', 'tools/bhsite.mjs', 'tools/sheet3.py', 'tools/bin/gltfpack', 'tools/sitetime.mjs', 'tools/bhprobe.mjs', 'tools/bhshadow.mjs', 'tools/bhq.mjs', 'tools/shadererr.mjs', 'tools/satprobe.mjs', 'tools/siteshot.mjs', 'tools/glcmp.mjs', 'tools/childprobe.mjs', 'tools/bhprobe2.mjs', 'tools/glbdisc.mjs', 'tools/cssprobe.mjs',
  'vendor/three.module.js', 'vendor/three.core.js',
  'assets/chalkboard.jpg', 'assets/mesa.jpg', 'assets/pro-wide.jpg', 'assets/pro-eye.jpg', 'assets/field.jpg',
  'assets/fonts/caveat-embedded.css', 'assets/fonts/caveat.css',
  'assets/voice/sample-epilogue.mp3', 'assets/voice/sample-epilogue-2.mp3',
  ...readdirSync('assets/audio').map((f) => 'assets/audio/' + f),   // эмбиент дыры (v4.1)
  'tools/build-single.mjs', 'tools/publish-github.mjs', 'tools/push-src.mjs', 'tools/shot17.mjs', 'tools/shot20.mjs', 'tools/shot23.mjs', 'tools/shot24.mjs', 'tools/sweep.mjs', 'tools/lobby.mjs',
  'tools/hearing-shots.mjs', 'tools/hearing-start-test.mjs', 'serve-hearing.py',
  // 3D-вступление (комната допроса): прототип + библиотека кадра, лица, постобработка из vendor/addons
  'hearing/index.html', 'hearing/main.js', 'hearing/intro.js', 'hearing/scene.js', 'hearing/room.js', 'hearing/man.js', 'hearing/textures.js', 'hearing/timeline.js', 'hearing/faces.js', 'hearing/texpaths.js', 'hearing/README.md',
  'hearing/figure.js', 'hearing/pplpaths.js', 'assets/models/man.glb',   // v4.5: люди из GLB + их текстуры/портреты и инструменты
  ...readdirSync('assets/ppl').filter((f) => f.endsWith('.png')).map((f) => 'assets/ppl/' + f),
  ...readdirSync('assets/ppl/out').filter((f) => /\.(jpg|png|webp)$/.test(f)).map((f) => 'assets/ppl/out/' + f),
  ...readdirSync('assets/ppl/out/src').map((f) => 'assets/ppl/out/src/' + f),
  'tools/face_delight.py', 'tools/neck_fix.py', 'tools/ppl_textures.py', 'tools/intro-phone.mjs', 'tools/freelook.mjs', 'tools/freelook-site.mjs', 'tools/intro-sheet.mjs', 'tools/figshots.mjs', 'tools/domq.mjs', 'tools/shadererr.mjs',
  ...readdirSync('assets/tex').filter((f) => f.endsWith('.jpg')).map((f) => 'assets/tex/' + f),   // PBR-текстуры комнаты, Poly Haven CC0
  'assets/h/robb_face.jpg', 'assets/h/lawyer_face.jpg', 'assets/h/opp_face.jpg',
  ...readdirSync('vendor/addons', { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => 'vendor/addons/' + f),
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
const c = await api(`/repos/${OWNER}/${REPO}/git/commits`, 'POST', { message: 'sources v4.5 (hearing room fixes, free look) + HANDOFF', tree: t.sha, parents: [commit.sha] });
await api(`/repos/${OWNER}/${REPO}/git/refs/heads/main`, 'PATCH', { sha: c.sha, force: false });
console.log('залито файлов:', tree.length, 'всего', (total / 1024 / 1024).toFixed(2), 'MB → commit', c.sha.slice(0, 8));
