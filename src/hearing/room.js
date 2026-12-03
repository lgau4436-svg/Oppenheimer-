// Комната допроса (Room 2022, T-3, 1954): 4 × 3 м, окно за спиной нашего адвоката, длинный стол,
// 3+3 стула, бумага. Всё — примитивы three.js с процедурными текстурами. Ось: x — вдоль стола, z — поперёк.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as TX from './textures.js';

const std = (color, rough = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });

export const ROOM = { L: 4.0, W: 3.0, H: 2.6, TABLE_L: 2.4, TABLE_W: 0.8, TABLE_H: 0.74 };

function mesh(geo, mat, x, y, z, parent, cast = true, recv = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; parent.add(m); return m;
}

export function buildRoom(scene, renderer) {
  const { L, W, H, TABLE_L, TABLE_W, TABLE_H } = ROOM;
  const root = new THREE.Group(); scene.add(root);
  const T = {
    wood: TX.woodTexture(7), wall: TX.paintTexture(3), slat: TX.slatTexture(11), floor: TX.floorTexture(5),
    ceil: TX.ceilingTexture(), paper: TX.paperTexture(21), folder: TX.folderTexture(),
  };
  const wallMat = new THREE.MeshStandardMaterial({ map: T.wall, roughness: 0.95 });
  const floorMat = new THREE.MeshStandardMaterial({ map: T.floor, roughness: 0.55, metalness: 0.05 });
  const ceilMat = new THREE.MeshStandardMaterial({ map: T.ceil, roughness: 0.95 });
  const slatMat = new THREE.MeshStandardMaterial({ map: T.slat, roughness: 0.7 });
  const woodMat = new THREE.MeshStandardMaterial({ map: T.wood, roughness: 0.32, metalness: 0.0 });
  const trimMat = std(0x6a4a2c, 0.6), darkMat = std(0x2c241c, 0.8), frameMat = std(0xe6e0d2, 0.7);

  // пол: линолеум 2×2 текстуры на 4×3
  T.floor.repeat.set(2, 1.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L, W), floorMat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; root.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(L, W), ceilMat); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; root.add(ceil);
  // стены: верх — крашеная штукатурка, низ — деревянная обшивка 90 см с рейкой
  const WAIN = 0.9;
  const wallDefs = [
    { len: L, pos: [0, 0, -W / 2], ry: 0 },          // дальняя (перед нами, когда смотрим вперёд)
    { len: L, pos: [0, 0, W / 2], ry: Math.PI },     // за нашей спиной
    { len: W, pos: [-L / 2, 0, 0], ry: Math.PI / 2 },// слева
  ];
  const sideT = (len) => { const m = T.wall.clone(); m.needsUpdate = true; m.repeat.set(len / 1.6, 1); return m; };
  for (const w of wallDefs) {
    const t = sideT(w.len);
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
    const upper = new THREE.Mesh(new THREE.PlaneGeometry(w.len, H - WAIN), mat);
    upper.position.set(w.pos[0], WAIN + (H - WAIN) / 2, w.pos[2]); upper.rotation.y = w.ry; upper.receiveShadow = true; root.add(upper);
    const lower = new THREE.Mesh(new THREE.PlaneGeometry(w.len, WAIN), slatMat);
    lower.position.set(w.pos[0], WAIN / 2, w.pos[2]); lower.rotation.y = w.ry; lower.receiveShadow = true; root.add(lower);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w.len, 0.04, 0.03), trimMat);
    rail.position.set(w.pos[0], WAIN, w.pos[2]); rail.rotation.y = w.ry; root.add(rail);
  }
  // плинтус по периметру
  for (const w of wallDefs) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w.len, 0.1, 0.02), darkMat);
    b.position.set(w.pos[0], 0.05, w.pos[2]); b.rotation.y = w.ry; root.add(b);
  }
  // правая стена: обшивка/плинтус на тех же полосах, что и панели
  { const b = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, W), darkMat); b.position.set(L / 2 - 0.01, 0.05, 0); root.add(b); }
  // окно в правой стене (за адвокатом): проём 1.4 × 1.3, свет — прямоугольная площадь
  const win = new THREE.Group(); root.add(win);
  const winZ = 0, winY = 1.45, winW = 1.4, winH = 1.3;
  // четыре полосы: над, под, слева, справа от проёма (в локальных координатах стены)
  const zA = -winW / 2, zB = winW / 2;   // окно по z от -0.7 до 0.7
  const yA = winY - winH / 2, yB = winY + winH / 2;
  const panel = (w, h, zc, yc) => {
    if (w <= 0.001 || h <= 0.001) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
    m.rotation.y = -Math.PI / 2; m.position.set(L / 2, yc, zc); m.receiveShadow = true; root.add(m);
  };
  panel(W / 2 - 0.7, H, -(W / 4 + 0.35), H / 2);      // слева от окна (по z < -0.7)
  panel(W / 2 - 0.7, H, (W / 4 + 0.35), H / 2);       // справа от окна (по z > 0.7)
  panel(1.4, H - yB, 0, (H + yB) / 2);                // над
  panel(1.4, yA - WAIN, 0, (yA + WAIN) / 2);          // между обшивкой и окном
  // обшивка под окном и по бокам
  const slatR = (w, h, zc, yc) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), slatMat); m.rotation.y = -Math.PI / 2; m.position.set(L / 2 - 0.002, yc, zc); m.receiveShadow = true; root.add(m); };
  slatR(W / 2 - 0.7, WAIN, -(W / 4 + 0.35), WAIN / 2); slatR(W / 2 - 0.7, WAIN, (W / 4 + 0.35), WAIN / 2); slatR(1.4, WAIN, 0, WAIN / 2);
  // рама окна, стекло, подоконник
  const fw = 0.06;
  const frame = (w, h, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, w), frameMat); m.position.set(L / 2 + 0.03, y, z); root.add(m); };
  frame(winW + 0.12, fw, yB + 0.03, 0); frame(winW + 0.12, fw, yA - 0.03, 0);
  frame(fw, winH, winY, zA - 0.03); frame(fw, winH, winY, zB + 0.03);
  frame(fw, winH, winY, 0);                           // перекладина
  const sill = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, winW + 0.24), frameMat); sill.position.set(L / 2 - 0.08, yA - 0.02, 0); sill.castShadow = true; root.add(sill);
  frame(0.035, winH, winY, 0);                        // вертикальная средник
  // стекло: чуть просвечивающее, с бликом
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), new THREE.MeshPhysicalMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0, transmission: 0, side: THREE.DoubleSide }));
  glass.rotation.y = -Math.PI / 2; glass.position.set(L / 2 + 0.02, winY, 0); root.add(glass);
  // вид из окна: тёплый «дневной свет» — большая мягкая панель (небо + дальние холмы, без деталей)
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), new THREE.MeshBasicMaterial({ color: 0xcfdbe0, fog: false }));
  sky.rotation.y = -Math.PI / 2; sky.position.set(L / 2 + 0.9, 1.5, 0); root.add(sky);
  const hill = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.2), new THREE.MeshBasicMaterial({ color: 0xb9c1a6, fog: false }));
  hill.rotation.y = -Math.PI / 2; hill.position.set(L / 2 + 0.88, 1.0, 0); root.add(hill);
  const hill2 = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.6), new THREE.MeshBasicMaterial({ color: 0xa9b193, fog: false }));
  hill2.rotation.y = -Math.PI / 2; hill2.position.set(L / 2 + 0.86, 0.78, 0); root.add(hill2);
  // прямой солнечный свет через окно (пятно на полу и столе)
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.6);
  sun.position.set(L / 2 + 0.6, 2.2, 0.35); sun.target.position.set(0.2, 0, -0.1);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  if (Math.min(innerWidth, innerHeight) < 600) sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 8;
  const sc = sun.shadow.camera; sc.left = -3; sc.right = 3; sc.top = 3; sc.bottom = -3; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  root.add(sun); root.add(sun.target);
  const fill = new THREE.DirectionalLight(0xdfe6ea, 0.5); fill.position.set(-1, 2.4, 2); root.add(fill);
  // мягкий «отражённый» свет на лица сидящих напротив (со стороны нашей камеры), без теней
  const face = new THREE.DirectionalLight(0xf2ead8, 0.75); face.position.set(0.3, 1.5, 2.2); face.target.position.set(0, 1.0, -0.6); root.add(face); root.add(face.target);
  const hemi = new THREE.HemisphereLight(0xcfd8dc, 0x5a4a38, 0.55); root.add(hemi);
  const amb = new THREE.AmbientLight(0xbfc4c0, 0.38); root.add(amb);
  // мягкий fill со стороны окна-противоположной (на лицо адвоката, сидящего к нам боком)
  const side = new THREE.DirectionalLight(0xefe6d6, 0.7); side.position.set(-1.6, 1.5, 0.9); side.target.position.set(0.9, 1.05, 0.65); root.add(side); root.add(side.target);
  // окно как источник: мягкий прямоугольный свет
  const winLight = new THREE.RectAreaLight(0xe8f0f5, 3.2, winW, winH);
  winLight.position.set(L / 2 - 0.05, winY, 0); winLight.lookAt(0, winY - 0.3, 0); root.add(winLight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return { root, T, woodMat, wallMat, slatMat, trimMat, darkMat, frameMat, paperMat: () => new THREE.MeshStandardMaterial({ map: T.paper, roughness: 0.9 }), folderMat: new THREE.MeshStandardMaterial({ map: T.folder, roughness: 0.85 }) };
}

// длинный стол: столешница с фаской, боковины, опоры-тумбы, кабель-канал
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

// стул 1950-х: деревянная рама, мягкие сиденье и спинка
export function buildChair(scene, mats, x, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  const legMat = std(0x4a3320, 0.6), fabric = std(0x3a2a24, 0.95);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.44, 10), legMat);
    leg.position.set(sx * 0.19, 0.22, sz * 0.19); leg.castShadow = true; g.add(leg);
  }
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.07, 0.46, 3, 0.02), fabric); seat.position.y = 0.455; seat.castShadow = true; seat.receiveShadow = true; g.add(seat);
  const back = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.42, 0.06, 3, 0.02), fabric); back.position.set(0, 0.78, 0.23); back.castShadow = true; g.add(back);
  const backWood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.07), legMat); backWood.position.set(0, 0.57, 0.23); g.add(backWood);
  return g;
}

// пачка бумаг + манила-папка на столе у адвоката
export function buildPapers(scene, mats, x, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, ROOM.TABLE_H, z); g.rotation.y = ry; scene.add(g);
  for (let i = 0; i < 7; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.216, 0.28), mats.paperMat());
    p.rotation.x = -Math.PI / 2; p.rotation.z = (i % 3 - 1) * 0.02; p.position.y = 0.0012 * i; p.receiveShadow = true; g.add(p);
  }
  const folder = new THREE.Mesh(new RoundedBoxGeometry(0.25, 0.012, 0.32, 2, 0.004), mats.folderMat);
  folder.position.set(0.004, 0.013, 0.002); folder.rotation.y = 0.03; folder.castShadow = true; g.add(folder);
  return g;
}
