// Комната допроса (Room 2022, T-3, 1954) — по кадрам фильма: длинный стол тёмного ореха, за спиной Робба —
// встроенные шкафы-стеллажи с папками документов, окно с жалюзи за адвокатом, дверь с жалюзи за нашей спиной,
// крашеные стены цвета полыни со старым линолеумом, потолочные панели и люминесцентные светильники.
// Размеры 4 × 3 м (x — вдоль стола, z — поперёк). Текстуры — Poly Haven (CC0), 1k (hearing/texpaths.js);
// отражения — процедурное окружение RoomEnvironment (PMREM). Люди — man.js, расстановка — scene.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as TX from './textures.js';
import { TEX } from './texpaths.js';

const std = (color, rough = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });

export const ROOM = { L: 4.0, W: 3.6, H: 2.6, TABLE_L: 2.4, TABLE_W: 0.8, TABLE_H: 0.74 };   // 4 × 3.6 м: за спиной Робба — ещё ряд стульев и шкафы
export const WIN = { z: 0.45, y0: 0.9, w: 1.5, h: 1.35 };           // окно в правой стене (за адвокатом)

function mesh(geo, mat, x, y, z, parent, cast = true, recv = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; parent.add(m); return m;
}
const box = (w, h, d, mat, x, y, z, parent, cast = true) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent, cast);
const rnd = (a, b) => a + Math.random() * (b - a);
// детерминированный «случай» — комната одинаковая при каждой загрузке
let seed = 11; const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a, b) => a + rand() * (b - a);

// текстура корешка папки (процедурная, 64×256): тёмные кромки, ярлык с 2–3 строками «титула», потёртости. Умножается на цвет экземпляра
function spineTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  const lg = g.createLinearGradient(0, 0, 64, 0); lg.addColorStop(0, '#9a9a9a'); lg.addColorStop(0.12, '#e6e6e6'); lg.addColorStop(0.5, '#d2d2d2'); lg.addColorStop(0.88, '#e6e6e6'); lg.addColorStop(1, '#8e8e8e');
  g.fillStyle = lg; g.fillRect(0, 0, 64, 256);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? 0 : 255},${rnd() < 0.5 ? 0 : 255},${rnd() < 0.5 ? 0 : 255},${0.05 + rnd() * 0.08})`; g.fillRect(rnd() * 64, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 3); }
  g.fillStyle = '#f2eee2'; g.fillRect(10, 30, 44, 70);                                  // ярлык
  g.strokeStyle = 'rgba(60,50,40,.55)'; g.lineWidth = 1; g.strokeRect(10.5, 30.5, 43, 69);
  g.fillStyle = 'rgba(40,34,30,.7)'; g.fillRect(16, 40, 32, 3); g.fillRect(16, 49, 26, 2); g.fillRect(16, 56, 30, 2); g.fillRect(16, 66, 20, 2);   // «титул»
  g.fillStyle = 'rgba(70,60,50,.45)'; g.fillRect(12, 120, 40, 2); g.fillRect(12, 126, 40, 2); g.fillRect(12, 200, 40, 2);                        // линии тиснения
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildRoom(scene, renderer) {
  const { L, W, H } = ROOM;
  const root = new THREE.Group(); scene.add(root);

  /* ── текстуры (Poly Haven, CC0) + отражения ── */
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = (url, srgb = false, rx = 1, ry = 1) => {
    const t = new THREE.TextureLoader().load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const T = {
    paper: TX.paperTexture(21), folder: TX.folderTexture(),
    walnut: tex(TEX.walnutDiff, true, 1.6, 0.6), walnutN: tex(TEX.walnutNor, false, 1.6, 0.6),
    oak: tex(TEX.oakDiff, true, 2, 1), oakN: tex(TEX.oakNor, false, 2, 1),
    lino: tex(TEX.linoDiff, true, 2.2, 1.65), linoN: tex(TEX.linoNor, false, 2.2, 1.65),
    plaster: tex(TEX.plasterDiff, true, 2, 1), plasterN: tex(TEX.plasterNor, false, 2, 1),
  };
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;
  pmrem.dispose();

  /* ── материалы ── */
  const woodMat = new THREE.MeshStandardMaterial({ map: T.walnut, normalMap: T.walnutN, normalScale: new THREE.Vector2(0.5, 0.5), color: 0xb9a08a, roughness: 0.32, metalness: 0.0, envMapIntensity: 1.2 });   // столешница
  const oakMat = new THREE.MeshStandardMaterial({ map: T.oak, normalMap: T.oakN, normalScale: new THREE.Vector2(0.6, 0.6), color: 0xc4a983, roughness: 0.55 });      // встроенные шкафы
  const oakDark = new THREE.MeshStandardMaterial({ map: T.oak, color: 0x7a5c3e, roughness: 0.65 });
  const wallMat = new THREE.MeshStandardMaterial({ map: T.plaster, normalMap: T.plasterN, normalScale: new THREE.Vector2(0.35, 0.35), color: 0xe2e6cf, roughness: 0.92 });   // полынь, светло
  const floorMat = new THREE.MeshStandardMaterial({ map: T.lino, normalMap: T.linoN, normalScale: new THREE.Vector2(0.5, 0.5), color: 0x9d9f94, roughness: 0.5, metalness: 0.04, envMapIntensity: 0.6 });
  // v4.6: потолок — акустическая плитка 60×60 (светлая, с порами и решёткой швов), как в казённом зале 1950-х; был тёмно-бурый гипс — «недоделанный»
  const ceilTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); let sd = 5; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    g.fillStyle = '#e3dfd3'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,252,244' : '120,114,102'},${0.03 + r() * 0.05})`; g.fillRect(r() * 256, r() * 256, 30 + r() * 90, 16 + r() * 50); }   // неоднородность
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(96,90,78,${0.10 + r() * 0.16})`; const x = r() * 256, y = r() * 256; g.fillRect(x, y, 1 + r() * 1.6, 1 + r() * 1.6); }   // поры
    g.fillStyle = '#a39d8f'; g.fillRect(0, 0, 256, 3); g.fillRect(0, 0, 3, 256); g.fillStyle = '#f6f3ea'; g.fillRect(0, 3, 256, 2); g.fillRect(3, 0, 2, 256);   // швы: тёмная канавка + светлая фаска
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(L / 0.6, W / 0.6); t.anisotropy = aniso; return t; })();
  const ceilMat = new THREE.MeshStandardMaterial({ map: ceilTex, color: 0xf4f2ea, roughness: 0.95 });
  const slatMat = oakDark;
  const trimMat = std(0x4a3421, 0.6), darkMat = std(0x241d16, 0.8), frameMat = std(0xe3e4d8, 0.6);
  const leather = std(0x2a221c, 0.55), chairWood = new THREE.MeshStandardMaterial({ map: T.oak, color: 0x8a6442, roughness: 0.5 });
  const metal = std(0xb9b4a6, 0.35, { metalness: 0.85 }), brass = std(0xb08a4a, 0.3, { metalness: 0.9 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xdfe9ec, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.11, envMapIntensity: 0.2, side: THREE.DoubleSide, depthWrite: false });   // v4.6: меньше «молочного» отражения env (0.45 → 0.2), тоньше и резче   // v4.5: стаканы/пепельницы — без белых «бликов»-дисков
  const waterMat = new THREE.MeshPhysicalMaterial({ color: 0xb6cbd2, roughness: 0.1, transparent: true, opacity: 0.34, envMapIntensity: 0.5, depthWrite: false });   // v4.7: depthWrite false — вода писала глубину → сквозь стекло «квадратные» вырезы бумаги   // v4.6: вода — не белый цилиндр: прозрачнее, холоднее, без яркого env
  const paperMat = () => new THREE.MeshStandardMaterial({ map: T.paper, color: 0xcfc6b2, roughness: 0.96 });   // v4.5: бумага — не белая (иначе под солнцем 1.0 → белое без фактуры)
  const folderMat = new THREE.MeshStandardMaterial({ map: T.folder, roughness: 0.85 });
  const padMat = std(0xe0cf82, 0.92), blindMat = std(0xcfc9b8, 0.78, { side: THREE.DoubleSide });   // v4.5: жалюзи темнее — не «горят»

  /* ── пол, потолок ── */
  mesh(new THREE.PlaneGeometry(L, W), floorMat, 0, 0, 0, root, false, true).rotation.x = -Math.PI / 2;
  mesh(new THREE.PlaneGeometry(L, W), ceilMat, 0, H, 0, root, false, true).rotation.x = Math.PI / 2;
  // светильники: две люминесцентные панели
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff8ec, emissive: 0xfff4dc, emissiveIntensity: 0.6, roughness: 0.4 });   // v4.5: 0.9 → 0.6 — панели не слепят при взгляде вверх (свободный обзор)
  for (const x of [-0.75, 0.75]) { box(1.25, 0.07, 0.38, frameMat, x, H - 0.035, 0, root, false); box(1.15, 0.02, 0.3, lampMat, x, H - 0.075, 0, root, false); }

  /* ── стены (внутренние плоскости) + плинтус ── */
  const wallPlane = (w, h, x, y, z, ry) => { const m = mesh(new THREE.PlaneGeometry(w, h), wallMat, x, y, z, root, false, true); m.rotation.y = ry; return m; };
  // дальняя (−z), за нашей спиной (+z), левая (−x): глухие; правая (+x) — с проёмом окна
  wallPlane(L, H, 0, H / 2, -W / 2, 0);
  wallPlane(L, H, 0, H / 2, W / 2, Math.PI);
  wallPlane(W, H, -L / 2, H / 2, 0, Math.PI / 2);
  { // правая стена: четыре полосы вокруг проёма
    const zA = WIN.z - WIN.w / 2, zB = WIN.z + WIN.w / 2, yA = WIN.y0, yB = WIN.y0 + WIN.h;
    const strip = (w, h, zc, yc) => { if (w <= 0.001 || h <= 0.001) return; const m = mesh(new THREE.PlaneGeometry(w, h), wallMat, L / 2, yc, zc, root, false, true); m.rotation.y = -Math.PI / 2; };
    strip(zA + W / 2, H, (zA - W / 2) / 2, H / 2); strip(W / 2 - zB, H, (zB + W / 2) / 2, H / 2);
    strip(WIN.w, H - yB, WIN.z, (H + yB) / 2); strip(WIN.w, yA, WIN.z, yA / 2);
  }
  // плинтус
  const base = (w, x, z, ry) => { const m = box(w, 0.1, 0.02, darkMat, x, 0.05, z, root, false); m.rotation.y = ry; };
  base(L, 0, -W / 2 + 0.01, 0); base(L, 0, W / 2 - 0.01, 0); base(W, -L / 2 + 0.01, 0, Math.PI / 2); base(W, L / 2 - 0.01, 0, Math.PI / 2);
  // v4.6: панель из тёмного дуба по низу глухих стен (как в зале допроса) + полочка-рейка сверху: дальняя (за Роббом, по краям шкафа), левая (по краям шкафа),
  // задняя (+z) — справа от двери; на задней стене — часы, на левой — рама с документом. Прямоугольники — простыми коробками, материалы существующие
  const dado = (w, x, z, ry) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
    const n = Math.max(1, Math.round(w / 0.6)), st = box(w, 0.86, 0.024, slatMat, 0, 0.53, 0.012, g, false); box(w, 0.03, 0.05, trimMat, 0, 0.975, 0.025, g, false);   // панель 0.10–0.96 м (толщина 24 мм, тыл вплотную к стене), рейка сверху
    for (let i = 0; i <= n; i++) box(0.03, 0.86, 0.03, trimMat, -w / 2 + i * (w / n), 0.53, 0.03, g, false); };   // стойки (по ним панель читается как обшивка)
  dado((L - 3.0) / 2 - 0.02, -(3.0 / 2 + (L - 3.0) / 4), -W / 2 + 0.01, 0); dado((L - 3.0) / 2 - 0.02, (3.0 / 2 + (L - 3.0) / 4), -W / 2 + 0.01, 0);   // дальняя стена: по краям шкафа (шкаф 3.0 м по x от −1.5 до 1.5)
  dado(W / 2 - 1.3 - 0.02, -L / 2 + 0.01, (1.3 + W / 2) / 2, Math.PI / 2); dado(0.6 + W / 2 - 0.02, -L / 2 + 0.01, (-W / 2 - 0.6) / 2, Math.PI / 2);  // левая: шкаф z −0.6…1.3 — панели до и после
  dado(L / 2 + 0.61 - 0.02, (L / 2 - 0.61) / 2, W / 2 - 0.01, Math.PI); dado(L / 2 - 1.69 - 0.02, -(L / 2 + 1.69) / 2, W / 2 - 0.01, Math.PI);   // задняя: справа и слева от двери (дверь x −1.69…−0.61)
  { // часы на задней стене (справа от двери): тёмный обод, светлый циферблат, стрелки
    const g = new THREE.Group(); g.position.set(1.1, 1.95, W / 2 - 0.03); g.rotation.y = Math.PI; root.add(g);
    const rim = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 40), darkMat, 0, 0, 0, g, false); rim.rotation.x = Math.PI / 2;
    const face = mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.042, 40), std(0xe9e4d6, 0.7), 0, 0, 0.001, g, false); face.rotation.x = Math.PI / 2;
    box(0.012, 0.1, 0.006, darkMat, 0, 0.045, 0.024, g, false).rotation.z = 0.35; box(0.008, 0.13, 0.006, darkMat, 0.045, 0.02, 0.026, g, false).rotation.z = -1.1;   // локальный +z — в комнату
  }
  { // рама с документом на левой стене (между шкафом и дальним углом)
    const g = new THREE.Group(); g.position.set(-L / 2 + 0.03, 1.6, -1.2); g.rotation.y = Math.PI / 2; root.add(g);
    box(0.62, 0.5, 0.03, darkMat, 0, 0, 0, g, false); mesh(new THREE.PlaneGeometry(0.54, 0.42), std(0x8c8a76, 0.9), 0, 0, 0.017, g, false, false);
    mesh(new THREE.PlaneGeometry(0.40, 0.30), std(0xb9b19a, 0.95), 0, 0, 0.018, g, false, false);
  }

  /* ── встроенный шкаф-стеллаж (за Роббом, во всю дальнюю стену; и короче — слева) ── */
  const binderGeo = new THREE.BoxGeometry(1, 1, 1);
  const binders = [];
  const BINDER_COLORS = [0xb59a6a, 0x2f4a3a, 0x5b6b73, 0x6e3a33, 0x2a2a2a, 0xd9cfb4, 0x8a6e3e, 0x3e4a5a];
  function buildUnit(width, height, depth, cx, cz, ry) {
    const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = ry; root.add(g);
    // локально: ширина вдоль x, глубина вдоль z (передняя грань в +z), стена — в −z
    const zBack = -depth / 2, zFront = depth / 2;
    box(width, height, 0.02, oakDark, 0, height / 2, zBack, g, false);
    box(0.03, height, depth, oakMat, -width / 2, height / 2, 0, g); box(0.03, height, depth, oakMat, width / 2, height / 2, 0, g);
    // нижние тумбы с дверцами
    const cab = 0.86;
    box(width - 0.06, cab, depth - 0.04, oakMat, 0, cab / 2, -0.02, g);
    box(width, 0.035, depth + 0.02, oakMat, 0, cab + 0.0175, 0.01, g);                         // столешница-полка
    const nd = Math.max(2, Math.round(width / 0.5));
    for (let i = 0; i < nd; i++) {
      const dw = (width - 0.06) / nd - 0.02, dx = -width / 2 + 0.03 + (i + 0.5) * ((width - 0.06) / nd);
      box(dw, cab - 0.14, 0.02, oakMat, dx, cab / 2 - 0.02, zFront - 0.01, g);
      box(0.02, 0.09, 0.02, metal, dx + (i % 2 ? -1 : 1) * (dw / 2 - 0.05), cab / 2, zFront + 0.005, g, false);
    }
    // открытые полки с папками
    const lv = [cab + 0.05, 1.22, 1.56, 1.9, height - 0.03];
    for (const y of lv.slice(1)) box(width - 0.06, 0.025, depth - 0.02, oakMat, 0, y, -0.01, g);
    const nb = Math.max(2, Math.round(width / 0.8));
    for (let i = 1; i < nb; i++) box(0.025, height - lv[0] - 0.03, depth - 0.02, oakMat, -width / 2 + i * (width / nb), (lv[0] + height) / 2, -0.01, g);
    g.updateMatrixWorld(true);
    for (let b = 0; b < nb; b++) {
      const bayL = -width / 2 + b * (width / nb) + 0.03, bayR = -width / 2 + (b + 1) * (width / nb) - 0.03;
      for (let li = 0; li < lv.length - 1; li++) {
        const yTop = lv[li + 1] - 0.025, yBot = lv[li] + (li === 0 ? 0.035 : 0.0125);
        const gapH = yTop - yBot;
        if (gapH < 0.2) continue;
        let x = bayL + rr(0, 0.03);
        const stop = bayR - rr(0, 0.25) * (rand() < 0.3 ? 1 : 0);
        while (x < stop - 0.04) {
          const w = rr(0.035, 0.075), h = Math.min(gapH - 0.02, rr(0.24, 0.3)), d = rr(0.18, 0.24);
          const lean = rand() < 0.08 ? rr(-0.18, 0.18) : 0;
          binders.push({ g, x: x + w / 2, y: yBot + h / 2 + (lean ? Math.abs(lean) * h * 0.4 : 0), z: -0.03 + rr(-0.02, 0.02), w, h, d, lean, c: BINDER_COLORS[Math.floor(rand() * BINDER_COLORS.length)] });
          x += w + (rand() < 0.1 ? rr(0.03, 0.12) : 0.004);
        }
      }
    }
    return g;
  }
  buildUnit(3.0, 2.25, 0.34, 0, -W / 2 + 0.17, 0);                  // дальняя стена — во всю ширину
  buildUnit(1.9, 2.1, 0.32, -L / 2 + 0.16, 0.35, Math.PI / 2);       // левая стена — короче
  if (binders.length) {
    const im = new THREE.InstancedMesh(binderGeo, new THREE.MeshStandardMaterial({ roughness: 0.8, map: spineTexture() }), binders.length);   // v4.5: корешок с ярлыком
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
    binders.forEach((b, i) => {
      e.set(0, 0, b.lean); q.setFromEuler(e); p.set(b.x, b.y, b.z); s.set(b.w, b.h, b.d);
      m.compose(p, q, s); m.premultiply(b.g.matrixWorld); im.setMatrixAt(i, m);
      im.setColorAt(i, col.setHex(b.c).multiplyScalar(rr(0.8, 1.05)));
    });
    im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    root.add(im);
  }
  // стулья у дальней стены (пустые — «остальных людей не надо»)
  for (const x of [-0.95, -0.32, 0.32, 0.95]) { const c = buildChair(root, { chairWood, leather, metal }, x, -W / 2 + 0.52, 0); c.scale.setScalar(0.98); }   // пустые, у стены

  /* ── окно в правой стене (за адвокатом): рама, стекло, жалюзи, вид, батарея ── */
  {
    const xw = L / 2, zA = WIN.z - WIN.w / 2, zB = WIN.z + WIN.w / 2, yA = WIN.y0, yB = WIN.y0 + WIN.h, fw = 0.07;
    const fr = (w, h, y, z) => box(0.08, h, w, frameMat, xw + 0.02, y, z, root);
    fr(WIN.w + 0.14, fw, yB + fw / 2 - 0.01, WIN.z); fr(WIN.w + 0.14, fw, yA - fw / 2 + 0.01, WIN.z);
    fr(fw, WIN.h + 0.02, (yA + yB) / 2, zA - fw / 2 + 0.01); fr(fw, WIN.h + 0.02, (yA + yB) / 2, zB + fw / 2 - 0.01);
    fr(0.045, WIN.h, (yA + yB) / 2, WIN.z); fr(WIN.w, 0.045, (yA + yB) / 2 + 0.05, WIN.z);     // средник: вертикаль и горизонт
    box(0.22, 0.04, WIN.w + 0.3, frameMat, xw - 0.09, yA - 0.02, WIN.z, root);                  // подоконник
    const glass = mesh(new THREE.PlaneGeometry(WIN.w, WIN.h), glassMat, xw + 0.03, (yA + yB) / 2, WIN.z, root, false, false); glass.rotation.y = -Math.PI / 2;
    // жалюзи: планки под углом, чуть приоткрытые
    const n = Math.floor(WIN.h / 0.046), slat = new THREE.InstancedMesh(new THREE.BoxGeometry(WIN.w - 0.04, 0.03, 0.003), blindMat, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) {
      e.set(-0.95, Math.PI / 2, 0, 'YXZ'); q.setFromEuler(e); p.set(xw - 0.07, yA + 0.03 + i * 0.046, WIN.z);
      m.compose(p, q, s); slat.setMatrixAt(i, m);
    }
    slat.castShadow = false; slat.receiveShadow = false; root.add(slat);
    box(0.05, 0.05, 0.05, frameMat, xw - 0.07, yB + 0.02, WIN.z, root, false);                  // карниз
    // вид: яркое небо, полоса деревьев, дальнее здание
    const sky = mesh(new THREE.PlaneGeometry(6, 4.5), new THREE.MeshBasicMaterial({ color: 0xd3d9d4 }), xw + 1.2, 2.0, WIN.z, root, false, false); sky.rotation.y = -Math.PI / 2;   // v4.5: пасмурное небо, не белое
    const tree = mesh(new THREE.PlaneGeometry(6, 1.3), new THREE.MeshBasicMaterial({ color: 0x5a684c }), xw + 1.1, 1.25, WIN.z, root, false, false); tree.rotation.y = -Math.PI / 2;
    const bld = mesh(new THREE.PlaneGeometry(2.2, 1.9), new THREE.MeshBasicMaterial({ color: 0xb1ab9a }), xw + 1.0, 1.3, WIN.z - 1.3, root, false, false); bld.rotation.y = -Math.PI / 2;
    // батарея под окном
    box(1.1, 0.5, 0.1, std(0xd3d4c8, 0.5, { metalness: 0.3 }), xw - 0.08, 0.42, WIN.z, root);
    box(1.1, 0.02, 0.12, std(0x8d8f86, 0.5, { metalness: 0.4 }), xw - 0.08, 0.68, WIN.z, root, false);
  }

  /* ── дверь с жалюзи за нашей спиной (+z) ── */
  {
    const zd = W / 2, dx = -1.15, dw = 0.92, dh = 2.08;
    box(dw + 0.16, 0.08, 0.1, frameMat, dx, dh + 0.04, zd - 0.04, root);
    box(0.08, dh + 0.08, 0.1, frameMat, dx - dw / 2 - 0.04, (dh + 0.08) / 2, zd - 0.04, root);
    box(0.08, dh + 0.08, 0.1, frameMat, dx + dw / 2 + 0.04, (dh + 0.08) / 2, zd - 0.04, root);
    const doorMat = std(0x8f978a, 0.55);
    box(dw, 0.9, 0.045, doorMat, dx, 0.45, zd - 0.025, root);                  // низ
    box(dw, 0.28, 0.045, doorMat, dx, 1.94, zd - 0.025, root);                 // верх
    box(0.14, 0.9, 0.045, doorMat, dx - dw / 2 + 0.07, 1.35, zd - 0.025, root); box(0.14, 0.9, 0.045, doorMat, dx + dw / 2 - 0.07, 1.35, zd - 0.025, root);
    box(0.04, 0.9, 0.045, doorMat, dx, 1.35, zd - 0.025, root);
    const gl = mesh(new THREE.PlaneGeometry(dw - 0.3, 0.86), glassMat, dx, 1.35, zd - 0.02, root, false, false); gl.rotation.y = Math.PI;
    const n = 17, slat = new THREE.InstancedMesh(new THREE.BoxGeometry(dw - 0.32, 0.03, 0.003), blindMat, n * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) for (const [k, ox] of [[0, -1], [1, 1]].entries()) {
      e.set(0.95, 0, 0); q.setFromEuler(e); p.set(dx + ox * (dw - 0.3) / 4, 0.95 + i * 0.05, zd - 0.03);
      m.compose(p, q, s); slat.setMatrixAt(i * 2 + k, m);
    }
    root.add(slat);
    box(0.03, 0.12, 0.03, brass, dx + dw / 2 - 0.1, 1.02, zd - 0.07, root, false);     // ручка
  }

  /* ── свет: день из окна (ключ с тенями), мягкое заполнение, лица со стороны камеры ── */
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.55);                              // v4.5: 2.3 → белая бумага/жалюзи/воротник пересвечивались (его «блики, засветления»)
  sun.position.set(L / 2 + 1.0, 2.4, WIN.z + 0.4); sun.target.position.set(-0.1, 0.3, -0.35);
  sun.castShadow = true; sun.shadow.mapSize.set(Math.min(innerWidth, innerHeight) < 600 ? 1024 : 2048, Math.min(innerWidth, innerHeight) < 600 ? 1024 : 2048);
  const sc = sun.shadow.camera; sc.near = 0.5; sc.far = 8; sc.left = -2.3; sc.right = 2.3; sc.top = 2.3; sc.bottom = -2.3;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3;   // v4.6: radius 2 → 3 (мягче край тени, меньше «мелькания» края при движении камеры)
  root.add(sun); root.add(sun.target);
  const winLight = new THREE.RectAreaLight(0xe4eef5, 1.45, WIN.w, WIN.h);
  winLight.position.set(L / 2 - 0.06, WIN.y0 + WIN.h / 2, WIN.z); winLight.lookAt(0, 0.9, WIN.z - 0.2); root.add(winLight);
  const hemi = new THREE.HemisphereLight(0xeef2f4, 0x6a5a48, 0.7); root.add(hemi);
  root.add(new THREE.AmbientLight(0xd4d6cc, 0.35));
  const face = new THREE.DirectionalLight(0xf4ecdd, 0.55); face.position.set(0.3, 1.6, 2.4); face.target.position.set(0, 1.0, -0.6); root.add(face); root.add(face.target);
  const face2 = new THREE.DirectionalLight(0xf4ecdd, 0.7); face2.position.set(0.25, 1.55, -1.8); face2.target.position.set(0, 1.05, 0.6); root.add(face2); root.add(face2.target);   // контр-заполнение: лицо Оппенгеймера (смотрит на −z) иначе в тени
  const ceilFill = new THREE.DirectionalLight(0xfff6ea, 0.5); ceilFill.position.set(0, H, 0.2); ceilFill.target.position.set(0, 0, 0); root.add(ceilFill); root.add(ceilFill.target);
  // v4.6: отражённый от пола свет на потолок (иначе потолок — тёмно-бурая плита: hemi даёт ему «земляной» цвет) и заполнение на лицо адвоката (контровой свет из окна)
  const bounce = new THREE.DirectionalLight(0xfff1e2, 0.9); bounce.position.set(0, 0.5, 0.2); bounce.target.position.set(0, H, 0); root.add(bounce); root.add(bounce.target);
  const face3 = new THREE.DirectionalLight(0xf4ecdd, 0.7); face3.position.set(0.57, 1.45, -0.85); face3.target.position.set(1.22, 1.1, 0.5); root.add(face3); root.add(face3.target);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  /* ── предметы на столе: кувшины, стаканы, пепельницы, бумага, блокноты, папки, сигареты ── */
  const props = new THREE.Group(); props.position.y = ROOM.TABLE_H; root.add(props);
  const pitcher = (x, z) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.renderOrder = 20; props.add(g);
    mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.21, 28, 1, true), glassMat, 0, 0.105, 0, g, false, false);
    mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.006, 28), glassMat, 0, 0.003, 0, g, false, false);
    mesh(new THREE.CylinderGeometry(0.049, 0.054, 0.15, 24), waterMat, 0, 0.08, 0, g, false, false).renderOrder = 19;
    const h = mesh(new THREE.TorusGeometry(0.04, 0.007, 10, 20, Math.PI), glassMat, 0.058, 0.12, 0, g, false, false); h.rotation.z = -Math.PI / 2;
  };
  const glass = (x, z, water = true) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.renderOrder = 20; props.add(g);
    mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.1, 24, 1, true), glassMat, 0, 0.05, 0, g, false, false);
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.005, 24), glassMat, 0, 0.0025, 0, g, false, false);
    if (water) mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.055, 20), waterMat, 0, 0.032, 0, g, false, false).renderOrder = 19;
  };
  const ashtray = (x, z) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.renderOrder = 20; props.add(g);
    mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.022, 28, 1, true), glassMat, 0, 0.011, 0, g, false, false);
    mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.006, 28), glassMat, 0, 0.003, 0, g, false, false);
    const cig = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.07, 8), std(0xf2efe6, 0.8), 0.02, 0.012, 0.0, g, false, false); cig.rotation.z = Math.PI / 2; cig.rotation.y = 0.6;
  };
  const sheet = (x, z, ry, n = 1) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; props.add(g);
    for (let i = 0; i < n; i++) { const p = mesh(new THREE.PlaneGeometry(0.216, 0.28), paperMat(), (i % 2) * 0.004, 0.0012 * (i + 1), 0, g, false, true); p.rotation.x = -Math.PI / 2; p.rotation.z = (i % 3 - 1) * 0.06; }   // v4.6: зазор 1.2 мм (0.8 — z-fight «мелькание» на телефоне), разброс угла больше
    return g;
  };
  const pad = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; props.add(g); box(0.16, 0.012, 0.22, padMat, 0, 0.006, 0, g, false); box(0.012, 0.006, 0.22, std(0x8a7a4a, 0.8), -0.055, 0.015, -0.08, g, false); const pen = mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.14, 10), std(0x15161a, 0.4), -0.03, 0.0165, 0.0, g, false, false); pen.rotation.x = Math.PI / 2; pen.rotation.z = 0.15; };   // v4.7: вдоль длинной стороны блокнота, на его верху (0.012 + радиус) — раньше торчал за краем сквозь листы

  // v4.7: раскладка без пересечений (скрипт проверил круги/листы с запасом; стол 2.4×0.8, всё в |z| ≤ 0.36):
  pitcher(-0.55, 0.0); pitcher(0.62, 0.3);
  ashtray(-0.45, -0.3); ashtray(-1.05, 0.1);   // v4.9: левее (не под рукавом Робба); (0.3,0.3) убрана — была под нашим правым предплечьем
  glass(-0.3, -0.12); glass(0.42, -0.3); glass(-0.95, -0.3); glass(-0.46, 0.28); glass(0.95, -0.12); glass(1.1, -0.3, false);
  sheet(0.05, -0.36, 0.08, 3); sheet(-0.82, 0.20, -0.3, 3); sheet(0.78, -0.22, 0.5, 2);    // v4.9a: левая стопка левее кувшина (лист (−0.78,−0.12) стоял точно за кувшином (−0.55,0) и «просвечивал» сквозь него)
                                                                                    // v4.9: (−0.12,0.24) убраны — были под левой кистью; (−0.78,0.2) слит в стопку (−0.82,0.2)
  pad(0.08, -0.10, 3.14 + 0.1); pad(0.04, 0.30, 0.3);                                       // блокнот Робба (с ручкой, у его края) и наш (ручка — левее, не под правой кистью)
  const cigs = new THREE.Group(); cigs.position.set(-0.3, 0.1); cigs.rotation.y = 0.5; props.add(cigs);
  box(0.055, 0.02, 0.085, std(0xf0ece2, 0.6), 0, 0.01, 0, cigs, false); box(0.056, 0.008, 0.086, std(0xb42d2a, 0.6), 0, 0.012, 0, cigs, false);

  return { root, T, woodMat, wallMat, slatMat, trimMat, darkMat, frameMat, chairWood, leather, metal, paperMat, folderMat, glassMat, waterMat };
}

// длинный стол: столешница тёмного ореха с фаской, царги, две тумбы-опоры
export function buildLongTable(scene, mats) {
  const { TABLE_L, TABLE_W, TABLE_H } = ROOM;
  const g = new THREE.Group(); scene.add(g);
  const top = new THREE.Mesh(new RoundedBoxGeometry(TABLE_L, 0.045, TABLE_W, 3, 0.012), mats.woodMat);
  top.position.y = TABLE_H - 0.0225; top.castShadow = true; top.receiveShadow = true; g.add(top);
  const apron = new THREE.Mesh(new THREE.BoxGeometry(TABLE_L - 0.3, 0.1, TABLE_W - 0.3), mats.darkMat);
  apron.position.y = TABLE_H - 0.1; g.add(apron);
  for (const x of [-0.8, 0.8]) {
    const ped = new THREE.Mesh(new RoundedBoxGeometry(0.16, TABLE_H - 0.12, TABLE_W - 0.2, 2, 0.01), mats.woodMat);
    ped.position.set(x, (TABLE_H - 0.12) / 2, 0); ped.castShadow = true; g.add(ped);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, TABLE_W - 0.1), mats.darkMat); foot.position.set(x, 0.025, 0); g.add(foot);
  }
  return g;
}

// стул 1950-х: деревянная рама (дуб), тёмная кожаная подушка и спинка. Сидящий смотрит в локальный +z,
// спинка — за его спиной (−z). ry = куда смотрит сидящий (как rotation.y фигуры в man.js)
export function buildChair(parent, mats, x, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  const legMat = mats.chairWood || std(0x6a4a2c, 0.6), fab = mats.leather || std(0x2a221c, 0.6);
  const legGeo = new THREE.CylinderGeometry(0.019, 0.024, 0.44, 12);
  for (const sx of [-1, 1]) {
    const fl = new THREE.Mesh(legGeo, legMat); fl.position.set(sx * 0.2, 0.22, 0.19); fl.castShadow = true; g.add(fl);
    const bl = new THREE.Mesh(legGeo, legMat); bl.position.set(sx * 0.2, 0.22, -0.19); bl.castShadow = true; g.add(bl);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 0.56, 12), legMat); up.position.set(sx * 0.2, 0.71, -0.215); up.rotation.x = 0.07; up.castShadow = true; g.add(up);
    const str = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.38), legMat); str.position.set(sx * 0.2, 0.14, 0); g.add(str);
  }
  for (const sz of [-1, 1]) { const str = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.025, 0.025), legMat); str.position.set(0, 0.14, sz * 0.19); g.add(str); }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.44), legMat); frame.position.y = 0.44; frame.castShadow = true; g.add(frame);
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.055, 0.42, 3, 0.02), fab); seat.position.y = 0.485; seat.castShadow = true; seat.receiveShadow = true; g.add(seat);
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.035), legMat); topRail.position.set(0, 0.955, -0.255); topRail.castShadow = true; g.add(topRail);
  const back = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.3, 0.04, 3, 0.015), fab); back.position.set(0, 0.78, -0.24); back.rotation.x = 0.07; back.castShadow = true; g.add(back);
  const lowRail = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.03, 0.03), legMat); lowRail.position.set(0, 0.6, -0.235); lowRail.rotation.x = 0.07; g.add(lowRail);
  return g;
}

// пачка бумаг + манила-папка (у адвоката)
export function buildPapers(scene, mats, x, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, ROOM.TABLE_H, z); g.rotation.y = ry; scene.add(g);
  for (let i = 0; i < 7; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.216, 0.28), mats.paperMat());
    p.rotation.x = -Math.PI / 2; p.rotation.z = (i % 3 - 1) * 0.04; p.position.y = 0.0018 * i; p.receiveShadow = true; g.add(p);   // v4.6: 1.8 мм шаг (1.2 — z-fight «мелькание» на телефоне)
  }
  const folder = new THREE.Mesh(new RoundedBoxGeometry(0.25, 0.012, 0.32, 2, 0.004), mats.folderMat);
  folder.position.set(0.004, 0.013, 0.002); folder.rotation.y = 0.03; folder.castShadow = true; g.add(folder);
  return g;
}
