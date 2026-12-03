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
import { buildScene, ME_EYE, EYE_H, CHAIR_Z, ME_Z } from './scene.js';
import { TL, seg, smooth, smoother, lerp, shake, ROBB_LINES, LAW_LINE } from './timeline.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const IS_PHONE = /iPhone|iPad|Android/i.test(navigator.userAgent) || Math.min(innerWidth, innerHeight) < 600;
const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

export function createHearingIntro(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, IS_PHONE ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(56, 1, 0.03, 30);
  const S = buildScene(scene, renderer);

  /* ── постобработка: bloom + виньетка + «веки» (чёрные шторки) + расфокус + лёгкое зерно ── */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.6, 0.9);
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
  const baseTarget = V3(0.05, 1.08, -0.36);   // лицо Робба
  const headBase = ME_EYE.clone();
  const camState = { yaw: 0, pitch: 0, roll: 0, bob: 0, fwd: 0 };
  const free = { yaw: 0, pitch: 0 };
  let freeOn = false, dragging = false, lastX = 0, lastY = 0;
  const onDown = (e) => { if (!freeOn) return; dragging = true; lastX = e.clientX; lastY = e.clientY; };
  const onUp = () => { dragging = false; };
  const onMove = (e) => {
    if (!freeOn || !dragging) return;
    free.yaw -= (e.clientX - lastX) * 0.0032; free.pitch -= (e.clientY - lastY) * 0.0028;
    free.pitch = Math.max(-0.9, Math.min(0.5, free.pitch));
    lastX = e.clientX; lastY = e.clientY;
  };
  if (opts.interactive) {
    addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('pointermove', onMove);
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
    const R0 = { elbow: V3(0.24, 0.77, ME_Z - 0.2), wrist: V3(0.16, 0.765, ME_Z - 0.5) };
    const L0 = { elbow: V3(-0.24, 0.77, ME_Z - 0.2), wrist: V3(-0.16, 0.765, ME_Z - 0.5) };
    // подтягивание: запястье движется к себе, локоть чуть внутрь и вверх
    const s = smoother(seg(t, TL.slide0, TL.slide1));
    const Rw = R0.wrist.clone().lerp(V3(0.17, 0.765, ME_Z - 0.3), s);
    const Re = R0.elbow.clone().lerp(V3(0.25, 0.77, ME_Z - 0.17), s);
    me.poseArm('R', Re, Rw, V3(0, -0.08, -1));
    // левая — кулак
    const f = smoother(seg(t, TL.fist0, TL.fist1));
    const Lw = L0.wrist.clone().lerp(V3(-0.17, 0.78, ME_Z - 0.36), f * 0.6);
    const Le = L0.elbow.clone().lerp(V3(-0.24, 0.77, ME_Z - 0.17), f * 0.6);
    me.poseArm('L', Le, Lw, V3(0, -0.08, -1));
    // пальцы правой — лёгкое шевеление при движении, левой — по очереди в кулак
    const wig = Math.sin(t * 5.1) * 0.06;
    for (let i = 0; i < 4; i++) {
      const kR = s * (0.08 + 0.05 * i) + s * wig;
      R.hand.curl(i, kR);
      // левая: пальцы сжимаются по очереди (мизинец → указательный, затем большой палец сверху)
      const d = i * 0.12;
      const kk = smoother(seg(f, d, d + 0.6)) * 1.0;
      L.hand.curl(i, kk);
    }
    if (f > 0.95) L.hand.thumb(1);
    else L.hand.thumb(0.1);
    R.hand.thumb(0.1 + 0.1 * s);
  }

  /* ── топот: 3 толчка, камера дёргается вниз и в сторону, как будто по полу кто-то бьёт ── */
  let stompLid = 0, firstPerson = false, seekHold = false, started = false, t0 = 0;
  function lid0(t) { return 0.94 * (1 - smooth(seg(t, TL.stompEnd - 0.2, TL.stompEnd + 0.7))); }
  function stomp(t) {
    let k = 0, side = 0;
    for (const t0s of [TL.stomp0 + 0.05, TL.stomp1, TL.stomp2]) {
      const dt = t - t0s;
      if (dt >= 0 && dt < 0.9) {
        const env = Math.exp(-dt * 6.5) * (1 - Math.exp(-dt * 60));
        k = Math.max(k, env); side = Math.sin(dt * 26) * env;
      }
    }
    camState.bob = -0.05 * k;
    camState.roll = side * 0.02;
    // до 3 с: веки почти сомкнуты, каждый удар на мгновение приоткрывает (0.9 → 0.35) и снова закрывает
    const inStomp = t < TL.stompEnd;
    const open = inStomp ? 0.94 - 0.42 * k : 0;
    stompLid = inStomp ? open : lid0(t);            // после 3 с — плавно открываем до нуля
    pulse.value = k * (inStomp ? 1 : 0);
  }

  /* ── дыхание ── */
  function breathe(t) {
    const b = Math.sin(t * 1.25) * 0.5 + 0.5;
    S.me.upper.rotation.x = -0.02 + b * 0.012;
    S.law.upper.rotation.x = Math.sin(t * 0.9 + 1) * 0.006;
    S.robb.upper.rotation.x = 0.5 + Math.sin(t * 1.1 + 2) * 0.006;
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
    if (!started) return;
    if (!dbg.freeze && !seekHold) curT = (now - t0) / 1000;
    const t = curT;
    if (state === 'playing' && opts.onClosed && t >= TL.close0) { state = 'closing'; closeT0 = now; }   // сайт: после «нет» — веки; прототип — свободный обзор
    if (state === 'closing') { closeK = hold.close != null ? hold.close : smoother((now - closeT0) / CLOSE_MS); if (closeK >= 1) { state = 'closed'; emit('onClosed'); } }
    if (state === 'opening') { openK = hold.open != null ? hold.open : smoother((now - openT0) / openMs); if (openK >= 1) { state = 'done'; emit('onOpened'); } }
    const after = state !== 'playing' && state !== 'idle';        // после «нет»: веки смыкаются / сомкнуты / открываются
    stomp(t); robbTalk(t); animateHands(t); breathe(t);
    if (state === 'playing' || state === 'idle') captions(t);
    if (dbg.freeze) { S.robb.head.quaternion.copy(S.robb.headBaseQ); S.robb.upper.rotation.x = 0; S.robb.head.position.y = 0.6; }
    // ── камера ──
    const g = smoother(seg(t, TL.gaze0, TL.gaze1));        // взгляд падает на стол
    const back = smoother(seg(t, TL.head0, TL.head1));     // поднимаем голову
    let tgt = baseTarget.clone();
    const handW = S.me.arms.L.wrist.getWorldPosition(V3(0, 0, 0));   // наша правая
    tgt.lerp(handW.clone().add(V3(0.02, 0.03, -0.04)), g * (1 - back));
    // после «нет» — взгляд возвращается на Робба; на фразе адвоката (17.1–19.2) — короткий взгляд на него
    const toLaw = smooth(seg(t, TL.head1 - 0.3, TL.head1 + 0.3)) * (1 - smooth(seg(t, TL.no1 - 0.2, TL.no1 + 0.6)));
    tgt.lerp(V3(0.95, 1.06, CHAIR_Z - 0.02), toLaw * 0.9);
    // «нет»: лёгкое покачивание головы по yaw
    const nk = shake(seg(t, TL.no0, TL.no1));
    const st = Math.sin(t * 1.1) * 0.004;
    if (dbg.on) { camera.position.copy(dbg.pos); camera.lookAt(dbg.tgt); lid.value = 0; fade.value = 0; stompLid = 0; }
    else {
      // третье лицо: за правым плечом Оппенгеймера, чуть сверху; на второй фразе — влетаем в его глаза
      const third = V3(0.42, EYE_H + 0.32, ME_Z + 0.62);
      const thirdTgt = V3(0.05, 1.0, -0.5);
      const wk = smoother(seg(t, TL.wake0, TL.wake1));
      const eye = headBase.clone().add(V3(st + Math.sin(t * 0.9) * 0.004, camState.bob + Math.sin(t * 1.25) * 0.003, 0));
      camera.position.copy(third).lerp(eye, wk);
      // небольшое покачивание «съёмки с руки» в третьем лице
      if (wk < 1) camera.position.add(V3(Math.sin(t * 0.7) * 0.01, Math.sin(t * 0.9) * 0.008, 0).multiplyScalar(1 - wk));
      const look = thirdTgt.clone().lerp(tgt, wk);
      camera.lookAt(look);
      // тело Оппенгеймера исчезает, когда камера почти в голове (иначе — изнутри торса)
      const fp = wk > 0.72;
      if (fp !== firstPerson) { firstPerson = fp; S.me.setFirstPerson(fp); }
      // в третьем лице век нет (кроме стомп-пульса)
      if (wk < 1) { stompLid *= wk; }
    }
    if (nk !== 0) camera.rotateY(nk * 0.05);
    camera.rotateZ(camState.roll);
    // ── свободный обзор (только в прототипе) ──
    if (freeOn) {
      camera.rotation.set(0, 0, 0);
      const e = new THREE.Euler(free.pitch, free.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(e);
      camera.rotateZ(camState.roll);
      lid.value = 0; fade.value = 0; pulse.value = 0; blurAmt.value = 0; focus.value = 1; vig.value = 1.05;
      lidC.value = 0; curt.value = 0;
    } else {
      // морг (веки) — только на морге
      const cl = seg(t, TL.blink0, TL.blink0 + 0.42), op = seg(t, TL.blink0 + 0.5, TL.blink1);
      const bl = Math.max(smooth(cl), 1 - smoother(op));
      let l = Math.max(stompLid, t > TL.blink0 - 0.02 && t < TL.blink1 + 0.05 ? bl : 0);
      if (state === 'closing' || state === 'closed') l = Math.max(l, closeK);
      if (state === 'opening' || state === 'done') l = 1 - openK;
      lid.value = l; lidC.value = l;
      curt.value = (state === 'opening' || state === 'done') ? 1 : 0;
      // смыкание: взгляд плывёт, темнеет по краям
      const ck = (state === 'closing' || state === 'closed') ? closeK : 0;
      const gazeDown = seg(t, TL.gaze0, TL.gaze1);
      blurAmt.value = 1.1 * ck;
      focus.value = lerp(1.0, 0.8, gazeDown) + 0.05 * Math.sin(t * 0.6) - 0.15 * ck;
      vig.value = 1.15 + 0.3 * gazeDown + 0.5 * ck;
      fade.value = t < 0.8 ? 1 - smooth(seg(t, 0, 0.6)) : 0;
    }
    composer.render();
  }

  const api = {
    /* запускает таймлайн с нуля (после нажатия «Войти»); delay — мс паузы в чёрном (например, пока гаснет экран входа):
       до нуля кадр просто чёрный, первый удар топота не прячется под уходящей кнопкой */
    start(delay = 0) {
      if (state !== 'idle') return;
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
      state = 'closed'; if (!wasClosed) emit('onClosed');
      state = 'done'; emit('onOpened');
    },
    dispose() {
      if (disposed) return; disposed = true;
      cancelAnimationFrame(raf); removeEventListener('resize', resize);
      if (opts.interactive) { removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp); removeEventListener('pointermove', onMove); }
      if (cap) { cap.textContent = ''; cap.style.opacity = 0; }
      try { composer.dispose(); } catch (e) {}
      renderer.dispose(); renderer.forceContextLoss();
    },
    /* отладка/скриншоты — как в прототипе */
    seek(t) { curT = t; t0 = performance.now() - t * 1000; started = true; seekHold = true; canvas.style.visibility = 'visible'; },
    play() { seekHold = false; t0 = performance.now() - curT * 1000; },
    free(v) { freeOn = v; },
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
      for (const o of m.upper.children) out.upper.push([o.type, o.geometry ? o.geometry.type : '', o.visible, o.position.toArray().map(v => +v.toFixed(2))]);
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
    dbg() { return { t: curT, state, lid: lid.value, stompLid, fade: fade.value, pulse: pulse.value, bob: camState.bob, focus: focus.value, vig: vig.value, blur: blurAmt.value, curtain: curt.value }; },
    get t() { return curT; },
    get state() { return state; },
  };
  frame(performance.now());
  return api;
}
