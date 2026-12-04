import * as THREE from './vendor/three.module.js';
import { chapters, sourcesNote } from './content.js';
import { Soundscape } from './audio.js';
import { createBlackHole } from './blackhole.js';
import { loadBHModel as loadBHModelFile } from './bhmodel.js';
import { makeSaturn } from './saturn.js';
import { createHearingIntro } from './hearing/intro.js';

const $ = (s) => document.querySelector(s);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const isNarrow = () => innerWidth / innerHeight < 0.8;
const audio = new Soundscape();

/* ───────────────────────── renderer / scene ───────────────────────── */
const canvas = $('#sky');
// телефон: dpr ≤ 1.5 — главный рендер в полный экран грел телефон в главах с дырой (сама дыра-трассировка — в своём уменьшенном буферe)
const coarse0 = matchMedia('(pointer: coarse)').matches || innerWidth < 900;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse0 ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight, false);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04050c);
scene.fog = new THREE.FogExp2(0x04050c, 0.0011);

const camera = new THREE.PerspectiveCamera(isNarrow() ? 72 : 55, innerWidth / innerHeight, 0.1, 4000);

/* ───────────────────────── textures ───────────────────────── */
function radialTexture(stops, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const TEX_SOFT = radialTexture([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
const TEX_STAR = radialTexture([[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,0.85)'], [0.45, 'rgba(255,255,255,0.15)'], [1, 'rgba(255,255,255,0)']], 64);
const TEX_SUN = radialTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,246,230,1)'], [0.42, 'rgba(255,214,160,0.55)'], [1, 'rgba(255,180,120,0)']], 256);
const TEX_HALO = radialTexture([[0, 'rgba(255,214,170,0.55)'], [0.35, 'rgba(255,190,140,0.18)'], [1, 'rgba(255,170,110,0)']], 256);
const TEX_HALO_DIM = radialTexture([[0, 'rgba(190,210,255,0.45)'], [0.35, 'rgba(160,190,255,0.14)'], [1, 'rgba(140,170,255,0)']], 256);
const texGlow = (r, g, b) => radialTexture([[0, `rgba(${r},${g},${b},0.9)`], [0.3, `rgba(${r},${g},${b},0.35)`], [1, `rgba(${r},${g},${b},0)`]], 128);

/* ───────────────────────── чёрная дыра ─────────────────────────
   В центре неба, далеко впереди. До Тринити там светит солнце; после вспышки — вот это.
   Камера идёт вдоль пути глав и к финалу подходит почти вплотную. */
const BH_POS = new THREE.Vector3(0, 8, -1150);
const BH_RS = 28;
const phone = coarse || isNarrow();
const bh = createBlackHole(renderer, scene, {
  pos: BH_POS, rs: BH_RS,
  diskNormal: new THREE.Vector3(0, 1, 0.22),
  quality: phone ? 0.65 : 0.9,
  maxQuality: phone ? 0.85 : 1.0,
  sharp: phone ? 0.15 : 0.8,      // на телефоне буфер уменьшенный — резкость только усиливает «пиксели»
  steps: phone ? 300 : 480,
});
bh.setFov(camera.fov);
let holeOn = 0, holeTarget = 0, holeDisk = 1, sunLevel = 1, lastHoleSync = 0;

/* ───────────────────────── модель дыры (blackhole.glb, NestaEric, CC-BY 4.0) ─────────────────────────
   Геометрия модели рисуется настоящая (bhmodel.js): её кольцо диска, внутреннее светящееся кольцо, чёрная подложка и сфера —
   в полном разрешении, ближняя половина диска. Дуги над/под тенью, которые в модели не гнутся, досчитывает трассировка (blackhole.js).
   Компьютеру — полная версия (без потерь: оригинальные PNG-текстуры, вся геометрия; 31 → 17 МБ только упаковкой), телефону — 5.2 МБ. */
const BH_MODEL = phone ? 'models/bh_mid.glb' : 'models/bh_full.glb';
const bhModel = { state: 'idle', url: BH_MODEL, api: null };
const DN0 = new THREE.Vector3(0, 1, 0.22).normalize();
function loadBHModel() {
  if (bhModel.state !== 'idle') return;
  bhModel.state = 'loading';
  loadBHModelFile(BH_MODEL + '?v=36', { pos: BH_POS, rs: BH_RS, diskNormal: DN0, rIn: 2.1, rOut: 10.5, beam: 1.6 })
    .then((api) => {
      scene.add(api.group);
      if (api.texture) { bh.setTexture(api.texture); console.log('модель дыры: текстура диска', api.texture.image.width + 'x' + api.texture.image.height); }
      bh.setSkipNear(0);                                              // диск целиком считает трассировка (линзирование), меш добавляет текстуру/объём поверх
      if (api.planet) api.planet = null;                             // тёмный шар из модели заменён миниатюрным Сатурном (спецификация)
      bhModel.api = api; bhModel.state = 'ready';
    })
    .catch((e) => { console.error('модель дыры не загрузилась — диск целиком считает трассировка', e && e.message || e); bhModel.state = 'error'; });
}
setTimeout(loadBHModel, 3000);   // после сбора 3D-комнаты; дыра понадобится через ~25 с

/* ───────────────────────── звёздное поле ─────────────────────────
   Ближние звёзды; за дырой их нет — дальнее небо рисует шейдер (и линзирует). */
const BOX = { x: [-340, 340], y: [-240, 240], z: [-1040, 120] };
const PALETTE = ['#ffffff', '#ffffff', '#dfe8ff', '#c9d8ff', '#ffe9cf', '#ffd9b0'];
function makeStars(n, size) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    pos[i * 3] = THREE.MathUtils.randFloat(BOX.x[0], BOX.x[1]);
    pos[i * 3 + 1] = THREE.MathUtils.randFloat(BOX.y[0], BOX.y[1]);
    pos[i * 3 + 2] = THREE.MathUtils.randFloat(BOX.z[0], BOX.z[1]);
    c.set(PALETTE[Math.floor(Math.random() * PALETTE.length)]);
    const b = THREE.MathUtils.randFloat(0.45, 1);
    col[i * 3] = c.r * b; col[i * 3 + 1] = c.g * b; col[i * 3 + 2] = c.b * b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.PointsMaterial({ size, map: TEX_STAR, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  scene.add(p); FG_SKY.push(p); p.userData.o = 1;     // ближние звёзды стоят ПЕРЕД дырой — у дыры их гасим (иначе звёзды внутри тени)
}
const FG_SKY = [];                                      // всё, что рисуется поверх трассировщика: звёзды, туманности — гасится с holeOn
makeStars(2200, 0.42);
makeStars(900, 0.7);
makeStars(180, 0.95);

/* ───────────────────────── туманности ───────────────────────── */
const NEBULAE = [
  { p: [-150, 60, -260], s: 380, c: [36, 46, 110], o: 0.14 },
  { p: [160, -40, -400], s: 420, c: [18, 70, 85], o: 0.12 },
  { p: [-120, -70, -560], s: 360, c: [110, 48, 30], o: 0.10 },
  { p: [130, 80, -720], s: 460, c: [40, 36, 95], o: 0.12 },
  { p: [-70, 40, -900], s: 520, c: [30, 60, 110], o: 0.10 },
];
for (const n of NEBULAE) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow(...n.c), transparent: true, opacity: n.o, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  sp.position.set(...n.p);
  sp.scale.set(n.s, n.s, 1);
  scene.add(sp); FG_SKY.push(sp); sp.userData.o = n.o;
}

/* ───────────────────────── солнце (до Тринити) ───────────────────────── */
const sunPos = BH_POS.clone();
const SUN_BASE = 300, SUN_DIM = 62, SUN_FLARE = 2600;
const sunMat = new THREE.SpriteMaterial({ map: TEX_SUN, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
const sunHaloMat = new THREE.SpriteMaterial({ map: TEX_HALO, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9, fog: false });
const sun = new THREE.Sprite(sunMat);
const sunHalo = new THREE.Sprite(sunHaloMat);
sun.position.copy(sunPos); sunHalo.position.copy(sunPos);
scene.add(sun, sunHalo);

const sunLight = new THREE.DirectionalLight(0xfff1e0, 2.6);
sunLight.position.copy(BH_POS).normalize().multiplyScalar(600);
scene.add(sunLight);
// мягкая заполняющая подсветка со стороны камеры — иначе планеты полностью чёрные
const fill = new THREE.DirectionalLight(0x8fa4c8, 1.3);
fill.position.set(30, 40, 400);
scene.add(fill);
scene.add(new THREE.AmbientLight(0x303848, 1.0));

/* ───────────────────────── планеты ───────────────────────── */
const FRESNEL_VERT = `
varying vec3 vN; varying vec3 vP;
void main(){
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vP = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const FRESNEL_FRAG = `
uniform vec3 color; uniform float power; uniform float intensity;
varying vec3 vN; varying vec3 vP;
void main(){
  vec3 V = normalize(-vP);
  float f = pow(1.0 - clamp(dot(normalize(vN), V), 0.0, 1.0), power);
  gl_FragColor = vec4(color * f * intensity, f * intensity);
}`;
function atmosphere(radius, colorHex, power, intensity, scale = 1.045) {
  const m = new THREE.ShaderMaterial({
    vertexShader: FRESNEL_VERT, fragmentShader: FRESNEL_FRAG,
    uniforms: { color: { value: new THREE.Color(colorHex) }, power: { value: power }, intensity: { value: intensity } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius * scale, 64, 48), m);
}

const RING_VERT = `varying float vU; void main(){ vU = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_FRAG = `
uniform vec3 color; uniform float opacity; varying float vU;
void main(){
  float u = vU;
  float fade = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.94, 1.0, u));
  float bands = 0.55 + 0.45 * sin(u * 80.0 + sin(u * 11.0) * 4.0);
  float gap = smoothstep(0.56, 0.60, u) * (1.0 - smoothstep(0.64, 0.68, u));
  float a = fade * bands * (1.0 - 0.85 * gap) * opacity;
  gl_FragColor = vec4(color, a);
}`;
function ringGeometry(inner, outer, seg = 180) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    pos.push(c * inner, s * inner, 0, c * outer, s * outer, 0);
    uv.push(0, 0, 1, 0);
  }
  for (let i = 0; i < seg; i++) {
    const k = i * 2;
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function makePlanet({ radius, color, rough = 0.85, metal = 0.05, atmo, atmoPower = 2.6, atmoInt = 1.0, ring }) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(radius, 72, 48), new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })));
  if (atmo) g.add(atmosphere(radius, atmo, atmoPower, atmoInt));
  if (ring) {
    const rm = new THREE.ShaderMaterial({
      vertexShader: RING_VERT, fragmentShader: RING_FRAG,
      uniforms: { color: { value: new THREE.Color(ring.color) }, opacity: { value: ring.opacity ?? 0.8 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const rmesh = new THREE.Mesh(ringGeometry(ring.inner, ring.outer), rm);
    rmesh.rotation.x = Math.PI / 2 - (ring.tilt ?? 0.35);
    g.add(rmesh);
  }
  scene.add(g);
  return g;
}
const ringed = { visible: false, position: new THREE.Vector3(), rotation: new THREE.Euler(), scale: new THREE.Vector3(1, 1, 1) };   // старый процедурный «Сатурн» заменён миниатюрным 3D (saturn.js)
// Сатурн: радиус 0.155 Rs (диаметр ≈ 1/17 диаметра тени ≈ 5.2 Rs), кольца до 2.36 R — см. saturn.js. Свет — PointLight из центра дыры (#ffe8c2, без спада).
const SAT_R = 0.16 * BH_RS;                                 // диск планеты ≈ 1/16 тени, кольца ≈ 1/7 тени (спека v4.0: «крошечный далёкий гигант», в 5× меньше v3.9)
const saturn = makeSaturn({ radius: SAT_R, lightPos: BH_POS });
saturn.visible = false; saturn.renderOrder = -889;
scene.add(saturn);
const SAT_UP = new THREE.Vector3(), SAT_RIGHT = new THREE.Vector3(), SAT_T = new THREE.Vector3(), SAT_DIR = new THREE.Vector3();
// свет Сатурна — только в его собственном шейдере (uLightPos = центр дыры); PointLight сцены не нужен
const moon = makePlanet({ radius: 3, color: 0x9aa3b0, rough: 0.95, atmo: 0xbfd4ff, atmoPower: 3.5, atmoInt: 0.8 });
moon.position.set(-30, 12, -135);
const dark = makePlanet({ radius: 12, color: 0x7a5a48, rough: 0.9, atmo: 0xff9a6a, atmoPower: 4.0, atmoInt: 0.5 });
dark.position.set(64, -18, -440);

/* ───────────────────────── меловая пыль ───────────────────────── */
const DUST_N = 700;
const dpos = new Float32Array(DUST_N * 3);
for (let i = 0; i < DUST_N; i++) {
  dpos[i * 3] = THREE.MathUtils.randFloat(-40, 40);
  dpos[i * 3 + 1] = THREE.MathUtils.randFloat(-26, 26);
  dpos[i * 3 + 2] = THREE.MathUtils.randFloat(-950, 80);
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.12, map: TEX_SOFT, color: 0xe0dacc, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }));
dust.frustumCulled = false;
const dustCol = new Float32Array(DUST_N * 3).fill(1);
dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
dust.material.vertexColors = true;   // частица, попавшая на диск дыры, красится в чёрный — аддитивно невидима (спека v4.2, п.3)
scene.add(dust);

// пыль прямо у камеры: после вспышки её тянет к дыре — она уносится вперёд и ускоряется, чем ближе мы
// v4.3: пылинка не ближе NEAR_MIN к камере — иначе мягкий спрайт (экранный диаметр = size/d) разрастается в серый «шар» в пол-экрана
// (его видео sun_leak.mp4: шар ровно в центре кадра — это «спрятанная» за дырой пылинка рождалась на оси камеры ЗА спиной и проходила сквозь камеру).
// Та же коробка ±45×±50, что и раньше (попадает в кадр ~10 пылинок — как в одобренном v4.2), у камеры гаснет, поверх комплекса дыры — чёрная (аддитивно невидима).
const NEAR_N = 120, NEAR_MIN = 10, nearArr = new Float32Array(NEAR_N * 3), nearSpd = new Float32Array(NEAR_N), nearCol = new Float32Array(NEAR_N * 3).fill(1);
const nearSpawn = (i, zMin, zMax) => {
  nearArr[i * 3] = (Math.random() - 0.5) * 90; nearArr[i * 3 + 1] = (Math.random() - 0.5) * 50; nearArr[i * 3 + 2] = -(zMin + Math.random() * (zMax - zMin));
};
for (let i = 0; i < NEAR_N; i++) { nearSpawn(i, NEAR_MIN, 120); nearSpd[i] = 0.6 + Math.random() * 0.8; }
const nearGeo = new THREE.BufferGeometry(); nearGeo.setAttribute('position', new THREE.BufferAttribute(nearArr, 3)); nearGeo.setAttribute('color', new THREE.BufferAttribute(nearCol, 3));
const nearMat = new THREE.PointsMaterial({ size: 1.4, map: TEX_SOFT, color: 0xd8d0c4, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
const dustNear = new THREE.Points(nearGeo, nearMat); dustNear.frustumCulled = false; dustNear.visible = false;
const SH_C = new THREE.Vector2(), DISC_AX = new THREE.Vector2(), DUST_V = new THREE.Vector3(), DUST_A = new THREE.Vector3();   // комплекс дыры в NDC: центр и ось диска — пыль перед ним прячем
const DISC_E1 = new THREE.Vector3().crossVectors(DN0, new THREE.Vector3(0, 0, 1)).normalize();   // большая ось диска на экране
let dustFrame = 0, dustCulled = false;
scene.add(dustNear);

/* ───────────────────────── созвездия ───────────────────────── */
const CONST = {
  lyra: { name: 'Лира', pts: [[0, 1.3], [-0.3, 0.6], [0.3, 0.6], [-0.35, -0.1], [0.4, -0.3]], lines: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4]] },
  gemini: { name: 'Близнецы', pts: [[0, 2.2], [-0.6, 0.5], [-1.2, -0.3], [0.9, 1.8], [0.9, 0.0], [1.2, -1.2]], lines: [[0, 1], [1, 2], [3, 4], [4, 5], [0, 3]] },
  orion: { name: 'Орион', pts: [[2.4, 3.0], [0.2, 3.2], [1.0, 1.9], [1.5, 1.6], [2.0, 1.3], [2.4, -0.4], [0.0, -0.9]], lines: [[0, 1], [1, 2], [0, 4], [2, 3], [3, 4], [2, 6], [4, 5], [6, 5]] },
  scorpius: { name: 'Скорпион', pts: [[-0.7, 1.4], [-0.3, 1.0], [0.0, 1.3], [0.2, 0.2], [0.4, -0.5], [0.5, -1.1], [0.5, -1.7], [0.3, -2.2], [0.2, -2.7], [-0.1, -2.9], [-0.5, -2.8], [-0.8, -2.5], [-0.6, -2.1]], lines: [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12]] },
  ursa: { name: 'Большая Медведица', pts: [[0, 2], [0.1, 0], [2.0, -0.4], [2.3, 1.5], [3.6, 1.6], [4.9, 1.9], [6.3, 1.5]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]] },
  cassiopeia: { name: 'Кассиопея', pts: [[0, 1.2], [0.9, 0.2], [1.9, 1.0], [2.9, 0.3], [3.9, 1.1]], lines: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  cygnus: { name: 'Лебедь', pts: [[0, 3.0], [0, 1.0], [0.2, -1.6], [1.8, 0.4], [-1.9, 1.2]], lines: [[0, 1], [1, 2], [4, 1], [1, 3]] },
  draco: { name: 'Дракон', pts: [[0, 0], [0.55, 0.45], [0.9, -0.15], [0.35, -0.5], [-0.2, -0.9], [-0.9, -1.2], [-1.3, -1.9], [-0.9, -2.5], [-0.1, -2.7], [0.7, -2.4], [1.3, -1.8], [1.9, -1.5], [2.6, -1.7], [3.0, -2.3]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13]] },
  taurus: { name: 'Телец', pts: [[2.2, 1.4], [0.5, 0.5], [-0.2, 0.1], [-0.8, -0.3], [-1.4, -0.7], [-1.3, 1.0], [-2.4, 1.3]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6]] },
  pegasus: { name: 'Пегас', pts: [[0, 0], [0, 2.2], [2.0, 2.4], [2.2, 0.3], [-1.6, -1.4]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4]] },
  centaurus: { name: 'Кентавр', pts: [[0, 0], [0.7, 0.5], [1.3, 1.1], [2.1, 1.5], [1.6, 0.3], [0.6, -0.6], [-0.2, -0.9]], lines: [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [5, 6], [6, 0]] },
  corvus: { name: 'Ворон', pts: [[0, 0.4], [1.0, 0.6], [1.3, -0.4], [0.3, -0.6], [-0.6, -1.4]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4]] },
};

const CH_Z = (i) => -70 * (i + 1);
const constGroups = {};
function buildConstellation(key, i, side) {
  const def = CONST[key];
  const cx = def.pts.reduce((a, p) => a + p[0], 0) / def.pts.length;
  const cy = def.pts.reduce((a, p) => a + p[1], 0) / def.pts.length;
  const scale = 1.8;
  const P = def.pts.map(([x, y]) => new THREE.Vector3((x - cx) * scale, (y - cy) * scale, (Math.random() - 0.5) * 0.6));
  const g = new THREE.Group();
  g.position.set(side === 'left' ? 12 : -12, (i % 2 ? 1 : -1) * 1.5, CH_Z(i));

  const starMat = new THREE.PointsMaterial({ size: 0.45, map: TEX_STAR, color: 0xfff3df, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
  g.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(P), starMat));

  const lp = [];
  for (const [a, b] of def.lines) lp.push(P[a], P[b]);
  const lineMat = new THREE.LineBasicMaterial({ color: 0x9db2cc, transparent: true, opacity: 0, depthWrite: false, fog: false });
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lp), lineMat));

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow(120, 150, 210), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  glow.scale.set(14, 14, 1);
  g.add(glow);

  scene.add(g);
  constGroups[i] = { group: g, starMat, lineMat, glow, tLine: 0, tGlow: 0, tStar: 0, phase: Math.random() * 6 };
}
chapters.forEach((ch, i) => { if (ch.constellation) buildConstellation(ch.constellation, i, ch.side); });

/* ───────────────────────── камера ───────────────────────── */
const camPos = new THREE.Vector3(0, 0, 40), camLook = new THREE.Vector3(0, 0, -100);
const tPos = camPos.clone(), tLook = camLook.clone();
const bPos = camPos.clone(), bLook = camLook.clone();   // цель главы без «дыхания» камеры
const lookTmp = new THREE.Vector3();
let roll = 0, finD = 330, finDist = 330, finT = 0;
let orbit = null, orbitT = 0;   // полёт вдоль дыры в главах после вспышки
let mx = 0, my = 0, smx = 0, smy = 0;

// Куда смотрит камера в каждой главе.
// Дыра — всегда на свободной от текста стороне. Нормаль диска и «высота над плоскостью» — для ракурсов у дыры.
const DN = new THREE.Vector3(0, 1, 0.22).normalize();
const CAMR = { R: 330, off: 55 };   // расстояние/высота камеры у дыры в главах (отладка: __sky.camR)
// поза дыры в каждой главе после вспышки: R — дистанция (Rs), off — высота над диском (Rs), roll — крен (рад), side — сдвиг дыры вправо (доля).
// Каждая глава — свой ракурс: сверху/сбоку/издалека, крен в обе стороны — дыра «меняет позу» между главами (просьба пользователя).
// Крен всегда диагональный «/» ~25–35°: слева крыло диска уходит вниз-влево, справа — вверх-вправо (знак отрицательный:
// camera.rotateZ(+) даёт на экране «\»). Между главами НЕ сбрасывается. Позы различаются высотой (off), дистанцией (R), азимутом.
const POSE = {
  6:  { R: 300, off: 115, roll: -0.60, side: 1.0 },  // «Благодарность» — сверху, диск почти лицом
  7:  { R: 320, off:  55, roll: -0.55, side: 1.0 },  // кровь — классика, сбоку
  8:  { R: 350, off:  24, roll: -0.52, side: 0.9 },  // Ливерпуль — почти в плоскости, диск тонкий
  9:  { R: 280, off: 140, roll: -0.62, side: 1.0 },  // грех — сверху вниз
  10: { R: 340, off:  75, roll: -0.50, side: 0.9 },  // зло
  11: { R: 310, off:  32, roll: -0.58, side: 1.0 },  // слушание — низко, диск режет кадр
  12: { R: 360, off:  95, roll: -0.61, side: 0.8 },  // Ферми — чуть дальше
  13: { R: 290, off:  60, roll: -0.56, side: 0.9 },  // молчание — снова близко
  5:  { R: 330, off:  60, roll: -0.55, side: 1.0 },  // «Вспышка» — дыра возникает уже огромной (правка пользователя: «маленький глаз»)
};
const ROLL_HOLE = -0.55;   // диагональ «/» ~31° — с главы «Вспышка» и до конца
const planeY = (az, R, off) => BH_POS.y + (off - DN.z * R * Math.cos(az)) / DN.y;   // y камеры, дающий отступ off от плоскости диска
const HOLE_R = 460;                                                                   // 16 радиусов Шварцшильда
// камера у дыры: стоим почти в плоскости диска (off — высота над ней), смотрим мимо центра — дыра не по центру кадра
// holeCam: камера на дистанции R (высота off над диском) под азимутом a; дыра встаёт в заданную ТОЧКУ ЭКРАНА (NDC hx, hy) с учётом крена roll:
// крен поворачивает экранный сдвиг, поэтому look-смещение считается в повернутой рамке (иначе дыра «уезжает» вбок).
const HOLE_NDC = { phone: [0.40, 0.50], desk: [0.50, 0.14] };   // телефон: правый верхний квадрант, слева — чёрный космос; компьютер: правее
function holeCam(a, R, off, holeSide, narrow, sideK = 1, rollT = 0) {
  if (narrow) R = 450 + (R - 320) * 0.25; else R *= 1.32;       // телефон: ≈ 16 Rs (v4.0: отъезд ~12% — тень и нижняя дуга целиком над карточкой); компьютер: на 32% дальше
  const pos = new THREE.Vector3(BH_POS.x + Math.sin(a) * R, planeY(a, R, off), BH_POS.z + Math.cos(a) * R);
  const right = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
  const halfH = R * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)), halfW = halfH * innerWidth / innerHeight;
  const hx = (narrow ? HOLE_NDC.phone[0] : HOLE_NDC.desk[0] * sideK + 0.12 * (1 - sideK)), hy = narrow ? HOLE_NDC.phone[1] : HOLE_NDC.desk[1];
  const X = hx * halfW, Y = hy * halfH, c = Math.cos(rollT), sn = Math.sin(rollT);
  const ox = X * c - Y * sn, oy = X * sn + Y * c;              // смещение дыры в непокренённой рамке камеры
  const look = BH_POS.clone().addScaledVector(right, -ox).add(new THREE.Vector3(0, -oy, 0));   // смотрим в точку «напротив» дыры   // телефон: дыра выше (над карточкой) и левее
  const fwd = BH_POS.clone().sub(pos).normalize();
  const cpos = pos.clone().addScaledVector(fwd, 60).addScaledVector(right, narrow ? 0 : holeSide * 18).add(new THREE.Vector3(0, 3, 0));
  return { pos, look, cpos };
}
function chapterTargets(i) {
  const ch = chapters[i], z = CH_Z(i);
  const narrow = innerWidth < 900;
  if (ch.kind === 'flash') {
    // дыра возникает уже колоссальной: камера сразу у неё (как в следующих главах), перелёт из созвездия прячется за белым
    const P = POSE[5], az = -0.95;
    return { ...holeCam(az, P.R, P.off, 1, narrow, P.side, P.roll), az, R: P.R, off: P.off, holeSide: 1, roll: P.roll, side: P.side };
  }
  if (ch.kind === 'epilogue') {
    // рядом с дырой, почти в плоскости диска — диск нависает; дыра чуть выше центра, под ним текст
    const D = 330, az = 0.75;
    return { pos: new THREE.Vector3(BH_POS.x + Math.sin(az) * D, planeY(az, D, 14), BH_POS.z + Math.cos(az) * D), look: new THREE.Vector3(BH_POS.x + 12, BH_POS.y - (narrow ? 40 : 60), BH_POS.z), D, az };
  }
  if (i > FLASH_I) {
    // после вспышки каждая глава смотрит на дыру со своего бока, вблизи — и летит вдоль неё (см. loop)
    const P = POSE[i] || { R: CAMR.R, off: CAMR.off, roll: ROLL_HOLE, side: 1 };
    const az = -0.6 + (i - FLASH_I - 1) * 0.35;
    const holeSide = 1;                                             // дыра справа, текст — слева (просьба пользователя)
    return { ...holeCam(az, P.R, P.off, holeSide, narrow, P.side, P.roll), az, R: P.R, off: P.off, holeSide, roll: P.roll, side: P.side };
  }
  const g = constGroups[i].group.position;
  if (narrow) return { pos: new THREE.Vector3(0, -2, z + 55), look: new THREE.Vector3(g.x * 0.5, g.y - 18, g.z) };
  return { pos: new THREE.Vector3(0, 0, z + 45), look: new THREE.Vector3(-g.x * 0.95, g.y, g.z) };
}

/* ───────────────────────── интерфейс ───────────────────────── */
const stage = $('#stage');
const arts = chapters.map((ch, i) => {
  const a = document.createElement('article');
  a.className = 'chapter';
  a.dataset.side = (ch.kind === 'normal' && i > chapters.findIndex((c) => c.kind === 'flash')) ? 'left' : ch.side;   // у дыры текст всегда слева, дыра справа
  a.dataset.kind = ch.kind;
  const constName = ch.constellation ? CONST[ch.constellation].name : (ch.kind === 'flash' ? 'Солнце' : '');
  a.innerHTML = `
    <div class="bigyear chalk">${ch.yearBig}</div>
    <div class="panel">
      <div class="meta"><span>${ch.year}</span>${constName ? `<span>${constName}</span>` : ''}</div>
      <h2 class="ttl chalk"></h2>
      <p class="ctx"></p>
      ${ch.formulas ? `<div class="formulas">${ch.formulas.map(() => '<div class="formula chalk"></div>').join('')}</div>` : ''}
      ${ch.doc ? `<div class="doc"><div class="doc-head">${ch.doc.head.join('<br>')}</div><div class="doc-to">${ch.doc.to}<br>${ch.doc.salut}</div></div>` : ''}
      ${ch.quotes.map((q) => `
        <blockquote class="quote">
          <div class="q-ru chalk"></div>
          ${q.who ? `<div class="q-who">${q.who}</div>` : ''}
          <div class="q-en">${q.en}</div>
        </blockquote>`).join('')}
      ${ch.doc ? `<div class="doc-sign">${ch.doc.sign.join('<br>')}</div>` : ''}
      <div class="src">${ch.source}</div>
      ${ch.after ? '<div class="after chalk"></div>' : ''}
    </div>`;
  stage.appendChild(a);
  return a;
});

const progress = $('#progress');
const dots = chapters.map((ch, i) => {
  const d = document.createElement('i');
  d.title = `${ch.year} — ${ch.title}`;
  d.addEventListener('click', () => go(i));
  progress.appendChild(d);
  return d;
});

const hintNext = $('#hint-next');
const audioHint = $('#audio-hint');
// iOS может прервать аудио-сессию (наушники/уведомление): любое касание экрана будит контекст
document.addEventListener('pointerdown', () => { if (audio.started) audio.start(); }, true);
hintNext.textContent = isNarrow() ? 'свайп ↑' : 'дальше ↓';

const modal = $('#modal-sources');
$('#sources-list').innerHTML = chapters.map((ch) => `<li><b>${ch.year} · ${ch.title}</b><span>${ch.source}</span></li>`).join('');
$('#sources-note').textContent = sourcesNote;

/* ───────────────────────── появление текста ───────────────────────── */
let revealToken = 0;

// текст длиннее карточки (телефон) — карточка едет вниз вместе с печатью, если читатель сам не ушёл вверх
function pinScroll(el) {
  const p = el.closest('.panel'); if (!p) return;
  if (p.scrollHeight - p.scrollTop - p.clientHeight < 56) p.scrollTop = p.scrollHeight;
}

function typeChalk(el, text, ms, token) {
  el.innerHTML = '';
  const chars = Array.from(text);
  const spans = chars.map((c) => { const s = document.createElement('span'); s.className = 'ch'; s.textContent = c; el.appendChild(s); return s; });
  return new Promise((resolve) => {
    let k = 0;
    const step = () => {
      if (token !== revealToken || k >= spans.length) return resolve();
      spans[k].classList.add('on');
      if (k % 3 === 0) pinScroll(el);
      const c = chars[k];
      if (!/\s/.test(c) && (k % 3 === 0 || /[,.:;!?…]/.test(c))) audio.chalkTick();
      k++;
      const pause = /\s/.test(c) ? ms * 0.5 : /[,.…;:!?—]/.test(c) ? ms * 3 : ms * (0.65 + Math.random() * 0.8);
      setTimeout(step, pause);
    };
    step();
  });
}

function typeWords(el, text, token) {
  el.innerHTML = '';
  const parts = text.split(/(\s+)/);
  const spans = parts.map((w) => { const s = document.createElement('span'); s.className = 'w'; s.textContent = w; el.appendChild(s); return s; });
  return new Promise((resolve) => {
    let k = 0;
    const step = () => {
      if (token !== revealToken || k >= spans.length) return resolve();
      spans[k].classList.add('on');
      if (k % 3 === 0) pinScroll(el);
      if (k % 4 === 0) audio.typeTick();
      k++;
      setTimeout(step, 36 + Math.random() * 30);
    };
    step();
  });
}

async function playChapter(i) {
  const ch = chapters[i], art = arts[i];
  const token = ++revealToken;
  const alive = () => token === revealToken;
  if (art.dataset.done) {                                     // глава уже прочитана — показываем сразу, без повторной печати
    art.classList.add('text', 'instant');                       // v4.4: плотно, за 0.35 с (иначе полупрозрачная карточка «отмывается» диском)
    art.querySelectorAll('.ch, .w').forEach((e) => e.classList.add('on'));
    art.querySelectorAll('.doc, .q-who, .q-en, .src, .after, .doc-sign').forEach((e) => e.classList.add('on'));
    return;
  }
  art.querySelectorAll('.doc, .q-who, .q-en, .src, .after, .doc-sign').forEach((e) => e.classList.remove('on'));   // недопечатанная: английский/источник не торчат вперёд русского
  art.classList.add('text');
  await wait(500); if (!alive()) return;
  await typeChalk(art.querySelector('.ttl'), ch.title, 70, token); if (!alive()) return;
  await wait(350); if (!alive()) return;
  await typeWords(art.querySelector('.ctx'), ch.context, token); if (!alive()) return;
  const doc = art.querySelector('.doc'); if (doc) { doc.classList.add('on'); await wait(900); if (!alive()) return; }
  if (ch.formulas) {
    await wait(400); if (!alive()) return;
    const fs = art.querySelectorAll('.formula');
    for (let k = 0; k < ch.formulas.length; k++) {
      await typeChalk(fs[k], ch.formulas[k], 26, token); if (!alive()) return;
      await wait(500); if (!alive()) return;
    }
    await wait(700); if (!alive()) return;
  } else { await wait(500); if (!alive()) return; }
  const quotes = art.querySelectorAll('.quote');
  for (let qi = 0; qi < ch.quotes.length; qi++) {
    const q = quotes[qi];
    await typeChalk(q.querySelector('.q-ru'), ch.quotes[qi].ru, 38, token); if (!alive()) return;
    const who = q.querySelector('.q-who'); if (who) who.classList.add('on');
    await wait(300); if (!alive()) return;
    q.querySelector('.q-en').classList.add('on');
    await wait(900); if (!alive()) return;
  }
  const dsg = art.querySelector('.doc-sign');
  if (dsg) { await wait(700); if (!alive()) return; dsg.classList.add('on'); await wait(900); if (!alive()) return; }
  art.querySelector('.src').classList.add('on');
  const after = art.querySelector('.after');
  if (after && ch.after) {
    await wait(1400); if (!alive()) return;
    after.classList.add('on');
    await typeChalk(after, ch.after, 45, token);
  }
  if (alive()) art.dataset.done = '1';
}

/* ───────────────────────── главы ───────────────────────── */
const flashEl = $('#flash');
const timers = new Set();
const schedule = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
const clearTimers = () => { timers.forEach(clearTimeout); timers.clear(); };

const FLASH_I = chapters.findIndex((c) => c.kind === 'flash');
let current = -1, started = false, modalOpen = false;
let flare = null, sunDim = false, flashSeen = false, scared = false, flareT = -1, finAz = 0.75, prologue = false;

function go(i) {
  if (introActive) return;                                          // v4.5: идёт 3D-вступление (в т.ч. свободный обзор — там тянут экран) — главы не листаем
  i = Math.max(0, Math.min(chapters.length - 1, i));
  if (i === current) return;
  enterChapter(i);
}

// До вспышки в центре неба — солнце, после — дыра. Возвращаемся назад — солнце возвращается.
function setSkyObject(hole) {
  holeTarget = hole && !bh.disabled ? 1 : 0;
}
function resetSun(i) {
  flare = null; sunDim = false;
  flashEl.style.transition = 'none'; flashEl.style.opacity = '0';
  setSkyObject(i >= FLASH_I);
}

function runFlash(i, back = false) {
  if (back) {
    // возвращаемся назад из следующих глав: взрыв не повторяем — дыра уже стоит, карточка через 1.2 с
    sunDim = false; flare = null; setSkyObject(true);
    audio.unsilence(1); audio.setGeiger(flashSeen ? 0.1 : 0.3); audio.heartbeat(false); audio.tinnitus(false); audio.ambient(true, 0.8);
    schedule(() => playChapter(i), 1200);
    return;
  }
  sunDim = false; flare = null;
  setSkyObject(false);            // пока — солнце
  audio.unsilence(1); audio.setGeiger(0.7); audio.heartbeat(true);
  schedule(() => {
    audio.setGeiger(2.6); audio.setPulse(150, 1.3);
    audio.riser();
  }, 1500);
  schedule(() => {               // v4.4: перед взрывом мир гаснет в чёрное (1 с, вместе с riser) — и только тогда белое
    blackout.style.transition = 'opacity 1s ease-in'; blackout.style.opacity = '1';
  }, 1900);
  schedule(() => {
    flashEl.style.transition = 'none';
    flashEl.style.opacity = reduced ? '0.85' : '1';
    blackout.style.transition = 'none'; blackout.style.opacity = '0';   // за белым экраном чёрное уже не нужно
    audio.silence(); audio.heartbeat(false); audio.setGeiger(0); audio.setPulse(0, 0);
    flare = null; sunDim = true; flashSeen = true;
    setSkyObject(true);           // за белым экраном солнца больше нет
  }, 3000);
  schedule(() => {
    flashEl.style.transition = 'opacity 3s ease-out'; flashEl.style.opacity = '0';
    audio.tinnitus(true);
  }, 3900);
  // v3.9: текст — только когда белая вспышка почти сошла (3.9–6.9 с), иначе кадр «молочный» и текст тонет
  schedule(() => playChapter(i), 6500);
  schedule(() => { audio.unsilence(0.45); audio.tinnitus(false); audio.ambient(true, 0.6); }, 11500);   // из тишины после взрыва — первым звучит настоящий гул дыры
}

function enterChapter(i) {
  const prev = current; current = i;
  const ch = chapters[i];
  clearTimers();
  revealToken++;
  arts.forEach((a, k) => { a.classList.toggle('active', k === i); a.classList.remove('text', 'instant'); });
  dots.forEach((d, k) => d.classList.toggle('on', k === i));
  $('#hint-next').classList.toggle('show', i === 0);
  if (prologue) finishPrologue();
  resetFinale();
  const t = chapterTargets(i);
  tPos.copy(t.pos); tLook.copy(t.look); bPos.copy(t.pos); bLook.copy(t.look);
  finD = t.D || 330; finDist = finD; finT = 0; finAz = t.az ?? 0.75;
  orbit = (t.az != null && (ch.kind === 'normal' || ch.kind === 'flash')) ? { az: t.az, R: t.R, off: t.off, holeSide: t.holeSide, roll: t.roll ?? ROLL_HOLE, sideK: t.side ?? 1 } : null; orbitT = 0;
  if (t.cpos && constGroups[i]) { const g = constGroups[i].group; g.position.copy(t.cpos); g.lookAt(t.pos); }
  for (const k in constGroups) {
    const g = constGroups[k];
    g.tLine = +k === i ? 0.55 : 0;
    g.tGlow = +k === i ? 0.32 : 0;
    g.tStar = +k === i ? 1 : 0;
  }
  audio.setMood(ch.id);
  if (ch.kind !== 'flash') audio.ambient(i >= FLASH_I && ch.kind !== 'epilogue');   // v4.1: дыра на экране — вместо музыки настоящий эмбиент; во «Вспышке» он входит в момент открытия дыры
  if (ch.kind === 'flash') { runFlash(i, prev > i && flashSeen); return; }
  if (ch.kind === 'epilogue') { runEpilogue(i); return; }
  resetSun(i);
  audio.subSwell(false); audio.stomp(false);
  // счётчик: тихо до Тринити; после — щёлкает фоном, кроме главы Ферми (облегчение).
  // Перескочил вспышку — он не умолкает вообще: тишина только тому, кто прошёл через белое.
  let geiger = 0;
  if (ch.id === 'trinity') geiger = 0.5;
  else if (i > FLASH_I && ch.id !== 'fermi') geiger = flashSeen ? 0.1 : 0.3;
  audio.setGeiger(geiger); audio.heartbeat(false); audio.tinnitus(false); audio.unsilence(1);
  if (ch.id === 'blood' && !scared) { scared = true; schedule(() => audio.scare(), 2500); }   // один страшный звук — при первом полном масштабе
  if (ch.id === 'liverpool') {
    // «Ливерпуль и Лос-Аламос»: топот толпы набирает силу — и обрывается в звонящую тишину
    schedule(() => audio.stomp(true), 2500);
    schedule(() => { audio.stomp(false); audio.cutMusic(); audio.tinnitus(true, 0.016); }, 24000);
    schedule(() => { audio.tinnitus(false); audio.setMood('liverpool'); }, 30000);
  }
  schedule(() => playChapter(i), 900);
}

// Финал: музыка обрывается разом — звон в ушах, мел, голос дыры. Потом тема — целиком, на струнных.
// Потом квазар: три секунды подъёма — и удар, белое, пустота. И тому, кто досидел, — поле.
function resetFinale() {
  flareT = -1; bh.uniforms.uFlare.value = 0; bh.setBloom(0.5);
  blackout.style.transition = 'none'; blackout.style.opacity = '0';
  fieldEl.classList.remove('on'); document.body.classList.remove('lobby');
  audio.field(false);
}
function runEpilogue(i) {
  resetSun(i);
  audio.cutMusic(); audio.subSwell(true); audio.setGeiger(flashSeen ? 0 : 0.25); audio.heartbeat(false);
  audio.unsilence(0.35); audio.tinnitus(true, 0.018);
  schedule(() => playChapter(i), 1400);
  schedule(() => audio.tinnitus(false), 14000);
  schedule(() => audio.finaleTheme(), 22000);
  schedule(() => { audio.flare(); flareT = performance.now(); }, 42000);
  schedule(() => {
    flashEl.style.transition = 'none'; flashEl.style.opacity = reduced ? '0.85' : '1';
    audio.silence(); audio.tinnitus(true, 0.02);
    blackout.style.transition = 'opacity 3s ease-in'; blackout.style.opacity = '1';
  }, 45000);
  schedule(() => { flashEl.style.transition = 'opacity 4s ease-out'; flashEl.style.opacity = '0'; }, 45600);
  schedule(() => { holeTarget = 0; bh.uniforms.uFlare.value = 0; audio.tinnitus(false); }, 54000);   // за чёрным дыры больше нет
  schedule(() => audio.tinnitus(true, 0.008), 56000);
  schedule(() => { fieldEl.classList.add('on'); document.body.classList.add('lobby'); lobbySince = performance.now(); audio.field(true); audio.tinnitus(false); }, 66000);
}

/* ───────────────────────── цикл ───────────────────────── */
let last = performance.now(), tAcc = 0, bhChecked = false, camFast = 0;
const prevCamPos = new THREE.Vector3();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now; tAcc += dt;
  if (introActive) { requestAnimationFrame(loop); return; }   // идёт 3D-вступление (свой рендер): небо не рисуем — второй контекст не грузим

  // финал: медленно падаем к дыре и чуть раскачиваемся вокруг неё — фон плывёт, глубина читается
  const fin = current === chapters.length - 1;
  tPos.copy(bPos); tLook.copy(bLook);
  if (fin) {
    finDist = Math.max(finDist - dt * 0.8, finD * 0.9);
    finT += dt;
    const a = finAz + Math.sin(finT * 0.03) * 0.3;
    tPos.set(BH_POS.x + Math.sin(a) * finDist, planeY(a, finDist, 14 + Math.sin(finT * 0.05) * 8), BH_POS.z + Math.cos(a) * finDist);
  } else if (orbit && chapters[current] && (chapters[current].kind === 'normal' || chapters[current].kind === 'flash')) {
    // летим вдоль дыры: камера непрерывно обходит её, диск течёт мимо, созвездие летит рядом с нами
    orbitT += dt;
    const narrow = innerWidth < 900;
    const a = orbit.az + orbitT * 0.07;
    const c = holeCam(a, orbit.R, orbit.off + Math.sin(orbitT * 0.12) * 8, orbit.holeSide, narrow, orbit.sideK, orbit.roll);
    tPos.copy(c.pos); tLook.copy(c.look);
    tPos.x += Math.sin(tAcc * 0.05) * 2.0; tPos.y += Math.sin(tAcc * 0.037) * 1.2;
    const g = constGroups[current];
    if (g) {
      // созвездие — в свободном углу кадра (NDC), не поверх тени: телефон — верхний левый угол над Сатурном, компьютер — над панелью слева
      camera.updateMatrixWorld();
      SAT_T.set(narrow ? -0.70 : -0.52, narrow ? 0.86 : 0.66, 0.5).unproject(camera);   // телефон: самый верхний левый угол — над Сатурном, не на нём SAT_DIR.copy(SAT_T).sub(camera.position).normalize();
      const cd = narrow ? 150 : 260;                                     // ближе дыры — летит рядом с камерой
      g.group.position.copy(camera.position).addScaledVector(SAT_DIR, cd); g.group.lookAt(c.pos);
    }
  } else if (chapters[current] && chapters[current].kind === 'normal') {
    tPos.x += Math.sin(tAcc * 0.05) * 2.0; tPos.y += Math.sin(tAcc * 0.037) * 1.2;   // небо живое, не плакат
  }
  // крен: с главы «Вспышка» (current >= FLASH_I) дыра постоянно стоит диагональю ~43° — без сброса между главами
  const rollT = fin ? (innerWidth < 900 ? -0.06 : -0.09) : (current >= FLASH_I && chapters[current] && chapters[current].kind !== 'epilogue' ? (orbit ? orbit.roll : ROLL_HOLE) : 0);
  roll += (rollT - roll) * (1 - Math.exp(-dt * 0.8));

  const k = 1 - Math.exp(-dt * 2.2);
  camPos.lerp(tPos, k); camLook.lerp(tLook, k);
  const camSpeed = dt > 0 ? prevCamPos.distanceTo(camPos) / dt : 0; prevCamPos.copy(camPos);   // перелёт между главами → меши диска приглушаем
  camFast += (THREE.MathUtils.clamp((camSpeed - 90) / 220, 0, 1) - camFast) * (1 - Math.exp(-dt * 4));
  const kp = 1 - Math.exp(-dt * 3);
  smx += (mx - smx) * kp; smy += (my - smy) * kp;
  camera.position.set(camPos.x + smx * 1.6, camPos.y + smy * 1.0, camPos.z);
  lookTmp.set(camLook.x + smx * 0.9, camLook.y + smy * 0.55, camLook.z);
  camera.lookAt(lookTmp);
  if (Math.abs(roll) > 1e-4) camera.rotateZ(roll);   // лёгкий крен в финале — горизонт «не на месте»
  gx += (tgx - gx) * kp; gy += (tgy - gy) * kp;
  if (Math.abs(gx) > 1e-3 || Math.abs(gy) > 1e-3) { camera.rotateY(-gx * 0.12); camera.rotateX(-gy * 0.08); }   // дыра как окно: наклонил телефон — смотришь под другим углом

  // солнца нет — только ночь и то, что осталось после вспышки
  const s = SUN_BASE * (1 + 0.025 * Math.sin(tAcc * 1.1));
  sunLevel += (0 - sunLevel) * (1 - Math.exp(-dt * 1.5));
  // квазар в финале: диск белеет и разгорается за три секунды до удара
  if (flareT > 0) { const fp = Math.min(1, (now - flareT) / 2900); bh.uniforms.uFlare.value = fp * fp; bh.setBloom(0.5 + fp * 1.5); }
  const sunVisible = sunLevel > 0.01;
  sun.visible = sunHalo.visible = sunVisible;
  if (sunVisible) {
    sun.scale.set(s, s, 1);
    sunHalo.scale.set(s * 2.9, s * 2.9, 1);
    sunMat.opacity = sunLevel;
    sunHaloMat.opacity = sunLevel * 0.9;
  }

  // дыра: появляется за белым экраном, диск после вспышки тлеет и медленно разгорается
  holeOn += (holeTarget - holeOn) * (1 - Math.exp(-dt * (chapters[current] && chapters[current].kind === 'flash' ? 2.6 : 0.9)));   // во «Вспышке» дыра встаёт на место, пока белое ещё не сошло
  holeDisk += ((sunDim ? 0.3 : 1) - holeDisk) * (1 - Math.exp(-dt * 0.15));
  bh.uniforms.uHole.value = holeOn;
  bh.uniforms.uDisk.value = holeDisk;
  if (now - lastHoleSync > 250) { audio.setHole(holeOn * (0.55 + 0.45 * Math.min(1, holeDisk))); lastHoleSync = now; }

  // планеты
  moon.rotation.y += dt * 0.05;
  dark.rotation.y += dt * 0.03;

  // пыль
  dust.position.y = Math.sin(tAcc * 0.2) * 0.4;
  dust.rotation.z = Math.sin(tAcc * 0.05) * 0.01;
  nearMat.opacity += (holeOn * 0.22 - nearMat.opacity) * (1 - Math.exp(-dt * 1.5));
  dustNear.visible = nearMat.opacity > 0.005;
  // «запретная зона» на экране (NDC): центр дыры, 1 Rs в NDC_y, ось диска. Пылинка ПЕРЕД тенью — «звезда внутри дыры» (спека v4.0, п.1),
  // пылинка перед диском/дугами — «белое пятно, просвечивающее сквозь диск» (спека v4.2, п.3): у камеры её уводим за спину, «мел» красим в чёрный
  const cull = holeOn > 0.5;
  let kRs = 0; const asp = innerWidth / innerHeight;
  if (cull) {
    camera.updateMatrixWorld();
    DUST_V.copy(BH_POS).project(camera); SH_C.set(DUST_V.x, DUST_V.y);
    const dRs = camera.position.distanceTo(BH_POS) / BH_RS;
    kRs = Math.tan(Math.asin(Math.min(0.95, 2.6 / dRs))) / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) / 2.6;   // NDC_y на 1 Rs
    DUST_A.copy(BH_POS).addScaledVector(DISC_E1, 5 * BH_RS).project(camera);
    const ax = (DUST_A.x - SH_C.x) * asp, ay = DUST_A.y - SH_C.y, al = Math.hypot(ax, ay) || 1;
    DISC_AX.set(ax / al, ay / al);
  }
  // точка NDC → попала ли на комплекс дыры: эллипс 11 Rs вдоль оси диска × 3.9 Rs поперёк (диск, линзированные дуги, тень)
  const onHole = (x, y) => { const px = (x - SH_C.x) * asp, py = y - SH_C.y; const u = (px * DISC_AX.x + py * DISC_AX.y) / (kRs * 11.0), v = (py * DISC_AX.x - px * DISC_AX.y) / (kRs * 3.9); return u * u + v * v < 1.0; };
  if (dustNear.visible) {
    const pull = THREE.MathUtils.clamp((900 - camera.position.distanceTo(BH_POS)) / 600, 0.15, 1.4);
    const kRs3 = kRs * 3.9;                                            // поперечная полуось эллипса дыры, NDC
    for (let i = 0; i < NEAR_N; i++) {
      nearArr[i * 3 + 2] -= dt * nearSpd[i] * (2 + 9 * pull);
      if (nearArr[i * 3 + 2] < -120) nearSpawn(i, NEAR_MIN, 22);      // долетела — рождается снова у камеры (в конусе, не ближе NEAR_MIN)
      const d = -nearArr[i * 3 + 2];
      let on = d > 1 ? THREE.MathUtils.smoothstep(d, NEAR_MIN * 0.75, NEAR_MIN * 2.2) : 0;   // у камеры и за спиной — невидима: ни «выныривания», ни шара
      if (cull && d > 0) {
        DUST_V.set(nearArr[i * 3], nearArr[i * 3 + 1], nearArr[i * 3 + 2]).applyQuaternion(camera.quaternion).add(camera.position).project(camera);
        // экранная проекция пылинки — диск диаметром size/d NDC (three: gl_PointSize = size·H/2d); гаснем, если он задевает эллипс дыры хотя бы краем
        const px = (DUST_V.x - SH_C.x) * asp, py = DUST_V.y - SH_C.y;
        const u = (px * DISC_AX.x + py * DISC_AX.y) / (kRs * 11.0), v = (py * DISC_AX.x - px * DISC_AX.y) / kRs3;
        if (Math.hypot(u, v) < 1.12 + 0.7 / (d * kRs3)) on = 0;
      }
      nearCol[i * 3] = nearCol[i * 3 + 1] = nearCol[i * 3 + 2] = on;
    }
    nearGeo.attributes.position.needsUpdate = true; nearGeo.attributes.color.needsUpdate = true;
    dustNear.position.copy(camera.position); dustNear.quaternion.copy(camera.quaternion);
  }
  // «мел» (700 пылинок у доски, часть — у камеры): попавшие на диск — чёрные, проверяем каждый 4-й кадр
  if (cull && (dustFrame++ & 3) === 0) {
    let changed = false;
    for (let i = 0; i < DUST_N; i++) {
      DUST_V.set(dpos[i * 3], dpos[i * 3 + 1], dpos[i * 3 + 2]).applyMatrix4(camera.matrixWorldInverse);
      let on = THREE.MathUtils.clamp((-DUST_V.z - 1.0) / 1.5, 0.0, 1.0);   // v4.3: ближе 2.5 единиц к камере — гаснем (спрайт растёт в серый шар)
      if (on > 0 && DUST_V.z < 0) { DUST_V.applyMatrix4(camera.projectionMatrix); if (onHole(DUST_V.x, DUST_V.y)) on = 0; }
      if (Math.abs(dustCol[i * 3] - on) > 0.02 || (!on && dustCol[i * 3] !== 0)) { dustCol[i * 3] = dustCol[i * 3 + 1] = dustCol[i * 3 + 2] = on; changed = true; if (!on) dustCulled = true; }
    }
    if (changed) dustGeo.attributes.color.needsUpdate = true;
  } else if (!cull && dustCulled) { dustCulled = false; dustCol.fill(1); dustGeo.attributes.color.needsUpdate = true; }

  // созвездия
  const kc = 1 - Math.exp(-dt * 1.5);
  for (const key in constGroups) {
    const g = constGroups[key];
    g.lineMat.opacity += (g.tLine - g.lineMat.opacity) * kc;
    g.glow.material.opacity += (g.tGlow - g.glow.material.opacity) * kc;
    g.starMat.opacity += (g.tStar * (0.8 + 0.2 * Math.sin(tAcc * 2.3 + g.phase)) - g.starMat.opacity) * kc;
  }

  try { bh.render(camera, tAcc); } catch (e) { bh.disable(); console.error(e); }
  if (bhModel.api) bhModel.api.update(camera, tAcc, { disk: holeDisk, hole: holeOn, flare: bh.uniforms.uFlare.value, fast: camFast });
  // у дыры небо целиком считает трассировка (со своими звёздами и линзированием): ближние 3D-звёзды/туманности гасим —
  // иначе они рисуются поверх чёрной тени («звёзды внутри дыры») и серой вуалью ложатся на диск
  for (const o of FG_SKY) { o.visible = holeOn < 0.985; if (o.visible) o.material.opacity = o.userData.o * (1 - holeOn); }
  // Миниатюрный 3D-Сатурн для масштаба: «крошечная планета с кольцами» на 10 часов относительно дыры, сразу за верхней
  // линзированной дугой (экранная привязка — он всегда там, откуда ни смотри). Диаметр ≈ 1/17 тени. Светит в него только диск дыры.
  const nearHole = current >= FLASH_I && chapters[current] && chapters[current].kind !== 'epilogue';
  saturn.visible = nearHole && holeOn > 0.5;
  if (saturn.visible) {
    SAT_UP.set(0, 1, 0).applyQuaternion(camera.quaternion); SAT_RIGHT.set(1, 0, 0).applyQuaternion(camera.quaternion);
    // «10 часов» относительно дыры, на 0.78 полувысоты кадра на глубине дыры — сразу за верхней линзированной дугой, всегда в кадре
    // экранная привязка: NDC дыры → Сатурн на «9:30» от неё, отступ в радиусах тени (за внешним свечением линзированной дуги),
    // глубина — как у дыры (unproject на луч). Радиус тени в NDC: asin(2.6 Rs / дистанция).
    camera.updateMatrixWorld();
    SAT_T.copy(BH_POS).project(camera);                                   // NDC дыры
    const narrow = innerWidth < 900;
    const shY = Math.tan(Math.asin(Math.min(0.95, 2.6 * BH_RS / camera.position.distanceTo(BH_POS)))) / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const shX = shY * innerHeight / innerWidth;
    const sx = SAT_T.x - (narrow ? 2.1 : 2.4) * shX, sy = Math.min(SAT_T.y + (narrow ? 0.75 : 0.6) * shY, 0.88);   // «9:30–10:00», в пустом чёрном космосе за свечением
    SAT_T.set(sx, sy, SAT_T.z).unproject(camera);                        // точка на луче (дальняя)
    SAT_DIR.copy(SAT_T).sub(camera.position).normalize();
    SAT_UP.copy(BH_POS).sub(camera.position);                             // глубина дыры вдоль луча
    SAT_T.copy(camera.position).addScaledVector(SAT_DIR, SAT_UP.length());
    if (!saturn.userData.placed) { saturn.position.copy(SAT_T); saturn.userData.placed = true; }
    saturn.position.lerp(SAT_T, 1 - Math.exp(-dt * 10)); saturn.visible = true;
    saturn.userData.pmat.uniforms.uCam.value.copy(camera.position); saturn.userData.rmat.uniforms.uCenter.value.copy(saturn.position);
    saturn.userData.planet.rotation.y += dt * 0.03;
  }
  if (audioHint && audio.started) audioHint.classList.toggle('on', !audio.running && performance.now() - audio.notRunningSince > 2500);
  renderer.render(scene, camera);
  if (!bhChecked) { bhChecked = true; if ((renderer.info.programs || []).some((p) => p.diagnostics && p.diagnostics.runnable === false)) { console.error('шейдер дыры не собрался — отключаю'); bh.disable(); setSkyObject(current >= FLASH_I); } }
  bh.adapt(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/* ───────────────────────── события ───────────────────────── */
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  mx = (e.clientX / innerWidth - 0.5) * 2;
  my = -(e.clientY / innerHeight - 0.5) * 2;
});

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = isNarrow() ? 72 : 55;
  camera.updateProjectionMatrix();
  bh.setFov(camera.fov);
  bh.resize();
  if (current >= 0) { const t = chapterTargets(current); tPos.copy(t.pos); tLook.copy(t.look); }
});

// можно ли ещё прокручивать панель с текстом в эту сторону (dir: 1 — вниз/дальше, −1 — вверх/назад)
const panelScrolls = (target, dir) => {
  const p = target && target.closest ? target.closest('.panel') : null;
  if (!p || p.scrollHeight <= p.clientHeight + 2) return false;
  return dir > 0 ? p.scrollTop + p.clientHeight < p.scrollHeight - 4 : p.scrollTop > 4;
};
let lock = false, acc = 0;
const nav = (d) => {
  if (lock) return;
  lock = true;
  setTimeout(() => { lock = false; acc = 0; }, 1400);
  go(current + d);
};

addEventListener('wheel', (e) => {
  if (inLobby()) { exitLobby(); return; }
  if (!started || modalOpen || lock) return;
  const dir = e.deltaY > 0 ? 1 : -1;
  if (panelScrolls(e.target, dir)) return;   // текст в панели ещё не дочитан — крутим его
  acc += e.deltaY;
  if (Math.abs(acc) > 50) nav(acc > 0 ? 1 : -1);
}, { passive: true });

addEventListener('keydown', (e) => {
  if (inLobby()) { exitLobby(); return; }
  if (modalOpen) { if (e.key === 'Escape') closeModal(); return; }
  if (!started) return;
  switch (e.key) {
    case 'ArrowRight': case 'ArrowDown': case 'PageDown': case ' ': e.preventDefault(); go(current + 1); break;
    case 'ArrowLeft': case 'ArrowUp': case 'PageUp': e.preventDefault(); go(current - 1); break;
    case 'Home': go(0); break;
    case 'End': go(chapters.length - 1); break;
  }
});

// свайп в любую сторону: вверх или влево — дальше, вниз или вправо — назад.
// Если панель с текстом ещё прокручивается в эту сторону — листается текст, а не глава.
let tX = null, tY = null, tTarget = null;
addEventListener('touchstart', (e) => {
  if (e.touches.length !== 1) { tX = null; return; }
  tX = e.touches[0].clientX; tY = e.touches[0].clientY; tTarget = e.target;
}, { passive: true });
addEventListener('touchcancel', () => { tX = null; }, { passive: true });
addEventListener('touchend', (e) => {
  if (tX == null) return;
  const dx = e.changedTouches[0].clientX - tX, dy = e.changedTouches[0].clientY - tY;
  tX = null;
  if (inLobby()) { if (Math.max(Math.abs(dx), Math.abs(dy)) >= 44) exitLobby(); return; }
  if (!started || modalOpen) return;
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < 44) return;                    // это тап, не свайп
  if (ax > ay) { nav(dx < 0 ? 1 : -1); return; }        // вбок
  const dir = dy < 0 ? 1 : -1;                          // вверх — дальше
  if (panelScrolls(tTarget, dir)) return;
  nav(dir);
}, { passive: true });

/* ───────────────────────── вход / HUD ───────────────────────── */
const blackout = $('#blackout'), fieldEl = $('#field');
// поле — лобби: UI спрятан. Любое движение (свайп, тап, колесо, клавиша) — выход: чернота, и всё сначала
let lobbySince = 0;
const inLobby = () => document.body.classList.contains('lobby') && performance.now() - lobbySince > 4000;
function exitLobby() {
  if (document.body.dataset.exiting) return;
  document.body.dataset.exiting = '1';
  audio.field(false);
  blackout.style.transition = 'opacity 2.5s ease-in'; blackout.style.opacity = '1';
  setTimeout(() => location.reload(), 2800);
}
const soundBtn = $('#btn-sound');
const updateSoundBtn = () => { soundBtn.textContent = audio.muted ? 'звук · выкл' : 'звук · вкл'; };

// гироскоп: на iPhone нужно разрешение — просим здесь, в жесте нажатия
let gx = 0, gy = 0, tgx = 0, tgy = 0, gBase = null;
addEventListener('deviceorientation', (e) => {
  if (e.gamma == null || e.beta == null) return;
  if (!gBase) gBase = { g: e.gamma, b: e.beta };
  tgx = THREE.MathUtils.clamp((e.gamma - gBase.g) / 25, -1, 1);
  tgy = THREE.MathUtils.clamp((e.beta - gBase.b) / 25, -1, 1);
}, { passive: true });

// точка (px, py) в долях картинки → в долях экрана при object-fit: cover
function coverOrigin(img, px, py) {
  const iw = img.naturalWidth || 1584, ih = img.naturalHeight || 672;
  const sc = Math.max(innerWidth / iw, innerHeight / ih), w = iw * sc, h = ih * sc;
  return [((px * iw * sc) - (w - innerWidth) / 2) / innerWidth, ((py * ih * sc) - (h - innerHeight) / 2) / innerHeight];
}
// зрачок открывается в окно: прозрачный круг растёт, за ним — дыра
function openPupil(el, cx, cy, ms) {
  const t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / ms), e = k * k * k;
    const r = e * 130;                                    // vmax: от точки — до всего экрана
    const m = `radial-gradient(circle at ${cx}% ${cy}%, transparent ${Math.max(0, r - 6).toFixed(2)}vmax, #000 ${r.toFixed(2)}vmax)`;
    el.style.webkitMaskImage = m; el.style.maskImage = m;
    if (k < 1) requestAnimationFrame(step); else { el.style.webkitMaskImage = 'none'; el.style.maskImage = 'none'; el.style.opacity = '0'; }
  };
  step();
}
function eyeView() {
  const hv = holeCam(0.9, 330, 55, 1, false); hv.look.copy(BH_POS);
  camPos.copy(hv.pos); camLook.copy(hv.look); tPos.copy(hv.pos); tLook.copy(hv.look); bPos.copy(hv.pos); bLook.copy(hv.look);
  camera.position.copy(hv.pos); camera.lookAt(hv.look);
  holeDisk = 1; sunDim = false; sunLevel = 0;
  return hv;
}
function finishPrologue() {
  if (!prologue) return;
  prologue = false; document.body.classList.remove('pro');
  const pro = $('#prologue');
  if (pro) { pro.style.transition = 'opacity .6s ease'; pro.style.opacity = '0'; setTimeout(() => pro.remove(), 800); }
  audio.stomp(false);
}

/* ── вступление: 3D-комната допроса (hearing/intro.js), пока без звука ──
   «Войти» → чёрное → глаза открываются в комнате 2022: топот за спиной, Робб «Мистер Роберт Оппенгеймер…»,
   морг, взгляд на руку, кулак, адвокат «Вы слышали вопрос?», «…нет» → веки смыкаются → под ними уже лежит поле
   (пролог) → веки открываются → дальше как было: он сидит, глаз, зрачок, дыра */
const hearingCanvas = $('#hearing'), capEl = $('#cap');
let hearing = null, introActive = false, hearingReady = null, enterWithSound = false;   // hearingReady: null — не собрана, false — не собралась, иначе — готова
function endHearing() {
  introActive = false; document.body.classList.remove('intro');
  if (hearing) { try { hearing.dispose(); } catch (e) {} hearing = null; }
  hearingCanvas.remove(); capEl.style.opacity = '0';
}
function prepareHearing() {
  if (hearingReady !== null) return;
  try {
    hearingReady = createHearingIntro(hearingCanvas, {
      cap: capEl,
      hint: $('#hear-hint'), freeLook: true,                       // v4.5: после «…нет» — свободный обзор (тянуть), тап — морг → пролог
      onClosed: () => {
        // за сомкнутыми веками уже разложен первый кадр пролога: он сидит в поле
        const pro = $('#prologue'); pro.style.transition = 'none'; pro.classList.add('on'); eyeView();
        schedule(() => { hearingReady.openLids(1800); startPrologue(enterWithSound); }, 450);
      },
      onOpened: () => endHearing(),
    });
  } catch (e) { console.error('3D-вступление не собралось — будет сразу пролог', e); hearingReady = false; }
}
setTimeout(() => { if (!started) prepareHearing(); }, 1500);   // пока пользователь читает экран входа — сцена и шейдеры уже готовы
async function runHearing(withSound) {
  if (hearingReady === null) prepareHearing();                 // нажали раньше, чем собралось, — собираем сейчас
  if (hearingReady === false) { startPrologue(withSound); return; }
  document.body.classList.add('intro');                            // HUD/точки гаснут сразу при нажатии, не после загрузки GLB
  const h = hearingReady;
  try { await h.ready; }                                        // GLB людей + их текстуры (обычно уже готовы: сцена собирается заранее)
  catch (e) { console.error('3D-фигуры не загрузились — будет сразу пролог', e); hearingReady = false; document.body.classList.remove('intro'); try { h.dispose(); } catch (_) {} startPrologue(withSound); return; }
  hearing = h; introActive = true; document.body.classList.add('intro'); window.__hearing = h; window.__audio = audio;   // отладка (tools/sound-test.mjs)
  h.start(600);                                               // 0.6 с в чёрном — экран входа гаснет, потом первый удар
  if (withSound) audio.introStomp(0.6);                       // толпа бьёт ногами о пол, 3 с по нарастающей — на чёрном; обрыв на склейке (TL.cut = 3.0)
  schedule(() => { if (h.state !== 'done' && h.state !== 'free') h.abandon(); }, 45000);   // страховка: кадры не идут — не висим в чёрном (в свободном обзоре пользователь может сидеть сколько хочет)
}
async function begin(withSound) {
  if (started) return;
  started = true;
  document.body.classList.remove('pre');
  audio.setMuted(!withSound);
  audio.start();                                             // AudioContext — в жесте нажатия (iOS)
  updateSoundBtn();
  if (withSound && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    // диалог гироскопа — ДО вступления: пока он висит, страница стоит, и иначе первые удары топота теряются
    try { await Promise.race([DeviceOrientationEvent.requestPermission(), wait(8000)]); } catch (e) {}
    audio.start();                                           // после системного диалога контекст мог встать на паузу — будим
  }
  const gate = $('#gate');
  gate.classList.add('hidden');
  setTimeout(() => gate.remove(), 1400);
  enterWithSound = withSound;
  runHearing(withSound);
}
// пролог (~9 с): он сидит в поле, музыки нет — только дальний топот. Камера идёт к нему, к глазу —
// и в зрачке открывается вселенная: дыра. Она вспыхивает у него в глазах — белое — и мы в 1923-м.
function startPrologue(withSound) {
  prologue = true; document.body.classList.add('pro');
  const pro = $('#prologue'), wide = $('#pro-wide'), eye = $('#pro-eye');
  pro.classList.add('on');
  if (withSound) audio.stomp(true, true);
  eyeView();                                               // за картинкой уже стоит дыра — камера смотрит на неё в упор
  const [fx, fy] = coverOrigin(wide, 0.5, 0.40);            // его лицо
  const [px, py] = coverOrigin(eye, 0.49, 0.46);            // зрачок
  wide.style.transformOrigin = `${(fx * 100).toFixed(2)}% ${(fy * 100).toFixed(2)}%`;
  wide.style.transition = 'transform 3.4s cubic-bezier(.5,0,.9,.4), opacity 1.1s ease';
  requestAnimationFrame(() => { wide.style.transform = 'scale(2.6)'; });
  schedule(() => {
    eye.style.transition = 'opacity 1.1s ease, transform 3.6s cubic-bezier(.4,0,.8,.4)';
    eye.style.transformOrigin = `${(px * 100).toFixed(2)}% ${(py * 100).toFixed(2)}%`;
    eye.style.opacity = '1'; wide.style.opacity = '0';
    requestAnimationFrame(() => { eye.style.transform = 'scale(1.9)'; });
  }, 2900);
  schedule(() => { holeTarget = 1; openPupil(pro, (px * 100).toFixed(2), (py * 100).toFixed(2), 1900); }, 4200);
  schedule(() => { if (withSound) audio.flare(); flareT = performance.now(); }, 5600);      // квазар — в его глазах
  schedule(() => { flashEl.style.transition = 'none'; flashEl.style.opacity = reduced ? '0.85' : '1'; if (withSound) audio.tinnitus(true, 0.02); }, 8500);
  schedule(() => { finishPrologue(); flareT = -1; bh.uniforms.uFlare.value = 0; bh.setBloom(0.5); enterChapter(0); }, 8700);
  schedule(() => { flashEl.style.transition = 'opacity 3s ease-out'; flashEl.style.opacity = '0'; }, 8900);
  setTimeout(() => $('#hint-next').classList.remove('show'), 20000);
}
$('#btn-enter').addEventListener('click', () => begin(true));
$('#btn-enter-silent').addEventListener('click', () => begin(false));

addEventListener('click', () => { if (inLobby()) exitLobby(); });
soundBtn.addEventListener('click', () => {
  if (!started) return;
  audio.setMuted(!audio.muted);
  updateSoundBtn();
});

function openModal() { modal.hidden = false; modalOpen = true; }
function closeModal() { modal.hidden = true; modalOpen = false; }
$('#btn-sources').addEventListener('click', openModal);
modal.querySelector('.close').addEventListener('click', closeModal);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

// если что-то упало — показываем текст ошибки внизу слева (тап — убрать)
function showErr(msg) {
  let el = document.getElementById('err');
  if (!el) {
    el = document.createElement('div'); el.id = 'err';
    el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;max-width:72vw;font:11px/1.4 monospace;color:#f9a;background:rgba(0,0,0,.85);padding:6px 9px;border:1px solid #f66;border-radius:4px;white-space:pre-wrap;cursor:pointer';
    el.onclick = () => el.remove();
    document.body.appendChild(el);
  }
  el.textContent = String(msg).slice(0, 300);
}
addEventListener('error', (e) => showErr(e.message));
addEventListener('unhandledrejection', (e) => showErr((e.reason && e.reason.message) || e.reason));

// для проверок из консоли
window.__sky = {
  audio,  go, bh, chapters, nav, scene, camera,
  get current() { return current; },
  snap: () => { camPos.copy(tPos); camLook.copy(tLook); },
  setHole: (v) => { holeOn = holeTarget = v; sunLevel = 1 - v; },
  setDisk: (v) => { holeDisk = v; sunDim = false; },
  bhModel, loadBHModel, camR: CAMR, ringed, saturn, POSE,
  eyeView, coverOrigin, openPupil,
  dustNear, dust,            // отладка пыли (tools/dustq.mjs): geometry.attributes.position/color
};
