// Сцена допроса: «очнулись на допросе». Камера — глаза Оппенгеймера (первое лицо).
import * as THREE from 'three';
import { ROOM, buildRoom, buildLongTable, buildChair, buildPapers } from './room.js';
import { makeMan } from './man.js';
import { FACE_ROBB, FACE_LAW, FACE_ME } from './faces.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TABLE_W = ROOM.TABLE_W, TABLE_H = ROOM.TABLE_H;
export const CHAIR_Z = TABLE_W / 2 + 0.32;         // дальняя сторона (Робб) −z, наша +z
export const ME_Z = CHAIR_Z - 0.14, ME_Y = 0.47;  // сидим на переднем крае стула, у самого стола
export const EYE_H = ME_Y + 0.78;                 // глаза над полом ≈ 1.25 (сидя)
export const ME_EYE = V3(0, EYE_H, ME_Z + 0.02);

function loadTex(p) {
  const t = new THREE.TextureLoader().load(p);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildScene(scene, renderer) {
  scene.fog = new THREE.FogExp2(0x23241f, 0.035);
  const mats = buildRoom(scene, renderer);
  buildLongTable(scene, mats);
  // стулья: ry = куда смотрит сидящий (спинка — за спиной). Дальняя сторона — на нас, наша — на Робба; стул адвоката повёрнут как он сам
  for (const x of [-0.75, 0.05, 0.75]) buildChair(scene, mats, x, -CHAIR_Z, 0);
  buildChair(scene, mats, -0.75, CHAIR_Z, Math.PI);                       // пустой, слева от нас
  buildChair(scene, mats, 0, CHAIR_Z, Math.PI);                           // наш
  buildChair(scene, mats, 0.95, CHAIR_Z, Math.PI - 0.35);                 // адвоката — развёрнут вместе с ним
  buildPapers(scene, mats, 0.98, 0.22, -0.08);

  /* ── Робб (прокурор): напротив, наклонён вперёд, оба локтя на столе ── */
  const robb = makeMan({ suit: 0x55585c, vest: 0x4a4d52, tie: 0x1a1b1e, pocket: true, skin: 0xd7b39a, hair: 0x2a241f, map: loadTex(FACE_ROBB) });
  robb.group.position.set(0.05, 0.44, -CHAIR_Z + 0.06); robb.group.rotation.y = 0;
  robb.upper.rotation.x = 0.5;
  // rotation.y = 0: локальный +x = мир +x. Правая рука Робба (arms.R, локальный +x) в мире x>0 — с его Т.З. это слева. Меняем: R → мир x<0.
  robb.poseArm('R', V3(0.05 - 0.26, TABLE_H + 0.02, -0.22), V3(0.05 - 0.22, TABLE_H + 0.015, 0.05), V3(-0.05, -0.08, 1));
  robb.poseArm('L', V3(0.05 + 0.26, TABLE_H + 0.02, -0.22), V3(0.05 + 0.3, TABLE_H + 0.015, 0.02), V3(0.05, -0.08, 1));
  for (const k of ['R', 'L']) { const h = robb.arms[k].hand; for (let i = 0; i < 4; i++) h.curl(i, 0.18); h.thumb(0.15); }
  robb.group.updateMatrixWorld(true);
  robb.lookAtWorld(V3(0, -0.08, 1));                            // лицо — на нас (наклон корпуса 0.5 компенсируется автоматически)
  robb.headBaseQ = robb.head.quaternion.clone();
  scene.add(robb.group);

  /* ── адвокат (Garrison): справа от нас, вдоль стола, руки на столе, рядом пачка бумаг ── */
  const law = makeMan({ suit: 0x3a3b42, bowtie: true, skin: 0xdcb79e, hair: 0x3a2e26, map: loadTex(FACE_LAW) });
  law.group.position.set(0.95, 0.44, CHAIR_Z - 0.02); law.group.rotation.y = Math.PI - 0.35;   // корпус: к столу, чуть развёрнут к нам
  law.lookAtWorld(V3(-1, -0.03, -0.12));                      // голова: на нас, почти фронтально
  law.poseArm('R', V3(0.98 + 0.22, 0.66, CHAIR_Z - 0.08), V3(0.98 + 0.26, 0.755, CHAIR_Z - 0.42), V3(0.1, -0.02, -1));
  law.poseArm('L', V3(0.98 - 0.22, 0.66, CHAIR_Z - 0.08), V3(0.98 - 0.26, 0.755, CHAIR_Z - 0.42), V3(0.98 - 0.1, -0.02, -1));
  for (const k of ['R', 'L']) { const h = law.arms[k].hand; for (let i = 0; i < 4; i++) h.curl(i, 0.12); h.thumb(0.05); }
  scene.add(law.group);

  /* ── мы: тело без головы (голова = камера), руки на столе ── */
  const me = makeMan({ suit: 0x33363a, tie: 0x1c1d21, skin: 0xd9b599, hair: 0x3b322a, map: loadTex(FACE_ME), L1: 0.3, L2: 0.27, mirrorHands: true });
  me.group.position.set(0, ME_Y, ME_Z); me.group.rotation.y = Math.PI;
  // rotation.y = PI: локальный +x → мировой −x. Для нас (смотрим −z) правая рука = arms['L'] (локально −x → мир +x).
  // до пробуждения (камера за спиной) тело и голова видны; в первом лице — скрываются (setFirstPerson)
  me.lookAtWorld(V3(0, -0.06, -1));                                            // смотрит на Робба
  me.headBaseQ = me.head.quaternion.clone();
  me.setFirstPerson(false);
  me.poseArm('R', V3(-0.24, 0.77, ME_Z - 0.2), V3(-0.16, 0.765, ME_Z - 0.5), V3(0, -0.06, -1));  // локально R → мир −x = наша ЛЕВАЯ
  me.poseArm('L', V3(0.24, 0.77, ME_Z - 0.2), V3(0.16, 0.765, ME_Z - 0.5), V3(0, -0.06, -1));   // локально L → мир +x = наша ПРАВАЯ
  for (const k of ['R', 'L']) { const h = me.arms[k].hand; h.relaxAll(); h.thumb(0.1); }
  scene.add(me.group);

  return { robb, law, me, mats, ME_EYE, CHAIR_Z, ME_Z };
}
