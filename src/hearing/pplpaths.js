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
// v4.9: геометрия глаз на текстуре лица (uv): [полу-IPD левого глаза (u<0.5), полу-IPD правого, высота зрачков (v)].
// Замер по самым тёмным пятнам (зрачкам) в *_face.png: opp (230|406, 522) → 0.141/0.141, 0.447; robb (252|380, 526) → 0.100/0.094, 0.445;
// law (220|423, 540) → 0.155/0.162, 0.430 (портрет чуть развёрнут — глаза асимметричны)
export const EYEC = { opp: [0.138, 0.131, 0.447], robb: [0.133, 0.137, 0.447], law: [0.150, 0.150, 0.430] };   // v4.9.2: по зрачкам портретов (окно ±22 px вокруг ожидаемой позиции → самый тёмный сгусток): opp (232,527)/(404,524), robb (235,526)/(408,524), law (224,540)/(416,540); v4.9 брал «самые тёмные пятна» по всей полосе — попадали брови/внутренние уголки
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
