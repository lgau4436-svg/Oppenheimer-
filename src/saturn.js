// Миниатюрный 3D-Сатурн для масштаба («крошечная планета с кольцами рядом с чудовищной дырой»).
// Сплюснутый газовый гигант с полосами + кольцевая система (C / B / щель Кассини / A / щель Энке / F), прозрачные,
// наклонённые. Единственный источник света — яркость диска дыры (uLightPos = центр дыры): правый/нижне-правый край
// планеты и обращённый к дыре край колец ловят тёплый золотисто-белый rim (#ffe8c2), дальняя сторона уходит в тень (#050508).
import * as THREE from 'three';

function bandsCanvas() {
  const w = 1024, h = 512, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  // широкие зоны/пояса: кремовый → песочный → табачный → коричневый
  const zones = [
    [0.00, '#c9b58b'], [0.07, '#e3d3ad'], [0.13, '#cdb689'], [0.19, '#efe2c0'], [0.26, '#d6bf93'],
    [0.33, '#b99a6a'], [0.40, '#e9dbb3'], [0.47, '#f1e6c8'], [0.53, '#d9c396'], [0.60, '#c2a271'],
    [0.67, '#e4d4ac'], [0.74, '#cbb185'], [0.81, '#b0905f'], [0.88, '#cdb88e'], [0.94, '#bda77c'], [1.00, '#a89066'],
  ];
  for (let i = 0; i < h; i++) {
    const t = i / (h - 1); let col = zones[0][1];
    for (const z of zones) if (t >= z[0]) col = z[1];
    x.fillStyle = col; x.fillRect(0, i, w, 1);
  }
  // тонкая структура полос (много полупрозрачных строк) — «полосатый» газ
  for (let i = 0; i < 900; i++) {
    const y = Math.random() * h, hh = 1 + Math.random() * 3;
    x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,246,225' : '92,66,38'},${(0.04 + Math.random() * 0.10).toFixed(3)})`;
    x.fillRect(0, y, w, hh);
  }
  // лёгкая турбулентность по краям полос
  for (let i = 0; i < 260; i++) {
    const y = Math.random() * h, len = 40 + Math.random() * 220;
    x.strokeStyle = `rgba(120,88,50,${(0.05 + Math.random() * 0.12).toFixed(3)})`; x.lineWidth = 1 + Math.random() * 2;
    x.beginPath(); x.moveTo(Math.random() * w, y); x.bezierCurveTo(Math.random() * w, y + 3, Math.random() * w, y - 3, Math.random() * w + len, y); x.stroke();
  }
  return c;
}

// радиальный профиль колец: u = 0 (внутренний край) … 1 (внешний). RGBA: цвет + плотность (alpha)
function ringCanvas() {
  const w = 1024, h = 8, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); const img = x.createImageData(w, h); const d = img.data;
  // (начало, конец, alpha, цвет) — реальные пропорции: C 1.24–1.53 R, B 1.53–1.95, Кассини 1.95–2.03, A 2.03–2.27, Энке ~2.21, F 2.32
  const R0 = 1.20, R1 = 2.36, u = (r) => (r - R0) / (R1 - R0);
  const seg = [
    [u(1.24), u(1.52), 0.30, [176, 160, 140]], [u(1.52), u(1.95), 0.92, [226, 212, 184]], [u(1.95), u(2.03), 0.07, [200, 190, 170]],
    [u(2.03), u(2.21), 0.78, [214, 200, 172]], [u(2.21), u(2.225), 0.10, [200, 190, 170]], [u(2.225), u(2.27), 0.72, [212, 198, 170]],
    [u(2.32), u(2.34), 0.30, [200, 190, 170]],
  ];
  for (let i = 0; i < w; i++) {
    const t = i / (w - 1); let a = 0, col = [220, 206, 180];
    for (const [s0, s1, al, cc] of seg) if (t >= s0 && t < s1) { a = al; col = cc; }
    // мелкая кольцевая структура (десятки тонких колец)
    const fine = 0.78 + 0.22 * Math.sin(t * 310.0) * Math.sin(t * 73.0 + 1.3) + 0.08 * Math.sin(t * 911.0);
    a *= Math.max(0.0, fine);
    const edge = Math.min(1, (t - 0.0) * 60) * Math.min(1, (1 - t) * 60);
    for (let j = 0; j < h; j++) { const k = (j * w + i) * 4; d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = Math.round(255 * a * edge); }
  }
  x.putImageData(img, 0, 0);
  return c;
}

// геометрия кольца с радиальным u (у RingGeometry uv планарные — переписываем)
function ringGeometry(rIn, rOut, seg = 160) {
  const g = new THREE.RingGeometry(rIn, rOut, seg, 1);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) { const r = Math.hypot(pos.getX(i), pos.getY(i)); uv.setXY(i, (r - rIn) / (rOut - rIn), 0.5); }
  uv.needsUpdate = true;
  return g;
}

const RING_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const RING_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uMap; uniform vec3 uLightPos, uLightCol, uAmb, uCenter; uniform float uOpacity;
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main() {
  vec4 t = texture2D(uMap, vUv);
  vec3 L = normalize(uLightPos - vW);
  float nl = abs(dot(normalize(vN), L));                      // кольца прозрачны: светятся обе стороны
  float lit = 0.06 + 1.30 * nl;
  // край колец, обращённый к дыре, ловит яркий золотисто-белый rim; дальняя сторона уходит в тень
  float side = 0.5 + 0.5 * dot(normalize(vW - uCenter), L);
  float rim = pow(side, 3.0) * 1.15;
  vec3 c = t.rgb * (uAmb + uLightCol * (lit + rim));
  gl_FragColor = vec4(c, t.a * uOpacity);
}`;

// планета: свой шейдер — единственный свет от дыры, резкий терминатор, левая половина #050508, правый край — яркий rim
const PLANET_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const PLANET_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uMap; uniform vec3 uLightPos, uLightCol, uAmb; uniform vec3 uCam;
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main() {
  vec3 t = texture2D(uMap, vUv).rgb;
  vec3 N = normalize(vN);
  vec3 L = normalize(uLightPos - vW);
  vec3 V = normalize(uCam - vW);
  float ndl = dot(N, L);
  float day = smoothstep(-0.08, 0.35, ndl);                    // мягкий, но короткий терминатор
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.2) * smoothstep(0.0, 0.5, ndl) * 1.6;   // тонкий яркий ободок на стороне дыры
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), 18.0) * 0.18 * day;
  vec3 c = t * (uAmb + uLightCol * (day * 1.05 + rim)) + uLightCol * spec;
  gl_FragColor = vec4(c, 1.0);
}`;

export function makeSaturn({ radius = 4.3, ringIn = 1.2, ringOut = 2.36, lightPos } = {}) {
  const g = new THREE.Group();
  const ptex = new THREE.CanvasTexture(bandsCanvas()); ptex.colorSpace = THREE.SRGBColorSpace; ptex.anisotropy = 4;
  // transparent: попадает в прозрачный проход ПОСЛЕ аддитивных мешей диска (renderOrder −900) → рисуется поверх свечения, не размывается им
  const pmat = new THREE.ShaderMaterial({ vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG, transparent: true,
    uniforms: { uMap: { value: ptex }, uLightPos: { value: (lightPos || new THREE.Vector3()).clone() }, uLightCol: { value: new THREE.Color(0xfff0d4) }, uAmb: { value: new THREE.Color(0x050508) }, uCam: { value: new THREE.Vector3() } } });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 40), pmat);
  planet.scale.set(1, 0.90, 1);                                   // сплюснутый газовый гигант
  planet.renderOrder = -889;
  g.add(planet);
  const rtex = new THREE.CanvasTexture(ringCanvas()); rtex.colorSpace = THREE.SRGBColorSpace;
  const rmat = new THREE.ShaderMaterial({
    vertexShader: RING_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uMap: { value: rtex }, uLightPos: { value: (lightPos || new THREE.Vector3()).clone() }, uLightCol: { value: new THREE.Color(0xfff0d4) }, uAmb: { value: new THREE.Color(0x050508) }, uCenter: { value: new THREE.Vector3() }, uOpacity: { value: 1.0 } },
  });
  const rings = new THREE.Mesh(ringGeometry(radius * ringIn, radius * ringOut), rmat);
  rings.rotation.x = Math.PI / 2;
  rings.renderOrder = -888;
  const tilt = new THREE.Group(); tilt.add(rings); tilt.rotation.set(0.47, 0.0, 0.30);   // наклон оси ~27° + грациозный разворот
  g.add(tilt);
  g.userData.planet = planet; g.userData.rings = rings; g.userData.rmat = rmat; g.userData.pmat = pmat;
  return g;
}
