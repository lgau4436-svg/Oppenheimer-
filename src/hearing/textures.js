// Процедурные текстуры комнаты: всё рисуется на canvas при загрузке — никаких внешних файлов.
import * as THREE from 'three';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  return t;
}
function rnd(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// ореховый шпон стола: волокна + редкие светлые блики
export function woodTexture(seed = 7, base = [96, 62, 38], dark = [52, 32, 18], size = 512) {
  const [c, g] = canvas(size, size); const r = rnd(seed);
  g.fillStyle = rgb(base); g.fillRect(0, 0, size, size);
  for (let i = 0; i < 320; i++) {
    const x = r() * size, w = 0.5 + r() * 2.4, a = 0.05 + r() * 0.2, ph = r() * 6.28, am = 2 + r() * 7, fr = 1 + r() * 1.5;
    g.strokeStyle = rgba(dark, a); g.lineWidth = w; g.beginPath();
    for (let y = 0; y <= size; y += 12) { const xx = x + Math.sin(y / size * 6.28 * fr + ph) * am; y === 0 ? g.moveTo(xx, y) : g.lineTo(xx, y); }
    g.stroke();
  }
  for (let i = 0; i < 110; i++) {
    const x = r() * size; g.strokeStyle = `rgba(255,225,190,${0.025 + r() * 0.05})`; g.lineWidth = 1 + r() * 3; g.beginPath();
    g.moveTo(x, 0); g.bezierCurveTo(x + 9, size * 0.3, x - 9, size * 0.65, x + 3, size); g.stroke();
  }
  // мелкая зернистость
  const img = g.getImageData(0, 0, size, size), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return tex(c);
}

// крашеная стена: базовый цвет + шум + едва заметные вертикальные полосы от покраски
export function paintTexture(seed = 3, base = [112, 118, 108], size = 512) {
  const [c, g] = canvas(size, size); const r = rnd(seed);
  g.fillStyle = rgb(base); g.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) { g.fillStyle = rgba([255, 255, 255], r() * 0.03); const x = r() * size; g.fillRect(x, 0, 4 + r() * 30, size); }
  const img = g.getImageData(0, 0, size, size), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return tex(c);
}

// деревянные планки нижней обшивки (вертикальные, 8 см)
export function slatTexture(seed = 11, base = [138, 104, 70], size = 512) {
  const [c, g] = canvas(size, size); const r = rnd(seed);
  const n = 6, w = size / n;
  for (let i = 0; i < n; i++) {
    const b = base.map((v) => v * (0.86 + r() * 0.28));
    g.fillStyle = rgb(b); g.fillRect(i * w, 0, w, size);
    for (let k = 0; k < 40; k++) { g.strokeStyle = rgba([60, 36, 20], 0.05 + r() * 0.1); g.lineWidth = 0.6 + r() * 1.6; const x = i * w + r() * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 6, size); g.stroke(); }
    g.fillStyle = 'rgba(20,12,6,0.75)'; g.fillRect(i * w, 0, 2, size);
    g.fillStyle = 'rgba(255,230,200,0.12)'; g.fillRect(i * w + 2, 0, 1, size);
  }
  return tex(c);
}

// линолеум: тёмный серо-зелёный с крапинками и плитками 30 см
export function floorTexture(seed = 5, base = [58, 62, 54], size = 512) {
  const [c, g] = canvas(size, size); const r = rnd(seed);
  g.fillStyle = rgb(base); g.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) { g.fillStyle = rgba(r() < 0.5 ? [90, 96, 84] : [34, 36, 32], 0.25 + r() * 0.4); g.fillRect(r() * size, r() * size, 1 + r() * 2, 1 + r() * 2); }
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
  for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * size / 2, 0); g.lineTo(i * size / 2, size); g.stroke(); g.beginPath(); g.moveTo(0, i * size / 2); g.lineTo(size, i * size / 2); g.stroke(); }
  return tex(c);
}

// акустический потолок: плитки 60 см с бороздой и дырочками
export function ceilingTexture(size = 512) {
  const [c, g] = canvas(size, size); const r = rnd(9);
  g.fillStyle = '#d9d6cb'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(90,88,80,${0.15 + r() * 0.3})`; g.fillRect(r() * size, r() * size, 1.5, 1.5); }
  g.strokeStyle = 'rgba(70,66,58,0.7)'; g.lineWidth = 6; g.strokeRect(0, 0, size, size);
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.strokeRect(4, 4, size - 8, size - 8);
  return tex(c);
}

// лист с машинописным текстом (строки — абстрактные штрихи, как на расшифровке)
export function paperTexture(seed = 21, size = 256) {
  const [c, g] = canvas(size, Math.round(size * 1.414)); const r = rnd(seed);
  g.fillStyle = '#e9e4d4'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = 'rgba(60,55,45,0.8)'; g.font = 'bold 11px "Courier New", monospace';
  g.fillText('TOP SECRET', 18, 24); g.font = '9px "Courier New", monospace'; g.fillText('page ' + (1 + (seed % 40)), c.width - 70, 24);
  g.strokeStyle = 'rgba(60,55,45,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(18, 32); g.lineTo(c.width - 18, 32); g.stroke();
  for (let y = 50; y < c.height - 24; y += 11) {
    let x = 22 + (r() < 0.18 ? 24 : 0);
    while (x < c.width - 30) { const w = 6 + r() * 26; g.fillStyle = `rgba(50,46,40,${0.55 + r() * 0.35})`; g.fillRect(x, y - 6, w, 2.2); x += w + 4 + r() * 5; }
  }
  return tex(c);
}

// папка (манила)
export function folderTexture(size = 256) {
  const [c, g] = canvas(size, size); const r = rnd(31);
  g.fillStyle = '#c9b27f'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(120,95,55,${r() * 0.15})`; g.fillRect(r() * size, r() * size, 2, 1); }
  return tex(c);
}

// нагрузить все текстуры заранее (чтобы первый кадр не был серым)
export function preload(texs, base) {
  for (const t of Object.values(texs)) { if (t && t.isTexture) { t.needsUpdate = true; } }
  void base;
}
