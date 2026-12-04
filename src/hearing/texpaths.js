// Пути к PBR-текстурам комнаты (Poly Haven, CC0, 1k, перекодированы в 1024 px). В прототипе — файлы рядом
// ('../assets/tex/…'); при сборке в один HTML tools/build-single.mjs подставляет вместо этих строк data-URI
// и проверяет, что в бандле не осталось внешних путей. Менять путь — только вместе с build-single.mjs.
// Строки — целиком литералами (не конкатенация), иначе замена не найдёт их в минифицированном бандле.
export const TEX = {
  walnutDiff: '../assets/tex/walnut_diff.jpg',
  walnutNor: '../assets/tex/walnut_nor.jpg',
  oakDiff: '../assets/tex/oak_diff.jpg',
  oakNor: '../assets/tex/oak_nor.jpg',
  linoDiff: '../assets/tex/lino_diff.jpg',
  linoNor: '../assets/tex/lino_nor.jpg',
  plasterDiff: '../assets/tex/plaster_diff.jpg',
  plasterNor: '../assets/tex/plaster_nor.jpg',
  ceilDiff: '../assets/tex/ceil_diff.jpg',
};
