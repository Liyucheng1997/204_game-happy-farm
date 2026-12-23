/* ============================================================
   四季与节日
   每季 3 天。换季时从玩家脚下荡开一圈“季节波浪”,波浪扫过的地方才变成新季节。
   每季最后一天的傍晚过节:春/秋放天灯,夏/冬放烟花。
   ============================================================ */
import * as THREE from 'three';
import { WU } from '../gfx/shading.js';
import { LOOKS } from '../gfx/post.js';
import { LAYER_OVER } from '../gfx/sky.js';
import { SPR } from '../gfx/fx.js';
import { events } from './state.js';
import { rnd, pick, TAU, clamp, mulberry32 } from '../core/util.js';

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_DAYS = 3;
/* 积雪 / 秋色 / 春意 / 落叶树叶量 */
const VEC = { spring: [0, 0, 1, 1], summer: [0, 0, 0, 1], autumn: [0, 1, 0, 0.9], winter: [1, 0.7, 0, 0] };
const WEATHER = {
  spring: ['clear', 'clear', 'clear', 'cloudy', 'rain'],
  summer: ['clear', 'clear', 'clear', 'storm', 'cloudy'],
  autumn: ['clear', 'clear', 'cloudy', 'rain', 'clear'],
  winter: ['snow', 'clear', 'snow', 'clear', 'cloudy'],
};
export const seasonOfDay = (d) => Math.floor((Math.max(1, d) - 1) / SEASON_DAYS) % 4;

export class Seasons {
  constructor(game) {
    this.game = game;
    this.i = 0;
    this.wave = -1;
    this.fest = new Festival(game);
    this.set(0, false);
  }
  get name() { return SEASONS[this.i]; }
  get dayOf() { return ((this.game.dayCount - 1) % SEASON_DAYS) + 1; }
  /* 切到某个季节;wave=true 时播放扩散动画 */
  set(i, wave = true, origin = null) {
    const prev = this.i;
    this.i = ((i % 4) + 4) % 4;
    const v = VEC[this.name];
    if (wave && prev !== this.i) {
      if (this.wave >= 0) WU.uSeasonA.value.copy(WU.uSeasonB.value); else WU.uSeasonA.value.set(...VEC[SEASONS[prev]]);
      WU.uSeasonB.value.set(...v);
      const p = origin || this.game.player || { x: 0, z: 0 };
      WU.uWave.value.set(p.x, p.z, 0.01, 9);
      this.wave = 0;
      this.game.audio?.sfx('season');
      events.emit('season', this.name);
    } else {
      WU.uSeasonA.value.set(...v); WU.uSeasonB.value.set(...v); WU.uWave.value.z = 1e5; this.wave = -1;
      if (prev !== this.i) events.emit('season', this.name, true);
    }
  }
  /* 新的一天:返回今天的天气 */
  newDay(day) {
    const s = seasonOfDay(day);
    if (s !== this.i) this.set(s, true);
    return pick(WEATHER[this.name]);
  }
  update(dt) {
    const g = this.game, sky = g.sky;
    if (this.wave >= 0) {
      this.wave += dt;
      const r = 2 + Math.pow(this.wave, 1.55) * 6.2;
      WU.uWave.value.z = r;
      // 波浪前沿的闪光
      const w = WU.uWave.value, f = g.rig.target;
      for (let k = 0; k < 5; k++) {
        const a = Math.random() * TAU, x = w.x + Math.cos(a) * r, z = w.y + Math.sin(a) * r;
        if (Math.hypot(x - f.x, z - f.z) > 26) continue;
        const c = { spring: 0xffb8d8, summer: 0xfff0a0, autumn: 0xffb050, winter: 0xe8f4ff }[this.name];
        g.fx.sparkle(x, 0.4 + Math.random() * 1.8, z, c, 1, 0.6);
      }
      if (r > 235) { WU.uSeasonA.value.copy(WU.uSeasonB.value); WU.uWave.value.z = 1e5; this.wave = -1; }
    }
    const k = 1 - Math.exp(-dt * 0.5);
    sky.leafAmt += ((this.name === 'autumn' ? 0.6 : 0) - sky.leafAmt) * k;
    sky.petalAmt += ((this.name === 'spring' ? 0.42 : 0) - sky.petalAmt) * k;
    sky.auroraTarget = this.name === 'winter' ? 1 : 0;
    g.post.setLook(g.photo?.look || LOOKS[this.name], g.photo?.look ? 0.2 : k);
    if (g.mode === 'farm') this.fest.update(dt);
  }
}

/* ======================= 节日 ======================= */
const FW_COL = [[1, 0.25, 0.2], [1, 0.75, 0.25], [0.35, 1, 0.45], [0.35, 0.65, 1], [0.9, 0.4, 1], [1, 0.5, 0.75], [1, 0.95, 0.8]];
class Festival {
  constructor(game) {
    this.game = game;
    this.kind = null;
    this.t = 0; this.shells = []; this.next = 0;
    this.buildLanterns();
  }
  /* 今晚是否过节 */
  due() { const g = this.game; return g.state === 'play' && g.seasons.dayOf === SEASON_DAYS && g.sky.t > 0.80 && g.sky.t < 0.985; }
  start(kind) {
    this.kind = kind; this.t = 0; this.next = 0;
    events.emit('festival', kind, this.game.seasons.name);
  }
  stop() { this.kind = null; }
  update(dt) {
    const g = this.game;
    if (!this.kind && this.due()) this.start(g.seasons.i % 2 ? 'fireworks' : 'lanterns');
    else if (this.kind && !this.manual && !this.due()) this.stop();
    if (this.manual && this.kind) { this.manual -= dt; if (this.manual <= 0) { this.manual = 0; this.stop(); } }
    this.t += dt;
    if (this.kind === 'fireworks') {
      this.next -= dt;
      if (this.next <= 0) { this.next = rnd(0.35, 1.5); const n = Math.random() < 0.18 ? 4 : 1; for (let i = 0; i < n; i++) this.launch(); }
    }
    this.updateShells(dt);
    this.updateLanterns(dt);
  }
  /* 从地面某点发射一枚(烟花筒也用它) */
  launch(x = rnd(-24, 24), z = rnd(30, 50), hi = rnd(13, 22)) {
    const T = 1.15 + hi * 0.022;
    this.shells.push({ x, y: 0.5, z, vx: rnd(-0.8, 0.8), vz: rnd(-0.6, 0.6), vy: (hi + 0.5 * 9 * T * T) / T, t: 0, T, c: pick(FW_COL), c2: pick(FW_COL), kind: pick(['ball', 'ball', 'willow', 'ring', 'heart', 'double']) });
    this.game.audio.sfx('fwUp', 0.5);
  }
  updateShells(dt) {
    const fx = this.game.fx;
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.t += dt; s.vy -= 9 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      fx.add.add({ p: [s.x, s.y, s.z], v: [rnd(-0.2, 0.2), -1, rnd(-0.2, 0.2)], life: 0.5, s0: 0.22, s1: 0.03, c0: [3, 2, 1, 1], c1: [1.5, 0.5, 0.1, 0], spr: SPR.soft });
      if (s.t >= s.T) { this.burst(s); this.shells.splice(i, 1); }
    }
  }
  burst(s) {
    const fx = this.game.fx, N = s.kind === 'willow' ? 90 : 120;
    /* 每颗星带几个稍慢、更暗的残影,连成拖尾 */
    const put = (vx, vy, vz, c, life, grav, drag, size = 0.34) => {
      const lf = life * rnd(0.85, 1.12);
      for (let e = 0; e < 5; e++) {
        const q = 1 - e * 0.038, h = 1.75 * Math.pow(0.66, e) + (e ? 0 : 0.35);
        fx.add.add({ p: [s.x, s.y, s.z], v: [vx * q, vy * q, vz * q], life: lf * (1 - e * 0.07), s0: size * (1 - e * 0.13), s1: 0.06,
          c0: [c[0] * h + (e ? 0 : 0.18), c[1] * h + (e ? 0 : 0.18), c[2] * h + (e ? 0 : 0.18), 1], c1: [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0], spr: SPR.soft, grav, drag });
      }
    };
    for (let i = 0; i < N; i++) {
      const u = 1 - (2 * (i + 0.5)) / N, a = i * 2.39996, q = Math.sqrt(1 - u * u);
      const d = [Math.cos(a) * q, u, Math.sin(a) * q];
      if (s.kind === 'ring') { const b = (i / N) * TAU; put(Math.cos(b) * 12, Math.sin(b) * 12, Math.sin(b) * 3, s.c, 1.7, 2.2, 1.5); if (i % 3 === 0) put(d[0] * 4.5, d[1] * 4.5, d[2] * 4.5, s.c2, 1.4, 2, 1.4); }
      else if (s.kind === 'heart') { const b = (i / N) * TAU, x = 16 * Math.sin(b) ** 3, y = 13 * Math.cos(b) - 5 * Math.cos(2 * b) - 2 * Math.cos(3 * b) - Math.cos(4 * b); put(-x * 0.66, y * 0.66 + 1, rnd(-0.6, 0.6), [1, 0.16, 0.34], 2.0, 1.6, 1.35); }
      else if (s.kind === 'willow') { const sp = rnd(7, 10); put(d[0] * sp, d[1] * sp + 2, d[2] * sp, [1, 0.58, 0.16], 3.0, 3.6, 1.05, 0.3); }
      else { const sp = s.kind === 'double' && i % 2 ? 7 : 13.5; put(d[0] * sp, d[1] * sp, d[2] * sp, s.kind === 'double' && i % 2 ? s.c2 : s.c, 1.8, 2.6, 1.55); }
    }
    fx.add.add({ p: [s.x, s.y, s.z], v: [0, 0, 0], life: 0.35, s0: 9, s1: 5, c0: [s.c[0] * 0.022, s.c[1] * 0.022, s.c[2] * 0.022, 0.6], c1: [0, 0, 0, 0], spr: SPR.soft });
    this.game.sky.flash = Math.max(this.game.sky.flash, 0.28);
    const d = Math.hypot(s.x - this.game.player.x, s.y, s.z - this.game.player.z);
    this.game.audio.sfx('fwBoom', clamp(1.4 - d / 45, 0.3, 1));
  }
  /* 天灯 */
  buildLanterns() {
    const n = (this.ln = 110), geo = new THREE.CylinderGeometry(0.30, 0.21, 0.62, 10, 3, true), cap = new THREE.CircleGeometry(0.30, 10).rotateX(-Math.PI / 2);
    const col = [], P0 = geo.attributes.position;
    for (let i = 0; i < P0.count; i++) { const k = 1 - (P0.getY(i) + 0.31) / 0.62; col.push(1.15 + 1.9 * k * k, 0.34 + 0.72 * k * k, 0.06 + 0.13 * k * k); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.lmesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.96, depthWrite: true }), n);
    this.lmesh.frustumCulled = false; this.lmesh.visible = false; this.lmesh.layers.set(LAYER_OVER); this.lmesh.renderOrder = 4;
    this.game.scene.add(this.lmesh);
    const rng = mulberry32(5);
    this.ls = Array.from({ length: n }, () => ({ x: (rng() - 0.5) * 70, z: (rng() - 0.35) * 80, d: rng() * 75, v: 0.55 + rng() * 0.35, p: rng() * 9, s: 0.8 + rng() * 0.6 }));
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._s = new THREE.Vector3(); this._p = new THREE.Vector3();
    this.lk = 0;
  }
  updateLanterns(dt) {
    const on = this.kind === 'lanterns';
    if (on) { if (this.lk <= 0) this.lt = 0; this.lk = 1; this.lt += dt; }
    if (this.lk <= 0) return;
    if (!on) { this.lk -= dt * 0.12; this.lt += dt; }
    this.lmesh.visible = this.lk > 0;
    this.ls.forEach((l, i) => {
      const a = this.lt - l.d * 0.32;
      const life = 62, t = a % life, y = t * l.v, vis = a > 0 ? clamp(t * 1.5, 0, 1) * clamp((life - t) * 0.12, 0, 1) * clamp(this.lk * 3, 0, 1) : 0;
      this._p.set(l.x + Math.sin(t * 0.3 + l.p) * 1.2 + t * 0.16, 0.5 + y, l.z + Math.cos(t * 0.24 + l.p) * 1.2);
      this._e.set(Math.sin(t * 0.9 + l.p) * 0.08, l.p, Math.cos(t * 0.8 + l.p) * 0.08);
      this._m.compose(this._p, this._q.setFromEuler(this._e), this._s.setScalar(l.s * vis * (0.96 + Math.sin(t * 9 + l.p) * 0.04)));
      this.lmesh.setMatrixAt(i, this._m);
    });
    this.lmesh.instanceMatrix.needsUpdate = true;
  }
}
