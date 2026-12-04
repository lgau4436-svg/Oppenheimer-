// Геометрия диска из GLB-модели пользователя (blackhole.glb, NestaEric, CC-BY 4.0) — рисуется НАСТОЯЩАЯ, в полном разрешении,
// поверх неба: его кольцо (ring2), внутреннее светящееся кольцо (light3), чёрная подложка (blackoutside) и сфера (center).
// Дуги над/под тенью, которые в модели не гнутся, досчитывает трассировка (blackhole.js; при uSkipNear её ближняя сторона выключена).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Общий кусок GLSL (и для трассировки, и для меша): борозды диска = процедурные (fbm) + текстура модели
// (её горизонтальные полосы → по радиусу, x → азимут, зеркально — без шва). Uniform'ы uTexDisc, uTexMix, uTime объявляет каждый шейдер сам.
export const DISK_STREAK = /* glsl */ `
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p, float py) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float y0 = mod(i.y, py), y1 = mod(i.y + 1.0, py);
  float a = hash21(vec2(i.x, y0)), b = hash21(vec2(i.x + 1.0, y0)), c = hash21(vec2(i.x, y1)), d = hash21(vec2(i.x + 1.0, y1));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p, float py) { float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { v += a * vnoise(p, py); p = p * 2.0; py *= 2.0; a *= 0.5; } return v; }
// r — в радиусах Шварцшильда, t — 0..1 по радиусу диска, phi — угол в плоскости диска
float diskStreak(float r, float t, float phi) {
  float a = (phi - uTime * 0.55 / pow(r, 1.5)) * 0.1591549;     // обороты; кеплеровское вращение — внутри быстрее
  float lr = log(r);
  // двойной domain warp: нити плазмы закручены и спутаны, а не «расчёсаны»
  float warp = fbm(vec2(lr * 8.0 + a * 0.7, a * 3.0), 3.0) - 0.5;
  float warp2 = fbm(vec2(lr * 22.0 - a * 1.3, a * 5.0 + warp), 5.0) - 0.5;
  float g1 = vnoise(vec2(lr * 110.0 + warp * 0.9 + warp2 * 0.3, a * 2.0 + warp * 0.25), 2.0);   // razor-thin нити
  float g2 = vnoise(vec2(lr * 52.0 - warp * 0.5 + warp2 * 0.2, a * 3.0 + warp2 * 0.2), 3.0);
  float g3 = fbm(vec2(lr * 20.0 + warp + warp2 * 0.6, a * 4.0 + warp * 0.3), 4.0);           // клубы
  float lanes = fbm(vec2(lr * 6.0 + warp * 0.8, a * 2.0 + warp2), 2.0);                      // тёмные пылевые полосы
  float th1 = pow(g1, 3.2), th2 = pow(g2, 2.4), edd = g3 * g3;                               // нити: тонкие, с контрастом
  float proc = 0.55 * th1 + 0.30 * th2 + 0.25 * edd;
  float dust = smoothstep(0.46, 0.66, lanes);                                                 // чёткие тёмные пылевые полосы
  proc *= (1.0 - 0.88 * dust);
  vec4 ts = texture2D(uTexDisc, vec2(abs(fract(a * 2.0) * 2.0 - 1.0), 0.04 + fract(t * 3.0) * 0.92));   // три повторa по радиусу
  float st = smoothstep(0.05, 0.42, dot(ts.rgb, vec3(0.3, 0.59, 0.11))) * (0.6 + 0.4 * ts.a);
  st = st * (0.55 + 0.45 * lanes) * (0.5 + 0.5 * g1) * (1.0 - 0.8 * dust);
  return mix(proc, 0.5 * st + 0.5 * proc, uTexMix) * 1.6;
}
// цвет диска: градиент, доплер-побеление, изнанка тусклее, гравитационное покраснение — одинаково для меша и трассировки
vec3 diskTint(float t, float doppler, float gred, out float body) {
  // палитра спецификации: #fff6e5/#ffffff у края тени → #ff9e2c → #c84b0a → #4a1504 наружу
  float hot = pow(1.0 - t, 1.6);
  vec3 cCore = vec3(1.0, 0.965, 0.90), cAmber = vec3(1.0, 0.549, 0.102), cRust = vec3(0.612, 0.212, 0.024), cDark = vec3(0.102, 0.027, 0.004);   // #fff6e5 → #ff8c1a → #9c3606 → #1a0701
  vec3 col = mix(cAmber, cCore, smoothstep(0.58, 1.0, hot));     // белый — только у самого края тени (t < 0.25)
  col = mix(col, cRust, smoothstep(0.26, 0.66, t));
  col = mix(col, cDark, smoothstep(0.66, 0.98, t));
  // доплер: подходящая сторона (doppler > 1) выгорает в белое, уходящая — уходит в ржавчину
  col = mix(col, vec3(1.0), clamp((doppler - 1.0) * 2.2, 0.0, 0.85));
  col = mix(col, cRust, clamp((1.0 - doppler) * 1.6, 0.0, 0.7));
  body = (0.6 + 0.9 * hot) * gred;
  return col;
}
`;

const ANNULUS_VERT = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;

// светящийся диск (ring2 / light3): аддитивно, только ближняя половина — дальнюю рисует трассировка (дуги). uRs — Rs в мировых единицах.
const DISC_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uTexDisc; uniform float uTexMix, uTime;
uniform vec3 uC, uN, uCamPos, uE1, uE2; uniform float uDisk, uHole, uFlare, uRIn, uROut, uGain, uRs, uBeam, uFadeA, uFadeB, uFadeIn, uTrans;
varying vec3 vW;
${DISK_STREAK}
void main() {
  vec3 d = vW - uC;
  if (dot(d, uCamPos - uC) < 0.0) discard;                        // дальняя сторона — только трассировка (она её линзирует)
  if (uHole < 0.01) discard;
  float rs = length(d) / uRs;
  if (rs < 3.0) discard;                                           // внутри тени и фотонного кольца меш ничего не добавляет
  float t = clamp((rs - uRIn) / (uROut - uRIn), 0.0, 1.0);
  float phi = atan(dot(d, uE2), dot(d, uE1));
  float streak = diskStreak(rs, t, phi);
  // внешний край — как в трассировке: тает и рвётся на wisps, без замкнутой кромки
  float lr = log(rs);
  float wisp = fbm(vec2(lr * 9.0 + phi * 0.8, phi * 2.0), 4.0), wisp2 = vnoise(vec2(lr * 30.0 - phi * 1.5, phi * 5.0), 6.0);
  float outer = smoothstep(0.36, 1.0, t);
  float dens = smoothstep(0.0, 0.04, t) * (1.0 - outer * (0.78 + 0.22 * wisp)) * (1.0 - 0.6 * outer * smoothstep(0.5, 0.95, wisp2));
  streak = mix(streak, pow(streak, 1.0 + 1.8 * outer) * (0.55 + 0.9 * wisp2), outer);
  dens *= 1.0 - smoothstep(9.2, 10.1, rs);                  // геометрия ring2 кончается на 10.2 Rs — края не видно
  vec3 v = normalize(vW - uCamPos);
  vec3 tang = normalize(cross(uN, d));
  float beta = sqrt(0.5 / max(rs, 1.2));
  float doppler = sqrt(1.0 - beta * beta) / (1.0 - beta * dot(tang, -v));
  float under = smoothstep(-0.05, 0.2, dot(v, uN));                  // смотрим на изнанку — тусклее
  float gred = sqrt(max(1.0 - 1.0 / rs, 0.0));
  float body;
  vec3 col = diskTint(t, doppler, gred, body);
  float hot = pow(1.0 - t, 1.6);
  col = mix(col, vec3(0.784, 0.294, 0.039), smoothstep(0.35, 0.9, t) * 0.55);
  col = mix(col, vec3(0.29, 0.082, 0.016), smoothstep(0.75, 1.0, t) * 0.6);
  vec3 lum = col * (uDisk * body * (0.22 + 1.3 * streak) * pow(doppler, uBeam) * (1.0 - 0.5 * under) + uDisk * hot * hot * 0.4);
  float a = clamp(dens * (0.7 + 0.3 * streak) * 1.5 * (1.0 - 0.4 * under), 0.0, 1.0);
  a *= mix(1.0 - smoothstep(uFadeA, uFadeB, rs), smoothstep(uFadeA, uFadeB, rs), uFadeIn);
  float dcam = length(vW - uCamPos) / uRs;
  if (dcam < 2.0) discard;                                         // у самой камеры меш виден белыми треугольниками
  a *= smoothstep(2.0, 5.0, dcam);
  lum *= uGain * uHole * (1.0 + 7.0 * uFlare) * (1.0 - 0.8 * uTrans);   // перелёт между главами: ребро диска не заливает кадр
  gl_FragColor = vec4(lum * a, a);
}
`;

// чёрная подложка диска: непрозрачная, только ближняя половина — закрывает звёзды за диском (диск — тело, не свечение)
// нормаль плоскости кольца = ось наименьшей дисперсии вершин (степенные итерации на tr·I − A)
function planeBasis(pos) {
  const n = pos.count; const c = new THREE.Vector3(); const p = new THREE.Vector3();
  for (let i = 0; i < n; i++) { p.fromBufferAttribute(pos, i); c.add(p); } c.divideScalar(n);
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (let i = 0; i < n; i++) { p.fromBufferAttribute(pos, i).sub(c); xx += p.x * p.x; xy += p.x * p.y; xz += p.x * p.z; yy += p.y * p.y; yz += p.y * p.z; zz += p.z * p.z; }
  const A = [[xx, xy, xz], [xy, yy, yz], [xz, yz, zz]]; const tr = xx + yy + zz;
  const B = [[tr - A[0][0], -A[0][1], -A[0][2]], [-A[1][0], tr - A[1][1], -A[1][2]], [-A[2][0], -A[2][1], tr - A[2][2]]];
  let v = new THREE.Vector3(0.2, 0.3, 0.9);
  for (let it = 0; it < 80; it++) v = new THREE.Vector3(B[0][0] * v.x + B[0][1] * v.y + B[0][2] * v.z, B[1][0] * v.x + B[1][1] * v.y + B[1][2] * v.z, B[2][0] * v.x + B[2][1] * v.y + B[2][2] * v.z).normalize();
  return { c, n: v };
}
// геометрия меша в «каноническом» виде: плоскость XZ (нормаль +Y), центр в нуле — модель наклонена на 21°, убираем
function canonical(o) {
  const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
  const { c, n } = planeBasis(g.attributes.position);
  const q = new THREE.Quaternion().setFromUnitVectors(n, new THREE.Vector3(0, 1, 0));
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q)); g.translate(-c.x, -c.y, -c.z);
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
function radialExtent(g) {
  const p = g.attributes.position, v = new THREE.Vector3(); let rmin = 1e9, rmax = 0;
  for (let i = 0; i < p.count; i += 2) { v.fromBufferAttribute(p, i); const r = Math.hypot(v.x, v.z); if (r < rmin) rmin = r; if (r > rmax) rmax = r; }
  return { rmin, rmax };
}

// opts: { pos, rs (мировых единиц в Rs), diskNormal, rIn, rOut (Rs), beam } → Promise<{ group, uniforms, planet, update(camera, t, {disk, hole, flare}), dispose }>
export function loadBHModel(url, opts) {
  return new Promise((resolve, reject) => {
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(url, (gl) => {
      try {
        const root = gl.scene; root.updateMatrixWorld(true);
        const byMat = {};
        root.traverse((o) => { if (o.isMesh && o.material) (byMat[o.material.name] ||= []).push(o); });
        const biggest = (arr) => arr.slice().sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0];
        const ring2 = byMat.ring2 ? biggest(byMat.ring2) : null;
        const light3 = byMat.black_hole_light3 ? biggest(byMat.black_hole_light3) : null;
        const black = byMat.black_hole_blackoutside ? biggest(byMat.black_hole_blackoutside) : null;
        const center = byMat.black_hole_center ? biggest(byMat.black_hole_center) : null;
        const planetKey = Object.keys(byMat).find((k) => /planet/i.test(k));
        if (!ring2) throw new Error('в GLB нет меша ring2');
        const discTex = ring2.material.map || null;
        // масштаб: сфера модели (R0 в её единицах) → 1 Rs; сама чёрная сфера рисуется радиусом 2.6 Rs (= край тени)
        const R0 = radialExtent(canonical(ring2)).rmax;             // внешний край ring2 → rOut Rs (сфера center в bh_mid.glb гигантская — по ней масштабировать нельзя)
        const rOutRs = opts.rOut ?? 9.4;
        const k = (rOutRs * opts.rs) / R0;
        const group = new THREE.Group(); group.position.copy(opts.pos);
        const N = opts.diskNormal.clone().normalize();
        group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), N);
        const U = {
          uC: { value: opts.pos.clone() }, uN: { value: N }, uCamPos: { value: new THREE.Vector3(0, 0, 1e4) },
          uDisk: { value: 1 }, uHole: { value: 0 }, uFlare: { value: 0 }, uRIn: { value: opts.rIn }, uROut: { value: opts.rOut }, uRs: { value: opts.rs },
          uBeam: { value: opts.beam ?? 1.6 }, uTime: { value: 0 }, uTrans: { value: 0 }, uTexDisc: { value: discTex }, uTexMix: { value: discTex ? 1 : 0 },
          uE1: { value: new THREE.Vector3().crossVectors(N, new THREE.Vector3(0, 0, 1)).normalize() }, uE2: { value: new THREE.Vector3() },
        };
        U.uE2.value.crossVectors(N, U.uE1.value);
        const mkDisc = (mesh, gain, fadeA, fadeB, fadeIn) => {
          const g = canonical(mesh); g.scale(k, k, k);
          const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, uGain: { value: gain }, uFadeA: { value: fadeA }, uFadeB: { value: fadeB }, uFadeIn: { value: fadeIn } }, vertexShader: ANNULUS_VERT, fragmentShader: DISC_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
          m.frustumCulled = false; m.renderOrder = -900; return m;
        };
        // «blackoutside» из GLB — чёрная плоскость-подложка под диск (в модели камера смотрит сверху, снизу всё чёрное).
        // Нам она не нужна: закрывает ближнюю сторону диска. Диск = аддитивные кольца + чёрная сфера + трассировка.
        // сферу-«тень» не рисуем: у трассировки своя тень (b ≈ 2.6 Rs, с учётом расстояния), меш-сфера из GLB больше неё и торчит чёрным шаром.
        if (light3) group.add(mkDisc(light3, 0.9, 4.0, 5.6, 0));          // внутренний объём гаснет к 5.6 Rs
        group.add(mkDisc(ring2, 1.0, 4.0, 5.6, 1));                       // внешнее кольцо там же разгорается — вместе один диск
        let planet = null;
        if (planetKey) {
          const pm = biggest(byMat[planetKey]); const g = canonical(pm); const r = radialExtent(g).rmax; if (r > 0) g.scale(1 / r, 1 / r, 1 / r);
          planet = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: pm.material.map || null, roughness: 0.95, metalness: 0, emissive: 0x2a1810, emissiveIntensity: 0.8 }));
        }
        const keep = new Set([discTex, planet && planet.material.map].filter(Boolean));
        root.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of (Array.isArray(o.material) ? o.material : [o.material])) { for (const kk of ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'roughnessMap']) if (m[kk] && !keep.has(m[kk])) m[kk].dispose(); m.dispose(); } });
        resolve({
          group, uniforms: U, planet, sphereR0: R0, scale: k, texture: discTex,
          update(camera, t, st) { U.uCamPos.value.copy(camera.position); U.uTime.value = t; U.uDisk.value = st.disk; U.uHole.value = st.hole; U.uFlare.value = st.flare; U.uTrans.value = st.fast || 0; group.visible = st.hole > 0.005; },
          dispose() { group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); if (discTex) discTex.dispose(); },
        });
      } catch (e) { reject(e); }
    }, undefined, (e) => reject(e));
  });
}
