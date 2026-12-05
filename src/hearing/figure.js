// Люди на допросе — скининговая GLB-модель (Sketchfab «человек мужчина», ww3.art, CC BY 4.0; 59k трис, 28 костей,
// без пальцев и без UV) + «натянутая 2D-картинка»: сгенерированные изображения в облике (в рост спереди/сзади и портрет)
// проецируются на меш планарно (фронтальная плоскость), портрет — на голову. Пальцы (5 × 2 руки) ригсятся прямо
// в рантайме по геометрии кисти: k-means по вершинам пальцев → 3 сустава на палец, веса по длине.
// API совместим с man.js (scene.js/intro.js): group, upper.rotation.x, head (quaternion), headBaseQ, arms, poseArm,
// lookAtWorld, setFirstPerson. Лицом в +z, как и man.js. Модель: 1.77 м, стоит, A-pose.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { MODEL_URL, PPL, SKIN, HAIR, EYE, EYEC } from './pplpaths.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const X_AXIS = new THREE.Vector3(1, 0, 0), Y_AXIS = new THREE.Vector3(0, 1, 0), Z_AXIS = new THREE.Vector3(0, 0, 1);
const Q_AXIS = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
const UP = V3(0, 1, 0);
const HEAD_BONE_PITCH = Math.atan2(0.23, 0.97);   // наклон кости головы (spine006) в bind-позе, rad
const smooth01 = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const smoothstep = (a, b, x) => smooth01((x - a) / (b - a));
export function reach(from, to, L) {
  const d = to.clone().sub(from), len = d.length();
  return len > L * 0.985 ? from.clone().add(d.multiplyScalar(L * 0.985 / len)) : to.clone();
}

/* ───────────── загрузка GLB (один раз; фигуры — клоны) ───────────── */
let GLB = null;
export function loadManGLB(url = MODEL_URL) {
  if (!GLB) GLB = new Promise((res, rej) => new GLTFLoader().load(url, (g) => res(g.scene), undefined, rej));
  return GLB;
}

/* ───────────── анализ кисти: оси, пальцы, суставы, веса (один раз на геометрию) ───────────── */
let RIG = null;
function pca(pts) {
  const c = new THREE.Vector3(); for (const p of pts) c.add(p); c.multiplyScalar(1 / pts.length);
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (const p of pts) { const x = p.x - c.x, y = p.y - c.y, z = p.z - c.z; xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z; }
  const n = pts.length; const M = [[xx / n, xy / n, xz / n], [xy / n, yy / n, yz / n], [xz / n, yz / n, zz / n]];
  const mul = (m, v) => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
  const power = (m, start) => {
    let v = start; for (let i = 0; i < 80; i++) { v = mul(m, v); const l = Math.hypot(...v) || 1; v = [v[0] / l, v[1] / l, v[2] / l]; }
    const l = Math.hypot(...mul(m, v)); return { v, l };
  };
  const a = power(M, [0, 1, 0]);
  // дефляция: M − λ·aaᵀ
  const M2 = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M2[i][j] = M[i][j] - a.l * a.v[i] * a.v[j];
  const b = power(M2, [1, 0, 0]);
  const A = V3(...a.v), B = V3(...b.v), C = new THREE.Vector3().crossVectors(A, B).normalize();
  return { c, A, B, C };
}
export function analyzeRig(root) {
  let thumbPts = null;
  const mesh = root.getObjectByProperty('isSkinnedMesh', true);
  const bones = mesh.skeleton.bones;
  const geo = mesh.geometry; const pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  root.updateMatrixWorld(true);
  const out = { hands: {}, boneNames: bones.map((b) => b.name) };
  for (const side of ['L', 'R']) {
    const hb = bones.find((b) => /^hand[A-Z]?_/.test(b.name) && b.name.startsWith('hand' + side));
    const hi = bones.indexOf(hb);
    const inv = hb.matrixWorld.clone().invert();
    const idx = [], pts = [];
    for (let i = 0; i < pos.count; i++) {
      let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k);
      if (w > 0.5) { idx.push(i); pts.push(V3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(inv)); }
    }
    const { A } = pca(pts);
    const all = new THREE.Vector3(); for (const p of pts) all.add(p); all.multiplyScalar(1 / pts.length);
    if (all.dot(A) < 0) A.negate();                                  // пальцы — от запястья к кончикам
    // оси «поперёк» и «толщина»: PCA по точкам дальше от запястья (кисть без запястья)
    // детерминированная система кисти (в пространстве кости кисти): Y кости смотрит вдоль пальцев в bind-позе (из glbaxes: hand Y ≈ −0.05,−1,0.06),
    // Z кости — к тыльной стороне ладони, X — поперёк. A — из PCA (совпадает с −Y); поперёк = X кости, ортогонализованный к A
    const orth = (v) => v.clone().addScaledVector(A, -v.dot(A)).normalize();
    let Bv = orth(V3(1, 0, 0)), Cv = new THREE.Vector3().crossVectors(A, Bv).normalize();
    if (Bv.lengthSq() < 0.5) { Bv = orth(V3(0, 0, 1)); Cv = new THREE.Vector3().crossVectors(A, Bv).normalize(); }
    // линия суставов пальцев (a_k): ищем, где гистограмма «поперёк» становится 4-горбой (3 промежутка)
    const co = pts.map((p, vi) => ({ a: p.dot(A), b: p.dot(Bv), c: p.dot(Cv), p, vi: idx[vi] }));
    let aK = 0.105;
    for (let ak = 0.07; ak <= 0.135; ak += 0.004) {
      const sel = co.filter((q) => q.a > ak); if (sel.length < 200) continue;
      const bins = new Map(); for (const q of sel) { const k = Math.round(q.b / 0.0015); bins.set(k, (bins.get(k) || 0) + 1); }
      const ks = [...bins.keys()].sort((x, y) => x - y); let gaps = 0, run = 0;
      for (let i = ks[0]; i <= ks[ks.length - 1]; i++) { if (!bins.has(i)) run++; else { if (run >= 2) gaps++; run = 0; } }
      if (gaps >= 3) { aK = ak; break; }
    }
    // пальцы — связные компоненты меша высоко над линией суставов (там пальцы уже разведены), затем каждая
    // вершина выше aK−0.012 приписывается ближайшей оси пальца
    const vi2co = new Map(); co.forEach((q) => vi2co.set(q.vi, q));
    const above = new Set(co.filter((q) => q.a > aK + 0.045).map((q) => q.vi));
    const parent = new Map(); const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
    const union = (x, y) => { x = find(x); y = find(y); if (x !== y) parent.set(x, y); };
    for (const v of above) parent.set(v, v);
    const index = mesh.geometry.index;
    for (let t = 0; t < index.count; t += 3) {
      const a = index.getX(t), b = index.getX(t + 1), c = index.getX(t + 2);
      if (above.has(a) && above.has(b) && above.has(c)) { union(a, b); union(a, c); }
    }
    const comps = new Map(); for (const v of above) { const r = find(v); if (!comps.has(r)) comps.set(r, []); comps.get(r).push(v); }
    let big = [...comps.values()].filter((c) => c.length > 12).sort((x, y) => y.length - x.length);
    if (big.length < 4) throw new Error('fingers not separated: ' + big.length + ' sizes ' + big.map((c) => c.length + '@' + (c.reduce((u, vi) => u + vi2co.get(vi).a, 0) / c.length).toFixed(3)).join(','));
    big.length = 4;
    const cen = big.map((c) => { const v = V3(0, 0, 0); for (const vi of c) v.add(vi2co.get(vi).p); return v.multiplyScalar(1 / c.length); });
    // большой палец ниже линии aK+0.045 — берём вершины, далёкие от осей четырёх пальцев
    const fax = big.map((c) => { const P = c.map((vi) => vi2co.get(vi).p); const r = pca(P); if (r.A.dot(A) < 0) r.A.negate(); return { c: r.c, d: r.A }; });
    const far = co.filter((q) => { if (q.a < aK - 0.005 || q.a > aK + 0.09) return false; for (const f of fax) { const v = q.p.clone().sub(f.c), al = v.dot(f.d); if (Math.hypot(v.x - al * f.d.x, v.y - al * f.d.y, v.z - al * f.d.z) < 0.016) return false; } return true; });
    const thumbSet = new Set();
    // из «далёких» вершин берём связную компоненту (большой палец + его основание), остальное — края ладони
    const farSet = new Set(far.map((q) => q.vi)); const fp = new Map(); const ffind = (x) => { while (fp.get(x) !== x) { fp.set(x, fp.get(fp.get(x))); x = fp.get(x); } return x; };
    for (const v of farSet) fp.set(v, v);
    for (let t = 0; t < index.count; t += 3) { const a = index.getX(t), b = index.getX(t + 1), c = index.getX(t + 2); if (farSet.has(a) && farSet.has(b) && farSet.has(c)) { const ra = ffind(a), rb = ffind(b), rc = ffind(c); fp.set(ra, rb); fp.set(rb, rc); } }
    const fcomps = new Map(); for (const v of farSet) { const r = ffind(v); if (!fcomps.has(r)) fcomps.set(r, []); fcomps.get(r).push(v); }
    const fbigs = [...fcomps.values()].filter((c) => c.length >= 30).sort((x, y) => y.length - x.length);
    // большой палец — «далёкая» компонента, центроид которой дальше всего от центроидов пальцев (в плоскости b–c)
    const fc = cen.slice(0, 4);
    const d2f = (c) => Math.min(...fc.map((f) => { const u = c.clone().sub(f); return u.x * u.x + u.z * u.z; }));
    const fbig = fbigs.slice().sort((x, y) => d2f(cenOf(y)) - d2f(cenOf(x)))[0];
    if (!fbig || fbig.length < 40) throw new Error('thumb not found: ' + (fbig ? fbig.length : 0));
    function cenOf(c) { return c.reduce((v, vi) => v.add(vi2co.get(vi).p), V3(0, 0, 0)).multiplyScalar(1 / c.length); }
    big.push(fbig); fbig.forEach((vi) => thumbSet.add(vi));
    cen.push(cenOf(fbig));
    // порядок пальцев: 0 = указательный (ближайший к большому) … 3 = мизинец. Ось W — PCA центров четырёх пальцев
    const { A: W } = pca(cen.slice(0, 4));
    const others = [0, 1, 2, 3].sort((k, l) => cen[k].dot(W) - cen[l].dot(W));
    const dEnd0 = Math.abs(cen[others[0]].dot(W) - cen[4].dot(W)), dEnd1 = Math.abs(cen[others[3]].dot(W) - cen[4].dot(W));
    if (dEnd1 < dEnd0) others.reverse();
    const order = [...others, 4];
    const thumbSide = Math.sign(cen[4].dot(W) - cen[others[1]].dot(W)) || 1;
    // нормаль ладони: большой палец лежит на ладонной стороне, его смещение от линии пальцев (ортогонально A) и есть
    // направление «к ладони». Если смещение почти вдоль линии пальцев (большой палец отведён в плоскости ладони) — берём ±X кости кисти
    const meanF = cen[others[0]].clone().add(cen[others[1]]).add(cen[others[2]]).add(cen[others[3]]).multiplyScalar(0.25);
    // линия пальцев — вдоль локальной Z кости кисти, ось A — вдоль Y, значит нормаль ладони — ±X; знак — в сторону большого пальца
    const tSign = Math.sign(cen[4].x - meanF.x) || (side === 'L' ? 1 : -1);
    const palm = orth(V3(tSign, 0, 0));
    // ОСИ ПАЛЬЦЕВ, два прохода. Кончики известны (компоненты выше aK+0.045). 1) начальная ось = A через центроид кончика,
    // основание — на плоскости суставов a = aK+0.004. 2) берём вершины в 1.1 см от этого отрезка (от aK−0.01 до кончика),
    // PCA по ним → уточнённая ось (со сведением пальцев), основание — пересечение с плоскостью суставов.
    const segDist = (p, b0, d, len) => { const v = p.clone().sub(b0); const t = v.dot(d); const tc = Math.max(-0.01, Math.min(len, t)); return { t, d: Math.hypot(v.x - tc * d.x, v.y - tc * d.y, v.z - tc * d.z) }; };
    const planeBase = (c, d) => c.clone().addScaledVector(d, ((aK + 0.004) - c.dot(A)) / d.dot(A));
    const fingers = [];
    for (let f = 0; f < 4; f++) {
      const c = cen[order[f]];                                           // order: 0 = указательный … 3 = мизинец (компоненты big — в порядке размера)
      let dA = A.clone(), base = planeBase(c, dA), len = Math.max(0.05, c.clone().sub(base).dot(dA) + 0.02);
      for (let pass = 0; pass < 2; pass++) {
        const P = co.filter((q) => segDist(q.p, base, dA, len).d < 0.011).map((q) => q.p);
        if (P.length < 60) break;
        const r = pca(P); dA = r.A.clone(); if (dA.dot(A) < 0) dA.negate();
        if (dA.dot(A) < 0.8) dA = A.clone();                        // защита от улетевшей PCA: палец не может отклоняться >37°
        base = planeBase(r.c, dA);
        let tip = -1e9; for (const p of P) tip = Math.max(tip, p.clone().sub(base).dot(dA));
        len = tip;
      }
      const pz = palm.clone().addScaledVector(dA, -palm.dot(dA)).normalize();                                                  // нормаль ладони, ⟂ пальцу
      const curl = new THREE.Vector3().crossVectors(pz, dA).normalize();                                                  // ось сгиба = Z × X
      fingers.push({ dir: dA, base, len, curl, palm: pz, isThumb: false });
    }
    // большой палец: полоса «внутренняя кость ладони + большой палец» — вершины с a∈[−0.005,0.135] по ту сторону от пальцев
    // (b·side > 1.8 см, side = знак (b блоба − среднее b оснований пальцев)). Ось — PCA полосы (+a), основание — на плоскости a = 0.01
    {
      const sideSign = Math.sign(cen[4].x - (fingers[0].base.x + fingers[1].base.x + fingers[2].base.x + fingers[3].base.x) / 4) || 1;
      let P = co.filter((q) => q.a > -0.005 && q.a < 0.135 && q.b * sideSign > 0.018).map((q) => q.p);
      if (thumbPts && thumbPts.n > P.length * 1.3) P = thumbPts.P.map((q) => q.clone().multiply(V3(-1, 1, 1)));
      else thumbPts = { n: P.length, P };
      const r = pca(P); let dA = r.A.clone(); if (dA.dot(A) < 0) dA.negate();
      if (dA.dot(A) < 0.8) dA = A.clone();
      let tip = -1e9; for (const p of P) tip = Math.max(tip, p.clone().sub(r.c).dot(dA));
      const tipP = r.c.clone().addScaledVector(dA, tip);
      const base = r.c.clone().addScaledVector(dA, ((0.012) - r.c.dot(A)) / dA.dot(A));
      const len = tipP.clone().sub(base).dot(dA);
      const pz = palm.clone().addScaledVector(dA, -palm.dot(dA)).normalize();
      const curl = new THREE.Vector3().crossVectors(pz, dA).normalize();
      fingers.push({ dir: dA, base, len, curl, palm: pz, isThumb: true });
    }
    // КАРТА: вершина → ближайшая ось (из пяти), если она не дальше 1.1 см и не позади основания; компонента большого пальца — ему
    const weights = new Map();
    for (const q of co) {
      if (thumbSet.has(q.vi)) { weights.set(q.vi, { f: 4, k: 1 }); continue; }
      let bf = -1, bd = 1e9;
      for (let f = 0; f < 5; f++) { const F = fingers[f]; const sd = segDist(q.p, F.base, F.dir, F.len); if (sd.d < bd) { bd = sd.d; bf = f; } }
      // плавный спад к краю пальца: 1 при d ≤ 0.6 см → 0 при d ≥ 1.4 см (иначе соседние вершины ладони рвут треугольники)
      if (bf >= 0 && bd < 0.014) weights.set(q.vi, { f: bf, k: 1 - smoothstep(0.006, 0.014, bd) });
    }
    const dbg = fingers.map((F, f) => { let n = 0; for (const [, w] of weights) if (w.f === f) n++; return n; });
    // суставы (в локальных координатах кости кисти) и кадры поворота
    const joints = [];   // [{parent, pos, quat, len, finger}]
    const vweights = new Map(); // vertex index → { j: [i0,i1,(i2)], s }
    for (let f = 0; f < 5; f++) {
      const F = fingers[f];
      const fr = f === 4 ? [0.3, 0.62] : [0, 0.42, 0.75];
      // базовый поворот кости: её локальная ось Y должна смотреть вдоль пальца (dir). Кость лежит в плоскости (dir, curl):
      // rotation.z = −90° переводит Y→X, поэтому X-компонента базиса = dir, Z = palm, X·Y×Z = правая тройка
      const frame = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F.dir, F.curl, F.palm));
      const idxs = [];
      for (let j = 0; j < fr.length; j++) {
        idxs.push(joints.length);
        joints.push({ joint: j, parent: j === 0 ? -1 : idxs[j - 1], pos: F.base.clone().addScaledVector(F.dir, fr[j] * F.len), quat: frame, len: (j + 1 < fr.length ? fr[j + 1] : 1) * F.len - fr[j] * F.len, finger: f });
      }
      for (const [vi, w] of weights) if (w.f === f) {
        const p = vi2co.get(vi).p; const s = Math.max(0, Math.min(1, p.clone().sub(F.base).dot(F.dir) / F.len));
        vweights.set(vi, { j: idxs, s, k: w.k });
      }
    }
    out.hands[side] = { hi, aK, joints, weights: vweights, axis: A, palm, thumbSide, thumbN: big[4].length, thumb: fingers[4] };
  }
  return out;
}

/* ───────────── применить риг пальцев к клону ───────────── */
function applyFingerRig(root, rig, geoSrc) {
  const mesh = root.getObjectByProperty('isSkinnedMesh', true);
  const bones = mesh.skeleton.bones.slice();
  const inverses = mesh.skeleton.boneInverses.map((m) => m.clone());
  const geo = mesh.geometry; const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const nsi = new Uint16Array(si.array.length), nsw = new Float32Array(sw.array.length);
  nsi.set(si.array); nsw.set(sw.array);
  for (const side of ['L', 'R']) {
    const H = rig.hands[side];
    const handBone = bones[H.hi];
    const base = bones.length;
    const newBones = H.joints.map(() => new THREE.Bone());
    H.joints.forEach((J, i) => {
      const b = newBones[i]; b.name = `finger${side}_${J.finger}_${J.joint}`;
      const parent = J.parent < 0 ? handBone : newBones[J.parent];
      parent.add(b);
      if (J.parent < 0) { b.position.copy(J.pos); b.quaternion.copy(J.quat); b.userData.restQ = b.quaternion.toArray(); }
      else { b.position.set(H.joints[J.parent].len, 0, 0); b.quaternion.identity(); }   // дочерний сустав — вдоль локальной X (ось пальца)
    });
    bones.push(...newBones);
    root.updateMatrixWorld(true);
    // IBM новых костей — в том же пространстве, что у исходных костей: IBM_i = M·World_i⁻¹, M = IBM_кисти·World_кисти
    const M = inverses[H.hi].clone().multiply(handBone.matrixWorld);
    for (const b of newBones) inverses.push(M.clone().multiply(b.matrixWorld.clone().invert()));
    for (const [vi, w] of H.weights) {
      const s = w.s, k = w.k === undefined ? 1 : w.k;                 // k — плавный край пальца
      const h = 1 - smoothstep(0.0, 0.16, s);                        // у основания — кость кисти
      const w3 = smoothstep(0.66, 0.80, s), w2 = smoothstep(0.30, 0.46, s) * (1 - w3), w1 = (1 - w2 - w3);
      const m = w.j.length;
      // исходные веса: доля кисти → пальцам, остальное (предплечье) — к кисти
      let hw = 0; for (let k = 0; k < 4; k++) if (si.getComponent(vi, k) === H.hi) hw += sw.getComponent(vi, k);
      const rest = 1 - hw;
      const nw = [];
      const J = (k) => base + w.j[k];                       // глобальный индекс новой кости
      const fk = (1 - h) * hw * k;                                    // доля пальцевых костей
      if (m === 3) nw.push([J(0), w1 * fk], [J(1), w2 * fk], [J(2), w3 * fk]);
      else nw.push([J(0), (1 - smoothstep(0.45, 0.6, s)) * fk], [J(1), smoothstep(0.45, 0.6, s) * fk]);
      nw.push([H.hi, hw - fk + rest]);
      nw.sort((a, b) => b[1] - a[1]);
      for (let k = 0; k < 4; k++) { nsi[vi * 4 + k] = nw[k] ? nw[k][0] : 0; nsw[vi * 4 + k] = nw[k] ? nw[k][1] : 0; }
    }
  }
  const g = geo.clone();
  g.setAttribute('skinIndex', new THREE.BufferAttribute(nsi, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(nsw, 4));
  const skeleton = new THREE.Skeleton(bones, inverses);
  return { g, skeleton, mesh };
}

/* ───────────── материал: планарная проекция «2D-картинки» + портрет на голову ───────────── */
const BODY = { x0: -0.322, x1: 0.334, y0: -0.018, y1: 1.755 };
const HEAD = { x0: -0.125, x1: 0.125, y0: 1.49, y1: 1.86 };
function headMaskAttr(geo, bones) {
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const names = bones.map((b) => b.name);
  const hi = names.findIndex((n) => /spine006/.test(n));
  const a = new Float32Array(si.count);
  for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k); a[i] = w; }
  geo.setAttribute('aHead', new THREE.BufferAttribute(a, 1));
}
function figureMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide });   // v4.9.2: DoubleSide ВСЕМ фигурам — у Лоу (голова развёрнута) треугольники глазниц после скиннинга back-facing, с FrontSide отсекались → сквозь глазницу было видно окно («белые щели»). v4.5: 0.72 → 0.9 — меньше блика на лице/белках
  m.envMapIntensity = 0.45;                                        // v4.5: серая дымка на плечах — отражение env-карты (RoomEnvironment) верхними гранями костюма
  const blink = { value: 0 }; m.userData.blink = blink;          // 0 — глаза открыты, 1 — закрыты (морг: 2D-приём на портрете)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBlink = blink;
    sh.uniforms.uFront = { value: tex.front }; sh.uniforms.uBack = { value: tex.back }; sh.uniforms.uFace = { value: tex.face };
    sh.uniforms.uSkin = { value: tex.skin || new THREE.Color(0xc9a089) };
    sh.uniforms.uHair = { value: tex.hair || new THREE.Color(0x3a3028) };
    sh.uniforms.uEye = { value: tex.eye || new THREE.Color(0x4a3220) };   // v4.6: цвет радужки (pplpaths.EYE)
    sh.uniforms.uEyeC = { value: tex.eyec || new THREE.Vector3(0.14, 0.14, 0.446) };   // v4.9: (полу-IPD левого, полу-IPD правого, v зрачков) — pplpaths.EYEC
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aHead; attribute float aHand;
        varying vec2 vUvB; varying vec2 vUvH; varying vec3 vNObj; varying float vHead; varying float vHand; varying float vNeck;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vUvB = vec2((position.x - (${BODY.x0})) / (${BODY.x1 - BODY.x0}), (position.y - (${BODY.y0})) / (${BODY.y1 - BODY.y0}));
        vUvH = vec2((position.x - (${HEAD.x0})) / (${HEAD.x1 - HEAD.x0}), (position.y - (${HEAD.y0})) / (${HEAD.y1 - HEAD.y0}));
        vNObj = normal; vHead = aHead; vHand = aHand;
        float rMaxN = mix(0.097, 0.10, smoothstep(0.0, 0.15, vUvH.y));    // v4.6: шея — от воротника (v ≈ −0.012 = 1.486 м) до челюсти (v~0.3 = 1.60 м), радиус меша 0.07–0.11 (замер)
        vNeck = smoothstep(-0.045, -0.012, vUvH.y) * (1.0 - smoothstep(0.22, 0.30, vUvH.y)) * (1.0 - smoothstep(rMaxN - 0.008, rMaxN + 0.004, length(position.xz)));   // v4.6: красим до самого воротника (в переходе 1.49–1.503 был виден увеличенный тёмный срез тело-текстуры — «грязная» полоса); радиус у низа 0.097 — трапеции плеч не задеваем   // низ — строго от 1.49 м: трапеции плеч (y 1.47–1.49, r 0.08–0.17) не красим (иначе «персиковая» дымка на пиджаке)   // v4.5: шея меша r 0.07–0.10 (замер) — красим всю, до подбородка   // шея: по высоте и по радиусу от оси (плечи/воротник дальше)`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uFront, uBack, uFace; uniform vec3 uSkin, uHair, uEye, uEyeC; uniform float uBlink; varying vec2 vUvB; varying vec2 vUvH; varying vec3 vNObj; varying float vHead; varying float vHand; varying float vNeck;
        float gFaceW = 0.0; vec2 gFaceUv = vec2(0.5);   // v4.5: uv портрета и вес лица — из них строим рельеф (bump) в normal_fragment_maps
        vec3 perturbNormalArb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
          vec3 vSigmaX = normalize(dFdx(surf_pos.xyz)); vec3 vSigmaY = normalize(dFdy(surf_pos.xyz)); vec3 vN = surf_norm;
          vec3 R1 = cross(vSigmaY, vN); vec3 R2 = cross(vN, vSigmaX); float fDet = dot(vSigmaX, R1) * faceDirection;
          vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2); return normalize(abs(fDet) * surf_norm - vGrad);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += gLidAdd;`)   // закрытые веки: чуть «самосвечения» кожи — в тени глазницы читаются кожей, а не дырой
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gFaceW > 0.05) {                   // рельеф лица из портрета (нос, морщины, глазницы): без него фото на голове — «маска».
          // градиент — по текстуре (соседние тексели), а не dFdx по экрану: у увеличенной текстуры производная рвётся на каждом текселе → «сетка»
          vec2 tx = vec2(1.5 / 640.0, 1.5 / 947.0);
          float hL = dot(texture2D(uFace, gFaceUv - vec2(tx.x, 0.0)).rgb, vec3(0.3, 0.59, 0.11)), hR = dot(texture2D(uFace, gFaceUv + vec2(tx.x, 0.0)).rgb, vec3(0.3, 0.59, 0.11));
          float hD = dot(texture2D(uFace, gFaceUv - vec2(0.0, tx.y)).rgb, vec3(0.3, 0.59, 0.11)), hU = dot(texture2D(uFace, gFaceUv + vec2(0.0, tx.y)).rgb, vec3(0.3, 0.59, 0.11));
          vec2 g = vec2((hR - hL) / (2.0 * tx.x), (hU - hD) / (2.0 * tx.y));
          vec2 dH = vec2(dot(g, dFdx(gFaceUv)), dot(g, dFdy(gFaceUv))) * (0.0006 * smoothstep(0.1, 0.5, gFaceW));
          normal = perturbNormalArb(-vViewPosition, normal, dH, faceDirection);
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 gLidAdd = vec3(0.0);
        {
          vec3 cf = texture2D(uFront, vUvB).rgb;
          vec3 cb = texture2D(uBack, vec2(1.0 - vUvB.x, vUvB.y)).rgb;
          float k = smoothstep(-0.35, 0.35, vNObj.z);
          diffuseColor.rgb = mix(cb, cf, k);
          // кисти: проекция плоская, при сгибе пальцы уходят из зоны кожи — подменяем цвет фиксированным тоном кожи
          {                                        // кисти: не плоский «цвет-запас», а кожа с фактурой (поры + мраморность), v4.5
            float hn = fract(sin(dot(floor(vUvB * vec2(1100.0, 2000.0)), vec2(12.9898, 78.233))) * 43758.5453);
            float mn = 0.5 + 0.5 * sin(vUvB.x * 160.0 + sin(vUvB.y * 260.0) * 2.0 + hn * 0.6);
            vec3 skinCol = uSkin * (0.93 + 0.07 * hn) * (0.95 + 0.05 * mn);
            diffuseColor.rgb = mix(diffuseColor.rgb, skinCol, smoothstep(0.5, 0.8, vHand));
          }
          // голова: волосы — верхняя полоса портрета (чистые волосы), растянутая вниз по затылку и вискам;
          // планарная проекция тела на затылке смазана (голова там ~100 px). Цвет-запас — uHair
          vec3 neckCol = (texture2D(uFace, vec2(0.3, 0.36)).rgb + texture2D(uFace, vec2(0.7, 0.36)).rgb + texture2D(uFace, vec2(0.5, 0.3)).rgb) / 3.0;   // v4.5: ровный тон кожи — щёки/подгубье (один тексель (0.5,0.6) попадал в тень переносицы → бурая шея)
          if (vHead > 0.35) {
            float hk = clamp(smoothstep(0.15, -0.2, vNObj.z) + smoothstep(0.62, 0.72, vUvH.y) * (1.0 - smoothstep(0.3, 0.6, vNObj.z)), 0.0, 1.0) * smoothstep(0.35, 0.6, vHead);   // v4.7: 0.44→0.62 — «дуга волос» на лбу над очками была на уровне бровей
            float hv = 0.9 + 0.1 * clamp((vUvH.y - 0.45) / 0.35, 0.0, 1.0);
            vec4 hs = texture2D(uFace, vec2(vUvH.x, hv));
            // фактура волос: яркость планарной проекции затылка (там волосы, хоть и размытые) модулирует цвет; полоса портрета — где она непрозрачна
            float hl = dot(cb, vec3(0.3, 0.59, 0.11));
            vec3 hairCol = uHair * (0.32 + 0.8 * hl);   // v4.6: темнее (v4.5 «0.38+0.9·hl» — «седина», 0.45+1.3·hl — «лысина»); v4.5: темнее (0.45+1.3·hl под верхним светом читался как лысина)
            hairCol = mix(hairCol, hs.rgb, hs.a * 0.8);
            diffuseColor.rgb = mix(diffuseColor.rgb, hairCol, hk);
            // лицо и бока головы — портрет, u обрезан по эллипсу альфы (край «растягивается» на бок головы): без шва между лицом и боком
            float V = (0.5 - vUvH.y) * 2.0;
            float um = 0.96 * sqrt(max(0.0, 1.304 - (V + 0.42) * (V + 0.42)));   // эллипс альфы: u² + (v+0.42)² ≤ 1.304
            vec2 fUv = vec2(clamp(vUvH.x, 0.5 - 0.5 * um, 0.5 + 0.5 * um), vUvH.y);
            vec4 f = texture2D(uFace, fUv);
            float inb = step(0.0, vUvH.x) * step(vUvH.x, 1.0) * step(0.0, vUvH.y) * step(vUvH.y, 1.0);
            float fw = f.a * smoothstep(-0.2, 0.3, vNObj.z) * inb * smoothstep(0.35, 0.6, vHead) * (1.0 - hk);
            // морг: веко накрывает глаз сверху вниз. Глаза на портрете: u = 0.37/0.63 (IPD 6.5 см), v = 0.446 (1.655 м)
            if (uBlink > 0.002 && fw > 0.05) {
              // v4.6: веко при морге — обычная кожа (без «самосвечения»: светящаяся белая щель и была дефектом «белки»),
              // цвет — кожа под глазом (не переносица: у Робба там оправа), форма = тот же эллипс, что и раскрытие глаза (0.076×0.029),
              // тёмная линия ресниц — тонкая (0.002 по v) и только по кромке века
              vec3 fc = f.rgb;
              for (int e = 0; e < 2; e++) {
                vec2 c = e == 0 ? vec2(0.5 - uEyeC.x, uEyeC.z) : vec2(0.5 + uEyeC.y, uEyeC.z);
                vec2 d = (vUvH - c) / vec2(0.80 * (e == 0 ? uEyeC.x : uEyeC.y), 0.026);
                float em = 1.0 - smoothstep(0.85, 1.0, dot(d, d));
                float edge = c.y + 0.029 * (1.0 - 2.0 * uBlink);
                float cov = em * smoothstep(edge - 0.004, edge + 0.004, vUvH.y);
                vec3 sk = texture2D(uFace, vec2(c.x, c.y - 0.085)).rgb * (0.92 + 0.14 * smoothstep(c.y - 0.03, c.y + 0.03, vUvH.y));
                float line = em * smoothstep(edge - 0.0045, edge - 0.0025, vUvH.y) * (1.0 - smoothstep(edge - 0.0025, edge - 0.0005, vUvH.y));
                fc = mix(fc, sk, cov);
                fc = mix(fc, sk * 0.45, line);
              }
              f.rgb = fc;
            }
            // v4.6: глаза. uFace — sRGB8-текстура, в шейдере значения ЛИНЕЙНЫЕ: белок ≈ 0.13, кожа ≈ 0.19 — по яркости не отделить;
            // отделяем по насыщенности: кожа тёплая ((r−b)/L ≈ 0.8), белок почти серый (≈ 0.2). Белок — слоновая кость, темнее кожи века,
            // радужка — цвет uEye (радиус 18 px портрета), зрачок чёрный, сверху тень верхнего века; под моргом (веко = кожа) не красим.
            // Центры глаз u 0.37/0.63, v 0.446 (как в морге), раскрытие ≈ 100×56 px
            float eH = vUvH.x < 0.5 ? uEyeC.x : uEyeC.y;
            vec2 ec = vec2(0.5 + (vUvH.x < 0.5 ? -eH : eH), uEyeC.z);
            vec2 ed = (vUvH - ec) / vec2(0.80 * eH, 0.026);
            float em2 = 1.0 - smoothstep(0.85, 1.0, dot(ed, ed));         // раскрытие глаза (эллипс по зрачкам портрета)
            float eyeW = 0.0;
            if (em2 > 0.001) {
              // v4.8/v4.9: радужка и зрачок — ПРОЦЕДУРНО (круг по uv, без textureLod/веток: на iOS textureLod давал белый овал).
              // Текстура — белок/веки/ресницы; белок в раскрытии притемняем до уровня кожи (иначе на iPhone «светится» белым)
              float edge = ec.y + 0.021 * (1.0 - 2.0 * uBlink);                 // v4.9a: ec — vec2 (было ec.z → шейдер не компилировался, фигуры исчезли)
              eyeW = em2 * (1.0 - smoothstep(edge - 0.004, edge + 0.004, vUvH.y));
              vec2 px = vec2((vUvH.x - ec.x) * 640.0, (vUvH.y - ec.y) * 947.0);   // пиксели портрета
              float ir = length(px);
              float irisT = 1.0 - smoothstep(13.0, 16.0, ir);                    // v4.9.2: радужка r ≈ 15 px (12 мм на проекции 25 см/640 px)
              float limb = smoothstep(8.0, 15.0, ir);                            // темнее к лимбу
              float pupT = 1.0 - smoothstep(5.0, 7.0, ir);                       // зрачок r ≈ 6 px
              float glint = 1.0 - smoothstep(1.0, 3.5, length(px - vec2(-5.0, -5.0)));   // блик слева-сверху
              float skinL = max(0.02, dot(texture2D(uFace, vec2(ec.x, ec.y - 0.085)).rgb, vec3(0.3, 0.59, 0.11)));   // кожа под глазом
              float eL = dot(f.rgb, vec3(0.3, 0.59, 0.11));
              float sclK = smoothstep(skinL * 0.9, skinL * 1.4, eL) * (1.0 - irisT);   // светлее кожи на >40 % — считаем белком
              vec3 eye = mix(f.rgb, vec3(min(eL, skinL * 1.15)) * vec3(1.0, 0.97, 0.93), sclK * 0.85);
              eye = mix(eye, uEye * (1.30 - 0.70 * limb), irisT);
              eye = mix(eye, vec3(0.012), pupT);
              eye = mix(eye, vec3(0.55), glint * 0.7);
              eye *= 1.0 - 0.25 * smoothstep(-0.004, 0.024, vUvH.y - ec.y);     // тень верхнего века
              f.rgb = mix(f.rgb, eye, eyeW);
            }
            float fwE = max(fw, eyeW);                                                 // внутри глаза альфа-дыры портрета не показываем
            diffuseColor.rgb = mix(diffuseColor.rgb, f.rgb, fwE);
            gFaceUv = vec2(clamp(vUvH.x, 0.5 - 0.5 * um, 0.5 + 0.5 * um), vUvH.y); gFaceW = fw * (1.0 - uBlink * 0.6) * (1.0 - eyeW);   // веко и раскрытие глаза — без рельефа из портрета: градиент «радужка/белок» ломал нормаль → «щели» вместо глаз
            // бока головы (скулы-уши), где портрета нет — планарная проекция тела даёт смаз: красим кожей (цвет с портрета, носогубная область), чуть темнее. v4.6: и за эллипсом портрета (outE) — вертикальные полосы «растянутого» края
            vec3 side = neckCol * 0.85;
            float sm2 = smoothstep(0.6, 0.8, vHead) * (1.0 - hk) * (1.0 - fw) * smoothstep(-0.6, 0.2, vNObj.z) * smoothstep(0.26, 0.36, vUvH.y);   // v4.8: 0.35→0.6 — плечи (вес головы <0.6) кожей не красим   // v4.7: только выше подбородка — иначе кожа «текла» на воротник/плечи
            float outE = smoothstep(0.0, 0.10, abs(vUvH.x - 0.5) - 0.5 * um) * smoothstep(0.26, 0.36, vUvH.y) * smoothstep(0.6, 0.8, vHead);
            sm2 = clamp(sm2 + outE, 0.0, 1.0);
            diffuseColor.rgb = mix(diffuseColor.rgb, side, sm2);
          }
          // шея и линия челюсти (vHead там ~0 — кость шеи; ниже эллипса портрета, выше воротника): проекция тела даёт красные полосы — красим кожей
          diffuseColor.rgb = mix(diffuseColor.rgb, neckCol * 0.82, vNeck * smoothstep(0.6, 0.8, vHead));   // v4.8: шея — только на кости головы
        }`);
  };
  m.customProgramCacheKey = () => 'figure';
  return m;
}

/* ───────────── фигура ───────────── */
export async function makeFigure(opts) {
  const tpl = await loadManGLB();
  if (!RIG) RIG = analyzeRig(tpl);
  const root = SkeletonUtils.clone(tpl);
  const { g, skeleton } = applyFingerRig(root, RIG);
  // классификация «рука» (для первого лица): веса на костях рук/кистей/пальцев
  const bones = skeleton.bones;
  const armIdx = new Set(), handIdx = new Set(); bones.forEach((b, i) => { if (/upper_arm|forearm|hand|finger/.test(b.name)) armIdx.add(i); if (/^hand|finger/.test(b.name)) handIdx.add(i); });
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const aArm = new Float32Array(si.count), aHand = new Float32Array(si.count);
  const py = g.attributes.position;
  for (let i = 0; i < si.count; i++) { let w = 0, hw = 0; for (let k = 0; k < 4; k++) { const bi = si.getComponent(i, k); if (armIdx.has(bi)) w += sw.getComponent(i, k); if (handIdx.has(bi)) hw += sw.getComponent(i, k); } aArm[i] = w; const y = py.getY(i); aHand[i] = hw * (1 - smoothstep(0.835, 0.875, y)); }   // выше запястья (манжета) — не красим
  g.setAttribute('aArm', new THREE.BufferAttribute(aArm, 1)); g.setAttribute('aHand', new THREE.BufferAttribute(aHand, 1));
  // голова — жёстко: вершины выше 1.555 (модель) целиком на кости головы. Иначе при повороте головы (адвокат смотрит на нас,
  // повернув её на ~90°) челюсть с весами на шее «плывёт» и лицо кривляется. Шея (1.50–1.555) остаётся плавной
  const hiHead = bones.findIndex((b) => /spine006/.test(b.name));
  for (let i = 0; i < si.count; i++) if (py.getY(i) >= 1.555) { si.setXYZW(i, hiHead, 0, 0, 0); sw.setXYZW(i, 1, 0, 0, 0); }
  si.needsUpdate = sw.needsUpdate = true;
  headMaskAttr(g, bones);
  const mesh = root.getObjectByProperty('isSkinnedMesh', true);
  const oldParent = mesh.parent; oldParent.remove(mesh);
  const mat = figureMaterial(opts.tex);
  const sm = new THREE.SkinnedMesh(g, mat); sm.castShadow = true; sm.receiveShadow = true; sm.frustumCulled = false;
  sm.bind(skeleton, new THREE.Matrix4());
  oldParent.add(sm);
  // v4.6: первое лицо — отдельный меш ТОЛЬКО из треугольников рук (aArm ≥ 0.05 у всех трёх вершин): без «увода» скрытых вершин
  // на y = −50 (растянутые треугольники от плеча вниз + ветка в вершинном шейдере: на телефоне (v4.5) кисть при обзоре пропадала,
  // рукав оставался). Тело в первом лице — только как отбрасыватель тени (цвет и глубину не пишет)
  const ia = g.index.array, armTris = [], legTris = [];
  const isLeg = (i) => aArm[i] < 0.05 && py.getY(i) < 1.22;                       // v4.8: ниже груди и не рука — корпус (живот), таз, бёдра, голени, стопы: при взгляде вниз видно своё тело, а не «руки из ниоткуда»
  for (let t = 0; t < ia.length; t += 3) {
    if (aArm[ia[t]] >= 0.05 && aArm[ia[t + 1]] >= 0.05 && aArm[ia[t + 2]] >= 0.05) armTris.push(ia[t], ia[t + 1], ia[t + 2]);
    else if (isLeg(ia[t]) && isLeg(ia[t + 1]) && isLeg(ia[t + 2])) legTris.push(ia[t], ia[t + 1], ia[t + 2]);
  }
  const gArms = g.clone(); gArms.setIndex(armTris);                 // clone: те же типизированные массивы атрибутов, свой индекс
  const smArms = new THREE.SkinnedMesh(gArms, mat); smArms.castShadow = true; smArms.receiveShadow = true; smArms.frustumCulled = false;
  smArms.bind(skeleton, new THREE.Matrix4()); smArms.visible = false; oldParent.add(smArms);
  // v4.7: первое лицо — свои ноги/таз тоже видимы (иначе при взгляде вниз — «обрубки» чужих брюк под столом); корпус выше талии скрыт
  const gLegs = g.clone(); gLegs.setIndex(legTris);
  const smLegs = new THREE.SkinnedMesh(gLegs, mat); smLegs.castShadow = true; smLegs.receiveShadow = true; smLegs.frustumCulled = false;
  smLegs.bind(skeleton, new THREE.Matrix4()); smLegs.visible = false; oldParent.add(smLegs);
  const gShadow = g.clone();
  const smShadow = new THREE.SkinnedMesh(gShadow, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); smShadow.castShadow = true; smShadow.receiveShadow = false; smShadow.frustumCulled = false;
  smShadow.bind(skeleton, new THREE.Matrix4()); smShadow.visible = false; oldParent.add(smShadow);

  const B = (re) => { const b = bones.find((x) => re.test(x.name)); if (!b) throw new Error('no bone ' + re); return b; };
  const spine = [B(/^spine_26/), B(/^spine001/), B(/^spine002/), B(/^spine003/)];
  const spineRest = spine.map((b) => b.quaternion.clone());   // наклон корпуса = rest·поворот вокруг локальной X (→ вперёд, к +z)
  const head = B(/^spine006/), neck = B(/^spine005/);
  const neckRest = neck.quaternion.clone();
  let arms = {};
  for (const side of ['L', 'R']) {
    const upper = B(new RegExp('^upper_arm' + side)), fore = B(new RegExp('^forearm' + side)), hand = B(new RegExp('^hand' + side));
    root.updateMatrixWorld(true);                            // длины звеньев — в мировых метрах (у узла модели scale 0.875)
    const L1 = fore.getWorldPosition(V3(0, 0, 0)).distanceTo(upper.getWorldPosition(V3(0, 0, 0))), L2 = hand.getWorldPosition(V3(0, 0, 0)).distanceTo(fore.getWorldPosition(V3(0, 0, 0)));
    // v4.7: пропорции — рукава толще («палки»), кисть меньше («копыта»). Кость лежит вдоль локальной Y: масштаб X/Z — поперёк, длина звена не меняется,
    // позиция сустава-потомка не сдвигается. Кисть наследует масштаб предплечья → дополнительно 0.86/0.88/0.86
    upper.scale.set(1.14, 1, 1.14); fore.scale.set(1.08, 1, 1.08); hand.scale.set(0.92, 0.94, 0.92);   // v4.8: кисть 0.8 → 0.92 (0.8 «отставала» и выглядела опухшей)
    const fingerBones = [0, 1, 2, 3, 4].map((f) => {
      const rx = new RegExp(`^finger${side}_${f}_(\\d+)$`);
      const arr = bones.map((b, i) => ({ b, i, j: rx.exec(b.name) })).filter((o) => o.j).sort((x, y) => +x.j[1] - +y.j[1]).map((o) => o.b);
      arr.forEach((b, j) => { if (!b.userData.restQ) b.userData.restQ = b.quaternion.toArray(); });
      return arr;
    });
    const api = {
      curl(f, k) {   // f: 0 указательный … 3 мизинец, 4 большой; k: 0 расслаблен, 1 сжат
        const chain = fingerBones[f]; const CURL = f === 4 ? [0.35, 0.6] : [1.15, 1.45, 0.85]; const REL = [0.08, 0.1, 0.12, 0.15];
        // кость «лежит» вдоль своей локальной Y (rotation.x = −90° в базовом кватернионе), сгиб — вокруг её локальной X
        // локальная система корневой кости пальца: X = curl (ось сгиба), Y = dir (вдоль пальца), Z = palm; сгиб — поворот вокруг X на −angle
        chain.forEach((b, j) => {
          const ang = f === 4 ? (0.1 + CURL[j] * k) : ((REL[f] * (1 + j * 0.3)) + (CURL[j] - REL[f]) * k);
          const q = Q_AXIS(Y_AXIS, -ang);
          // локальная система кости пальца: X = вдоль пальца (dir), Y = ось сгиба (curl), Z = нормаль ладони (palm).
          // Сгиб к ладони — поворот вокруг Y на −angle (X наклоняется к +Z); дочерние кости сдвинуты по X на длину фаланги
          if (j === 0) b.quaternion.fromArray(b.userData.restQ).multiply(q);
          else b.quaternion.copy(q);
        });
      },
      relaxAll() { for (let f = 0; f < 5; f++) api.curl(f, 0); },
      thumb(k) {   // противопоставление: корень поворачивается поперёк ладони (вокруг нормали Z) к пальцам, затем сгибается
        const chain = fingerBones[4]; if (!chain.length) return;
        chain.forEach((b, j) => {
          if (j === 0) b.quaternion.fromArray(b.userData.restQ).multiply(Q_AXIS(Z_AXIS, -1.05 * k)).multiply(Q_AXIS(Y_AXIS, -(0.15 + 0.45 * k)));
          else b.quaternion.copy(Q_AXIS(Y_AXIS, -(0.2 + 0.6 * k)));
        });
      },
      spread(v) { fingerBones.slice(0, 4).forEach((chain, f) => { chain[0].rotateZ((f - 1.5) * -0.08 * v * (side === 'L' ? 1 : -1)); }); },
      group: hand,
    };
    arms[side] = { shoulder: B(new RegExp('^shoulder' + side)), upper, fore, hand, elbow: fore, wrist: hand, L1, L2, handApi: api, fingers: api };
    Object.defineProperty(arms[side], 'hand2', { get: () => arms[side].hand });
    // совместимость: arms[k].hand — в man.js это API кисти (curl/thumb), а кость — отдельно. Здесь hand = ксть, handApi = API
  }
  // man.js: arms[key].hand = API кисти (curl/thumb/spread/relaxAll), arms[key].wrist = группа запястья (getWorldPosition)
  for (const side of ['L', 'R']) { const a = arms[side]; a.model = side; const bone = a.hand; a.hand = a.handApi; a.wrist = bone; a.elbow = a.fore; }
  // имена как в man.js: 'R' = локальный +x (анатомически левая рука модели) — scene.js/intro.js расставляют руки по миру
  { const byModel = { L: arms.L, R: arms.R }; arms = {}; arms.R = byModel.L; arms.L = byModel.R; }

  // «верх» (наклон корпуса) — распределяем по позвонкам, как свойство rotation.x
  const self = { group: new THREE.Group() };
  const upperObj = { rotation: { _x: 0, get x() { return this._x; }, set x(v) { this._x = v; const shares = [0.18, 0.22, 0.26, 0.34]; spine.forEach((b, i) => { b.quaternion.copy(spineRest[i]).multiply(Q_AXIS(X_AXIS, v * shares[i])); }); } } };
  const group = self.group; group.add(root);

  function aim(bone, child, worldDir) {
    bone.updateWorldMatrix(true, false); child.updateWorldMatrix(true, false);
    const bp = bone.getWorldPosition(V3(0, 0, 0)), cp = child.getWorldPosition(V3(0, 0, 0));
    const cur = cp.sub(bp).normalize(); const d = worldDir.clone().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(cur, d);
    const bw = bone.getWorldQuaternion(new THREE.Quaternion());
    const pw = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    bone.quaternion.copy(pw.invert().multiply(q.multiply(bw)));
  }
  const restHandF = {}, restHandD = {};
  for (const side of ['L', 'R']) {
    const H = RIG.hands[arms[side].model];
    // оси кисти (analyzeRig) уже в локальных координатах кости кисти: axis — вдоль пальцев, palm — нормаль ладони
    restHandF[side] = H.axis.clone().normalize();
    restHandD[side] = H.palm.clone().negate().normalize();   // тыльная сторона = −ладонная
  }
  function orientHand(side, fingersDir, up) {
    const bone = arms[side].wrist;
    bone.updateWorldMatrix(true, false);
    const qw = bone.getWorldQuaternion(new THREE.Quaternion());
    const f = restHandF[side].clone().applyQuaternion(qw), d = restHandD[side].clone().applyQuaternion(qw);
    const F = fingersDir.clone().normalize();
    const D = up.clone().addScaledVector(F, -up.dot(F)).normalize();
    const cur = new THREE.Matrix4().makeBasis(f, d, new THREE.Vector3().crossVectors(f, d));
    const tgt = new THREE.Matrix4().makeBasis(F, D, new THREE.Vector3().crossVectors(F, D));
    const R = tgt.multiply(cur.clone().transpose());
    const qw2 = new THREE.Quaternion().setFromRotationMatrix(R).multiply(qw);
    const pw = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    bone.quaternion.copy(pw.invert().multiply(qw2));
  }
  function poseArm(key, elbowW, wristW, fingersDir, up = UP) {
    const a = arms[key]; group.updateMatrixWorld(true);
    const S = a.upper.getWorldPosition(V3(0, 0, 0));
    const E = reach(S, elbowW, a.L1);
    aim(a.upper, a.fore, E.clone().sub(S)); group.updateMatrixWorld(true);
    const E2 = a.fore.getWorldPosition(V3(0, 0, 0));
    const W = reach(E2, wristW, a.L2);
    aim(a.fore, a.wrist, W.clone().sub(E2)); group.updateMatrixWorld(true);
    orientHand(key, fingersDir, up);
    group.updateMatrixWorld(true);
  }
  function lookAtWorld(dir) {
    // мировой базис головы: локальная X → вправо, Y → вверх, Z → вперёд (в bind-позе оси кости головы ≈ оси модели,
    // только наклонены на ~13° вокруг X; в man.js голова ориентировалась так же — прямым базисом)
    if (group.parent) group.parent.updateMatrixWorld(true); else group.updateMatrixWorld(true);
    const f = dir.clone().normalize();
    const r = new THREE.Vector3().crossVectors(UP, f).normalize();
    const u = new THREE.Vector3().crossVectors(f, r).normalize();
    // в bind-позе кость головы наклонена вперёд на ~13° (оси Y/Z лежат в плоскости YZ: Y = (−0.01, 0.97, 0.23)),
    // а лицо модели смотрит горизонтально → чтобы лицо смотрело вдоль f, базис кости доворачиваем на −θ вокруг X
    const wq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u, f)).multiply(Q_AXIS(X_AXIS, HEAD_BONE_PITCH));
    // поворот делим между шеей и головой (45/55): голова не «откручивается» от шеи целиком
    head.updateWorldMatrix(true, false);
    const q0 = head.getWorldQuaternion(new THREE.Quaternion());
    const delta = wq.clone().multiply(q0.clone().invert());
    neck.quaternion.copy(neckRest); neck.updateWorldMatrix(true, false);
    const qn0 = neck.getWorldQuaternion(new THREE.Quaternion());
    const turn = new THREE.Quaternion().slerpQuaternions(new THREE.Quaternion(), delta, 0.45);
    const pn = neck.parent.getWorldQuaternion(new THREE.Quaternion());
    neck.quaternion.copy(pn.invert().multiply(turn.multiply(qn0)));
    head.parent.updateWorldMatrix(true, false);
    const pq = head.parent.getWorldQuaternion(new THREE.Quaternion());
    head.quaternion.copy(pq.invert().multiply(wq));
  }
  function sit({ thighDown = -0.12, shinDir = V3(0, -1, -0.12), toes = V3(0.05, -0.3, 0.95) } = {}) {
    // бёдра вперёд (в локальном +z фигуры), голени вниз, стопы — носками вперёд
    group.updateMatrixWorld(true);
    for (const side of ['L', 'R']) {
      const thigh = B(new RegExp('^thigh' + side)), shin = B(new RegExp('^shin' + side)), foot = B(new RegExp('^foot' + side));
      // направление в мире = локальное, повёрнутое группой
      const gq = root.getWorldQuaternion(new THREE.Quaternion());
      const toW = (v) => v.clone().applyQuaternion(gq);
      aim(thigh, shin, toW(V3(0, thighDown, 1))); group.updateMatrixWorld(true);
      aim(shin, foot, toW(shinDir)); group.updateMatrixWorld(true);
      aim(foot, B(new RegExp('^toe' + side)), toW(toes)); group.updateMatrixWorld(true);
    }
  }
  function setFirstPerson(v) { sm.visible = !v; smArms.visible = !!v; smLegs.visible = !!v; smShadow.visible = !!v; mat.side = THREE.DoubleSide; }   // v4.6: глазные впадины GLB после скиннинга дают back-facing треугольники (см. dbg12) — на FrontSide «дыры» вместо глаз; меш консистентен, DoubleSide безопасен   // первое лицо: только руки (срез плеча — открытый, DoubleSide), тело — тень
  const rigInfo = {}; for (const side of ['L', 'R']) rigInfo[side] = { aK: RIG.hands[side].aK, axis: RIG.hands[side].axis.toArray().map(v=>+v.toFixed(2)), palm: RIG.hands[side].palm.toArray().map(v=>+v.toFixed(2)), thumbSide: RIG.hands[side].thumbSide, joints: RIG.hands[side].joints.map(J=>[J.finger, J.pos.toArray().map(v=>+v.toFixed(3)), +J.len.toFixed(3)]), n: RIG.hands[side].weights.size };
  const rig = {}; for (const side of ['L', 'R']) rig[side] = { palm: RIG.hands[side].palm.clone(), axis: RIG.hands[side].axis.clone(), weights: RIG.hands[side].weights };
  return { group, root, mesh: sm, meshArms: smArms, meshLegs: smLegs, upper: upperObj, head, neck, arms, poseArm, lookAtWorld, sit, setFirstPerson, bones, mat, headBaseQ: new THREE.Quaternion(), rigInfo, rig,
    setBlink(k) { mat.userData.blink.value = Math.max(0, Math.min(1, k)); } };
}

/* ───────────── текстуры ───────────── */
export function loadPeopleTextures(renderer) {
  const loads = [];
  const load = (p) => new Promise((res, rej) => new THREE.TextureLoader().load(p, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; res(t);
  }, undefined, rej));
  const L = (f, b, c, skin, hair, eye, eyec) => Promise.all([load(f), load(b), load(c)]).then(([front, back, face]) => ({ front, back, face, skin: new THREE.Color(skin), hair: new THREE.Color(hair), eye: new THREE.Color(eye), eyec: new THREE.Vector3(eyec[0], eyec[1], eyec[2]) }));
  loads.robb = L(PPL.robbFront, PPL.robbBack, PPL.robbFace, SKIN.robb, HAIR.robb, EYE.robb, EYEC.robb);
  loads.law = L(PPL.lawFront, PPL.lawBack, PPL.lawFace, SKIN.law, HAIR.law, EYE.law, EYEC.law);
  loads.me = L(PPL.meFront, PPL.meBack, PPL.meFace, SKIN.opp, HAIR.opp, EYE.opp, EYEC.opp);
  return Promise.all([loads.robb, loads.law, loads.me]).then(([robb, law, me]) => ({ robb, law, me, opp: me }));
}
