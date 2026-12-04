// Чёрная дыра Шварцшильда, посчитанная по-настоящему: для каждого пикселя трассируется луч света
// в поле тяготения (уравнение геодезической фотона), диск — тонкий аккреционный с доплер-свечением,
// звёзды за дырой линзируются. Без единой текстуры и без мешей.
import * as THREE from './vendor/three.module.js';
import { DISK_STREAK } from './bhmodel.js';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }
`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform vec3 uCamPos;    // камера в радиусах Шварцшильда, относительно дыры
uniform mat3 uCamRot;    // ориентация камеры в мире
uniform float uTanFov;
uniform float uTime;
uniform vec3 uDiskN;     // нормаль плоскости диска
uniform float uInner;
uniform float uOuter;
uniform float uDisk;     // яркость диска
uniform float uHole;     // 0..1 — есть ли дыра (появление)
uniform float uSteps;    // лимит шагов интегрирования (качество)
uniform float uFlare;    // 0..1 — вспышка квазара в финале
uniform sampler2D uTexDisc; // борозды диска — текстура из модели NestaEric (blackhole.glb, CC-BY)
uniform float uTexMix;   // 0 — процедурные борозды, 1 — текстура модели
uniform float uBeam;     // показатель доплер-усиления (асимметрия диска)
uniform float uSkipNear; // 1 — ближнюю сторону диска рисует меш из GLB-модели (bhmodel.js), здесь только дальняя и дуги
uniform float uSpin;     // угловая скорость диска (рад/с на 1 Rs): кеплеровская, ~ 1/r^1.2

${DISK_STREAK}

const float R_INF = 36.0;        // радиус «сферы влияния»: дальше луч прямой
const float B_CRIT = 2.5981;     // 3*sqrt(3)/2 — прицельный параметр края тени

vec3 gE1, gE2;                   // базис плоскости диска

float hash31(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }

vec3 starLayer(vec3 d, float scale, float thresh, float gain) {
  vec3 q = d * scale; vec3 id = floor(q); vec3 f = q - id;
  float h = hash31(id);
  if (h < thresh) return vec3(0.0);
  vec3 sp = vec3(hash31(id + 1.3), hash31(id + 2.7), hash31(id + 4.1)) * 0.5 + 0.25;
  float dist = length(f - sp);
  float m = pow(clamp(1.0 - dist * 3.2, 0.0, 1.0), 9.0);
  float tint = hash31(id + 7.9);
  vec3 col = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.88, 0.68), tint);
  return col * m * gain * (0.45 + 0.55 * tint);
}

vec3 sky(vec3 d) {
  vec3 col = vec3(0.0012, 0.0016, 0.0037);
  float band = dot(d, normalize(vec3(0.35, 0.75, 0.45)));
  float dust = exp(-band * band * 14.0) * (0.45 + 0.55 * fbm(d.xy * 4.0 + d.z * 2.0, 1e5));
  col += vec3(0.012, 0.010, 0.019) * dust;
  col += starLayer(d, 60.0, 0.88, 0.75);
  col += starLayer(d, 130.0, 0.90, 0.4);
  col += starLayer(d, 18.0, 0.84, 1.5);
  return col;
}

// цвет диска в точке пересечения p; v — направление луча.
// Диск — как в «Интерстелларе»: тонкие борозды, частые по радиусу и долгие по углу (как на пластинке),
// редкие широкие тёмные полосы, лёгкая турбулентность. Цвет — почти белый у края тени, пыльно-бежевый наружу.
vec3 diskColor(vec3 p, vec3 v, float ll, out float alpha) {
  float r = length(p);
  float t = clamp((r - uInner) / (uOuter - uInner), 0.0, 1.0);
  float phi = atan(dot(p, gE2), dot(p, gE1));
  float streak = diskStreak(r, t, phi);
  // внешний край: без замкнутой «глазницы» — плотность тает на 5 Rs, рвётся шумом на клочья и пыль, нити истончаются
  float lr = log(r);
  float wisp = fbm(vec2(lr * 9.0 + sin(phi) * 0.8, phi * 0.1591549 * 4.0), 4.0);
  float wisp2 = vnoise(vec2(lr * 30.0 - sin(phi) * 1.5, phi * 0.1591549 * 6.0), 6.0);   // обороты × клетки — поле периодично по углу, без шва
  float outer = smoothstep(0.36, 1.0, t);
  float dens = smoothstep(0.0, 0.04, t) * (1.0 - outer * (0.78 + 0.22 * wisp)) * (1.0 - 0.6 * outer * smoothstep(0.5, 0.95, wisp2));
  streak = mix(streak, pow(streak, 1.0 + 1.8 * outer) * (0.55 + 0.9 * wisp2), outer);
  streak = mix(streak, pow(streak, 0.65) * (0.75 + 0.7 * wisp2), ll * outer * 0.85);   // огненный хвост вниз-влево: искрящиеся нити   // наружу — тонкие рваные нити                   // борозды: процедурные + текстура модели (общий кусок GLSL с мешом диска)
  // доплер: сторона, идущая к наблюдателю, ярче и чуть голубее
  vec3 tang = normalize(cross(uDiskN, p));
  float beta = sqrt(0.5 / max(r, 1.2));
  float cosT = dot(tang, -v);
  float doppler = sqrt(1.0 - beta * beta) / (1.0 - beta * cosT);
  float gred = sqrt(max(1.0 - 1.0 / r, 0.0));            // гравитационное красное смещение
  float under = smoothstep(-0.05, 0.2, dot(v, uDiskN));    // луч идёт снизу вверх — видим изнанку диска
  float hot = pow(1.0 - t, 1.6);
  // доплеровское пятно у нижне-левого края тени (ll — экранная направленность «вниз-влево» от дыры): белое, пересвеченное,
  // с bloom; хвост — богатая огненная плазма наружу вниз-влево (спека v4.0, п.3)
  float flare = ll * (1.0 - smoothstep(0.0, 0.45, t)) * (0.55 + 0.45 * smoothstep(0.85, 1.5, doppler));
  float body;
  vec3 col = diskTint(t, doppler, gred, body);
  float outerC = smoothstep(0.35, 0.9, t);
  col = mix(col, vec3(1.0, 0.616, 0.110), outerC * 0.35);        // наружу — золото (v4.2: никакой бежевости)
  col = mix(col, vec3(0.431, 0.114, 0.008), smoothstep(0.7, 1.0, t) * 0.7);   // самый край — жжёная медь
  // яркость — только нитями: тёмные промежутки уходят почти в чёрное (контраст «космического пожара»), яркие нити — раскалённые
  float lum = uDisk * body * (0.05 + 1.55 * streak + 1.1 * hot * hot) * pow(doppler, uBeam) * (1.0 - 0.5 * under);   // у края тени — белая раскалённая кромка независимо от нитей
  lum *= 1.0 + 0.9 * ll * outer;                           // хвост плазмы — вниз-влево
  lum += uDisk * flare * flare * 3.2;                      // белое пятно у нижне-левого края тени
  col = mix(col, vec3(1.0, 0.92, 0.78), clamp((streak - 0.6) * 0.9, 0.0, 0.7));   // самые яркие нити — бело-золотые
  col = mix(col, vec3(1.0), clamp(flare * 1.6, 0.0, 1.0));
  alpha = clamp(dens * (0.7 + 0.3 * streak) * 1.5 * (1.0 - 0.4 * under) * (1.0 + 0.35 * ll * outer), 0.0, 1.0);
  return col * lum;
}

vec3 toSRGB(vec3 c) {
  c = max(c, 0.0);
  return mix(pow(c, vec3(1.0 / 2.4)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  float aspect = uRes.x / uRes.y;
  vec3 dir = normalize(uCamRot * normalize(vec3(ndc.x * uTanFov * aspect, ndc.y * uTanFov, -1.0)));

  gE1 = normalize(cross(uDiskN, vec3(0.0, 0.0, 1.0)));
  gE2 = cross(uDiskN, gE1);
  // экранная позиция дыры (в пространстве камеры, tan-координаты): от неё считаем сектор «вниз-влево»
  vec3 hd = normalize(-uCamPos) * uCamRot;
  vec2 hsp = hd.xy / max(-hd.z, 1e-4);

  vec3 col;
  if (uHole < 0.001) {
    col = sky(dir);
  } else {
    vec3 p = uCamPos, v = dir;
    vec3 p0 = p, dir0 = dir;
    vec3 hv = cross(p, v);
    float h2 = dot(hv, hv);                 // квадрат прицельного параметра (сохраняется)
    float b = dot(p, v);
    float c = dot(p, p) - R_INF * R_INF;
    float disc = b * b - c;
    bool far = disc < 0.0 || -b < 0.0;      // луч не задевает сферу влияния
    if (!far) p += v * (max(-b - sqrt(disc), 0.0) + hash21(gl_FragCoord.xy) * 0.2);   // субпиксельный разброс старта — «бусины» кольца рассыпаются в зерно

    vec3 acc = vec3(0.0);
    float trans = 1.0;
    bool captured = false;
    if (!far) {
      for (int i = 0; i < 720; i++) {
        if (float(i) >= uSteps) break;                       // не хватило шагов — считаем, что луч ушёл (иначе у края тени чёрные клинья)
        float r2 = dot(p, p), r = sqrt(r2);
        if (r < 1.0) { captured = true; break; }                 // горизонт событий
        if (r > R_INF && dot(p, v) > 0.0) break;                 // улетел
        // шаг — по длине пути, а не по параметру: у горизонта |v| растёт, и иначе лучи «проскакивают» диск
        float dt = ((r < 3.5 ? 0.015 : 0.03) + 0.04 * r) / max(length(v), 1.0);   // у фотонной сферы шаг вдвое мельче — без «бусин» на кольце
        // leapfrog: a = -3/2 * h^2 * p / r^5  — точная форма орбиты фотона
        v += -1.5 * h2 * p / (r2 * r2 * r) * (0.5 * dt);
        vec3 pn = p + v * dt;
        float rn2 = dot(pn, pn);
        v += -1.5 * h2 * pn / (rn2 * rn2 * sqrt(rn2)) * (0.5 * dt);
        // пересечение плоскости диска на шаге
        float d0 = dot(p, uDiskN), d1 = dot(pn, uDiskN);
        if (d0 * d1 < 0.0) {
          vec3 pc = mix(p, pn, d0 / (d0 - d1));
          float rc = length(pc);
          if (rc > uInner && rc < uOuter && !(uSkipNear > 0.5 && dot(pc, uCamPos) > 0.0)) {   // ближнюю сторону рисует меш модели
            float al; vec3 vc = normalize(v) * uCamRot; vec2 sp = vc.xy / max(-vc.z, 1e-4) - hsp;
            float ll = smoothstep(0.0, 0.55, dot(normalize(sp + vec2(1e-5, 1e-5)), normalize(vec2(-0.8, -0.6))));
            vec3 dc = diskColor(pc, normalize(v), ll, al);
            acc += trans * al * dc;
            trans *= (1.0 - al);
            if (trans < 0.02) break;
          }
        }
        p = pn;
      }
      // не хватило шагов, а луч всё ещё у фотонной сферы (r < 2.6) — он пойман: тень чисто чёрная, без «звёздного купола» внутри
      // не хватило шагов: судим по прицельному параметру (он сохраняется) — b < b_crit луч пойман ВСЕГДА (тень чисто чёрная,
      // без «звёздного купола» внутри); у самой границы b ≈ b_crit — пойман, если луч всё ещё у фотонной сферы
      if (!captured) { float b = sqrt(h2); if (b < B_CRIT * 0.985 || (b < B_CRIT * 1.02 && dot(p, p) < 9.0)) captured = true; }
    }
    col = captured ? acc : acc + trans * sky(normalize(v));
    // тонкое фотонное кольцо на краю тени
    float db = abs(sqrt(h2) - B_CRIT);
    vec3 cpt = p0 + dir0 * (-dot(p0, dir0));                      // точка ближайшего подхода луча (прямая) — где он «мимо» дыры
    float cosR = dot(normalize(cross(uDiskN, cpt)), -dir0);       // сторона, где диск идёт к нам, ярче
    float asym = 1.0 + 0.55 * cosR * (uBeam / 1.6);
    float ring = exp(-db * 13.0);                                 // острая линия на краю тени (n=1)
    float ring2 = exp(-abs(db - 0.05) * 28.0) * 0.5;              // второе кольцо чуть внутри (n=2) — «двойное»
    float halo = exp(-db * 1.6) * smoothstep(0.0, 0.35, sqrt(h2) - B_CRIT);   // мягкое свечение — ТОЛЬКО снаружи тени (внутри чистый чёрный)
    vec3 rc = mix(vec3(1.0, 0.965, 0.90), vec3(1.0), smoothstep(0.0, 0.5, asym - 1.0));   // #fff6e5 → #ffffff
    col += ((ring + ring2) * 0.55 * asym + halo * 0.06) * trans * (0.3 + 0.9 * uDisk) * rc * 0.3;
    col = mix(vec3(0.0, 0.0, 0.0), col, uHole);                   // дыра проявляется из черноты, а не из серой дымки неба (иначе тень «серая»)
    col *= 1.0 + 7.0 * uFlare;
  }

  float cm = max(col.r, max(col.g, col.b));
  col = col / (1.0 + cm * 0.45);                                  // сжатие яркости по максимуму — цвет (янтарь/ржавчина) не выжигается в белое
  col = toSRGB(col);
  col += (hash21(vUv * uRes + fract(uTime) * 17.0) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

// композитинг: лёгкая резкость (буфер уменьшенный — иначе «мыло») и мягкое свечение вокруг яркого
const COMP_FRAG = /* glsl */ `
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uBloom; uniform float uSharp; varying vec2 vUv;
vec3 s(vec2 o) { return texture2D(uTex, vUv + o * uTexel).rgb; }
void main() {
  vec3 c = s(vec2(0.0));
  vec3 b = s(vec2(1.0, 0.0)) + s(vec2(-1.0, 0.0)) + s(vec2(0.0, 1.0)) + s(vec2(0.0, -1.0));
  c += (c - b * 0.25) * uSharp;
  vec3 g = s(vec2(6.0, 0.0)) + s(vec2(-6.0, 0.0)) + s(vec2(0.0, 6.0)) + s(vec2(0.0, -6.0))
         + s(vec2(4.0, 4.0)) + s(vec2(-4.0, -4.0)) + s(vec2(4.0, -4.0)) + s(vec2(-4.0, 4.0));
  g *= 0.125;
  c += max(g - 0.7, 0.0) * 0.6 * uBloom * smoothstep(0.0, 0.06, max(c.r, max(c.g, c.b)));   // внутрь чёрной тени свечение не затекает; порог 0.7 — дымка не заливает тело диска
  // широкий ореол вокруг пересвеченного (белое доплеровское пятно) — «линзовый» bloom
  vec3 g2 = s(vec2(16.0, 0.0)) + s(vec2(-16.0, 0.0)) + s(vec2(0.0, 16.0)) + s(vec2(0.0, -16.0))
         + s(vec2(11.0, 11.0)) + s(vec2(-11.0, -11.0)) + s(vec2(11.0, -11.0)) + s(vec2(-11.0, 11.0));
  c += max(g2 * 0.125 - 0.8, 0.0) * 0.45 * uBloom * smoothstep(0.1, 0.5, max(c.r, max(c.g, c.b)));
  gl_FragColor = vec4(max(c, 0.0), 1.0);
}
`;

export function createBlackHole(renderer, scene, opts) {
  const uniforms = {
    uRes: { value: new THREE.Vector2(2, 2) },
    uCamPos: { value: new THREE.Vector3() },
    uCamRot: { value: new THREE.Matrix3() },
    uTanFov: { value: Math.tan(THREE.MathUtils.degToRad(55 / 2)) },
    uTime: { value: 0 },
    uDiskN: { value: opts.diskNormal.clone().normalize() },
    uInner: { value: opts.inner ?? 2.1 },    // диск заходит за край тени (2.6) — как у Гаргантюа: быстро вращающаяся дыра, диск доходит до горизонта — как у Гаргантюа (быстро вращающаяся дыра, ISCO у горизонта)
    uOuter: { value: opts.outer ?? 10.5 },
    uDisk: { value: 1 },
    uHole: { value: 0 },
    uSteps: { value: opts.steps ?? 420 },
    uFlare: { value: 0 },
    uTexDisc: { value: null },
    uTexMix: { value: 0 },
    uBeam: { value: opts.beam ?? 1.6 },
    uSkipNear: { value: 0 },
    uSpin: { value: 0.65 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false });
  const bhScene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  bhScene.add(quad);
  const bhCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const extraScene = new THREE.Scene();                      // планета из модели: тот же буфер, но перспективная камера
  extraScene.add(new THREE.AmbientLight(0x806050, 0.6));
  const discLight = new THREE.PointLight(0xffb070, 0, 0, 0); discLight.position.copy(opts.pos); extraScene.add(discLight);
  const extras = [];

  // композитинг: дыра рисуется в уменьшенный буфер, отсюда — на весь экран первым слоем
  const comp = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ uniforms: { uTex: { value: null }, uTexel: { value: new THREE.Vector2(0.5, 0.5) }, uBloom: { value: 0.5 }, uSharp: { value: opts.sharp ?? 0.9 } }, vertexShader: VERT, fragmentShader: COMP_FRAG, depthTest: false, depthWrite: false }),
  );
  comp.frustumCulled = false;
  comp.name = 'bh-sky';
  comp.renderOrder = -1000;
  scene.add(comp);

  let rt = null;
  let disabled = false;
  let quality = opts.quality;
  function resize() {
    const dpr = renderer.getPixelRatio() * (innerWidth < 900 ? 0.75 : 1);   // на телефоне буфер чуть меньше: качество важнее, а 2x-пиксели глаз не различает
    const w = Math.max(4, Math.round(innerWidth * dpr * quality));
    const h = Math.max(4, Math.round(innerHeight * dpr * quality));
    if (rt) rt.dispose();
    rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    comp.material.uniforms.uTex.value = rt.texture;
    comp.material.uniforms.uTexel.value.set(1 / w, 1 / h);
    uniforms.uRes.value.set(w, h);
  }
  resize();

  // разрешение подстраивается под устройство: медленно — уменьшаем, быстро — увеличиваем
  let ema = 16, acc = 0;
  function adapt(dt) {
    ema += (dt * 1000 - ema) * 0.05;
    acc += dt;
    if (acc < 2.5) return;
    acc = 0;
    // сначала режем шаги (дешевле для глаза), и только потом разрешение — и не ниже 0.6, иначе «мыло»
    const minSteps = Math.min(320, opts.steps), minQ = opts.steps < 400 ? 0.5 : 0.65;   // телефону разрешаем опуститься ниже
    if (ema > 30 && (quality > minQ || uniforms.uSteps.value > minSteps)) {
      if (uniforms.uSteps.value > minSteps) uniforms.uSteps.value = Math.max(minSteps, uniforms.uSteps.value - 60);
      else { quality = Math.max(minQ, quality * 0.85); resize(); }
    } else if (ema < 14 && quality < opts.maxQuality) {
      quality = Math.min(opts.maxQuality, quality * 1.12);
      resize();
    }
  }

  const vA = new THREE.Vector3(), vB = new THREE.Vector3();
  function render(camera, t) {
    if (disabled) return;
    camera.updateMatrixWorld();
    uniforms.uCamPos.value.copy(camera.position).sub(opts.pos).divideScalar(opts.rs);
    uniforms.uCamRot.value.setFromMatrix4(camera.matrixWorld);
    uniforms.uTime.value = t;
    if (uniforms.uTexDisc.value && uniforms.uTexMix.value < 1) uniforms.uTexMix.value = Math.min(1, uniforms.uTexMix.value + 0.012);   // текстура пришла — плавно подменяем борозды
    renderer.setRenderTarget(rt);
    renderer.render(bhScene, bhCam);
    if (extras.length) {
      // планета за дырой прячется за тень: без буфера глубины проверяем прицельный параметр вручную
      const ac = renderer.autoClear; renderer.autoClear = false;
      for (const e of extras) {
        vA.copy(opts.pos).sub(camera.position); vB.copy(e.position).sub(camera.position).normalize();
        const b = vA.cross(vB).length();
        e.visible = !(b < 2.6 * opts.rs * 1.05 && e.position.distanceTo(camera.position) > opts.pos.distanceTo(camera.position));
      }
      renderer.render(extraScene, camera);
      renderer.autoClear = ac;
    }
    renderer.setRenderTarget(null);
  }

  return {
    uniforms, render, resize, adapt,
    // если шейдер не собрался (слабый GPU) — прячем слой, небо остаётся обычным
    disable: () => { disabled = true; comp.visible = false; },
    get disabled() { return disabled; },
    setBloom: (v) => { comp.material.uniforms.uBloom.value = v; },
    setFov: (deg) => { uniforms.uTanFov.value = Math.tan(THREE.MathUtils.degToRad(deg / 2)); },
    setQuality: (q) => { quality = q; resize(); },
    get quality() { return quality; },
    // текстура борозд из GLB-модели (THREE.Texture); addExtra — объект в буфер неба (планета), setDiscLight — её подсветка диском
    setTexture: (tex) => { if (tex) uniforms.uTexDisc.value = tex; },
    setSkipNear: (v) => { uniforms.uSkipNear.value = v; },
    setSharp: (v) => { comp.material.uniforms.uSharp.value = v; },
    get textured() { return !!uniforms.uTexDisc.value; },
    addExtra: (obj) => { extraScene.add(obj); extras.push(obj); },
    setDiscLight: (v) => { discLight.intensity = v; },
  };
}
