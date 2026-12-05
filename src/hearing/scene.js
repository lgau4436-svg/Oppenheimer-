// Сцена допроса: «очнулись на допросе». Камера — глаза Оппенгеймера (первое лицо).
// Люди — GLB-модель (hearing/figure.js): тот же API, что у старых «яичных» man.js, но тела настоящие.
import * as THREE from 'three';
import { ROOM, buildRoom, buildLongTable, buildChair, buildPapers } from './room.js';
import { makeFigure, loadPeopleTextures } from './figure.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TABLE_W = ROOM.TABLE_W, TABLE_H = ROOM.TABLE_H;
export const CHAIR_Z = TABLE_W / 2 + 0.32;         // дальняя сторона (Робб) −z, наша +z
export const ME_Z = CHAIR_Z - 0.14, ME_Y = 0.47;  // сидим на переднем краю стула, у самого стола
export const HIP_SEATED = 0.54;                    // тазобедренный сустав сидящего: сиденье 0.51 + 3 см
const FIG_Y = HIP_SEATED - 0.884;                  // GLB: сустав spine_26 на высоте 0.884 (стоя) → группа опускается
const EYE_MODEL = V3(0.001, 1.672, 0.055);         // середина между глазами, координаты модели (стоя)
export const EYE_H = ME_Y + 0.78;                 // ≈1.25 (сидя) — запасное значение, пока фигуры не загрузились

export function buildScene(scene, renderer) {
  scene.fog = new THREE.FogExp2(0x23241f, 0.035);
  const mats = buildRoom(scene, renderer);
  buildLongTable(scene, mats);
  // стулья: ry = куда смотрит сидящий (спинка — за спиной). Дальняя сторона — на нас, наша — на Робба; стул адвоката повёрнут как он сам
  for (const x of [-0.75, 0.05, 0.75]) buildChair(scene, mats, x, -CHAIR_Z, 0);
  buildChair(scene, mats, -0.75, CHAIR_Z, Math.PI);                       // пустой, слева от нас
  buildChair(scene, mats, 0, CHAIR_Z, Math.PI);                           // наш
  buildChair(scene, mats, 1.22, CHAIR_Z - 0.06, Math.PI + 0.45);                 // адвоката — развёрнут вместе с ним
  buildPapers(scene, mats, 1.20, 0.20, -0.08);

  // Точки взгляда камеры (intro.js): лицо Робба, лицо адвоката, наши глаза. Пока фигур нет — приблизительные.
  const S = { robb: null, law: null, me: null, mats, CHAIR_Z, ME_Z, EYE_H,
    robbFace: V3(0.05, 1.08, -0.36), lawFace: V3(0.95, 1.06, CHAIR_Z - 0.02), ME_EYE: V3(0, EYE_H, ME_Z + 0.02) };
  const camera = new THREE.PerspectiveCamera();
  const T0 = performance.now(); const mark = (m) => console.log('[people] ' + m + ' ' + (performance.now() - T0).toFixed(0) + ' ms');
  S.people = (async () => {
    const tex = await loadPeopleTextures(renderer); mark('textures');   // промис: все девять картинок загружены

    /* ── Робб (прокурор): напротив, наклонён вперёд, оба локтя на столе ── */
    const robb = await makeFigure({ tex: tex.robb }); mark('robb');
    robb.group.position.set(0.05, FIG_Y, -CHAIR_Z + 0.06); robb.group.rotation.y = 0;
    robb.sit();
    robb.upper.rotation.x = 0.42;
    // имена рук как в man.js: 'R' = локальный +x (здесь — мир +x). Локти на столе у дальнего края, кисти — к нам
    robb.poseArm('R', V3(0.05 + 0.27, TABLE_H + 0.03, -0.22), V3(0.05 + 0.29, TABLE_H + 0.015, -0.12), V3(-0.03, -0.08, 1));   // v4.8: кисти у своего края (z −0.27; было −0.04 — пальцы доходили до наших кистей)
    robb.poseArm('L', V3(0.05 - 0.27, TABLE_H + 0.03, -0.22), V3(0.05 - 0.29, TABLE_H + 0.015, -0.12), V3(0.03, -0.08, 1));
    for (const k of ['R', 'L']) { const h = robb.arms[k].hand; for (let i = 0; i < 4; i++) h.curl(i, 0.12); h.thumb(0.15); h.spread(0.5); }   // v4.8: чуть согнуты и чуть разведены
    robb.group.updateMatrixWorld(true);
    robb.lookAtWorld(V3(0, -0.1, 1));                           // лицо — на нас (наклон корпуса компенсируется автоматически)
    robb.headBaseQ = robb.head.quaternion.clone();
    scene.add(robb.group);

    /* ── адвокат (Garrison): справа от нас, вдоль стола, левая рука на пачке бумаг ── */
    const law = await makeFigure({ tex: tex.law }); mark('law');
    law.group.position.set(1.22, FIG_Y, CHAIR_Z - 0.08); law.group.rotation.y = Math.PI + 0.45;   // корпус: к столу (−z), чуть развёрнут к нам (−x)
    law.sit();
    law.upper.rotation.x = 0.3;
    law.lookAtWorld(V3(-1, -0.03, -0.12));                      // голова: на нас, почти фронтально
    // local +x ('R') → мир (−0.9, 0, 0.43): рука со стороны нас/центра; 'L' — со стороны окна, лежит на бумагах
    law.poseArm('R', V3(1.22 - 0.19, 0.80, 0.49), V3(1.22 - 0.15, TABLE_H + 0.015, 0.25), V3(-0.15, -0.03, -1));
    law.poseArm('L', V3(1.22 + 0.19, 0.80, 0.42), V3(1.22 - 0.02, TABLE_H + 0.035, 0.19), V3(-0.6, -0.03, -0.8));
    for (const k of ['R', 'L']) { const h = law.arms[k].hand; for (let i = 0; i < 4; i++) h.curl(i, 0.10); h.thumb(0.05); h.spread(0.5); }
    law.group.updateMatrixWorld(true);
    scene.add(law.group);

    /* ── мы: тело без головы (голова = камера), руки на столе ── */
    const me = await makeFigure({ tex: tex.me }); mark('me');
    me.group.updateMatrixWorld(true);
    const eyeLocal = me.head.worldToLocal(EYE_MODEL.clone());     // глаза в локальных координатах кости головы
    me.group.position.set(0, FIG_Y, ME_Z); me.group.rotation.y = Math.PI;
    // rotation.y = PI: локальный +x ('R') → мир −x = наша ЛЕВАЯ; 'L' → мир +x = наша ПРАВА
    me.sit();
    me.upper.rotation.x = 0.1;
    me.lookAtWorld(V3(0, -0.06, -1));                                            // смотрит на Робба
    me.headBaseQ = me.head.quaternion.clone();
    me.setFirstPerson(false);
    me.poseArm('R', V3(-0.24, 0.80, ME_Z - 0.2), V3(-0.16, TABLE_H + 0.02, ME_Z - 0.40), V3(0, -0.06, -1));  // локально R → мир −x = наша ЛЕВАЯ
    me.poseArm('L', V3(0.24, 0.80, ME_Z - 0.2), V3(0.16, TABLE_H + 0.02, ME_Z - 0.40), V3(0, -0.06, -1));   // локально L → мир +x = наша ПРАВАЯ
    for (const k of ['R', 'L']) { const h = me.arms[k].hand; h.relaxAll(); h.thumb(0.1); h.spread(0.35); }
    me.group.updateMatrixWorld(true);
    scene.add(me.group);

    // точки взгляда — из настоящих фигур
    robb.group.updateMatrixWorld(true);
    S.robbFace.copy(robb.head.localToWorld(eyeLocal.clone())).add(V3(0, -0.01, 0));
    S.lawFace.copy(law.head.localToWorld(eyeLocal.clone()));
    S.ME_EYE.copy(me.head.localToWorld(eyeLocal.clone()));
    S.EYE_H = S.ME_EYE.y;
    S.robb = robb; S.law = law; S.me = me;
    camera.position.copy(S.ME_EYE); camera.lookAt(S.robbFace);
    try { renderer.compile(scene, camera); } catch (e) { console.error(e); } mark('compile');
    return S;
  })();
  S.people.catch(() => {});                                     // ошибку разберёт runHearing; тут — чтобы не было «unhandled»
  return S;
}
