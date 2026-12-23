/* ============================================================
   载具:拖拉机(开着就能干活,一次三行)与热气球(飞出去看世界)
   ============================================================ */
import * as THREE from 'three';
import { Model, shade } from '../gfx/builder.js';
import { MAT, glowMat } from '../gfx/materials.js';
import { P, events } from './state.js';
import { cx, cz, toCell, inB, idx } from './world.js';
import { clamp, damp, angleDiff, lerp, rnd, TAU, hash2 } from '../core/util.js';
import { SPR } from '../gfx/fx.js';

export const VEHICLES = {
  balloon: { name: { zh: '热气球', en: 'Hot-Air Balloon' }, level: 4, cost: 900, desc: { zh: '升空俯瞰整座山谷,村庄、湖面、雪山都看得见。', en: 'Rise above the valley: village, lake and mountains.' } },
  tractor: { name: { zh: '拖拉机', en: 'Tractor' }, level: 6, cost: 2400, desc: { zh: '边开边干活:选什么工具,就按三行宽自动翻地、播种、浇水、收割。', en: 'Drive to work a 3-wide strip with whichever tool you hold.' } },
};
const mesh = (m, mat = MAT.solid()) => { const o = new THREE.Mesh(m.build(), mat); o.castShadow = o.receiveShadow = true; const g = new THREE.Group(); g.add(o); const gl = m.buildGlow(); if (gl) g.add(new THREE.Mesh(gl, glowMat())); return g; };

/* ---------------- 模型 ---------------- */
function wheel(r, w, hub, n) {
  const m = new Model();
  m.cyl(r * 0.94, r * 0.94, w, { r: [0, 0, Math.PI / 2], mid: true, c: 0x22242a, seg: 22 });
  m.cyl(r * 0.60, r * 0.60, w * 1.06, { r: [0, 0, Math.PI / 2], mid: true, c: hub, seg: 18 });
  m.cyl(r * 0.20, r * 0.24, w * 1.22, { r: [0, 0, Math.PI / 2], mid: true, c: shade(hub, 0.7), seg: 10 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; m.cyl(r * 0.05, r * 0.05, w * 1.14, { p: [0, Math.sin(a) * r * 0.40, Math.cos(a) * r * 0.40], r: [0, 0, Math.PI / 2], mid: true, c: 0x3a3c42, seg: 6 }); }
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = ((i + (s > 0 ? 0.5 : 0)) / n) * TAU; m.box(w * 0.56, r * 0.12, r * 0.14, { p: [s * w * 0.24, Math.sin(a) * r * 0.96, Math.cos(a) * r * 0.96], r: [-a + Math.PI / 2, s * 0.35, 0], mid: true, c: 0x2c2e34 }); }
  return mesh(m);
}
function tractorModel() {
  const R = 0xc8382c, Y = 0xf0b92e, D = 0x33363c, m = new Model();
  m.rbox(0.44, 0.22, 1.55, 0.04, { p: [0, 0.42, 0.12], c: D });
  m.rbox(0.56, 0.42, 0.98, 0.10, { p: [0, 0.60, 0.58], c: R, c2: shade(R, 1.18) });
  m.rbox(0.50, 0.08, 0.90, 0.04, { p: [0, 1.0, 0.56], c: shade(R, 1.1) });
  m.box(0.42, 0.32, 0.05, { p: [0, 0.64, 1.07], c: 0x24262b });
  for (let i = 0; i < 5; i++) m.box(0.40, 0.02, 0.07, { p: [0, 0.68 + i * 0.055, 1.07], c: 0x8a8e96 });
  [-1, 1].forEach((s) => { m.cyl(0.075, 0.075, 0.07, { p: [s * 0.20, 0.96, 1.08], r: [Math.PI / 2, 0, 0], mid: true, c: 0x50545c, seg: 12 }); m.cyl(0.058, 0.058, 0.09, { p: [s * 0.20, 0.96, 1.085], r: [Math.PI / 2, 0, 0], mid: true, c: 0xfff0c0, glow: true, seg: 12 }); m.box(0.012, 0.06, 0.8, { p: [s * 0.286, 0.80, 0.58], c: Y }); });
  // 排气管
  m.cyl(0.035, 0.035, 0.55, { p: [0.19, 1.02, 0.78], c: 0x55595f, seg: 10 }); m.cyl(0.05, 0.05, 0.22, { p: [0.19, 1.14, 0.78], c: 0x44474d, seg: 10 });
  // 挡泥板
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const a = 0.25 + (i / 6) * 2.3; m.rbox(0.34, 0.05, 0.27, 0.02, { p: [s * 0.52, 0.52 + Math.sin(a) * 0.62, -0.38 + Math.cos(a) * 0.62], r: [Math.PI / 2 - a, 0, 0], c: R }); }
  // 座椅 / 方向盘 / 顶棚
  m.rbox(0.40, 0.10, 0.36, 0.04, { p: [0, 0.80, -0.42], c: 0x3a2c26 }); m.rbox(0.40, 0.40, 0.09, 0.04, { p: [0, 0.86, -0.62], r: [-0.12, 0, 0], c: 0x3a2c26 });
  m.cyl(0.02, 0.02, 0.36, { p: [0, 0.86, 0.10], r: [-0.55, 0, 0], c: D, seg: 6 }); m.torus(0.15, 0.018, { p: [0, 1.17, -0.08], r: [0.95, 0, 0], c: 0x1e2024, seg: 18 });
  for (const sx of [-1, 1]) for (const z of [-0.74, 0.12]) m.cyl(0.022, 0.022, 1.12, { p: [sx * 0.40, 0.94, z], c: D, seg: 6 });
  m.rbox(1.00, 0.06, 1.12, 0.03, { p: [0, 2.04, -0.31], c: R, c2: shade(R, 1.15) }); m.rbox(0.86, 0.04, 0.98, 0.02, { p: [0, 2.09, -0.31], c: Y });
  // 后牵引架
  m.box(0.10, 0.08, 0.62, { p: [0, 0.36, -0.90], c: D });
  return mesh(m);
}
/* 作业机具:hoe 圆盘犁 / seed 播种机 / can 喷灌 / hand 收割 / fert 撒肥 */
function implementModel(kind) {
  const m = new Model(), Y = 0xe8ac28, D = 0x3a3d44;
  m.box(3.0, 0.09, 0.12, { p: [0, 0.42, 0], c: Y }); m.box(3.0, 0.07, 0.10, { p: [0, 0.42, -0.30], c: Y });
  [-1.1, 0, 1.1].forEach((x) => m.box(0.08, 0.07, 0.36, { p: [x, 0.42, -0.15], c: Y }));
  if (kind === 'seed' || kind === 'fert') {
    [-1, 0, 1].forEach((x) => { m.lathe([[0.05, 0], [0.12, 0.08], [0.30, 0.34], [0.30, 0.46], [0, 0.46]], { p: [x, 0.46, -0.12], c: kind === 'seed' ? 0x3f8a54 : 0x8a6a4a, seg: 14 }); m.cyl(0.03, 0.03, 0.40, { p: [x, 0.08, -0.12], c: D, seg: 6 }); });
  } else if (kind === 'can') {
    m.cyl(0.30, 0.30, 1.5, { p: [0, 0.80, -0.12], r: [0, 0, Math.PI / 2], mid: true, c: 0x4a90c8, c2: 0x7ab8e8, seg: 18 });
    for (let i = 0; i < 9; i++) m.cone(0.045, 0.11, { p: [-1.4 + i * 0.35, 0.30, -0.12], r: [Math.PI, 0, 0], c: 0x9aa4ae, seg: 8 });
  } else if (kind === 'hand') { m.rbox(2.9, 0.62, 0.06, 0.02, { p: [0, 0.44, -0.44], c: 0xc8382c }); [-1.45, 1.45].forEach((x) => m.rbox(0.05, 0.62, 0.5, 0.02, { p: [x, 0.40, -0.22], c: 0xc8382c })); }
  return mesh(m);
}
function rotorModel(kind) {
  const m = new Model();
  if (kind === 'hand') { m.cyl(0.05, 0.05, 2.8, { r: [0, 0, Math.PI / 2], mid: true, c: 0x3a3d44, seg: 8 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; m.box(2.75, 0.03, 0.07, { p: [0, Math.sin(a) * 0.28, Math.cos(a) * 0.28], r: [-a, 0, 0], mid: true, c: 0xe8ac28 }); for (let k = 0; k < 9; k++) m.box(0.02, 0.02, 0.30, { p: [-1.3 + k * 0.325, Math.sin(a) * 0.15, Math.cos(a) * 0.15], r: [-a, 0, 0], mid: true, c: 0x6a6e76 }); } }
  else for (let i = 0; i < 10; i++) { const x = -1.35 + i * 0.3; m.cyl(0.24, 0.24, 0.02, { p: [x, 0, 0], r: [0, 0.22, Math.PI / 2], mid: true, c: 0x9aa0a8, seg: 16 }); m.cyl(0.07, 0.07, 0.05, { p: [x, 0, 0], r: [0, 0.22, Math.PI / 2], mid: true, c: 0x4a4d54, seg: 8 }); m.box(0.03, 0.46, 0.03, { p: [x, 0, 0], r: [0, 0.22, 0], mid: true, c: 0x7a8088 }); }
  return mesh(m);
}
function balloonModel() {
  const cols = [0xd8483a, 0xf6ead0, 0xf0a530, 0xf6ead0].map((c) => new THREE.Color(c)), CR = new THREE.Color(0xfff4d8), TEAL = new THREE.Color(0x2f5f7a), pts = [];
  for (let i = 0; i <= 22; i++) { const t = i / 22; pts.push([0.5 + 1.85 * Math.pow(Math.sin((t * Math.PI) / 2), 0.92), t * 2.9]); }
  for (let i = 1; i <= 16; i++) { const q = (i / 16) * Math.PI / 2; pts.push([Math.max(0.01, 2.35 * Math.cos(q)), 2.9 + 2.15 * Math.sin(q)]); }
  // 逐面着色:16 瓣条纹 + 腰线菱形,边缘清晰;横向略鼓出瓣形
  const lg = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), 96), LP = lg.attributes.position;
  for (let i = 0; i < LP.count; i++) { const x = LP.getX(i), z = LP.getZ(i), g = 1 + Math.abs(Math.sin(Math.atan2(z, x) * 8)) * 0.028; LP.setX(i, x * g); LP.setZ(i, z * g); }
  lg.computeVertexNormals();
  const eg0 = lg.toNonIndexed(), EP = eg0.attributes.position, EC = new Float32Array(EP.count * 3);
  for (let f = 0; f < EP.count; f += 3) {
    let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { x += EP.getX(f + k) / 3; y += EP.getY(f + k) / 3; z += EP.getZ(f + k) / 3; }
    const a = ((Math.atan2(z, x) / TAU + 1) % 1) * 16; let c = cols[Math.floor(a) % 4];
    if (y > 2.35 && y < 3.25) c = y < 2.5 || y > 3.08 ? CR : TEAL;
    for (let k = 0; k < 3; k++) { EC[(f + k) * 3] = c.r; EC[(f + k) * 3 + 1] = c.g; EC[(f + k) * 3 + 2] = c.b; }
  }
  eg0.setAttribute('color', new THREE.BufferAttribute(EC, 3));
  const env = new Model(); env.add(eg0);
  const emat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, emissive: 0xff8a30, emissiveIntensity: 0 });
  const g = new THREE.Group(), eg = mesh(env, emat); eg.position.y = 2.35; g.add(eg);
  const b = new Model(), W = 0xa8743c;
  b.box(1.15, 0.10, 1.15, { p: [0, 0.06, 0], c: shade(W, 0.7) });
  for (const [x, z, r] of [[0, 0.56, 0], [0, -0.56, 0], [0.56, 0, Math.PI / 2], [-0.56, 0, Math.PI / 2]]) for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) { const u = -0.48 + j * 0.16; b.rbox(0.165, 0.115, 0.05, 0.015, { p: [r ? x : u, 0.12 + i * 0.105, r ? u : z + (((i + j) % 2) ? 0.012 : -0.012)], r: [0, r, 0], c: shade(W, 0.82 + ((i + j) % 2) * 0.22 + hash2(i, j, 5) * 0.1) }); }
  b.rbox(1.24, 0.10, 0.13, 0.04, { p: [0, 0.75, 0.57], c: 0x7a4a2a }); b.rbox(1.24, 0.10, 0.13, 0.04, { p: [0, 0.75, -0.57], c: 0x7a4a2a }); b.rbox(0.13, 0.10, 1.24, 0.04, { p: [0.57, 0.75, 0], c: 0x7a4a2a }); b.rbox(0.13, 0.10, 1.24, 0.04, { p: [-0.57, 0.75, 0], c: 0x7a4a2a });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.tube([[sx * 0.55, 0.8, sz * 0.55], [sx * 0.50, 1.7, sz * 0.50], [sx * 0.42, 2.5, sz * 0.42]], 0.018, { c: 0xd8c498, seg: 5, tseg: 4 }); b.ico(0.13, { p: [sx * 0.66, 0.45, sz * 0.30], s: [0.8, 1.3, 1], c: 0xc4a878, detail: 1 }); }
  b.cyl(0.14, 0.11, 0.24, { p: [0, 1.86, 0], c: 0x6a6e76, seg: 12 }); b.box(0.9, 0.03, 0.03, { p: [0, 1.88, 0], c: 0x50545c }); b.box(0.03, 0.03, 0.9, { p: [0, 1.88, 0], c: 0x50545c });
  g.add(mesh(b));
  return { g, emat };
}

/* ---------------- 管理器 ---------------- */
export class Vehicles {
  constructor(game) {
    this.game = game;
    this.list = {};
    this.riding = null;
    this.near = null;
  }
  owned(id) { return !!P.vehicles[id]; }
  preview(id) { if (id === 'balloon') return balloonModel().g; const t = new Tractor(this.game); t.setImplement('hand'); t.root.remove(t.head, t.head.target); return t.root; }
  buy(id) {
    const d = VEHICLES[id];
    if (this.owned(id)) return { ok: false };
    if (P.level < d.level) return { ok: false, reason: 'level', need: d.level };
    if (!P.spend(d.cost)) return { ok: false, reason: 'coins', need: d.cost };
    this.give(id);
    return { ok: true };
  }
  give(id, x, z) {
    const w = this.game.world, [fi, fj] = w.doorFront();
    if (x === undefined) { const [i, j] = this.spot(fi + (id === 'tractor' ? 3 : -3), fj + 3); x = cx(i); z = cz(j); }
    P.vehicles[id] = { x, z, yaw: 0.6 };
    this.sync();
    this.game.fx.confetti(x, 1.5, z, 40);
  }
  /* 找 3×3 的空地 */
  spot(i0, j0) {
    const w = this.game.world;
    for (let r = 0; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      let ok = true;
      for (let b = -1; b <= 1 && ok; b++) for (let a = -1; a <= 1; a++) if (w.isBlocked(i0 + di + a, j0 + dj + b) || w.soil[idx(i0 + di + a, j0 + dj + b)]) { ok = false; break; }
      if (ok) return [i0 + di, j0 + dj];
    }
    return w.nearestFree(i0, j0);
  }
  /* 根据存档数据创建/移除模型 */
  sync() {
    const sc = this.game.scene;
    for (const id of Object.keys(this.list)) if (!P.vehicles[id]) { sc.remove(this.list[id].root); delete this.list[id]; }
    for (const [id, d] of Object.entries(P.vehicles)) {
      if (!this.list[id]) { const v = id === 'tractor' ? new Tractor(this.game) : new Balloon(this.game); this.list[id] = v; sc.add(v.root); }
      const v = this.list[id];
      v.x = d.x; v.z = d.z; v.yaw = d.yaw || 0; v.y = 0; v.place();
    }
  }
  reset() { if (this.riding) this.exit(true); this.sync(); }
  store() { for (const [id, v] of Object.entries(this.list)) if (P.vehicles[id] && !(v.y > 0.1)) Object.assign(P.vehicles[id], { x: +v.x.toFixed(2), z: +v.z.toFixed(2), yaw: +v.yaw.toFixed(2) }); }
  setVisible(on) { for (const v of Object.values(this.list)) v.root.visible = on; }

  enter(id) {
    const v = this.list[id], g = this.game;
    if (!v || this.riding) return;
    g.player.cancel(); g.player.showTool('hand');
    this.riding = v;
    v.enter?.();
    g.rig.follow = true;
    g.audio.sfx('open');
    if (g.tool === 'build' || g.tool === 'rod' || g.tool === 'shovel') g.selectTool('hand');
    g.ui?.hint(g.t(id === 'tractor' ? 'hint.tractor' : 'hint.balloon'));
    clearTimeout(this._ht); this._ht = setTimeout(() => g.ui?.hint(null), 7000);
    P.bump(id === 'tractor' ? 'drive' : 'fly');
    events.emit('ride', id);
  }
  exit(force = false) {
    const v = this.riding, g = this.game;
    if (!v) return;
    if (!force && v.canExit && !v.canExit()) return;
    this.riding = null;
    v.leave?.();
    const p = g.player, w = g.world;
    const [i, j] = w.nearestFree(clamp(toCell(v.x + Math.cos(v.yaw) * 1.4), 0, 39), clamp(toCell(v.z - Math.sin(v.yaw) * 1.4), 0, 39));
    p.groundY = 0; p.sleeping = false; p.farmer.stop();
    p.teleport(cx(i), cz(j));
    g.rig.offsetY = 0.6; g.rig.bounds = { x: 21, z: 21 };
    this.store();
    g.ui?.hint(null);
  }
  toggle() {
    if (this.riding) { this.exit(); return true; }
    if (this.near) { this.enter(this.near); return true; }
    return false;
  }
  update(dt, mv, sprint) {
    const g = this.game, p = g.player;
    this.near = null;
    if (!this.riding && g.mode === 'farm') for (const [id, v] of Object.entries(this.list)) if (Math.hypot(v.x - p.x, v.z - p.z) < 2.3) this.near = id;
    for (const v of Object.values(this.list)) v.update(dt, v === this.riding ? mv : null, sprint);
    if (this.riding) {
      const s = this.riding.seat();
      p.x = this.riding.x; p.z = this.riding.z; p.vx = p.vz = p.speed = 0; p.yaw = p.yawGoal = this.riding.yaw;
      p.group.position.set(s[0], s[1], s[2]); p.farmer.group.rotation.y = this.riding.yaw;
      p.farmer.update(dt, 0);
      this.riding.pose?.(p.farmer);
    }
  }
}

class Tractor {
  constructor(game) {
    this.game = game; this.id = 'tractor';
    this.x = 0; this.z = 0; this.y = 0; this.yaw = 0; this.speed = 0; this.steer = 0; this.dist = 0; this.shake = 0;
    this.root = new THREE.Group();
    this.body = tractorModel(); this.root.add(this.body);
    this.w = [];
    for (const [x, z, r, w, front] of [[-0.55, -0.38, 0.56, 0.30, 0], [0.55, -0.38, 0.56, 0.30, 0], [-0.42, 0.80, 0.33, 0.19, 1], [0.42, 0.80, 0.33, 0.19, 1]]) {
      const st = new THREE.Group(), sp = wheel(r, w, 0xf0b92e, front ? 11 : 15); st.position.set(x, r, z); st.add(sp); this.root.add(st); this.w.push({ st, sp, r, front });
    }
    this.imp = new THREE.Group(); this.imp.position.set(0, 0, -1.35); this.root.add(this.imp);
    this.head = new THREE.SpotLight(0xffe6b0, 0, 16, 0.55, 0.6, 1.3);
    this.head.position.set(0, 1.0, 1.1); this.head.target.position.set(0, 0, 7); this.root.add(this.head, this.head.target);
    this.last = [null, null, null]; this.implT = null; this.lift = 0.35;
  }
  place() { this.root.position.set(this.x, 0, this.z); this.root.rotation.y = this.yaw; }
  seat() { return [this.x - Math.sin(this.yaw) * 0.40, 0.46 + this.bob(), this.z - Math.cos(this.yaw) * 0.40]; }
  bob() { return Math.sin(performance.now() * 0.045) * 0.006 * (this.on ? 1 : 0); }
  pose(f) { f.legL.rotation.x = f.legR.rotation.x = -1.35; f.armL.rotation.set(-1.15, 0, 0.12 - this.steer * 0.25); f.armR.rotation.set(-1.15, 0, -0.12 - this.steer * 0.25); }
  enter() { this.on = true; this.game.audio.engine(true); }
  leave() { this.on = false; this.speed = 0; this.game.audio.engine(false); }
  setImplement(tool) {
    const k = { hoe: 'hoe', clear: 'hoe', seed: 'seed', can: 'can', hand: 'hand', fert: 'fert' }[tool] || 'hoe';
    if (this.implT === k) return;
    this.implT = k;
    this.imp.clear();
    this.imp.add(implementModel(k));
    this.rot = rotorModel(k); this.rot.position.set(0, k === 'hand' ? 0.42 : 0.22, k === 'hand' ? -0.12 : -0.14); if (k !== 'can') this.imp.add(this.rot);
    if (this.on) this.game.fx.sparkle(this.x - Math.sin(this.yaw) * 1.4, 0.7, this.z - Math.cos(this.yaw) * 1.4, 0xffe680, 6, 0.9);
  }
  hit(x, z) {
    const w = this.game.world, r = 0.62;
    for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, 0]]) if (w.isBlocked(toCell(x + a), toCell(z + b))) return [toCell(x + a), toCell(z + b)];
    return null;
  }
  update(dt, mv, sprint) {
    const g = this.game, w = g.world, fx = g.fx;
    this.head.intensity = this.on ? 26 * g.sky.night : 0;
    if (!mv) { this.place(); return; }
    this.setImplement(g.tool);
    const L = Math.hypot(mv.x, mv.z);
    let thr = 0, st = 0;
    if (L > 0.05) {
      const d = angleDiff(this.yaw, Math.atan2(mv.x, mv.z));
      if (Math.abs(d) > 2.35 && this.speed < 1.2) { thr = -0.5; st = clamp(angleDiff(this.yaw + Math.PI, Math.atan2(mv.x, mv.z)) * 1.6, -1, 1); }
      else { thr = Math.max(0.45, Math.cos(d)); st = clamp(d * 1.7, -1, 1); }
    }
    const max = sprint ? 6.4 : 4.4;
    this.speed = damp(this.speed, thr * max, thr ? 2.4 : 3.6, dt);
    this.steer = damp(this.steer, st, 9, dt);
    const turn = Math.min(1, Math.abs(this.speed) / 1.6);
    this.yaw += this.steer * turn * 1.95 * dt;
    const sx = Math.sin(this.yaw), cz_ = Math.cos(this.yaw);
    let nx = this.x + sx * this.speed * dt, nz = this.z + cz_ * this.speed * dt;
    const h = this.hit(this.x, this.z) ? null : this.hit(nx, nz);      // 已经压在障碍上时放行,好开出来
    if (h) {
      const e = w.entityAt(h[0], h[1]);
      if (e && e.kind === 'wild' && w.owned[idx(h[0], h[1])]) {      // 直接碾过杂物
        this._cr = (this._cr || 0) - dt;
        if (this._cr <= 0) { this._cr = 0.12; w.clearWild(h[0], h[1]); this.shake = 0.25; }
        this.speed *= 1 - dt * 4;
      } else if (!this.hit(nx, this.z)) { nz = this.z; this.speed *= 1 - dt * 3; }
      else if (!this.hit(this.x, nz)) { nx = this.x; this.speed *= 1 - dt * 3; }
      else { nx = this.x; nz = this.z; if (Math.abs(this.speed) > 1.5) { g.audio.sfx('place'); this.shake = 0.2; } this.speed *= -0.25; }
    }
    this.x = nx; this.z = nz;
    this.dist += this.speed * dt;
    this.work(dt);
    // 动画
    const mov = Math.abs(this.speed);
    this.shake = Math.max(0, this.shake - dt);
    this.body.rotation.z = Math.sin(this.dist * 5) * 0.012 * Math.min(1, mov) - this.steer * 0.03 * turn;
    this.body.rotation.x = -(thr * max - this.speed) * 0.006 + Math.sin(performance.now() * 0.05) * (0.002 + this.shake * 0.05);
    this.body.position.y = this.bob() + Math.abs(Math.sin(this.dist * 6)) * 0.018 * Math.min(1, mov);
    for (const o of this.w) { o.sp.rotation.x = this.dist / o.r; if (o.front) o.st.rotation.y = this.steer * 0.5; }
    if (this.rot) this.rot.rotation.x += dt * (this.implT === 'hand' ? 7 : 5) * Math.min(1.3, mov);
    this.lift = damp(this.lift, mov > 0.3 ? 0 : 0.18, 6, dt); this.imp.position.y = this.lift;
    this.place();
    g.audio.engineRpm(0.25 + mov / 6);
    // 尾气与尘土
    this._ex = (this._ex || 0) - dt;
    if (this._ex <= 0) {
      this._ex = 0.11;
      const ex = this.x + sx * 0.78 + cz_ * 0.19, ez = this.z + cz_ * 0.78 - sx * 0.19;
      fx.norm.add({ p: [ex, 1.62, ez], v: [rnd(-0.1, 0.1), 1.1, rnd(-0.1, 0.1)], life: 1.0, s0: 0.10, s1: 0.5, c0: [0.35, 0.35, 0.37, 0.35 + mov * 0.05], c1: [0.6, 0.6, 0.62, 0], spr: SPR.smoke, rot: rnd(0, 6) });
      if (mov > 1.2) for (const s of [-1, 1]) fx.dust(this.x - sx * 0.6 + cz_ * 0.55 * s, this.z - cz_ * 0.6 - sx * 0.55 * s, 1, g.seasons.name === 'winter' ? 0xf0f4fa : 0xa89070);
    }
  }
  work(dt) {
    if (this.speed < 0.25) return;
    const g = this.game, w = g.world, A = g.actions, tool = g.tool === 'clear' ? 'clear' : { hoe: 1, seed: 1, can: 1, hand: 1, fert: 1 }[g.tool] ? g.tool : null;
    if (!tool) return;
    A._seed = P.selected.seed;
    const sx = Math.sin(this.yaw), c = Math.cos(this.yaw);
    for (let k = 0; k < 3; k++) {
      const lat = k - 1, x = this.x - sx * 1.45 + c * lat, z = this.z - c * 1.45 - sx * lat, i = toCell(x), j = toCell(z);
      if (tool === 'can' && Math.random() < 0.8) g.fx.norm.add({ p: [x + rnd(-0.5, 0.5), 0.35, z + rnd(-0.5, 0.5)], v: [rnd(-0.3, 0.3), -0.4, rnd(-0.3, 0.3)], life: 0.35, s0: 0.10, s1: 0.05, c0: [0.62, 0.85, 1, 0.9], c1: [0.8, 0.95, 1, 0.2], spr: SPR.drop, grav: 6 });
      const n = inB(i, j) ? idx(i, j) : -1;
      if (n < 0 || this.last[k] === n) continue;
      this.last[k] = n;
      if (!A.valid(tool, i, j)) continue;
      let r = null;
      if (tool === 'hoe') r = w.till(i, j); else if (tool === 'seed') r = w.plant(P.selected.seed, i, j); else if (tool === 'can') r = w.water(i, j);
      else if (tool === 'hand') r = w.harvest(i, j); else if (tool === 'fert') r = w.fertilize(i, j); else r = w.clearWild(i, j);
      if (r?.reason && performance.now() - (this._warn || 0) > 2500) { this._warn = performance.now(); A.reportFail(r); }
    }
  }
}

class Balloon {
  constructor(game) {
    this.game = game; this.id = 'balloon';
    const m = balloonModel(); this.root = m.g; this.emat = m.emat;
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.vx = this.vy = this.vz = 0; this.burn = 0; this.t = 0;
  }
  place() { this.root.position.set(this.x, this.y, this.z); this.root.rotation.y = this.yaw; }
  seat() { return [this.x, this.y + 0.16, this.z]; }
  pose(f) { f.armR.rotation.set(this.burn > 0.3 ? -2.9 : -0.5, 0, -0.2); f.armL.rotation.set(-0.5, 0, 0.2); }
  ground(x = this.x, z = this.z) { return Math.max(this.game.terrain.heightAt(clamp(x, -188, 188), clamp(z, -188, 188)), -0.9); }
  enter() { const r = this.game.rig; this.auto = false; this.vy = 2.2; this._pd = [r.distGoal, r.pitchGoal]; r.bounds = { x: 170, z: 170 }; r.distGoal = 19; r.pitchGoal = 0.42; r.maxDist = 46; }
  leave() { const r = this.game.rig; r.maxDist = 36; if (this._pd) { r.distGoal = this._pd[0]; r.pitchGoal = this._pd[1]; } this.vx = this.vy = this.vz = 0; this.y = 0; this.place(); }
  onFarm() { const i = toCell(this.x), j = toCell(this.z); return inB(i, j) && !this.game.world.isBlocked(i, j); }
  canExit() {
    if (this.y - this.ground() < 0.25 && this.onFarm()) return true;
    this.auto = !this.auto; this.game.ui?.toast(this.game.t(this.auto ? 'toast.autoLand' : 'toast.manual'), 'info');
    return false;
  }
  update(dt, mv, sprint) {
    this.t += dt;
    const g = this.game, night = g.sky.night;
    this.burn = damp(this.burn, 0, 3.5, dt);
    if (mv) {
      const k = g.controls.keys, gp = g.controls.gamepad(), up = k.has(' ') || gp?.buttons[0]?.pressed, dn = k.has('control') || k.has('c') || gp?.buttons[1]?.pressed;
      let ax = mv.x, az = mv.z, ay = up ? 1 : dn ? -1 : 0;
      if (this.auto) {
        const [fi, fj] = this.home ||= g.vehicles.spot(...g.world.doorFront().map((v, n) => v + (n ? 3 : -3)));
        const dx = cx(fi) - this.x, dz = cz(fj) - this.z, d = Math.hypot(dx, dz);
        ax = d > 0.3 ? dx / Math.max(d, 4) : 0; az = d > 0.3 ? dz / Math.max(d, 4) : 0;
        const gh = this.ground(this.x + dx / Math.max(d, 1) * 5, this.z + dz / Math.max(d, 1) * 5);
        ay = d > 3 ? clamp((gh + 9 - this.y) * 0.4, -1, 1) : -0.8;
        if (this.y < 0.3 && d < 1.2) { this.auto = false; this.home = null; g.vehicles.exit(true); return; }
      }
      if (ay > 0.1) { this.burn = 1; this._b = (this._b || 0) - dt; if (this._b <= 0) { this._b = 0.5; g.audio.sfx('burner', 0.5); } }
      const sp = sprint ? 13 : 7.5;
      this.vx = damp(this.vx, ax * sp, 0.9, dt); this.vz = damp(this.vz, az * sp, 0.9, dt); this.vy = damp(this.vy, ay * (ay > 0 ? 5 : 4.2), 1.1, dt);
      this.x = clamp(this.x + this.vx * dt, -165, 165); this.z = clamp(this.z + this.vz * dt, -165, 165);
      const gh = this.ground();
      this.y = Math.min(62, this.y + this.vy * dt);
      if (this.y < gh) { this.y = gh; if (this.vy < -2) g.fx.dust(this.x, this.z, 12); this.vy = Math.max(0, this.vy); const f = Math.exp(-dt * 6); this.vx *= f; this.vz *= f; }
      if (Math.hypot(this.vx, this.vz) > 0.6) this.yaw += angleDiff(this.yaw, Math.atan2(this.vx, this.vz)) * Math.min(1, dt * 0.8);
      g.rig.offsetY = this.y + 2.2;
    }
    const a = Math.min(1, (this.y - 0) * 0.4);
    this.root.rotation.z = Math.sin(this.t * 0.7) * 0.02 * a - this.vx * 0.008; this.root.rotation.x = Math.cos(this.t * 0.6) * 0.02 * a + this.vz * 0.008;
    this.emat.emissiveIntensity = night * 0.10 + this.burn * (0.10 + night * 0.55);
    if (this.burn > 0.25) for (let i = 0; i < 2; i++) g.fx.add.add({ p: [this.x + rnd(-0.05, 0.05), this.y + 2.1, this.z + rnd(-0.05, 0.05)], v: [this.vx, this.vy + rnd(3, 4.5), this.vz], life: rnd(0.18, 0.32), s0: 0.38, s1: 0.08, c0: [3.0, 1.6, 0.5, 0.9], c1: [2, 0.4, 0.1, 0], spr: SPR.soft });
    this.place();
  }
}
