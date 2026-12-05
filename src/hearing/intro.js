// 3D-вступление основного сайта — «Комната 2022» (допрос, первое лицо). Тот же кадр, что и в прототипе hearing/,
// но оформлен как библиотека: createHearingIntro(canvas, { cap, hint, interactive, onClosed, onOpened }).
// Прототип (hearing/main.js) тоже собирается через этот файл — код кадра один.
// Отличие для сайта: после «…нет» веки смыкаются (onClosed), по openLids() открываются уже на то, что лежит
// ПОД канвасом (пролог: он сидит в поле): там, где веки открыты, канвас прозрачный (CurtainPass). Потом dispose().
// Сборка сцены: room.js (комната/стол/стулья/бумага), man.js (люди, кисти с фалангами), timeline.js (тайм-коды),
// scene.js (расстановка), здесь — камера, постобработка, анимация, субтитры.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildScene, ME_Z } from './scene.js';
import { TL, seg, smooth, smoother, lerp, shake, ROBB_LINES, LAW_LINE } from './timeline.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const IS_PHONE = /iPhone|iPad|Android/i.test(navigator.userAgent) || Math.min(innerWidth, innerHeight) < 600;
const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

export function createHearingIntro(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, IS_PHONE ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;                                      // v4.5: 1.12 → 0.95 (бумага/жалюзи/воротники не пересвечены)

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(56, 1, 0.03, 30);
  const S = buildScene(scene, renderer);

  /* ── постобработка: bloom + виньетка + «веки» (чёрные шторки) + расфокус + лёгкое зерно ── */
  // v4.6: MSAA в цели композера — «мелькание» тонких вещей (жалюзи, корешки, рейки стульев) при движении камеры; antialias у рендерера с постобработкой не работает
  const msaa = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: IS_PHONE ? 4 : 8 });
  const composer = new EffectComposer(renderer, msaa);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.07, 0.35, 1.6);   // v4.5: bloom почти выключен — только настоящие HDR-источники (было 0.2/0.5/1.1: белые ореолы вокруг бумаги и стаканов)
  composer.addPass(bloom);
  const grade = new ShaderPass({
    name: 'GradePass',
    uniforms: { tDiffuse: { value: null }, uLid: { value: 0 }, uVig: { value: 1.15 }, uFade: { value: 0 }, uBlur: { value: 0 }, uFocus: { value: 1 }, uPulse: { value: 0 } },
    vertexShader: VERT,
    fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uLid, uVig, uFade, uBlur, uFocus, uPulse; varying vec2 vUv;
    void main(){
      vec2 c = vUv - 0.5; float r = length(c * vec2(1.0, 1.15));
      vec3 col;
      if (uBlur > 0.001) {
        // расфокус: 8 отводов по спирали + центральную точку, вес по radius
        vec3 acc = vec3(0.0); float wsum = 0.0;
        for (int i = 0; i < 8; i++) {
          float a = float(i) / 8.0 * 6.2832; float rad = uBlur * (0.004 + 0.006 * float(i % 3));
          vec2 o = vec2(cos(a), sin(a)) * rad;
          float w = 1.0 - length(o) * 6.0;
          acc += texture2D(tDiffuse, vUv + o).rgb * w; wsum += w;
        }
        acc += texture2D(tDiffuse, vUv).rgb * 2.0; wsum += 2.0;
        col = acc / wsum;
      } else col = texture2D(tDiffuse, vUv).rgb;
      col *= uFocus;                                   // когда «плывём» — темнее
      // веки: две чёрные шторки, каждая закрывает до 54 % экрана; при uLid=1 — полный мрак
      float h = uLid * 0.54, e = 0.08;
      float top = smoothstep(1.0 - h - e, 1.0 - h, vUv.y);         // верхняя шторка съезжает вниз
      float bot = smoothstep(h, h - e, vUv.y);                     // нижняя — вверх
      float dark = max(top, bot);
      col *= 1.0 - dark;
      // виньетка
      col *= smoothstep(0.95, 0.25, r) * (uVig - 1.0) + 1.0;
      // затемнение при входе
      col *= 1.0 - uFade;
      // топот: короткая вспышка яркости + встряска уже в камере
      col += uPulse * 0.22;
      gl_FragColor = vec4(col, 1.0);
    }`,
  });
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  // «занавес» — последний проход. Пока uCurtain = 0, кадр непрозрачен (как всегда). При открытии век на сайте
  // (uCurtain = 1) пиксели, где веки уже разошлись, становятся прозрачными: сквозь канвас видно то, что под ним.
  const curtain = new ShaderPass({
    name: 'CurtainPass',
    uniforms: { tDiffuse: { value: null }, uLid: { value: 0 }, uCurtain: { value: 0 } },
    vertexShader: VERT,
    fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uLid, uCurtain; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float h = uLid * 0.54, e = 0.08;
      float top = smoothstep(1.0 - h - e, 1.0 - h, vUv.y);
      float bot = smoothstep(h, h - e, vUv.y);
      float dark = max(top, bot);
      gl_FragColor = vec4(mix(c.rgb, vec3(0.0), uCurtain), mix(1.0, dark, uCurtain));
    }`,
  });
  composer.addPass(curtain);
  // ShaderPass клонирует uniforms — работаем с настоящими объектами пассов
  const U = grade.uniforms; const lid = U.uLid, vig = U.uVig, fade = U.uFade, blurAmt = U.uBlur, focus = U.uFocus, pulse = U.uPulse;
  const lidC = curtain.uniforms.uLid, curt = curtain.uniforms.uCurtain;

  /* ── вспомогательные ── */
  // точки взгляда (лицо Робба, лицо адвоката, наши глаза) — S.robbFace/S.lawFace/S.ME_EYE: уточняются, когда загрузятся фигуры
  const camState = { yaw: 0, pitch: 0, roll: 0, bob: 0, fwd: 0 };
  const free = { yaw: 0, pitch: 0 };
  let freeOn = false, dragging = false, lastX = 0, lastY = 0;
  // v4.5 (сайт, opts.freeLook): после «…нет» — свободный обзор. Тянем — смотрим (везде, куда хватает шеи);
  // тап без движения — морг: веки смыкаются над тем, на что смотрели, и открываются уже на пролог
  let dragId = -1, downX = 0, downY = 0, downT = 0, moved = 0;
  const onDown = (e) => {
    if (!freeOn || !opts.freeLook || state !== 'free') return;
    dragging = true; dragId = e.pointerId; lastX = downX = e.clientX; lastY = downY = e.clientY; downT = e.timeStamp; moved = 0;   // e.timeStamp — время самого события: долгий кадр не превращает тап в «удержание»
  };
  const onUp = (e) => {
    if (!dragging || e.pointerId !== dragId) return;
    dragging = false;
    if (moved < 10 && e.timeStamp - downT < 2500) blinkNow();  // палец не увёл — это тап (порог 2.5 с: на медленном телефоне события обрабатываются с задержкой в кадр)
  };
  const onCancel = (e) => { if (e.pointerId === dragId) dragging = false; };
  const onMove = (e) => {
    if (!freeOn || !dragging || e.pointerId !== dragId) return;
    free.yaw -= (e.clientX - lastX) * 0.0032; free.pitch -= (e.clientY - lastY) * 0.0028;
    free.pitch = Math.max(-0.62, Math.min(0.9, free.pitch));        // v4.8: вниз не ниже −35° (камера не уходит внутрь тела/под стол); вверх +52°
    moved = Math.max(moved, Math.hypot(e.clientX - downX, e.clientY - downY));
    lastX = e.clientX; lastY = e.clientY;
  };
  if (opts.interactive || opts.freeLook) {
    addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('pointermove', onMove); addEventListener('pointercancel', onCancel);
  }

  /* ── Робб: говорит «Мистер Роберт Оппенгеймер» — голова дёргается в ритме речи, локти на столе ── */
  function robbTalk(t) {
    const h = S.robb.head;
    // две фразы: 3.0–4.6 и 5.0–6.4; между ними — пауза, голова почти неподвижна
    const on = (t > TL.robb1 && t < TL.robb1 + 1.5) || (t > TL.robb2 && t < TL.robb2 + 1.4);
    const k = smooth(seg(t, TL.robb1, TL.robb1 + 0.5)) * (1 - smooth(seg(t, TL.robb2 + 1.4, TL.robb2 + 2.2)));
    // фаза речи: короткие акценты, как будто выговаривает фамилию по слогам
    const ph = on ? Math.sin(t * 11.0) * 0.5 + Math.sin(t * 6.3 + 1) * 0.5 : 0;
    const nod = on ? Math.max(0, Math.sin(t * 5.5)) ** 2 * 0.09 : 0;
    // базовая ориентация (лицо на нас) + речевые микро-движения вокруг неё
    const q = S.robb.headBaseQ.clone();
    const e = new THREE.Quaternion().setFromEuler(new THREE.Euler(nod + 0.03 * k, -0.06 * k + ph * 0.05, ph * 0.02, 'YXZ'));
    h.quaternion.copy(q.multiply(e));
  }

  /* ── руки: подтягиваем правую к себе, левую сжимаем в кулак ── */
  function animateHands(t) {
    const me = S.me;
    const R = me.arms.L, L = me.arms.R;        // с учётом зеркала rotation.y = PI
    // базовая поза (как в scene.js)
    const R0 = { elbow: V3(0.24, 0.77, ME_Z - 0.2), wrist: V3(0.16, 0.765, ME_Z - 0.42) };   // v4.8: кисти ближе к нам (0.5→0.42): зазор до рук Робба ≥ 10 см
    const L0 = { elbow: V3(-0.24, 0.77, ME_Z - 0.2), wrist: V3(-0.16, 0.765, ME_Z - 0.42) };
    // подтягивание: запястье движется к себе, локоть чуть внутрь и вверх
    const s = smoother(seg(t, TL.slide0, TL.slide1));
    const Rw = R0.wrist.clone().lerp(V3(0.17, 0.765, ME_Z - 0.3), s);
    const Re = R0.elbow.clone().lerp(V3(0.25, 0.77, ME_Z - 0.17), s);
    me.poseArm('L', Re, Rw, V3(0, -0.08, -1));     // arms.L (локально −x → мир +x) — наша ПРАВАЯ, цели со знаком +x
    // левая — кулак
    const f = smoother(seg(t, TL.fist0, TL.fist1));
    const Lw = L0.wrist.clone().lerp(V3(-0.17, 0.78, ME_Z - 0.36), f * 0.6);
    const Le = L0.elbow.clone().lerp(V3(-0.24, 0.77, ME_Z - 0.17), f * 0.6);
    me.poseArm('R', Le, Lw, V3(0, -0.08, -1));     // arms.R (мир −x) — наша ЛЕВАЯ (кулак), цели со знаком −x
    // пальцы правой — лёгкое шевеление при движении, левой — по очереди в кулак
    const wig = Math.sin(t * 5.1) * 0.06;
    for (let i = 0; i < 4; i++) {
      const kR = 0.06 + s * (0.06 + 0.04 * i) + s * wig;   // v4.8: почти прямые пальцы (0.14 давало «когти» на низкополигональной кисти)
      R.hand.curl(i, kR);
      // левая: пальцы сжимаются по очереди (мизинец → указательный, затем большой палец сверху)
      const d = i * 0.12;
      const kk = smoother(seg(f, d, d + 0.6)) * 1.0;
      L.hand.curl(i, kk);
    }
    if (f > 0.95) L.hand.thumb(1);
    else L.hand.thumb(0.1);
    R.hand.thumb(0.1 + 0.1 * s);
    R.hand.spread(0.35); L.hand.spread(0.35);   // v4.8: чуть разведены (0.7 — «щупальца»)
  }

  let stompLid = 0, firstPerson = false, seekHold = false, started = false, t0 = 0;   // stompLid не используется: толпа идёт на чёрном (dbg() его читает)

  /* ── морг Робба и адвоката «между делом»: раз в 2.6–5 с, по 0.17 с (детерминированно от t) ── */
  const hash01 = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
  function idleBlink(t, seed) {
    let tn = seed, k = 0, v = 0;
    while (tn < t + 0.3 && k < 40) { const ph = (t - tn) / 0.17; if (ph > 0 && ph < 1) v = Math.max(v, Math.sin(ph * Math.PI)); tn += 2.6 + 2.4 * hash01(k + seed * 7); k++; }
    return v;
  }

  /* ── дыхание ── */
  function breathe(t) {
    const b = Math.sin(t * 1.25) * 0.5 + 0.5;
    S.me.upper.rotation.x = 0.1 + b * 0.012;          // слегка подаётся вперёд (руки на столе)
    S.law.upper.rotation.x = 0.3 + Math.sin(t * 0.9 + 1) * 0.006;   // наклон как в scene.js (0.3) — иначе breathing его обнуляет
    S.robb.upper.rotation.x = 0.42 + Math.sin(t * 1.1 + 2) * 0.006;   // наклон как в scene.js (0.42) — иначе breathing его меняет
  }

  /* ── субтитры (звука нет — текстом) ── */
  const cap = opts.cap || null;
  let capText = '';
  function captions(t) {
    let txt = '';
    for (const l of ROBB_LINES) if (t >= l.t && t < l.t + 1.9) txt = l.text;
    if (t >= LAW_LINE.t && t < LAW_LINE.t + 1.5) txt = LAW_LINE.text;
    if (t >= TL.no0 && t < TL.no1) txt = '— …нет.';
    if (txt !== capText) { capText = txt; if (cap) { cap.textContent = txt.replace(/^— /, ''); cap.style.opacity = txt ? 1 : 0; } }
  }

  /* ── состояние: idle → playing → closing → closed → opening → done ── */
  let state = 'idle', closeT0 = 0, openT0 = 0, openMs = 1800, closeK = 0, openK = 0;
  const CLOSE_MS = 1400;
  const hold = { close: null, open: null };   // отладка: заморозить веки на заданной степени закрытия/открытия
  let curT = 0, raf = 0, disposed = false;
  // свободный обзор: таймлайн замирает (tFrozen), люди продолжают дышать/моргать по своим часам tIdle
  let tFrozen = false, freeT = 0, freeT0 = 0;
  function enterFree(now) {
    state = 'free'; freeT = curT; freeT0 = now; tFrozen = true;
    const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');   // стартуем оттуда, куда смотрели, — без рывка
    free.yaw = e.y; free.pitch = e.x; freeOn = true;
    if (opts.hint) setTimeout(() => { if (state === 'free') opts.hint.style.opacity = 1; }, 600);
  }
  function blinkNow() { if (state !== 'free') return; state = 'closing'; closeT0 = performance.now(); dragging = false; if (opts.hint) opts.hint.style.opacity = 0; }
  const dbg = { on: false, freeze: false, pos: new THREE.Vector3(), tgt: new THREE.Vector3() };
  const emit = (name) => { try { opts[name]?.(); } catch (e) { console.error(e); } };

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  // прогрев: шейдеры материалов и постобработки компилируются сразу и рисуется один чёрный кадр —
  // чтобы «Войти» не затыкалось на секунду (сайт собирает сцену заранее, пока пользователь на экране входа)
  fade.value = 1; lid.value = 0; try { renderer.compile(scene, camera); composer.render(); } catch (e) { console.error(e); }

  /* ── главный цикл (время — настенные часы: кадры могут идти медленно, таймлайн — нет).
     До start()/seek() не рисуем — на экране входа сайт рисует небо, второй контекст не грузим ── */
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!started || !S.robb) return;
    if (!dbg.freeze && !seekHold && !tFrozen) curT = (now - t0) / 1000;
    const t = curT;
    const tIdle = tFrozen ? freeT + (now - freeT0) / 1000 : t;      // в паузе — свои часы для дыхания/морганий
    if (state === 'playing' && opts.onClosed && t >= TL.close0) {   // сайт: после «нет» — свободный обзор (opts.freeLook), тап — веки; иначе — веки сразу
      if (opts.freeLook) enterFree(now); else { state = 'closing'; closeT0 = now; }
    }
    if (state === 'closing') { closeK = hold.close != null ? hold.close : smoother((now - closeT0) / CLOSE_MS); if (closeK >= 1) { state = 'closed'; emit('onClosed'); } }
    if (state === 'opening') { openK = hold.open != null ? hold.open : smoother((now - openT0) / openMs); if (openK >= 1) { state = 'done'; emit('onOpened'); } }
    const after = state !== 'playing' && state !== 'idle';        // после «нет»: веки смыкаются / сомкнуты / открываются
    robbTalk(tIdle); animateHands(tIdle); breathe(tIdle);
    if (state === 'free') { S.robb.head.rotateY(Math.sin(tIdle * 0.35) * 0.03); S.robb.head.rotateX(Math.sin(tIdle * 0.5 + 1) * 0.015); }   // в паузе Робб чуть «живой»
    // Оппенгеймер (виден спереди до врезки): до морга смотрит «сквозь» — вниз-вперёд, после морга поднимает глаза на Робба
    { const lk = smooth(seg(t, TL.blink1 - 0.1, TL.blink1 + 0.9)); S.me.lookAtWorld(V3(0.03, -0.06 - 0.2 * (1 - lk), -1)); }   // v4.5: вниз на 11° (было 19°) — при большем наклоне видны только белки («глаза не открываются»)
    S.robb.setBlink(idleBlink(tIdle, 0.9)); S.law.setBlink(idleBlink(tIdle, 2.3));   // живые люди: моргают и в паузах
    if (state === 'playing' || state === 'idle') captions(t);
    if (dbg.freeze) { S.robb.head.quaternion.copy(S.robb.headBaseQ); S.robb.upper.rotation.x = 0; }
    // ── камера ──
    const g = smoother(seg(t, TL.gaze0, TL.gaze1));        // взгляд падает на стол
    const back = smoother(seg(t, TL.head0, TL.head1));     // поднимаем голову
    let tgt = S.robbFace.clone();
    const handW = S.me.arms.L.wrist.getWorldPosition(V3(0, 0, 0));   // наша правая
    tgt.lerp(handW.clone().add(V3(0.02, 0.03, -0.04)), g * (1 - back));
    // после «нет» — взгляд возвращается на Робба; на фразе адвоката (17.1–19.2) — короткий взгляд на него
    const toLaw = smooth(seg(t, TL.head1 - 0.3, TL.head1 + 0.3)) * (1 - smooth(seg(t, TL.no1 - 0.2, TL.no1 + 0.6)));
    tgt.lerp(S.lawFace, toLaw * 0.9);
    // «нет»: лёгкое покачивание головы по yaw
    const nk = shake(seg(t, TL.no0, TL.no1));
    const st = Math.sin(t * 1.1) * 0.004;
    if (dbg.on) { camera.position.copy(dbg.pos); camera.lookAt(dbg.tgt); lid.value = 0; fade.value = 0; }
    else {
      // до склейки (TL.cut) — чёрный; на склейке — жёстко, без вспышки: Оппенгеймер крупно, спереди (камера как бы
      // на месте Робба, чуть сбоку и выше) — он моргает. На второй фразе камера налетает на лицо и в 6.3 с врезкой
      // становится его глазами (первое лицо); движение продолжается за склейкой (+5 см → 0), чтобы не было «ступеньки»
      const front = V3(0.28, S.EYE_H + 0.02, -0.22), frontTgt = S.ME_EYE.clone().add(V3(0, -0.02, 0));   // ~16° от оси: меньше виден бок головы (смаз планарной проекции)
      const cutEye = TL.wake1 - 0.5;                                           // 6.3 — врезка в глаза
      const push = smoother(seg(t, TL.wake0, cutEye));                         // налёт на лицо 5.5–6.3
      const eye = S.ME_EYE.clone().add(V3(st + Math.sin(tIdle * 0.9) * 0.004, camState.bob + Math.sin(tIdle * 1.25) * 0.003, 0));   // дыхание — и в свободном обзоре
      const fp = t >= cutEye;
      if (!fp) {
        camera.position.copy(front).lerp(S.ME_EYE, push * 0.62);              // 0.62 → ~34 см от глаз: ближе — портрет на сетке уже «плывёт»
        camera.position.add(V3(Math.sin(t * 0.7) * 0.01, Math.sin(t * 0.9) * 0.008, 0).multiplyScalar(1 - push));   // «с руки»
        camera.lookAt(frontTgt);
      } else {
        const settle = smoother(seg(t, cutEye, TL.wake1));
        const back = front.clone().sub(S.ME_EYE).normalize();
        camera.position.copy(eye).add(back.multiplyScalar(0.05 * (1 - settle)));
        camera.lookAt(tgt);
      }
      if (fp !== firstPerson) { firstPerson = fp; S.me.setFirstPerson(fp); }  // в первом лице тело скрыто, руки остались
      fade.value = t < TL.cut ? 1 : 0;                                          // жёсткая склейка: чёрный → комната, без вспышки
    }
    if (nk !== 0) camera.rotateY(nk * 0.05);
    camera.rotateZ(camState.roll);
    // ── свободный обзор: камера от free.yaw/pitch (в прототипе и на сайте после «нет»); пока моргаем — смотрим туда же ──
    if (freeOn) {
      camera.rotation.set(0, 0, 0);
      const e = new THREE.Euler(free.pitch, free.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(e);
      camera.rotateZ(camState.roll);
    }
    if (state === 'free') {                                           // только пока смотрим: веки раздёрнуты, без размытия/виньетки
      lid.value = 0; fade.value = 0; pulse.value = 0; blurAmt.value = 0; focus.value = 1; vig.value = 1.05;
      lidC.value = 0; curt.value = 0;
    } else {
      // морг (веки) — только на морге
      const cl = seg(t, TL.blink0, TL.blink0 + 0.42), op = seg(t, TL.blink0 + 0.5, TL.blink1);
      const bl = smooth(cl) * (1 - smoother(op));               // закрыться (0.42 с) → открыться (0.5 с); было max() — после закрытия оставалось 1 до конца окна
      // морг Оппенгеймера в третьем лице: на 2-й фразе Робба камера ещё сзади — веко на портрете видно, шторок нет
      const lidK = 0;                                               // шторок на морге нет: морг виден на лице (веко на портрете), камера смотрит на него
      S.me.setBlink(bl);                                         // и на портрете «me» (в 3-м лице, если камера увидит его лицо)
      let l = Math.max(stompLid, lidK);
      if (state === 'closing' || state === 'closed') l = Math.max(l, closeK);
      if (state === 'opening' || state === 'done') l = 1 - openK;
      lid.value = l; lidC.value = l;
      curt.value = (state === 'opening' || state === 'done') ? 1 : 0;
      // смыкание: взгляд плывёт, темнеет по краям
      const ck = (state === 'closing' || state === 'closed') ? closeK : 0;
      const gazeDown = seg(t, TL.gaze0, TL.gaze1);
      blurAmt.value = 1.1 * ck;
      const fl = tFrozen ? 1 : 0;                                      // после свободного обзора темнеем оттуда же, где были (фокус 1, виньетка 1.05) — без скачка
      focus.value = lerp(lerp(1.0, 0.8, gazeDown), 1.0, fl) + 0.05 * Math.sin(t * 0.6) - 0.15 * ck;
      vig.value = lerp(1.15 + 0.3 * gazeDown, 1.05, fl) + 0.5 * ck;
    }
    composer.render();
  }

  const api = {
    /* запускает таймлайн с нуля (после нажатия «Войти»); delay — мс паузы в чёрном (например, пока гаснет экран входа):
       до нуля кадр просто чёрный, первый удар топота не прячется под уходящей кнопкой */
    start(delay = 0) {
      if (state !== 'idle') return;
      if (!S.robb) { S.people.then(() => api.start(delay), () => {}); return; }   // фигуры ещё грузятся — стартуем по готовности
      started = true; t0 = performance.now() + delay; state = 'playing';
      canvas.style.visibility = 'visible';
      if (opts.interactive) setTimeout(() => { freeOn = true; if (opts.hint) opts.hint.style.opacity = 1; }, TL.free * 1000);
    },
    /*_website: веки открываются на то, что под канвасом (пролог) */
    openLids(ms = 1800) {
      if (state !== 'closed') return false;
      openMs = ms; openT0 = performance.now(); state = 'opening';
      return true;
    },
    /* страховка: кадры не идут — не висим в чёрном; сайт сам решает, что показывать дальше */
    abandon() {
      if (state === 'done' || state === 'idle') return;
      const wasClosed = state === 'closed' || state === 'opening';
      if (opts.hint) opts.hint.style.opacity = 0;
      state = 'closed'; if (!wasClosed) emit('onClosed');
      state = 'done'; emit('onOpened');
    },
    dispose() {
      if (disposed) return; disposed = true;
      cancelAnimationFrame(raf); removeEventListener('resize', resize);
      if (opts.interactive || opts.freeLook) { removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp); removeEventListener('pointermove', onMove); removeEventListener('pointercancel', onCancel); }
      if (opts.hint) opts.hint.style.opacity = 0;
      if (cap) { cap.textContent = ''; cap.style.opacity = 0; }
      try { composer.dispose(); } catch (e) {}
      renderer.dispose(); renderer.forceContextLoss();
    },
    /* отладка/скриншоты — как в прототипе */
    seek(t) { if (state === 'idle') state = 'playing'; curT = t; t0 = performance.now() - t * 1000; started = true; seekHold = true; canvas.style.visibility = 'visible'; },
    play() { seekHold = false; t0 = performance.now() - curT * 1000; },
    free(v) { freeOn = v; },
    blink() { blinkNow(); },                                        // отладка: морг из свободного обзора
    freeze(v) { dbg.freeze = v; },
    hold(h) { hold.close = h && h.close != null ? h.close : null; hold.open = h && h.open != null ? h.open : null; },   // { close: 0.5 } / { open: 0.5 } / null
    debugCam(pos, tgt) { dbg.pos.set(...pos); dbg.tgt.set(...tgt); dbg.on = true; },
    dbgHead() {
      const h = S.robb.head; let out = {};
      h.traverse((o) => { if (o.isMesh) { const m = o.material; const uv = o.geometry.attributes.uv; const geo = o.geometry.type; out[geo + ':' + o.geometry.attributes.position.count] = { hasMap: !!m.map, mapImg: m.map && m.map.image ? [m.map.image.width, m.map.image.height] : null, uv0: uv ? [+uv.getX(0).toFixed(3), +uv.getY(0).toFixed(3)] : null, vNObj: !!m.onBeforeCompile }; } });
      return out;
    },
    dbgMine() {
      const m = S.me; const out = { upper: [], group: [] };
      for (const o of (m.upper.children || [])) out.upper.push([o.type, o.geometry ? o.geometry.type : '', o.visible, o.position.toArray().map(v => +v.toFixed(2))]);
      for (const o of m.group.children) out.group.push([o.type, o.geometry ? o.geometry.type : '', o.visible]);
      out.cam = camera.position.toArray().map(v => +v.toFixed(2));
      return out;
    },
    dbgScene() {
      const out = {}; out._robbQ = { upper: S.robb.upper.rotation.x.toFixed(3), hq: S.robb.head.quaternion.toArray().map(v => +v.toFixed(3)), base: S.robb.headBaseQ.toArray().map(v => +v.toFixed(3)) };
      for (const [k, m] of Object.entries({ robb: S.robb, law: S.law, me: S.me })) {
        const hp = m.head.getWorldPosition(new THREE.Vector3());
        const hd = new THREE.Vector3(0, 0, 1).applyQuaternion(m.head.getWorldQuaternion(new THREE.Quaternion()));
        const sp = m.arms.R.shoulder.getWorldPosition(new THREE.Vector3());
        const wp = m.arms.R.wrist.getWorldPosition(new THREE.Vector3());
        const ep = m.arms.R.elbow.getWorldPosition(new THREE.Vector3());
        out[k] = { head: hp.toArray().map(v => +v.toFixed(2)), headDir: hd.toArray().map(v => +v.toFixed(2)), shoulder: sp.toArray().map(v => +v.toFixed(2)), elbow: ep.toArray().map(v => +v.toFixed(2)), wrist: wp.toArray().map(v => +v.toFixed(2)) };
      }
      return out;
    },
    dbg() { return { t: curT, state, lid: lid.value, stompLid, fade: fade.value, pulse: pulse.value, bob: camState.bob, focus: focus.value, vig: vig.value, blur: blurAmt.value, curtain: curt.value, free: freeOn, yaw: +free.yaw.toFixed(3), pitch: +free.pitch.toFixed(3) }; },
    get t() { return curT; },
    get state() { return state; },
    ready: S.people,                                            // промис: фигуры загружены и расставлены
    scene: S,
    camera, renderer, THREE,                                     // v4.6: для диагностики (raycast из tools/eyeray.mjs)
  };
  frame(performance.now());
  return api;
}
