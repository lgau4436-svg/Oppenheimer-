// геометрия диска в GLB: радиусы/углы ring2, light3, blackoutside
import { readFileSync, writeFileSync } from 'node:fs';
const f = process.argv[2] || 'assets/models/bh/bh_hi.glb';
const b = readFileSync(f);
const jl = b.readUInt32LE(12), jt = b.readUInt32LE(16);
const j = JSON.parse(b.subarray(20, 20 + jl).toString());
const bin = b.subarray(28 + Math.ceil(jl / 4) * 4);
const mats = j.materials || [];
for (const mi of j.meshes) for (const p of mi.primitives) {
  const m = mats[p.material];
  const name = m ? m.name : '?';
  const acc = j.accessors[p.attributes.POSITION];
  const bv = j.bufferViews[acc.bufferView];
  const off = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const n = acc.count, stride = bv.byteStride || 12;
  const cx = acc.min[0] + (acc.max[0] - acc.min[0]) / 2, cz = acc.min[2] + (acc.max[2] - acc.min[2]) / 2;
  let rmin = 1e9, rmax = 0, ymin = 1e9, ymax = -1e9, above = 0, below = 0, tot = 0;
  const az = new Float64Array(72);
  const r3 = new Float64Array(40);
  for (let i = 0; i < n; i++) {
    const x = bin.readFloatLE(off + i * stride), y = bin.readFloatLE(off + i * stride + 4), z = bin.readFloatLE(off + i * stride + 2 + 4);
    const r = Math.hypot(x - cx, z - cz);
    if (r < rmin) rmin = r; if (r > rmax) rmax = r;
    if (y < ymin) ymin = y; if (y > ymax) ymax = y;
    const a = ((Math.atan2(z - cz, x - cx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
    az[Math.min(71, Math.floor(a * 72))] += r;
    r3[Math.min(39, Math.floor(r / rmax * 40))]++; tot++;
  }
  const hist = Array.from(az).map((v) => (v > 0 ? '#' : '.')).join('');
  console.log(`${String(mi.name).padEnd(24)} mat=${String(name).padEnd(28)} n=${String(n).padStart(6)} r=[${rmin.toFixed(2)}, ${rmax.toFixed(2)}] y=[${ymin.toFixed(2)}, ${ymax.toFixed(2)}] hist72: ${hist}`);
}
