// Разбор GLB без three.js: узлы, мировые bbox примитивов, материалы, текстуры, расширения.
// node tools/glbinfo.mjs file.glb
import { readFileSync } from 'node:fs';
const buf = readFileSync(process.argv[2]);
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
const acc = (i) => json.accessors[i];
const fmt = (a) => a.map((v) => +v.toFixed(0)).join(',');

// мировые матрицы узлов ( столбцовые, как в glTF )
const mul = (a, b) => { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r; };
const trs = (n) => {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [tx, ty, tz] = n.translation || [0, 0, 0], [sx, sy, sz] = n.scale || [1, 1, 1];
  const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  return [1 - (yy + zz), xy + wz, xz - wy, 0, xy - wz, 1 - (xx + zz), yz + wx, 0, xz + wy, yz - wx, 1 - (xx + yy), 0, tx, ty, tz, 1];
};
const xf = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
console.log('asset', JSON.stringify(json.asset), 'extUsed', json.extensionsUsed, 'extReq', json.extensionsRequired);
console.log('nodes', json.nodes.length, 'meshes', json.meshes.length, 'materials', json.materials?.length, 'textures', json.textures?.length, 'images', json.images?.length, 'animations', json.animations?.length || 0);
(json.images || []).forEach((im, i) => console.log(' image', i, im.mimeType, im.name || '', 'bv', im.bufferView, json.bufferViews[im.bufferView] ? json.bufferViews[im.bufferView].byteLength : ''));
const scene = json.scenes[json.scene || 0];
const walk = (ni, m, depth) => {
  const n = json.nodes[ni]; const w = mul(m, trs(n));
  if (n.mesh !== undefined) {
    const mesh = json.meshes[n.mesh];
    mesh.primitives.forEach((p, pi) => {
      const a = acc(p.attributes.POSITION); const mat = json.materials[p.material];
      const mn = a.min, mx = a.max; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let c = 0; c < 8; c++) { const q = xf(w, [c & 1 ? mx[0] : mn[0], c & 2 ? mx[1] : mn[1], c & 4 ? mx[2] : mn[2]]); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } }
      const sz = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], ce = [(hi[0] + lo[0]) / 2, (hi[1] + lo[1]) / 2, (hi[2] + lo[2]) / 2];
      const idx = p.indices !== undefined ? acc(p.indices).count : a.count;
      console.log(` ${' '.repeat(depth)}${n.name || 'node' + ni}/${mesh.name}[${pi}] mat=${mat?.name} verts=${a.count} tris=${(idx / 3) | 0} centre=${fmt(ce)} size=${fmt(sz)} attrs=${Object.keys(p.attributes).join('+')} matRef=${mat ? (mat.emissiveFactor ? 'em' + fmt(mat.emissiveFactor) : '') + (mat.alphaMode || '') + (mat.alphaCutoff ?? '') + (mat.extensions ? Object.keys(mat.extensions).join('|') : '') : ''}`);
    });
  }
  (n.children || []).forEach((c) => walk(c, w, depth + 1));
};
scene.nodes.forEach((n) => walk(n, I, 0));
(json.materials || []).forEach((m) => console.log(' material', m.name, JSON.stringify({ bc: m.pbrMetallicRoughness?.baseColorFactor, tex: m.pbrMetallicRoughness?.baseColorTexture, em: m.emissiveFactor, emTex: m.emissiveTexture, ds: m.doubleSided, am: m.alphaMode, ext: m.extensions })));
