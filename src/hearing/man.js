// Люди: тело из примитивов (костюм-тройка, рубашка, галстук/бабочка), голова — сфера с проекцией портрета,
// руки — двухзвенные с настоящими кистями: каждый палец из трёх фаланг, каждый сустав крутится.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const std = (color, rough = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });

// поставить группу так, чтобы её локальная ось −y смотрела вдоль worldDir (в мире)
export function aimDown(group, worldDir) {
  group.parent.updateWorldMatrix(true, false);
  const pq = new THREE.Quaternion(); group.parent.getWorldQuaternion(pq);
  const local = worldDir.clone().normalize().applyQuaternion(pq.invert());
  group.quaternion.setFromUnitVectors(DOWN, local);
}
// ориентировать группу по базису: локальная +z → forward, локальная +y → up (в мире)
export function orient(group, forward, up = UP) {
  group.parent.updateWorldMatrix(true, false);
  const pq = new THREE.Quaternion(); group.parent.getWorldQuaternion(pq);
  const f = forward.clone().normalize();
  const r = new THREE.Vector3().crossVectors(up, f).normalize();
  const u = new THREE.Vector3().crossVectors(f, r).normalize();
  const m = new THREE.Matrix4().makeBasis(r, u, f);
  const wq = new THREE.Quaternion().setFromRotationMatrix(m);
  group.quaternion.copy(pq.invert().multiply(wq));
}
// цель досягаемости: не дальше L от from
export function reach(from, to, L) {
  const d = to.clone().sub(from), len = d.length();
  return len > L * 0.985 ? from.clone().add(d.multiplyScalar(L * 0.985 / len)) : to.clone();
}

/* ───────────── голова ───────────── */
const R = 0.1, UW = 2.05 * R, UH = 2.35 * R;
const WX = 0.86;                                   // голова уже сферы (15–17 см)
function headGeometry() {
  const g = new THREE.SphereGeometry(R, 64, 44);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ny = y / R;
    x *= WX; y *= 1.14;                                                 // черед вытянут
    if (ny < 0) { const k = -ny; x *= 1 - 0.3 * k; z *= 1 - 0.12 * k; y *= 1 - 0.14 * k; }   // челюсть уже, подбородок короче
    if (z < 0) z *= 1.07;                                      // затылок
    p.setXYZ(i, x, y, z);
    uv.setXY(i, 0.5 + x / (WX * UW), 0.5 + (y / (1.14 * R)) * 0.5); // низ сферы=подбородок(v0), макушка(v1)
  }
  g.computeVertexNormals();
  return g;
}
function projectUV(geo, offset) { return;
  const p = geo.attributes.position; const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = 0.5 + (p.getX(i) + offset.x) / UW; uv[i * 2 + 1] = 0.5 + (p.getY(i) + offset.y) / UH; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
// портрет — только спереди; бока и макушка плавно переходят в цвет волос
function headMaterial(map, hair) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHair = { value: new THREE.Color(hair) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNObj = normalize(normal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNObj; uniform vec3 uHair;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float side = vNObj.z / max(0.25, length(vNObj.xz));          // 1 спереди, 0 сбоку — независимо от наклона вверх/вниз
        float faceK = smoothstep(0.08, 0.45, side) * (1.0 - 0.92 * smoothstep(0.6, 0.93, vNObj.y)) * (1.0 - smoothstep(-0.7, -0.97, vNObj.y));
        diffuseColor.rgb = mix(uHair, diffuseColor.rgb, faceK);`);
  };
  m.customProgramCacheKey = () => 'headFace';
  return m;
}
let HEAD_GEO = null;
export function makeHead({ map, hair = 0x3a3028, skin = 0xd9b599 }) {
  if (!HEAD_GEO) HEAD_GEO = headGeometry();
  const g = new THREE.Group();
  const skinMat = std(skin, 0.6);
  const mat = headMaterial(map, hair);
  const head = new THREE.Mesh(HEAD_GEO, mat); head.castShadow = true; head.receiveShadow = true; g.add(head);
  // нос: лёгкая деформация самой сферы (точки в области носа выдвигаются вперёд), без отдельного меша
  if (!HEAD_GEO.userData.noseDone) {
    const p = HEAD_GEO.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (z <= 0) continue;
      const g = Math.exp(-(x * x) / (2 * 0.016 * 0.016) - ((y + 0.05) * (y + 0.05)) / (2 * 0.022 * 0.022));
      p.setZ(i, z + 0.018 * g);
    }
    HEAD_GEO.computeVertexNormals(); HEAD_GEO.userData.noseDone = true;
  }
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), skinMat);
    ear.scale.set(0.32, 0.9, 0.6); ear.position.set(s * R * WX * 0.975, -0.005, -0.025); g.add(ear);
  }
  return g;
}

/* ───────────── кисть ───────────── */
export function makeHand(side, skinMat) {
  const g = new THREE.Group();                                   // начало — запястье; пальцы вдоль +z; ладонь смотрит вниз (−y)
  const s = side === 'right' ? 1 : -1;                           // большой палец: у правой кисти он на локальном +x
  const nailMat = std(0xe6cfc3, 0.35);
  const palm = new THREE.Mesh(new RoundedBoxGeometry(0.082, 0.026, 0.096, 3, 0.011), skinMat);
  palm.position.z = 0.046; palm.castShadow = true; g.add(palm);
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.035, 0.04, 14), skinMat);
  wrist.rotation.x = Math.PI / 2; wrist.position.z = -0.012; g.add(wrist);
  const F = [[-0.031, [0.040, 0.027, 0.021], 0.0092], [-0.0105, [0.044, 0.030, 0.023], 0.0096], [0.0105, [0.041, 0.028, 0.021], 0.009], [0.031, [0.033, 0.023, 0.019], 0.008]];
  const fingers = [];
  for (const [x, lens, rad] of F) {
    const joints = []; let parent = g;
    for (let k = 0; k < 3; k++) {
      const len = lens[k];
      const j = new THREE.Group();                                   // сустав: внутри него — фаланга
      if (k === 0) { j.position.set(x, 0, 0.09); j.rotation.y = -x * 1.4; } else j.position.z = lens[k - 1];
      parent.add(j);
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(rad - k * 0.0009, Math.max(0.004, len - 0.006), 4, 12), skinMat);
      seg.rotation.x = Math.PI / 2; seg.position.z = len / 2; seg.castShadow = true; j.add(seg);
      if (k === 2) { const nail = new THREE.Mesh(new THREE.SphereGeometry(0.0054, 10, 8), nailMat); nail.scale.set(1, 0.35, 1.15); nail.position.set(0, rad * 0.86, len - 0.009); j.add(nail); }
      joints.push(j); parent = j;
    }
    fingers.push({ joints, x });
  }
  const thumbBase = new THREE.Group(); thumbBase.position.set(s * 0.036, -0.004, 0.03); g.add(thumbBase);
  const meta = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), skinMat); meta.scale.set(1, 0.7, 1.4); thumbBase.add(meta);
  const thumbJoints = []; let tp = thumbBase;
  for (const [len, rad] of [[0.04, 0.0115], [0.034, 0.0105]]) {
    const seg = new THREE.Mesh(new THREE.CapsuleGeometry(rad, len - 0.006, 4, 12), skinMat);
    seg.rotation.x = Math.PI / 2; seg.position.z = len / 2 + 0.008; seg.castShadow = true; tp.add(seg);
    const j = new THREE.Group(); j.position.z = len; tp.add(j); thumbJoints.push(j); tp = j;
  }
  const nail = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 10, 8), nailMat); nail.scale.set(1, 0.35, 1.15); nail.position.set(0, 0.009, 0.024); thumbJoints[1].add(nail);
  const CURL = [1.25, 1.5, 0.85], RELAX = [0.10, 0.12, 0.14, 0.17];
  const api = {
    group: g, fingers,
    // k: 0 — расслаблен, 1 — сжат в кулак; суставы гнутся с разной долей
    curl(i, k) { const f = fingers[i]; const r = RELAX[i]; f.joints[0].rotation.x = r + (CURL[0] - r) * k; f.joints[1].rotation.x = r * 0.8 + CURL[1] * k; f.joints[2].rotation.x = r * 0.5 + CURL[2] * k; },
    relaxAll() { fingers.forEach((_, i) => api.curl(i, 0)); api.thumb(0); },
    // большой палец: k=1 — ложится сверху на сжатые пальцы
    thumb(k) { thumbBase.rotation.set(0.32 + 0.1 * k, s * (0.5 - 0.25 * k), s * 0.15); thumbJoints[0].rotation.x = 0.05 + 0.45 * k; thumbJoints[1].rotation.x = 0.03 + 0.75 * k; },
    // лёгкое веерное раскрытие
    spread(v) { fingers.forEach((f) => { f.joints[0].rotation.y = -f.x * 1.4 * (1 + v * 1.5); }); },
  };
  api.relaxAll();
  return api;
}

/* ───────────── человек (сидя). Лицом в +z; правая рука — локальный +x. ───────────── */
export function makeMan({ suit = 0x2a2c30, shirt = 0xf2eee4, tie = 0x15161a, vest = null, bowtie = false, pocket = false, skin = 0xd9b599, hair = 0x3a3028, map = null, L1 = 0.29, L2 = 0.26, shoes = 0x1a1612, mirrorHands = false } = {}) {
  const g = new THREE.Group();
  const suitMat = std(suit, 0.92), shirtMat = std(shirt, 0.7), tieMat = std(tie, 0.8), skinMat = std(skin, 0.6);
  const upper = new THREE.Group(); upper.position.y = 0.08; g.add(upper);          // всё выше бёдер — наклоняется вперёд вместе
  const torso = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.5, 0.24, 4, 0.085), suitMat);
  torso.position.y = 0.25; torso.castShadow = true; upper.add(torso);
  for (const s of [-1, 1]) { const sh = new THREE.Mesh(new THREE.SphereGeometry(0.086, 20, 14), suitMat); sh.position.set(s * 0.2, 0.44, 0); sh.castShadow = true; upper.add(sh); }
  if (vest != null) { const v = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.008), std(vest, 0.9)); v.position.set(0, 0.28, 0.121); upper.add(v); }
  const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.34, 0.01), shirtMat); shirtFront.position.set(0, 0.32, 0.123); upper.add(shirtFront);
  for (const s of [-1, 1]) {
    const lap = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.37, 0.012), suitMat);
    lap.position.set(s * 0.088, 0.32, 0.129); lap.rotation.z = -s * 0.3; upper.add(lap);
  }
  if (bowtie) {
    for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.036, 12), tieMat); c.rotation.z = s * Math.PI / 2; c.position.set(s * 0.02, 0.49, 0.135); upper.add(c); }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8), tieMat); knot.position.set(0, 0.49, 0.14); upper.add(knot);
  } else {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.01), tieMat); t.position.set(0, 0.32, 0.136); upper.add(t);
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.014), tieMat); knot.position.set(0, 0.485, 0.137); upper.add(knot);
  }
  if (pocket) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.018, 0.006), shirtMat); p.position.set(-0.13, 0.34, 0.128); p.rotation.z = 0.05; upper.add(p); }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.062, 0.16, 18), skinMat); neck.position.y = 0.44; upper.add(neck);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.072, 0.05, 18, 1, true), new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.7, side: THREE.DoubleSide })); collar.position.y = 0.4; upper.add(collar);
  const head = makeHead({ map, hair, skin }); head.position.y = 0.6; upper.add(head);     // ось поворота головы — верх шеи
  const arms = {};
  for (const s of [-1, 1]) {
    const key = s > 0 ? 'R' : 'L';
    const shoulder = new THREE.Group(); shoulder.position.set(s * 0.2, 0.44, 0); upper.add(shoulder);
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, L1 - 0.1, 6, 14), suitMat); up.position.y = -L1 / 2; up.castShadow = true; shoulder.add(up);
    const elbow = new THREE.Group(); elbow.position.y = -L1; shoulder.add(elbow);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.049, L2 - 0.1, 6, 14), suitMat); fore.position.y = -L2 / 2; fore.castShadow = true; elbow.add(fore);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.053, 0.03, 16), shirtMat); cuff.position.y = -L2 + 0.03; elbow.add(cuff);
    const wrist = new THREE.Group(); wrist.position.y = -L2; elbow.add(wrist);
    const hand = makeHand(mirrorHands ? (key === 'R' ? 'left' : 'right') : key, skinMat); wrist.add(hand.group);
    arms[key] = { shoulder, elbow, wrist, hand, L1, L2 };
  }
  // ноги (под столом): бёдра вперёд, голени вниз
  const legMat = suitMat;
  for (const s of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.24, 6, 14), legMat); thigh.rotation.x = Math.PI / 2; thigh.position.set(s * 0.11, 0.1, -0.2); thigh.castShadow = true; g.add(thigh);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.078, 16, 12), legMat); knee.position.set(s * 0.11, 0.08, -0.41); g.add(knee);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.3, 6, 14), legMat); shin.position.set(s * 0.11, -0.13, -0.42); shin.castShadow = true; g.add(shin);
    const shoe = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.07, 0.27, 3, 0.03), std(shoes, 0.5)); shoe.position.set(s * 0.11, -0.415, -0.5); g.add(shoe);
  }
  // поставить руку по мировым точкам: локоть, запястье, направление пальцев
  function poseArm(key, elbowW, wristW, fingersDir, up = UP) {
    const a = arms[key];
    g.updateMatrixWorld(true);
    const sh = a.shoulder.getWorldPosition(new THREE.Vector3());
    const el = reach(sh, elbowW, a.L1);
    aimDown(a.shoulder, el.clone().sub(sh));
    const wr = reach(el, wristW, a.L2);
    aimDown(a.elbow, wr.clone().sub(el));
    orient(a.wrist, fingersDir, up);
  }
  // голова смотрит вдоль мирового направления (без крена)
  function lookAtWorld(dir) {
    if (g.parent) g.parent.updateMatrixWorld(true); else g.updateMatrixWorld(true);
    head.parent.updateWorldMatrix(true, false);
    const pq = new THREE.Quaternion(); head.parent.getWorldQuaternion(pq);
    const f = dir.clone().normalize();
    const r = new THREE.Vector3().crossVectors(UP, f).normalize();
    const u = new THREE.Vector3().crossVectors(f, r).normalize();
    const wq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u, f));
    head.quaternion.copy(pq.invert().multiply(wq));
  }
  // первое лицо: скрыть всё, кроме рук; третье лицо: показать целиком
  function setFirstPerson(v) {
    for (const o of upper.children) if (![arms.R.shoulder, arms.L.shoulder].includes(o)) o.visible = !v;
    for (const o of g.children) if (o !== upper) o.visible = !v;
  }
  return { group: g, upper, head, neck, collar, arms, poseArm, lookAtWorld, setFirstPerson, mats: { suitMat, shirtMat } };
}
