// Процедурный звук на Web Audio API — без единого аудиофайла.
// Партия пишется на лету: струнная подложка по главам, остинато в духе «In Motion»,
// скрипичная тема (своя, в жанре ОСТ), пульс, топот толпы, голос дыры (гул, тревожный
// фон, саб), общий «кинозал» — свёрточная реверберация. Всё синтезируется осцилляторами и шумом.

const D3 = 146.83; // ре третьей октавы — тоника
// созвучия в полутонах от D3
const CHORDS = {
  dm: [0, 3, 7],        // ре минор — основа
  bb: [-4, 0, 3],       // си-бемоль мажор
  gm: [-7, -4, 0],      // соль минор
  a: [-5, -1, 2],       // ля мажор — напряжение
  f: [-9, -5, -2],      // фа мажор — единственное «тёплое» место
  dis: [0, 1, 7],       // ре + ми-бемоль — слушание
  d2: [-24],            // низкий педальный ре
};
const ROOT = { dm: 0, bb: -4, gm: -7, a: -5, f: -9, dis: 0, d2: -24 };
// настроение по главам: аккорд, плотность струн, сила остинато, частота темы, темп
// по id главы — главы добавляются, индексы плывут
const MOODS = {
  voila:     { chord: 'dm',  str: 0.45, ost: 0,    lead: 0.5, bpm: 60, up: false },  // 1923 — тихо
  brother:   { chord: 'bb',  str: 0.5,  ost: 0,    lead: 0.7, bpm: 60, up: false },  // 1929
  collapse:  { chord: 'gm',  str: 0.55, ost: 0.2,  lead: 0.75, bpm: 60, up: false }, // 1939 — сжатие
  sweet:     { chord: 'gm',  str: 0.6,  ost: 0.35, lead: 0.8, bpm: 58, up: false },  // 1943 — напряжение собирается
  trinity:   { chord: 'a',   str: 0.8,  ost: 0.8,  lead: 0.6, bpm: 66, up: false },  // Тринити
  // v4.1: со «Вспышки» (дыра на экране) партия молчит — музыку заменяет эмбиент дыры (AMBIENT); остаются гул дыры, гейгер, сердце, звон
  flash:     { chord: 'd2',  str: 0, ost: 0, lead: 0, bpm: 84, up: false },  // вспышка
  myers:     { chord: 'gm',  str: 0, ost: 0, lead: 0, bpm: 56, up: false },
  blood:     { chord: 'gm',  str: 0, ost: 0, lead: 0, bpm: 56, up: false },
  liverpool: { chord: 'bb',  str: 0, ost: 0, lead: 0, bpm: 60, up: false },  // топот
  sin:       { chord: 'dm',  str: 0, ost: 0, lead: 0, bpm: 60, up: false },  // грех
  evil:      { chord: 'a',   str: 0, ost: 0, lead: 0, bpm: 64, up: false },  // зло
  hearing:   { chord: 'dis', str: 0, ost: 0, lead: 0, bpm: 72, up: false },  // слушание
  fermi:     { chord: 'f',   str: 0, ost: 0, lead: 0, bpm: 58, up: true  },  // Ферми
  silence:   { chord: 'dm',  str: 0,    ost: 0,    lead: 0,   bpm: 56, up: false },  // тишина — музыка обрывывается
};
// тема (полутоны от ре4): прыжок на сексту и долгий спуск — усталость; B — развитие; C — финал, вверх и вниз
const THEME_A = { n: [0, 8, 7, 3, 2, 0], d: [1.0, 0.7, 0.7, 0.9, 0.9, 2.2] };
const THEME_B = { n: [0, 8, 10, 12, 10, 7, 3, 2, 0], d: [0.6, 0.6, 0.6, 1.2, 0.6, 0.6, 0.9, 0.9, 2.6] };
const THEME_C = { n: [0, 3, 7, 12, 14, 12, 7, 3, 0], d: [0.6, 0.6, 0.9, 1.4, 0.9, 0.6, 0.9, 0.9, 3.0] };

/* ───────── эмбиент дыры (v4.1): настоящие записи/сонификации из папки пользователя ─────────
   Файлы лежат рядом с сайтом (assets/audio → public/audio), декодируются после «войти».
   a..b — рабочая область файла (без затухания в хвосте), xf — перекрытие на стыке двух проходов, с,
   gain — уровень слоя, delay — вход после включения, с (слои набираются один за другим), lfo — медленное «дыхание», Гц.
   base    — сонификация NASA/Chandra: чёрная дыра в центре скопления Персей (тон B на 57 октав ниже среднего до) — «дыра висит»
   rumble  — низкий рокот
   turn    — «дыра крутится»: ровный гул с движением
   shudder — «дыра содрогается»: редкие проходы с шипением (не зациклен — окна по 18–26 с) */
const AMBIENT = {
  base:    { url: 'audio/hole_nasa.mp3',    a: 0,   b: 30.0, xf: 2.0, gain: 0.75, delay: 0,  lfo: 0 },
  rumble:  { url: 'audio/hole_rumble.mp3',  a: 0,   b: 29.0, xf: 2.0, gain: 0.40, delay: 12, lfo: 0.03 },
  turn:    { url: 'audio/hole_turn.mp3',    a: 0,   b: 59.5, xf: 2.5, gain: 0.32, delay: 25, lfo: 0.05 },
  shudder: { url: 'audio/hole_shudder.mp3', a: 1.4, b: 90.0, gain: 0.32 },
};

export class Soundscape {
  constructor() {
    this.ctx = null;
    this.master = null;   // дрон / ветер / гейгер / сердце / партитура — глушатся при «тишине»
    this.sfx = null;      // мел / звон в ушах — живут отдельно
    this.holeBus = null;  // голос дыры: не приглушается вместе с музыкой
    this.noise = null;
    this.muted = false;
    this.silenced = false;
    this.duckLevel = 1;
    this.geigerRate = 0;
    this.heartOn = false;
    this.tinit = null;
    this.level = 0.6;
    this._timers = new Set();
    // партия
    this.moodId = null;
    this.mood = null;
    this.pads = [];
    this.ostRate = 0; this.leadRate = 0; this.motifUp = false; this.bpm = 60; this.pulseN = 0;
    this.holeLevel = 0;
    this.subGain = null;
    this.stompOn = false; this.stompFar = false; this.stompBus = null; this.stompLp = null;
    this.cut = false;
    this.fieldWind = null;
    this.started = false;          // контекст создан (прошли «войти»)
    this.notRunningSince = 0;     // с какого момента контекст не играет (iOS-прерывание) — для подсказки на экране
    this.amb = null; this.ambOn = false;   // эмбиент дыры: шина/слои и факт «должен звучать»
  }

  get running() { return !!this.ctx && this.ctx.state === 'running'; }

  // iOS умеет «прерывать» аудио-сессию страницы (наушники сняты/надеты, уведомление, Siri): контекст встаёт на паузу
  // ВАЖНО — выход в ноль за 20 мс. Лечим: тип сессии 'playback', resume при любом касании и watchdog раз в секунду.
  _wake() {
    if (!this.ctx || this.ctx.state === 'running') { this.notRunningSince = 0; return; }
    if (!this.notRunningSince) this.notRunningSince = performance.now();
    try { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }

  async start() {
    if (this.ctx) { this._wake(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.started = true;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   // iOS 17+: медиа-сессия — не глушится переключателем и короткими звуками системы
    ctx.onstatechange = () => this._wake();
    if (!this._watch) this._watch = setInterval(() => this._wake(), 1000);
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = this.muted ? 0 : 1; this.sfx.connect(ctx.destination);
    this.holeBus = ctx.createGain(); this.holeBus.gain.value = this.muted ? 0 : this.level; this.holeBus.connect(ctx.destination);
    this.noise = this._noise(2);
    this._verb();
    this._drone();
    this._wind();
    this._hum();
    this._subSwell();
    this._stompLoop();
    this._score();
    this._applyMaster(1.8);
    this._geigerLoop();
    this._heartLoop();
    this._later(() => this.loadAmbient(), 12000);   // не спорим по сети с моделью людей и комнаты (они нужны сразу); дыра — через минуты
    if (this.moodId) { const id = this.moodId; this.moodId = null; this.setMood(id); }
    if (this.holeLevel > 0) this.setHole(this.holeLevel);
    if (ctx.state !== 'running') { try { await ctx.resume(); } catch (e) {} }
  }

  _applyMaster(tc = 0.3) {
    if (!this.ctx || !this.master) return;
    const target = (this.muted || this.silenced) ? 0 : this.level * this.duckLevel;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, tc);
    if (this.holeBus) this.holeBus.gain.setTargetAtTime((this.muted || this.silenced) ? 0 : this.level, this.ctx.currentTime, tc);
  }

  _noise(sec) {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _later(fn, ms) {
    const id = setTimeout(() => { this._timers.delete(id); fn(); }, ms);
    this._timers.add(id);
    return id;
  }

  // «кинозал»: свёрточная реверберация на сгенерированном отклике (2,4 с, слегка приглушённые верха)
  _verb() {
    const ctx = this.ctx, sec = 2.4, len = Math.floor(ctx.sampleRate * sec);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len, env = Math.pow(1 - t, 2.2) * Math.exp(-t * 1.5);
        const n = (Math.random() * 2 - 1) * env; lp += (n - lp) * 0.22;
        d[i] = lp * Math.min(1, i / 300);
      }
    }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    this.send = ctx.createGain(); this.send.gain.value = 1;
    this.verbOut = ctx.createGain(); this.verbOut.gain.value = 0.38;
    this.send.connect(conv); conv.connect(this.verbOut); this.verbOut.connect(this.master);
  }

  _drone() {
    const ctx = this.ctx;
    const bus = ctx.createGain(); bus.gain.value = 0.32;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 0.8;
    bus.connect(lp); lp.connect(this.master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.04;
    const lfoG = ctx.createGain(); lfoG.gain.value = 70;
    lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
    // слегка расстроенные обертоны — «стоячий» низкий гул
    const partials = [[55, 'sine', 0.55], [55.4, 'sine', 0.5], [82.41, 'sine', 0.12], [110, 'triangle', 0.08], [164.81, 'sine', 0.04]];
    for (const [f, type, g] of partials) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
      const og = ctx.createGain(); og.gain.value = g;
      o.connect(og); og.connect(bus); o.start();
    }
    const trem = ctx.createOscillator(); trem.frequency.value = 0.07;
    const tremG = ctx.createGain(); tremG.gain.value = 0.05;
    trem.connect(tremG); tremG.connect(bus.gain); trem.start();
  }

  _wind() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 380; bp.Q.value = 0.5;
    const g = ctx.createGain(); g.gain.value = 0.026;
    src.connect(bp); bp.connect(g); g.connect(this.master); src.start();
    const l1 = ctx.createOscillator(); l1.frequency.value = 0.08;
    const l1g = ctx.createGain(); l1g.gain.value = 0.018;
    l1.connect(l1g); l1g.connect(g.gain); l1.start();
    const l2 = ctx.createOscillator(); l2.frequency.value = 0.13;
    const l2g = ctx.createGain(); l2g.gain.value = 120;
    l2.connect(l2g); l2g.connect(bp.frequency); l2.start();
    // ветер поля (финал после пустоты): второй слой, включается отдельно
    const src2 = ctx.createBufferSource(); src2.buffer = this.noise; src2.loop = true; src2.playbackRate.value = 0.6;
    const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 520; bp2.Q.value = 0.4;
    const g2 = ctx.createGain(); g2.gain.value = 0;
    src2.connect(bp2); bp2.connect(g2); g2.connect(this.master); g2.connect(this.send); src2.start();
    const l3 = ctx.createOscillator(); l3.frequency.value = 0.05;
    const l3g = ctx.createGain(); l3g.gain.value = 0.035;
    l3.connect(l3g); l3g.connect(g2.gain); l3.start();
    const l4 = ctx.createOscillator(); l4.frequency.value = 0.11;
    const l4g = ctx.createGain(); l4g.gain.value = 260;
    l4.connect(l4g); l4g.connect(bp2.frequency); l4.start();
    this.fieldWind = g2;
  }

  /* ───────── эмбиент дыры: загрузка, бесшовные петли, слои ───────── */
  loadAmbient() {
    const ctx = this.ctx; if (!ctx || this.amb) return;
    const bus = ctx.createGain(); bus.gain.value = 0;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25;   // предел: слои + гул не должны клиппить
    bus.connect(lim); lim.connect(this.master);
    const sendG = ctx.createGain(); sendG.gain.value = 0.4; lim.connect(sendG); sendG.connect(this.send);   // «кинозал» — пространство
    this.amb = { bus, layers: {}, shudT: 0, shudN: 0, timers: [] };
    for (const k in AMBIENT) {
      const L = AMBIENT[k];
      fetch(L.url + '?v=41').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then((b) => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
        .then((buf) => { const lay = { ...L, buf, loop: null }; if (k !== 'shudder') lay.loop = this._mkLoop(lay, bus); this.amb.layers[k] = lay; if (this.ambOn) this._ambStart(k); })
        .catch((e) => console.warn('эмбиент дыры не загрузился:', L.url, (e && e.message) || e));
    }
  }
  // бесшовная петля участка [a, b): два чередующихся источника, стык перекрыт xf-секундным окном (без щелчка при любом декодере)
  _mkLoop(L, dest) {
    const ctx = this.ctx, g = ctx.createGain(); g.gain.value = L.gain; g.connect(dest);
    if (L.lfo) { const o = ctx.createOscillator(); o.frequency.value = L.lfo; const og = ctx.createGain(); og.gain.value = L.gain * 0.4; o.connect(og); og.connect(g.gain); o.start(); }
    const len = L.b - L.a, st = { on: false, next: 0, timer: 0, live: new Set() };
    const schedule = () => {
      if (!st.on) return;
      const now = ctx.currentTime;
      while (st.next < now + 1.5) {
        const t0 = Math.max(st.next, now + 0.05);
        const s = ctx.createBufferSource(); s.buffer = L.buf;
        const e = ctx.createGain();
        e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(1, t0 + L.xf);
        e.gain.setValueAtTime(1, t0 + len - L.xf); e.gain.linearRampToValueAtTime(0, t0 + len);
        s.connect(e); e.connect(g); s.start(t0, L.a, len); st.live.add(s);
        s.onended = () => { st.live.delete(s); try { e.disconnect(); } catch (err) {} };
        st.next = t0 + len - L.xf;
      }
      st.timer = setTimeout(schedule, 400);
    };
    return {
      start() { if (st.on) return; st.on = true; st.next = ctx.currentTime + 0.02; schedule(); },
      stop() { st.on = false; clearTimeout(st.timer); const t = ctx.currentTime + 0.15; for (const s of st.live) { try { s.stop(t); } catch (err) {} } st.live.clear(); },
    };
  }
  // включить/выключить эмбиент (tc — постоянная шины, с). Дыра на экране → вкл; до «Вспышки» и в финале → выкл.
  ambient(on, tc = 1.2) {
    this.ambOn = !!on;
    if (!this.ctx) return;
    if (!this.amb) this.loadAmbient();
    if (!this.amb) return;
    const A = this.amb, t = this.ctx.currentTime, g = A.bus.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(on ? 1 : 0, t, tc);
    for (const id of A.timers) clearTimeout(id); A.timers = [];
    if (on) { for (const k in A.layers) this._ambStart(k); }
    else A.timers.push(setTimeout(() => { if (!this.ambOn) for (const k in A.layers) this._ambStop(k); }, tc * 5000));   // источники глушим, когда шина уже ушла в ноль
  }
  _ambStart(k) {
    const A = this.amb, L = A.layers[k]; if (!L) return;
    if (k === 'shudder') { if (!A.shudT) this._shudLoop(9000); return; }
    const d = (L.delay || 0) * 1000;
    if (!d) { L.loop.start(); return; }
    const id = setTimeout(() => { A.timers = A.timers.filter((x) => x !== id); if (this.ambOn) L.loop.start(); }, d);
    A.timers.push(id);
  }
  _ambStop(k) {
    const A = this.amb, L = A.layers[k]; if (!L) return;
    if (k === 'shudder') { if (A.shudT) { clearTimeout(A.shudT); A.shudT = 0; } return; }
    L.loop.stop();
  }
  // «содрогается»: окно из hole_shudder (18–26 с) с медленным входом/выходом; первый — через first мс, дальше каждые 30–55 с
  _shudLoop(first) {
    const A = this.amb; if (!A || A.shudT) return;
    const wait = first != null ? first : 30000 + Math.random() * 25000;
    A.shudT = setTimeout(() => { A.shudT = 0; if (!this.ambOn) return; if (!this.muted && !this.silenced) this._ambShudder(); this._shudLoop(); }, wait);
  }
  _ambShudder() {
    const A = this.amb, L = A.layers.shudder, ctx = this.ctx; if (!L) return;
    const d = 18 + Math.random() * 8, off = L.a + Math.random() * 40, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = L.buf;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(L.gain, t + 2.5);
    g.gain.setValueAtTime(L.gain, t + d - 3); g.gain.linearRampToValueAtTime(0, t + d);
    s.connect(g); g.connect(A.bus); s.start(t, off, d); A.shudN++;
    s.onended = () => { try { g.disconnect(); } catch (e) {} };
  }

  /* ───────── голос дыры ───────── */
  // гул: два близких низких тона бьют друг о друга — медленная пульсация «под ложечкой»;
  // плюс дальняя «сигнализация» космоса и тонкий высокий звон с биениями
  _hum() {
    const ctx = this.ctx;
    const out = ctx.createGain(); out.gain.value = 0; out.connect(this.holeBus);
    this.humGain = out;
    const trem = ctx.createGain(); trem.gain.value = 0.8; trem.connect(out);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
    const lg = ctx.createGain(); lg.gain.value = 0.2; lfo.connect(lg); lg.connect(trem.gain); lfo.start();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.connect(trem);
    for (const [f, a] of [[36.71, 0.5], [37.1, 0.5], [73.42, 0.35], [74.1, 0.2], [110.0, 0.12], [146.83, 0.05]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const og = ctx.createGain(); og.gain.value = a; o.connect(og); og.connect(lp); o.start();
    }
    // тревожный фон — как гудок сигнализации far away: низкий жёсткий гул с медленным дрожанием
    const al = ctx.createOscillator(); al.type = 'square'; al.frequency.value = 92.5;
    const alp = ctx.createBiquadFilter(); alp.type = 'lowpass'; alp.frequency.value = 260; alp.Q.value = 2;
    const alg = ctx.createGain(); alg.gain.value = 0.028;
    const atl = ctx.createOscillator(); atl.frequency.value = 0.37; const atlg = ctx.createGain(); atlg.gain.value = 0.012;
    atl.connect(atlg); atlg.connect(alg.gain); atl.start();
    al.connect(alp); alp.connect(alg); alg.connect(out); al.start();
    // «звенит пространство»
    for (const f of [2400, 2403.6]) {
      const o = ctx.createOscillator(); o.frequency.value = f; const g = ctx.createGain(); g.gain.value = 0.0045;
      o.connect(g); g.connect(out); o.start();
    }
  }
  setHole(level) {
    this.holeLevel = level;
    if (!this.ctx || !this.humGain) return;
    this.humGain.gain.setTargetAtTime(level * 0.3, this.ctx.currentTime, 1.5);
  }
  // саб: почти неслышный низкий «масштаб», дышит 0,07 Гц. В финале набирает полминуты.
  _subSwell() {
    const ctx = this.ctx;
    const out = ctx.createGain(); out.gain.value = 0; out.connect(this.holeBus); this.subGain = out;
    const trem = ctx.createGain(); trem.gain.value = 0.7; trem.connect(out);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 0.3;
    lfo.connect(lg); lg.connect(trem.gain); lfo.start();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400; lp.connect(trem);
    for (const [f, a] of [[31, 0.6], [46.5, 0.3], [62, 0.25], [93, 0.12], [124, 0.08]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const og = ctx.createGain(); og.gain.value = a; o.connect(og); og.connect(lp); o.start();
    }
  }
  subSwell(on) {
    if (!this.ctx || !this.subGain) return;
    const t = this.ctx.currentTime, g = this.subGain.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    if (on) g.linearRampToValueAtTime(0.3, t + 28); else g.setTargetAtTime(0, t, 3);
  }
  // один страшный звук: обратный вдох → удар саба → металлический стон корпуса
  scare() {
    const ctx = this.ctx; if (!ctx || this.muted) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(150, t); f.frequency.exponentialRampToValueAtTime(2800, t + 2.0);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 1.95); g.gain.setValueAtTime(0.5, t + 1.98); g.gain.linearRampToValueAtTime(0, t + 2.02);
    s.connect(f); f.connect(g); g.connect(this.holeBus); g.connect(this.send); s.start(t); s.stop(t + 2.1);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(90, t + 2.0); o.frequency.exponentialRampToValueAtTime(24, t + 5.0);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t + 2.0); og.gain.exponentialRampToValueAtTime(0.6, t + 2.06); og.gain.exponentialRampToValueAtTime(0.0001, t + 5.5);
    o.connect(og); og.connect(this.holeBus); o.start(t + 2.0); o.stop(t + 5.6);
    for (const [m, a] of [[1, 1], [2.01, 0.4], [3.98, 0.15]]) {
      const m1 = ctx.createOscillator(); m1.type = 'sawtooth';
      m1.frequency.setValueAtTime(52 * m, t + 2.0); m1.frequency.exponentialRampToValueAtTime(36 * m, t + 6.5);
      const mf = ctx.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 500;
      const mg = ctx.createGain(); mg.gain.setValueAtTime(0.0001, t + 2.0); mg.gain.exponentialRampToValueAtTime(0.12 * a, t + 2.8); mg.gain.exponentialRampToValueAtTime(0.0001, t + 6.8);
      m1.connect(mf); mf.connect(mg); mg.connect(this.holeBus); mg.connect(this.send); m1.start(t + 2.0); m1.stop(t + 7);
    }
  }
  // квазар: три секунды подъёма — и удар. Удар идёт мимо «тишины» (через sfx), чтобы звонеть над чёрным экраном
  flare() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(150, t); f.frequency.exponentialRampToValueAtTime(6000, t + 3.0);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 2.95); g.gain.setValueAtTime(0.7, t + 2.98); g.gain.linearRampToValueAtTime(0, t + 3.02);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 3.1);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(30, t); o.frequency.exponentialRampToValueAtTime(70, t + 3.0);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.6, t + 2.9); og.gain.setValueAtTime(0.6, t + 2.98); og.gain.linearRampToValueAtTime(0, t + 3.02);
    o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 3.1);
    // удар
    const t1 = t + 3.0;
    const o2 = ctx.createOscillator(); o2.type = 'sine';
    o2.frequency.setValueAtTime(70, t1); o2.frequency.exponentialRampToValueAtTime(22, t1 + 3.0);
    const og2 = ctx.createGain(); og2.gain.setValueAtTime(0.0001, t1); og2.gain.exponentialRampToValueAtTime(0.8, t1 + 0.02); og2.gain.exponentialRampToValueAtTime(0.0001, t1 + 3.5);
    o2.connect(og2); og2.connect(this.sfx); o2.start(t1); o2.stop(t1 + 3.6);
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.setValueAtTime(2600, t1); nf.frequency.exponentialRampToValueAtTime(200, t1 + 2.5);
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0.0001, t1); ng.gain.exponentialRampToValueAtTime(0.55, t1 + 0.02); ng.gain.exponentialRampToValueAtTime(0.0001, t1 + 2.6);
    n.connect(nf); nf.connect(ng); ng.connect(this.sfx); ng.connect(this.send); n.start(t1); n.stop(t1 + 2.7);
    const h = ctx.createBufferSource(); h.buffer = this.noise; h.loop = true;
    const hf = ctx.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 5000;
    const hg = ctx.createGain(); hg.gain.setValueAtTime(0.0001, t1); hg.gain.exponentialRampToValueAtTime(0.3, t1 + 0.01); hg.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.6);
    h.connect(hf); hf.connect(hg); hg.connect(this.sfx); h.start(t1); h.stop(t1 + 0.7);
  }

  /* ───────── партия ───────── */
  _score() {
    const ctx = this.ctx;
    this.padBus = ctx.createGain(); this.padBus.gain.value = 1;
    const padLp = ctx.createBiquadFilter(); padLp.type = 'lowpass'; padLp.frequency.value = 900; padLp.Q.value = 0.7;
    this.padBus.connect(padLp); padLp.connect(this.master); padLp.connect(this.send);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05;
    const lg = ctx.createGain(); lg.gain.value = 300; lfo.connect(lg); lg.connect(padLp.frequency); lfo.start();

    this.ostBus = ctx.createGain(); this.ostBus.gain.value = 1; this.ostBus.connect(this.master);
    this.leadBus = ctx.createGain(); this.leadBus.gain.value = 1; this.leadBus.connect(this.master);
    this._ostLoop();
    this._leadLoop();
  }

  setMood(id) {
    this.moodId = id;
    const m = MOODS[id] || MOODS.voila;
    this.mood = m;
    this.restoreMusic();
    this.motifUp = !!m.up; this.ostRate = m.ost; this.leadRate = m.lead; this.bpm = m.bpm;
    if (!this.ctx || !this.padBus) return;
    this._strings(CHORDS[m.chord].map((s) => D3 * Math.pow(2, s / 12)), m.str);
  }
  setPulse(bpm, rate) { this.bpm = bpm; this.ostRate = rate; }

  // струнная подложка: по четыре расстроенные «пилки» на ноту + общее вибрато + шум смычка; мягкий вход и уход
  _strings(freqs, level, attack = 2.8) {
    const ctx = this.ctx, t = ctx.currentTime;
    for (const p of this.pads) {
      p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(p.g.gain.value, t); p.g.gain.setTargetAtTime(0, t, 0.9);
      p.oscs.forEach((o) => { try { o.stop(t + 6); } catch (e) {} });
    }
    if (!(level > 0)) { this.pads = []; return; }
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + attack); g.connect(this.padBus);
    const vib = ctx.createOscillator(); vib.frequency.value = 0.35;
    const vg = ctx.createGain(); vg.gain.value = 5; vib.connect(vg); vib.start();
    const oscs = [vib];
    for (const f of freqs) {
      for (const [det, a] of [[-9, 0.045], [-3, 0.05], [4, 0.05], [11, 0.035]]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
        vg.connect(o.detune);
        const og = ctx.createGain(); og.gain.value = a * level; o.connect(og); og.connect(g); o.start(t); oscs.push(o);
      }
      const s = ctx.createOscillator(); s.type = 'sine'; s.frequency.value = f * 2;
      const sg = ctx.createGain(); sg.gain.value = 0.012 * level; s.connect(sg); sg.connect(g); s.start(t); oscs.push(s);
    }
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
    const ng = ctx.createGain(); ng.gain.value = 0.012 * level; n.connect(bp); bp.connect(ng); ng.connect(g); n.start(t); oscs.push(n);
    this.pads = [{ g, oscs }];
  }

  // остинато: приглушённое «фортепиано» восьмыми по нотам аккорда — движется, как в «In Motion»
  _ostLoop() {
    const tick = () => {
      if (this.ctx && this.ostRate > 0 && !this.silenced && !this.muted && !this.cut) this._ost();
      this._later(tick, 30000 / this.bpm);
    };
    this._later(tick, 1000);
  }
  _ost() {
    const m = this.mood; if (!m) return;
    const root = ROOT[m.chord] ?? 0;
    const pat = this.motifUp ? [0, 7, 12, 7, 0, 7, 16, 12] : [0, 0, 7, 0, 12, 0, 7, 3];
    const f = D3 * Math.pow(2, (root + pat[this.pulseN % 8]) / 12) * 2;
    const acc = (this.pulseN % 4 === 0) ? 1 : 0.6;
    this.pulseN++;
    this._pluck(f, 0.11 * this.ostRate * acc);
  }
  _pluck(f, vol) {
    const ctx = this.ctx, t = ctx.currentTime;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.7;
    lp.connect(g); g.connect(this.ostBus); g.connect(this.send);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(lp); o.start(t); o.stop(t + 0.45);
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2;
    const g2 = ctx.createGain(); g2.gain.value = 0.25; o2.connect(g2); g2.connect(lp); o2.start(t); o2.stop(t + 0.45);
    this._burst(this.ostBus, { gain: vol * 0.35, type: 'bandpass', freq: 2200, q: 1.5, dur: 0.012 });   // щелчок молоточка
  }

  // скрипка: тема — редко, по настроению главы; ноты склеены портаменто, вибрато вступает не сразу
  _leadLoop() {
    const tick = () => {
      if (this.ctx && this.mood && this.leadRate > 0 && !this.silenced && !this.muted && !this.cut && Math.random() < this.leadRate) {
        this._phrase(this.motifUp ? THEME_B : (Math.random() < 0.5 ? THEME_A : THEME_B));
      }
      this._later(tick, 9000 + Math.random() * 6000);
    };
    this._later(tick, 5000);
  }
  _phrase(theme = THEME_A, vol = 0.11, base = 293.66) {
    const ctx = this.ctx; if (!ctx) return;
    let t = ctx.currentTime + 0.05, prev = null;
    for (let k = 0; k < theme.n.length; k++) {
      const f = base * Math.pow(2, theme.n[k] / 12), d = theme.d[k];
      this._violin(f, d, prev, vol * (k === 0 ? 0.9 : 1), t);
      prev = f; t += d;
    }
  }
  _violin(f, d, prevF, vol, at) {
    const ctx = this.ctx, t = Math.max(at, ctx.currentTime);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.4, d * 0.4));
    g.gain.setValueAtTime(vol, t + d * 0.8); g.gain.linearRampToValueAtTime(0, t + d + 0.35);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1900; lp.Q.value = 1.1;
    lp.connect(g); g.connect(this.leadBus); g.connect(this.send);
    const vib = ctx.createOscillator(); vib.frequency.value = 5.3;
    const vg = ctx.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(7, t + 0.7);
    vib.connect(vg); vib.start(t); vib.stop(t + d + 0.4);
    for (const det of [-5, 5]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(prevF || f, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
      o.detune.value = det; vg.connect(o.detune); o.connect(lp); o.start(t); o.stop(t + d + 0.4);
    }
  }
  // финал: тема целиком — вверх и вниз — на струнных с добавленной ноной; потом ещё раз, тише
  finaleTheme() {
    if (!this.ctx || !this.padBus) return;
    this.cut = false;
    const t = this.ctx.currentTime;
    for (const b of [this.padBus, this.ostBus, this.leadBus]) { b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(1, t + 2); }
    this._strings([0, 3, 7, 14].map((s) => D3 * Math.pow(2, s / 12)), 0.75, 4);
    this._phrase(THEME_C, 0.13);
    this._later(() => this._phrase(THEME_A, 0.12), 10500);
  }
  // поле после пустоты: ветер, тёплый фа-мажор с добавленной ноной, тема тихо — и ничего больше
  field(on) {
    if (!this.ctx || !this.padBus) return;
    const t = this.ctx.currentTime;
    this.fieldWind.gain.setTargetAtTime(on ? 0.07 : 0, t, on ? 6 : 2);
    if (on) {
      this.unsilence(0.7);
      this.cut = false;
      for (const b of [this.padBus, this.ostBus, this.leadBus]) { b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(1, t + 3); }
      this.ostRate = 0; this.leadRate = 0;
      this._strings([-9, -5, -2, 2].map((s) => D3 * Math.pow(2, s / 12)), 0.5, 7);
      this._later(() => this._phrase(THEME_A, 0.07), 9000);
    }
  }

  // музыка обрывается разом — и не идёт.
  cutMusic() {
    this.ostRate = 0; this.leadRate = 0;
    if (!this.ctx || !this.padBus) return;
    const t = this.ctx.currentTime;
    for (const b of [this.padBus, this.ostBus, this.leadBus]) { b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(0, t + 0.04); }
    for (const p of this.pads) { p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(p.g.gain.value, t); p.g.gain.linearRampToValueAtTime(0, t + 0.04); p.oscs.forEach((o) => { try { o.stop(t + 0.1); } catch (e) {} }); }
    this.pads = []; this.cut = true;
    if (this.amb) { const g = this.amb.bus.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.04); }   // эмбиент — тоже music: обрыв разом
  }
  restoreMusic() {
    if (!this.ctx || !this.padBus || !this.cut) return;
    this.cut = false;
    const t = this.ctx.currentTime;
    for (const b of [this.padBus, this.ostBus, this.leadBus]) { b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(1, t + 1.2); }
    if (this.amb && this.ambOn) { const g = this.amb.bus.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(1, t + 1.2); }
  }

  /* ───────── эффекты ───────── */
  _burst(dest, { gain, type = 'bandpass', freq, q = 1, attack = 0.002, dur, at = 0 }) {
    const ctx = this.ctx; if (!ctx) return;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); const t = ctx.currentTime + at;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + attack + dur + 0.05);
  }

  _geigerLoop() {
    const tick = () => {
      if (!this.ctx) return;
      const r = Math.max(this.geigerRate, 0.03);
      const w = (-Math.log(1 - Math.random() * 0.995) / r) * 1000;
      this._later(() => {
        if (!this.silenced && this.geigerRate > 0) this._burst(this.master, { gain: 0.07 + Math.random() * 0.1, type: 'highpass', freq: 2500 + Math.random() * 2000, dur: 0.006 });
        tick();
      }, w);
    };
    tick();
  }

  _heartLoop() {
    const beat = () => {
      if (!this.ctx) return;
      if (this.heartOn && !this.silenced) {
        const ctx = this.ctx;
        const thump = (t0, vol) => {
          const o = ctx.createOscillator(); o.type = 'sine';
          o.frequency.setValueAtTime(62, t0); o.frequency.exponentialRampToValueAtTime(34, t0 + 0.16);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
          o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 0.3);
        };
        const t = ctx.currentTime;
        thump(t, 0.5); thump(t + 0.19, 0.32);
      }
      this._later(beat, 1000 * (0.95 + Math.random() * 0.1));
    };
    beat();
  }

  heartbeat(on) { this.heartOn = !!on; }
  setGeiger(rate) { this.geigerRate = rate; }

  // мел по доске
  chalkTick() {
    if (!this.ctx || this.muted) return;
    this._burst(this.sfx, { gain: 0.05 + Math.random() * 0.08, type: 'bandpass', freq: 2200 + Math.random() * 2600, q: 1.2, dur: 0.02 + Math.random() * 0.03, attack: 0.003 });
  }
  // тихая «печать» контекста
  typeTick() {
    if (!this.ctx || this.muted) return;
    this._burst(this.sfx, { gain: 0.03, type: 'highpass', freq: 3500, dur: 0.008 });
  }

  // нарастание перед вспышкой
  riser() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(180, t); f.frequency.exponentialRampToValueAtTime(3200, t + 1.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 1.45);
    g.gain.setValueAtTime(0.9, t + 1.49); g.gain.linearRampToValueAtTime(0, t + 1.52);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 1.6);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(48, t); o.frequency.exponentialRampToValueAtTime(22, t + 1.5);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.7, t + 1.4);
    og.gain.linearRampToValueAtTime(0, t + 1.52);
    o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 1.6);
  }

  // топот толпы: тяжёлые удары вполтемпа, по три микровсплеска на удар — много ног. far — издалека, с хвостом.
  _stompLoop() {
    const tick = () => {
      if (!this.ctx) return;
      if (this.stompOn && !this.silenced && !this.muted) this._stompHit();
      this._later(tick, (this.stompFar ? 900 : 760) + (Math.random() - 0.5) * 30);
    };
    this._later(tick, 800);
  }
  _stompHit() {
    const ctx = this.ctx, t = ctx.currentTime, bus = this.stompBus;
    if (!bus) return;
    for (let k = 0; k < 3; k++) {
      const at = k * 0.018 + Math.random() * 0.01, vol = (k === 0 ? 1 : 0.5) * (0.8 + Math.random() * 0.4);
      this._burst(bus, { gain: 0.22 * vol, type: 'lowpass', freq: 170, q: 0.7, attack: 0.004, dur: 0.12, at });
      this._burst(bus, { gain: 0.11 * vol, type: 'bandpass', freq: 420, q: 0.8, attack: 0.003, dur: 0.09, at });   // тело удара — слышно на телефоне
      this._burst(bus, { gain: 0.07 * vol, type: 'bandpass', freq: 850, q: 1.2, attack: 0.003, dur: 0.035, at });  // дерево скамеек
      const o = ctx.createOscillator(); o.type = 'triangle';
      o.frequency.setValueAtTime(62, t + at); o.frequency.exponentialRampToValueAtTime(36, t + at + 0.18);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t + at);
      g.gain.linearRampToValueAtTime(0.3 * vol, t + at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.26);
      o.connect(g); g.connect(bus); o.start(t + at); o.stop(t + at + 0.3);
      const o2 = ctx.createOscillator(); o2.type = 'square';                 // обертон: на телефоне суб-бас не звучит
      o2.frequency.setValueAtTime(150, t + at); o2.frequency.exponentialRampToValueAtTime(95, t + at + 0.09);
      const g2 = ctx.createGain(); g2.gain.setValueAtTime(0, t + at);
      g2.gain.linearRampToValueAtTime(0.05 * vol, t + at + 0.004); g2.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.11);
      o2.connect(g2); g2.connect(bus); o2.start(t + at); o2.stop(t + at + 0.14);
    }
  }
  // вступление (комната допроса): ТОЛПА на чёрном экране — много людей бьют ногами о пол, не в ряд,
  // каждый в своём темпе; за 3 с — по нарастающей (плотнее, громче, выше) и обрыв на склейке.
  // Суб-бас на телефоне не слышен — удар несут triangle 150→90 и полоса 500 Гц.
  introStomp(at = 0) {
    const ctx = this.ctx; if (!ctx || this.muted) return;
    if (!this.introBus) {
      this.introBus = ctx.createGain(); this.introBus.gain.value = 1.35;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.12;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600;
      this.introBus.connect(comp); comp.connect(lp); lp.connect(this.master); lp.connect(this.send);   // send — «кинозал», хвост 2.4 с
    }
    const bus = this.introBus, t0 = ctx.currentTime + at, D = 3.0;   // D = момент склейки (timeline.js TL.cut)
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 14; k++) {                                     // 14 человек; первые 3 — сразу, остальные входят к 2.2 с
      const P = 0.6 + rnd() * 0.24, ph = k === 0 ? 0.04 : rnd() * P * 0.6, on = k < 3 ? 0 : 0.25 + ((k - 3) / 10) * 1.95, vol = 0.55 + rnd() * 0.45;
      for (let t = Math.max(ph, on); t < D - 0.03; t += P + (rnd() - 0.5) * 0.04) {   // период «плывёт» — не в ряд
        const grow = Math.pow(Math.min(1, t / D), 1.6);               // по нарастающей: громкость каждого удара
        const g = vol * (0.32 + 0.68 * grow) * (t < on + 0.35 ? (t - on) / 0.35 : 1);
        this._crowdHit(bus, t0 + t, g);
      }
    }
    // гул толпы: низкий шум, за 3 с раскрывается вверх (180 → 1100 Гц) и громче — «выше и громче»
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6; lp.frequency.setValueAtTime(160, t0); lp.frequency.exponentialRampToValueAtTime(1100, t0 + D);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.8, t0 + D - 0.06); g.gain.setValueAtTime(0.8, t0 + D); g.gain.linearRampToValueAtTime(0, t0 + D + 0.03);
    s.connect(lp); lp.connect(g); g.connect(bus); s.start(t0, 0.3); s.stop(t0 + D + 0.1);
    // последние 0.5 с — ещё и «подъём» зала: низкий тон 55→42 Гц (в наушниках — масштаб)
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(58, t0 + D - 0.6); o.frequency.exponentialRampToValueAtTime(40, t0 + D);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t0 + D - 0.6); og.gain.exponentialRampToValueAtTime(0.5, t0 + D - 0.02); og.gain.setValueAtTime(0.5, t0 + D); og.gain.linearRampToValueAtTime(0, t0 + D + 0.03);
    o.connect(og); og.connect(bus); o.start(t0 + D - 0.6); o.stop(t0 + D + 0.1);
    // склейка: всё обрывается за 30 мс (хвост зала остаётся — он после шины, в send)
    bus.gain.setValueAtTime(1, t0 + D); bus.gain.linearRampToValueAtTime(0, t0 + D + 0.03); bus.gain.setValueAtTime(1, t0 + D + 0.6);
  }
  // один человек бьёт ногой о пол: глухой удар + дерево скамейки; t — абсолютное время
  _crowdHit(bus, t, g) {
    const ctx = this.ctx;
    const osc = (type, f0, f1, ft, v, dec) => {
      const o = ctx.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + ft);
      const gg = ctx.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(v, t + 0.006); gg.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(gg); gg.connect(bus); o.start(t); o.stop(t + dec + 0.05);
    };
    osc('sine', 72, 36, 0.25, 0.6 * g, 0.5);             // суб — наушники
    osc('triangle', 150, 88, 0.1, 0.32 * g, 0.22);       // тело — динамик телефона
    this._burst(bus, { gain: 0.42 * g, type: 'lowpass', freq: 210, q: 0.7, attack: 0.003, dur: 0.25, at: t - ctx.currentTime });   // пол
    this._burst(bus, { gain: 0.15 * g, type: 'bandpass', freq: 520, q: 0.9, attack: 0.002, dur: 0.08, at: t - ctx.currentTime });  // дерево
    this._burst(bus, { gain: 0.05 * g, type: 'bandpass', freq: 1500, q: 1.3, attack: 0.001, dur: 0.03, at: t - ctx.currentTime }); // стук
  }

  stomp(on, far = false) {
    this.stompOn = !!on; this.stompFar = !!far;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (on) {
      if (!this.stompBus) {
        this.stompBus = this.ctx.createGain(); this.stompBus.gain.value = 0;
        this.stompLp = this.ctx.createBiquadFilter(); this.stompLp.type = 'lowpass'; this.stompLp.frequency.value = 4000;
        this.stompBus.connect(this.stompLp); this.stompLp.connect(this.master); this.stompLp.connect(this.send);
      }
      this.stompLp.frequency.setTargetAtTime(far ? 900 : 4000, t, 0.5);   // издалека — глухо, но не ниже того, что слышит динамик телефона
      const g = this.stompBus.gain; g.cancelScheduledValues(t); g.setValueAtTime(far ? 0.35 : 0.15, t); g.linearRampToValueAtTime(far ? 0.8 : 0.75, t + (far ? 9 : 14));
    } else if (this.stompBus) {
      const g = this.stompBus.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.03);
    }
  }

  silence() { this.silenced = true; if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); }
  unsilence(level = 1) { this.silenced = false; this.duckLevel = level; this._applyMaster(1.5); }

  // звон в ушах
  tinnitus(on, level = 0.012) {
    const ctx = this.ctx; if (!ctx) return;
    if (on && !this.tinit) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 3100;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, ctx.currentTime);
      g.gain.linearRampToValueAtTime(level, ctx.currentTime + 2.5);
      o.connect(g); g.connect(this.sfx); o.start();
      this.tinit = { o, g };
    } else if (!on && this.tinit) {
      const { o, g } = this.tinit; this.tinit = null;
      g.gain.setTargetAtTime(0, ctx.currentTime, 1.2);
      setTimeout(() => { try { o.stop(); } catch (e) {} }, 5000);
    }
  }

  setMuted(m) {
    this.muted = m;
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(m ? 0 : 1, t, 0.1);
    this._applyMaster(0.3);
  }
}
