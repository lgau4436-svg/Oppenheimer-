// Пути к фотографиям лиц (текстуры голов). В прототипе (/hearing/index.html) это файлы рядом — «../assets/h/…».
// Основной сайт собирается в один HTML (tools/build-single.mjs): там подставляет вместо этих строк data-URI
// и проверяет, что в бандле не осталось внешних путей. Менять путь здесь — только вместе с build-single.mjs.
export const FACE_ROBB = '../assets/h/robb_face.jpg';
export const FACE_LAW = '../assets/h/lawyer_face.jpg';
export const FACE_ME = '../assets/h/opp_face.jpg';
