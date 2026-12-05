// Пути к «2D-картинкам» людей (сгенерированные опорные изображения в облике персонажей, tools/ppl_textures.py):
// body_front / body_back — фигура в рост (планарная проекция на GLB), face — портрет (проекция на голову).
// В прототипе — файлы рядом ('../assets/ppl/out/…'); при сборке в один HTML tools/build-single.mjs подставляет data-URI.
// Строки — целиком литералами (не конкатенация), иначе замена не найдёт их в минифицированном бандле.
// цвет кожи кистей (медиана нижней части лица) — кисти красятся им, т.к. плоская проекция «уезжает» при сгибе пальцев
export const SKIN = { robb: 0xb48f7e, law: 0xc99d88, opp: 0xc09984 };
// цвет волос: голова (кроме лица) красится им — планарная проекция тела на затылке/макушке смазана
export const HAIR = { robb: 0x1f1a16, law: 0x2a241f, opp: 0x302b27 };   // v4.5: темнее
// цвет радужки (v4.6): Робб (Дж. Кларк) — серо-голубые, адвокат — карие, Оппенгеймер — голубые
export const EYE = { robb: 0x5b6874, law: 0x4a3324, opp: 0x52708e };
// v4.7: геометрия глаз на текстуре лица (uv): половина межзрачкового расстояния (в u) и высота зрачков (v). Замер по зрачкам в *_face.png:
// opp (228|406, 524) → h 0.139, v 0.446; robb (252|380, 526) → h 0.100, v 0.445; law (219|426, 542) → h 0.162, v 0.427
export const EYEC = { opp: [0.139, 0.446], robb: [0.100, 0.445], law: [0.162, 0.427] };
export const PPL = {
  robbFront: '../assets/ppl/out/robb_front.jpg',
  robbBack: '../assets/ppl/out/robb_back.jpg',
  robbFace: '../assets/ppl/out/robb_face.webp',
  lawFront: '../assets/ppl/out/law_front.jpg',
  lawBack: '../assets/ppl/out/law_back.jpg',
  lawFace: '../assets/ppl/out/law_face.webp',
  meFront: '../assets/ppl/out/opp_front.jpg',
  meBack: '../assets/ppl/out/opp_back.jpg',
  meFace: '../assets/ppl/out/opp_face.webp',
};
export const MODEL_URL = '../assets/models/man.glb';
