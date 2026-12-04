// форма геометрии GLB в мировых координатах: y как функция радиуса и угла (относительно центра C) — по секторам.
// node tools/glbshape.mjs file.glb cx cy cz
import { readFileSync } from 'node:fs';
const buf = readFileSync(process.argv[2]);
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen + 8; const bin = buf.subarray(binStart);
const CT = { 5126: [4, 'readFloatLE'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'], 5121: [1, 'readUInt8'], 5122: [2, 'readInt16LE'] };
const NORM = { 5121: 255, 5123: 65535, 5122: 32767 };
const mul = (a, b) => { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r; };
const trs = (n) => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [tx, ty, tz] = n.translation || [0, 0, 0], [sx, sy, sz] = n.scale || [1, 1, 1];
  const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  return [(1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0, (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0, (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0, tx, ty, tz, 1]; };
const xf = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const C = [+process.argv[3], +process.argv[4], +process.argv[5]];
function positions(p) {
  const a = json.accessors[p.attributes.POSITION], bv = json.bufferViews[a.bufferView]; const [sz, fn] = CT[a.componentType]; const n = a.count; const out = new Array(n); const div = a.normalized ? NORM[a.componentType] : 1;
  const off0 = (bv.byteOffset || 0) + (a.byteOffset || 0);
  for (let i = 0; i < n; i++) { const o = off0 + i * (bv.byteStride || sz * 3); out[i] = [bin[fn](o) / div, bin[fn](o + sz) / div, bin[fn](o + 2 * sz) / div]; }
  return out;
}
const only = process.argv[6] ? new RegExp(process.argv[6]) : null;
const walk = (ni, m) => { const n = json.nodes[ni]; const w = mul(m, trs(n));
  if (n.mesh !== undefined) json.meshes[n.mesh].primitives.forEach((p) => { const mat = json.materials[p.material].name; if (only && !only.test(mat)) return;
    const P = positions(p).map((q) => xf(w, q)); const sect = 12, bins = [0, 230, 300, 400, 600, 800, 1000, 1300, 1700, 2500]; const tbl = {}; let rmax = 0, ymin = 1e9, ymax = -1e9;
    for (const [x0, y0, z0] of P) { const x = x0 - C[0], y = y0 - C[1], z = z0 - C[2]; const r = Math.hypot(x, z); rmax = Math.max(rmax, r); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); const a = Math.atan2(x, z); const s = Math.floor(((a + Math.PI) / (2 * Math.PI)) * sect) % sect; for (let b = 0; b < bins.length - 1; b++) if (r >= bins[b] && r < bins[b + 1]) { const k = b * sect + s; (tbl[k] ||= []).push(y); } }
    console.log(`\n== ${n.name} mat=${mat} verts=${P.length} rMax=${rmax.toFixed(0)} y=${ymin.toFixed(0)}..${ymax.toFixed(0)}  (угол: atan2(x,z), 0° = +z)`);
    let head = 'r-bin    '; for (let s = 0; s < sect; s++) head += `${Math.round(((s + 0.5) / sect) * 360 - 180)}°`.padStart(12); console.log(head);
    for (let b = 0; b < bins.length - 1; b++) { let line = `${bins[b]}-${bins[b + 1]}`.padEnd(9); for (let s = 0; s < sect; s++) { const v = tbl[b * sect + s]; line += (v ? `${(Math.min(...v)).toFixed(0)}..${(Math.max(...v)).toFixed(0)}` : '·').padStart(12); } console.log(line); }
  });
  (n.children || []).forEach((c) => walk(c, w)); };
json.scenes[json.scene || 0].nodes.forEach((n) => walk(n, I));
