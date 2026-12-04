// Прототип сцены допроса (отдельная страница /hearing/). Сам кадр — hearing/intro.js, тот же, что во вступлении
// основного сайта. Здесь только обвязка: кнопка «войти», свободный обзор после «нет», отладочный мост
// window.__hearing (seek/play/freeze/debugCam), параметр ?t=СЕКУНДЫ для скриншотов (tools/hearing-shots.mjs).
import { createHearingIntro } from './intro.js';

const H = createHearingIntro(document.getElementById('c'), {
  cap: document.getElementById('cap'),
  hint: document.getElementById('hint'),
  interactive: true,
});

const q = new URLSearchParams(location.search);
if (q.has('t')) {
  H.seek(parseFloat(q.get('t')) || 0); H.play();
  document.getElementById('start')?.remove();
  if (q.has('free')) H.free(true);
}
document.getElementById('start')?.addEventListener('click', () => {
  document.getElementById('start').remove();
  H.start();
  // в прототипе нет звука: первые 3 с — чёрный экран (толпа бьёт ногами — звук на сайте); подсказываем, что это не зависание
  const hint = document.getElementById('hint');
  if (hint) { hint.textContent = '3 с — топот толпы на чёрном (звук — на сайте)'; hint.style.opacity = 1; setTimeout(() => { hint.style.opacity = 0; }, 2800); }
});
window.__hearing = H;
