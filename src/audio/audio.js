/* ============================================================
   全程序化音频:音效 / 动物叫声 / 生成式背景音乐 / 环境音(风、鸟、虫、雨)
   ============================================================ */
import { clamp, rnd, pick } from '../core/util.js';

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);       // MIDI → Hz
const PENTA = [0, 2, 4, 7, 9];

/* 和弦进行(MIDI 根音 + 音程) */
const PROG_DAY = [
  { root: 48, tones: [0, 4, 7, 11], scale: 0 },     // Cmaj7
  { root: 45, tones: [0, 3, 7, 10], scale: 9 },     // Am7
  { root: 41, tones: [0, 4, 7, 11], scale: 5 },     // Fmaj7
  { root: 43, tones: [0, 4, 7, 9], scale: 7 },      // G6
];
const PROG_NIGHT = [
  { root: 45, tones: [0, 3, 7, 10], scale: 9 },     // Am7
  { root: 41, tones: [0, 4, 7, 11], scale: 5 },     // Fmaj7
  { root: 48, tones: [0, 4, 7, 14], scale: 0 },     // Cadd9
  { root: 40, tones: [0, 3, 7, 10], scale: 4 },     // Em7
];

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.vol = { master: 0.8, music: 0.5, sfx: 0.8, amb: 0.6 };
    try { Object.assign(this.vol, JSON.parse(localStorage.getItem('hf-vol') || '{}')); } catch (e) {}
    this.muted = false;
    this.mood = 'day';
    this.env = { night: 0, rain: 0, wind: 0.2 };
    this.beat = 0;
    this.nextT = 0;
    this.started = false;
    this._birdT = 2;
    this.musicOn = true;
  }
  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    this.master.connect(c.destination);
    this.musicBus = c.createGain(); this.sfxBus = c.createGain(); this.ambBus = c.createGain();
    // 音乐总线带回声
    const dl = c.createDelay(1.0); dl.delayTime.value = 0.38;
    const fb = c.createGain(); fb.gain.value = 0.32;
    const dlf = c.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2200;
    this.musicBus.connect(this.master);
    this.musicBus.connect(dl); dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(this.master);
    this.sfxBus.connect(this.master);
    this.ambBus.connect(this.master);
    // 噪声缓冲
    const len = c.sampleRate * 2;
    const nb = c.createBuffer(1, len, c.sampleRate);
    const d = nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    this.applyVolumes();
    this.startAmbience();
    return c;
  }
  resume() {
    const c = this.ensure();
    if (c && c.state === 'suspended') c.resume();
    if (c && !this.started) { this.started = true; this.nextT = c.currentTime + 0.3; this._timer = setInterval(() => this.schedule(), 90); }
  }
  applyVolumes() {
    if (!this.ctx) return;
    const v = this.vol, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : v.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(v.music * 2.0, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(v.sfx, t, 0.05);
    this.ambBus.gain.setTargetAtTime(v.amb, t, 0.05);
  }
  setVolume(k, val) {
    this.vol[k] = clamp(val, 0, 1);
    try { localStorage.setItem('hf-vol', JSON.stringify(this.vol)); } catch (e) {}
    this.applyVolumes();
  }
  setMuted(m) { this.muted = m; this.applyVolumes(); }

  /* ---------------- 基础发声 ---------------- */
  tone(freq, dur, type = 'sine', vol = 0.2, o = {}) {
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime + (o.delay || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur * (o.toT || 1));
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib; lg.gain.value = freq * 0.03; l.connect(lg); lg.connect(osc.frequency); l.start(t0); l.stop(t0 + dur + 0.1); }
    const a = o.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = osc;
    if (o.filter) { const f = c.createBiquadFilter(); f.type = o.filterType || 'bandpass'; f.frequency.value = o.filter; f.Q.value = o.q || 1; osc.connect(f); node = f; }
    node.connect(g);
    g.connect(o.bus || this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
    return g;
  }
  noise(dur, freq = 1000, vol = 0.2, o = {}) {
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime + (o.delay || 0);
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = o.rate || 1;
    const f = c.createBiquadFilter();
    f.type = o.type || 'lowpass';
    f.frequency.setValueAtTime(freq, t0);
    if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t0 + dur);
    f.Q.value = o.q || 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + (o.attack ?? 0.005));
    if (o.hold) g.gain.setValueAtTime(vol, t0 + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(o.bus || this.sfxBus);
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + 0.05);
  }

  /* ---------------- 音效表 ---------------- */
  sfx(name, vol = 1) {
    if (!this.ctx || this.muted) return;
    const v = vol;
    switch (name) {
      case 'click': this.tone(760, 0.06, 'triangle', 0.14 * v); break;
      case 'open': this.tone(520, 0.08, 'triangle', 0.12 * v); this.tone(780, 0.1, 'triangle', 0.1 * v, { delay: 0.05 }); break;
      case 'close': this.tone(700, 0.07, 'triangle', 0.1 * v); this.tone(480, 0.09, 'triangle', 0.1 * v, { delay: 0.05 }); break;
      case 'step': this.noise(0.05, 700 + Math.random() * 500, 0.1 * v, { type: 'lowpass' }); break;
      case 'till': this.noise(0.2, 500, 0.55 * v); this.tone(130, 0.14, 'sine', 0.35 * v, { to: 60 }); break;
      case 'plant': this.tone(420, 0.11, 'sine', 0.18 * v, { to: 820 }); this.tone(620, 0.1, 'triangle', 0.1 * v, { delay: 0.06, to: 900 }); break;
      case 'water': this.noise(0.55, 1500, 0.22 * v, { type: 'bandpass', q: 0.6, attack: 0.08, hold: 0.3 }); break;
      case 'fert': [0, 1, 2, 3].forEach((i) => this.tone(900 + i * 240, 0.16, 'sine', 0.08 * v, { delay: i * 0.05 })); break;
      case 'harvest': [660, 880, 1320].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.16 * v, { delay: i * 0.06 })); break;
      case 'golden': [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.15 * v, { delay: i * 0.07 })); this.noise(0.5, 6000, 0.05 * v, { type: 'highpass' }); break;
      case 'coin': this.tone(1400, 0.05, 'square', 0.05 * v); this.tone(2100, 0.14, 'sine', 0.1 * v, { delay: 0.04 }); break;
      case 'ripe': this.tone(1568, 0.35, 'sine', 0.1 * v); this.tone(2093, 0.4, 'sine', 0.06 * v, { delay: 0.08 }); break;
      case 'levelup': [523, 659, 784, 1046].forEach((f, i) => { this.tone(f, 0.5, 'triangle', 0.17 * v, { delay: i * 0.11 }); this.tone(f / 2, 0.5, 'sine', 0.1 * v, { delay: i * 0.11 }); }); this.tone(1318, 0.9, 'sine', 0.12 * v, { delay: 0.5 }); break;
      case 'place': this.noise(0.1, 400, 0.4 * v); this.tone(220, 0.1, 'sine', 0.3 * v, { to: 110 }); this.tone(660, 0.08, 'triangle', 0.1 * v, { delay: 0.05 }); break;
      case 'dig': this.noise(0.14, 380, 0.4 * v); this.tone(110, 0.1, 'sine', 0.25 * v, { to: 70 }); break;
      case 'chop': this.noise(0.09, 1800, 0.5 * v, { type: 'highpass' }); this.tone(150, 0.12, 'sine', 0.4 * v, { to: 70 }); break;
      case 'rock': this.noise(0.08, 3000, 0.4 * v, { type: 'highpass' }); this.tone(900, 0.06, 'square', 0.1 * v, { to: 300 }); this.tone(90, 0.12, 'sine', 0.3 * v); break;
      case 'cut': this.noise(0.14, 1500, 0.25 * v, { type: 'highpass', to: 5000 }); break;
      case 'splash': this.noise(0.45, 3500, 0.4 * v, { to: 400 }); this.tone(300, 0.2, 'sine', 0.12 * v, { to: 150 }); break;
      case 'cast': this.noise(0.35, 500, 0.25 * v, { type: 'bandpass', to: 2200, q: 1.2 }); break;
      case 'bite': this.tone(1200, 0.08, 'square', 0.08 * v); this.tone(1500, 0.1, 'square', 0.08 * v, { delay: 0.1 }); break;
      case 'error': this.tone(210, 0.16, 'sawtooth', 0.1 * v, { to: 150 }); this.tone(150, 0.22, 'sawtooth', 0.1 * v, { delay: 0.1 }); break;
      case 'eat': [0, 0.13, 0.26].forEach((d) => this.noise(0.07, 1800, 0.3 * v, { delay: d, type: 'bandpass' })); break;
      case 'sleep': [392, 330, 262].forEach((f, i) => this.tone(f, 1.2, 'sine', 0.1 * v, { delay: i * 0.4 })); break;
      case 'wake': [262, 330, 392, 523].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.12 * v, { delay: i * 0.15 })); break;
      case 'quest': [784, 988, 1175].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.13 * v, { delay: i * 0.09 })); break;
      case 'rotate': this.tone(500, 0.05, 'triangle', 0.08 * v); break;
      case 'thunder': this.noise(0.5, 1400, 0.5 * v, { attack: 0.01, to: 200 }); this.noise(3.4, 260, 0.75 * v, { attack: 0.08, to: 70, delay: 0.08 }); this.noise(2.6, 130, 0.6 * v, { attack: 0.3, delay: 0.7, to: 50 }); break;
      case 'fwUp': this.tone(500 + Math.random() * 200, 1.0, 'sine', 0.05 * v, { to: 1900, attack: 0.1 }); this.noise(0.9, 2400, 0.05 * v, { type: 'bandpass', q: 2, attack: 0.1 }); break;
      case 'fwBoom': this.noise(1.1, 420, 0.75 * v, { attack: 0.004, to: 60 }); this.tone(75, 0.5, 'sine', 0.5 * v, { to: 34 }); for (let i = 0; i < 14; i++) this.noise(0.04, 5200, 0.10 * v * Math.random(), { type: 'highpass', delay: 0.25 + Math.random() * 0.9 }); break;
      case 'season': [523, 587, 659, 784, 880, 1046, 1175, 1318, 1568].forEach((f, i) => { this.tone(f, 1.6, 'sine', 0.07 * v, { delay: i * 0.085 }); this.tone(f * 2, 0.9, 'triangle', 0.025 * v, { delay: i * 0.085 + 0.03 }); }); this.noise(2.6, 900, 0.10 * v, { type: 'bandpass', q: 0.5, attack: 0.9, to: 5200 }); break;
      case 'giant': this.tone(90, 0.7, 'sine', 0.5 * v, { to: 220 }); this.noise(0.5, 500, 0.4 * v); [523, 784, 1046, 1568].forEach((f, i) => this.tone(f, 0.7, 'triangle', 0.14 * v, { delay: 0.25 + i * 0.09 })); break;
      case 'talk': [0, 1, 2, 3].forEach((i) => this.tone(380 + Math.random() * 260, 0.07, 'triangle', 0.10 * v, { delay: i * 0.075 })); break;
      case 'shutter': this.noise(0.03, 5000, 0.4 * v, { type: 'highpass' }); this.noise(0.05, 2200, 0.35 * v, { delay: 0.07, type: 'highpass' }); break;
      case 'burner': this.noise(0.75, 520, 0.55 * v, { attack: 0.06, hold: 0.45 }); break;
      default:
    }
  }

  /* 拖拉机引擎:两个锯齿波 + 低通,转速随车速变 */
  engine(on) {
    const c = this.ctx; if (!c) return;
    if (on && !this.eng) {
      const g = c.createGain(), f = c.createBiquadFilter(), a = c.createOscillator(), b = c.createOscillator(), l = c.createOscillator(), lg = c.createGain();
      f.type = 'lowpass'; f.frequency.value = 320; a.type = 'sawtooth'; b.type = 'square'; a.frequency.value = 38; b.frequency.value = 19; l.frequency.value = 13; lg.gain.value = 0.35;
      const amp = c.createGain(); amp.gain.value = 0.65; l.connect(lg); lg.connect(amp.gain);
      a.connect(f); b.connect(f); f.connect(amp); amp.connect(g); g.connect(this.sfxBus); g.gain.value = 0.0001; g.gain.setTargetAtTime(0.13, c.currentTime, 0.2);
      a.start(); b.start(); l.start(); this.eng = { g, f, a, b, l };
    } else if (!on && this.eng) { const e = this.eng, t = c.currentTime; e.g.gain.setTargetAtTime(0.0001, t, 0.18); [e.a, e.b, e.l].forEach((o) => o.stop(t + 1)); this.eng = null; }
  }
  engineRpm(k) { const e = this.eng; if (!e) return; const t = this.ctx.currentTime; e.a.frequency.setTargetAtTime(30 + k * 46, t, 0.12); e.b.frequency.setTargetAtTime(15 + k * 23, t, 0.12); e.l.frequency.setTargetAtTime(9 + k * 16, t, 0.12); e.f.frequency.setTargetAtTime(240 + k * 420, t, 0.12); }

  /* ---------------- 动物叫声 ---------------- */
  animal(sp) {
    if (!this.ctx || this.muted) return;
    const v = 0.9;
    switch (sp) {
      case 'chicken':
        this.tone(760, 0.1, 'square', 0.07 * v, { to: 520, filter: 1400, q: 2 });
        this.tone(700, 0.11, 'square', 0.07 * v, { to: 480, delay: 0.14, filter: 1300, q: 2 });
        break;
      case 'duck': this.tone(420, 0.2, 'sawtooth', 0.12 * v, { to: 280, filter: 900, q: 3 }); this.tone(400, 0.16, 'sawtooth', 0.1 * v, { to: 260, delay: 0.24, filter: 900, q: 3 }); break;
      case 'rabbit': this.tone(1500, 0.08, 'sine', 0.08 * v, { to: 1000 }); break;
      case 'sheep': this.tone(340, 0.7, 'sawtooth', 0.11 * v, { to: 300, vib: 28, filter: 750, q: 4, attack: 0.05 }); break;
      case 'goat': this.tone(420, 0.55, 'sawtooth', 0.1 * v, { to: 360, vib: 34, filter: 900, q: 4, attack: 0.04 }); break;
      case 'pig': this.tone(180, 0.1, 'sawtooth', 0.14 * v, { to: 120, filter: 600, q: 2 }); this.tone(170, 0.14, 'sawtooth', 0.14 * v, { to: 110, delay: 0.13, filter: 600, q: 2 }); break;
      case 'cow': this.tone(130, 1.0, 'sawtooth', 0.15 * v, { to: 92, filter: 420, q: 3, attack: 0.1, vib: 5 }); break;
      case 'alpaca': this.tone(310, 0.7, 'sine', 0.12 * v, { to: 260, vib: 6, attack: 0.1 }); this.tone(620, 0.7, 'sine', 0.05 * v, { attack: 0.1 }); break;
      case 'dog': this.noise(0.09, 900, 0.3 * v, { type: 'bandpass' }); this.tone(230, 0.13, 'sawtooth', 0.14 * v, { to: 140, filter: 800, q: 2 }); this.tone(220, 0.13, 'sawtooth', 0.12 * v, { to: 130, delay: 0.17, filter: 800, q: 2 }); break;
      case 'cat': this.tone(620, 0.45, 'sine', 0.13 * v, { to: 950, toT: 0.35, attack: 0.05 }); this.tone(900, 0.3, 'sine', 0.07 * v, { delay: 0.2, to: 620 }); break;
      default: this.tone(500, 0.1, 'sine', 0.1);
    }
  }

  /* ---------------- 背景音乐(生成式) ---------------- */
  setMood(m) { this.mood = m; }
  setEnv(env) { Object.assign(this.env, env); }
  schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (!this.musicOn || this.vol.music <= 0.001) { this.nextT = Math.max(this.nextT, c.currentTime + 0.2); this.ambience(); return; }
    const night = this.env.night > 0.5;
    const rainy = this.env.rain > 0.5;
    const bpm = night ? 66 : rainy ? 70 : 82;
    const beat = 60 / bpm;
    const eighth = beat / 2;
    while (this.nextT < c.currentTime + 0.4) {
      const t = this.nextT;
      const step = this.beat % 32;   // 每小节 8 个八分音符 × 4 小节
      const bar = Math.floor(step / 8) % 4;
      const sub = step % 8;
      const prog = night ? PROG_NIGHT : PROG_DAY;
      const ch = prog[bar];
      if (sub === 0) this.pad(t, ch, beat * 8, night);
      if (sub === 0 || sub === 4) this.bass(t, ch.root - 12, beat * 1.8, night);
      // 琶音 / 旋律
      const density = night ? 0.28 : rainy ? 0.35 : 0.5;
      if (Math.random() < density || sub === 0) {
        const toneSet = Math.random() < 0.6 ? ch.tones.map((x) => x + 12) : PENTA.map((x) => x + ch.scale);
        const oct = pick([12, 12, 24]) + (night ? -0 : 0);
        const n = ch.root + oct + pick(toneSet);
        this.pluck(t + (Math.random() < 0.3 ? eighth * 0.35 : 0), n, night);
      }
      if (sub === 6 && Math.random() < 0.25) this.bell(t, ch.root + 36 + pick(PENTA) , night);
      this.beat++;
      this.nextT += eighth;
    }
    this.ambience();
  }
  pad(t, ch, dur, night) {
    const c = this.ctx;
    ch.tones.slice(0, 3).forEach((iv, k) => {
      for (const det of [-6, 6]) {
        const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
        o.type = 'triangle';
        o.frequency.value = NOTE(ch.root + 12 + iv);
        o.detune.value = det;
        f.type = 'lowpass'; f.frequency.value = night ? 600 : 900;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime((night ? 0.022 : 0.03) / 2, t + 1.0);
        g.gain.setTargetAtTime(0.0001, t + dur - 0.9, 0.45);
        o.connect(f); f.connect(g); g.connect(this.musicBus);
        o.start(t); o.stop(t + dur + 0.6);
      }
    });
  }
  bass(t, midi, dur, night) {
    this.tone2(NOTE(midi), t, dur, 'sine', night ? 0.09 : 0.12, 0.01);
  }
  pluck(t, midi, night) {
    const f = NOTE(midi);
    this.tone2(f, t, night ? 0.9 : 0.55, 'triangle', night ? 0.06 : 0.085, 0.004);
    this.tone2(f * 2, t, 0.25, 'sine', 0.02, 0.003);
  }
  bell(t, midi, night) {
    const f = NOTE(midi);
    this.tone2(f, t, 2.2, 'sine', night ? 0.03 : 0.045, 0.01);
    this.tone2(f * 2.76, t, 1.2, 'sine', 0.012, 0.01);
  }
  tone2(freq, t, dur, type, vol, atk) {
    const c = this.ctx;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  /* ---------------- 环境音 ---------------- */
  startAmbience() {
    const c = this.ctx;
    // 风:噪声 → 低通,增益慢速起伏
    const mk = (type, freq, q) => {
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(this.ambBus); s.start();
      return { s, f, g };
    };
    this.windN = mk('lowpass', 420, 0.7);
    this.rainN = mk('bandpass', 3800, 0.35);
    this.rainN2 = mk('lowpass', 900, 0.5);
    // 蟋蟀
    const cr = c.createOscillator(); cr.type = 'sine'; cr.frequency.value = 4300;
    const crg = c.createGain(); crg.gain.value = 0;
    const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 16;
    const lfg = c.createGain(); lfg.gain.value = 0.5;
    const off = c.createConstantSource ? c.createConstantSource() : null;
    lfo.connect(lfg);
    const amp = c.createGain(); amp.gain.value = 0.5;
    cr.connect(amp); lfg.connect(amp.gain); amp.connect(crg); crg.connect(this.ambBus);
    cr.start(); lfo.start();
    this.cricket = { g: crg, lfo };
  }
  ambience() {
    const c = this.ctx;
    if (!c || !this.windN) return;
    const t = c.currentTime;
    const e = this.env;
    const wind = 0.05 + e.wind * 0.12 + e.rain * 0.05;
    this.windN.g.gain.setTargetAtTime(wind * (0.7 + 0.3 * Math.sin(t * 0.3)), t, 0.6);
    this.rainN.g.gain.setTargetAtTime(e.rain * 0.13, t, 0.8);
    this.rainN2.g.gain.setTargetAtTime(e.rain * 0.09, t, 0.8);
    this.cricket.g.gain.setTargetAtTime(e.night * (1 - e.rain) * 0.014 * (0.5 + 0.5 * Math.sin(t * 0.5)), t, 0.8);
    // 鸟鸣
    this._birdT -= 0.09;
    if (this._birdT <= 0) {
      this._birdT = rnd(2, 6);
      if (e.night < 0.3 && e.rain < 0.3) this.bird();
    }
  }
  bird() {
    if (!this.ctx || this.muted) return;
    const n = 2 + Math.floor(Math.random() * 3);
    const base = rnd(2200, 3400);
    for (let i = 0; i < n; i++) {
      this.tone(base * (1 + i * 0.05), 0.09, 'sine', 0.04, { delay: i * 0.11, to: base * rnd(1.15, 1.4), bus: this.ambBus });
    }
  }
}
