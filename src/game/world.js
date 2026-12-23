/* ============================================================
   World —— 农场世界:40×40 格网、实体、生长模拟、工具动作、寻路、渲染同步
   坐标约定:格 (i,j),世界坐标 x = i - 20 + 0.5,z = j - 20 + 0.5
   实体运行时字段以下划线开头,不会存档。
   ============================================================ */
import * as THREE from 'three';
import {
  CROPS, FLOWERS, TREES, WILD, DECOR, PONDS, GRID, PARCEL, PARCELS_N, HOME_PARCEL, PARCEL_MAP,
  WET_TIME, FERT_COST, HOUSE_LEVELS, parcelCost, parcelLevel, GIANT, SEASON_GROW, SEASON_SELL,
} from './data.js';
import { P, events } from './state.js';
import { mulberry32, hash2, rnd, chance, clamp, lerp, TAU, easeOutBack, easeOutCubic, pick } from '../core/util.js';
import { HALF } from '../gfx/terrain.js';
import { DECOR_PARTS } from '../models/decor.js';
import { houseInfo } from '../models/buildings.js';

export { HALF };
export const idx = (i, j) => j * GRID + i;
export const inB = (i, j) => i >= 0 && j >= 0 && i < GRID && j < GRID;
export const cx = (i) => i - HALF + 0.5;
export const cz = (j) => j - HALF + 0.5;
export const toCell = (v) => Math.floor(v + HALF);

const ROTATED = (e) => (e.rot & 1 ? [e.d, e.w] : [e.w, e.d]);

export function cropStage(e) {
  const def = e.kind === 'flower' ? FLOWERS[e.type] : CROPS[e.type];
  const fr = e.age / def.grow;
  return fr >= 1 ? 3 : fr >= 0.5 ? 2 : fr >= 0.18 ? 1 : 0;
}
export function treeStage(e) {
  const def = TREES[e.type];
  const fr = e.age / def.grow;
  if (fr < 0.3) return 0;
  if (fr < 0.65) return 1;
  if (def.ornamental) return 2;
  return e.fr >= def.fruit && fr >= 1 ? 3 : 2;
}
/* 阶段内进度 0..1 → 用于连续放大 */
function stageProgress(fr, kind) {
  if (kind === 'tree') return fr < 0.3 ? fr / 0.3 : fr < 0.65 ? (fr - 0.3) / 0.35 : Math.min(1, (fr - 0.65) / 0.35);
  return fr < 0.18 ? fr / 0.18 : fr < 0.5 ? (fr - 0.18) / 0.32 : fr < 1 ? (fr - 0.5) / 0.5 : 1;
}

const WILD_MODEL = {
  bush: (e) => [`wild:bush:${e.variant % 3}`, 1.0],
  rock: (e) => [`wild:rock:${e.variant % 3}`, 1.0],
  boulder: (e) => [`wild:boulder:0`, 1.05],
  stump: (e) => [`wild:stump:${e.variant % 2}`, 1.0],
  log: (e) => [`wild:log:0`, 1.0],
  mushroom: (e) => [`wild:mushroom:${e.variant % 2}`, 1.0],
  fern: (e) => [`wild:fern:0`, 1.1],
  flowers: (e) => [`wild:wildflower:${e.variant % 5}`, 1.1],
  tree: (e) => [`tree:${['oak', 'oak', 'birch'][e.variant % 3]}:2`, 1.3 + (e.variant % 3) * 0.05],
  pinetree: (e) => ['tree:pine:2', 1.35 + (e.variant % 3) * 0.06],
};
const WILD_BLOCKS = { bush: true, rock: true, boulder: true, stump: true, log: true, mushroom: false, fern: false, flowers: false, tree: true, pinetree: true };

/* 路面底色(sRGB)与占多格但脚下仍长草的物件 */
const PAINT = { path_dirt: [150, 112, 72], path_gravel: [142, 140, 138], path_sand: [226, 204, 150], path_cobble: [112, 104, 94], path_wood: [96, 72, 48], path_stone: [128, 124, 118], path_brick: [122, 88, 70] };
const OPEN_DECOR = { bench: 1, swing: 1, tent: 1, picnic: 1, parasol: 1, rockery: 1 };

let _uid = 1;

export class World {
  constructor(ctx) {
    this.ctx = ctx;   // { terrain, water, fx, audio, sky, layer, ground }
    const N = GRID * GRID;
    this.owned = new Uint8Array(N);
    this.soil = new Uint8Array(N);
    this.wet = new Float32Array(N);
    this.floor = new Uint8Array(N);       // 指向 floorIds 的下标
    this.floorIds = [null];
    this.occ = new Int32Array(N);
    this.blocked = new Uint8Array(N);
    this.entities = new Map();
    this.parcels = new Uint8Array(PARCELS_N * PARCELS_N);
    this.dirtyGround = true;
    this.dirtyEntities = true;
    this.blockedDirty = true;
    this.tufts = [];
    this.bubbleNear = true;
    this.time = 0;
    this.sprinklerT = 0;
    this.rainT = 0;
    this.house = null;
    this.signs = [];
    this.borderPosts = [];
    this.ctx.terrain.ownedFn = (i, j) => this.owned[idx(i, j)] === 1;
    this.ctx.terrain.typeFn = (i, j) => this.parcelType(Math.floor(i / PARCEL), Math.floor(j / PARCEL));
  }

  /* ---------------- 地块 ---------------- */
  parcelType(px, pz) {
    if (px === HOME_PARCEL[0] && pz === HOME_PARCEL[1]) return 'home';
    return PARCEL_MAP[pz]?.[px] || 'meadow';
  }
  parcelOf(i, j) { return [Math.floor(i / PARCEL), Math.floor(j / PARCEL)]; }
  parcelOwned(px, pz) { return this.parcels[pz * PARCELS_N + px] === 1; }
  parcelBuyable(px, pz) {
    if (this.parcelOwned(px, pz)) return false;
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => {
      const a = px + dx, b = pz + dz;
      return a >= 0 && b >= 0 && a < PARCELS_N && b < PARCELS_N && this.parcelOwned(a, b);
    });
  }
  setParcelOwned(px, pz, v) {
    this.parcels[pz * PARCELS_N + px] = v ? 1 : 0;
    for (let j = pz * PARCEL; j < (pz + 1) * PARCEL; j++) for (let i = px * PARCEL; i < (px + 1) * PARCEL; i++) this.owned[idx(i, j)] = v ? 1 : 0;
    this.blockedDirty = true;
    this.dirtyGround = true;
    this.dirtyEntities = true;
    this.rebuildBoundary();
  }
  buyParcel(px, pz) {
    if (!this.parcelBuyable(px, pz)) return { ok: false, reason: 'notAdjacent' };
    const cost = parcelCost(P.parcelsBought), lv = parcelLevel(P.parcelsBought);
    if (P.level < lv) return { ok: false, reason: 'level', need: lv };
    if (!P.spend(cost)) return { ok: false, reason: 'coins', need: cost };
    this.setParcelOwned(px, pz, true);
    P.parcelsBought++;
    P.bump('buyland');
    P.setStat('parcels', P.parcelsBought);
    this.ctx.terrain.recolor(-HALF + px * PARCEL - 2, -HALF + (px + 1) * PARCEL + 2, -HALF + pz * PARCEL - 2, -HALF + (pz + 1) * PARCEL + 2);
    const x = -HALF + px * PARCEL + PARCEL / 2, z = -HALF + pz * PARCEL + PARCEL / 2;
    this.ctx.fx.confetti(x, 2, z, 60);
    this.ctx.audio?.sfx('levelup');
    events.emit('parcelBought', px, pz);
    return { ok: true, cost };
  }
  rebuildBoundary() {
    this.borderPosts = [];
    this.signs = [];
    const set = new Map();
    const key = (a, b) => `${a},${b}`;
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      if (!this.owned[idx(i, j)]) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + dx, b = j + dz;
        if (!inB(a, b) || this.owned[idx(a, b)]) continue;
        set.set(key(2 * i + dx + 100, 2 * j + dz + 100), { i, j, dx, dz });
      }
    }
    for (const e of set.values()) {
      const x = cx(e.i) + e.dx * 0.5, z = cz(e.j) + e.dz * 0.5;
      let mask = 0;
      if (e.dx !== 0) { // 边沿 z 方向延伸
        if (set.has(key(2 * e.i + e.dx + 100, 2 * (e.j - 1) + e.dz + 100))) mask |= 1;
        if (set.has(key(2 * e.i + e.dx + 100, 2 * (e.j + 1) + e.dz + 100))) mask |= 4;
      } else {
        if (set.has(key(2 * (e.i - 1) + e.dx + 100, 2 * e.j + e.dz + 100))) mask |= 8;
        if (set.has(key(2 * (e.i + 1) + e.dx + 100, 2 * e.j + e.dz + 100))) mask |= 2;
      }
      this.borderPosts.push({ x, z, mask });
    }
    // 待售牌:放在可购买地块靠近已购地块的一侧中点
    for (let pz = 0; pz < PARCELS_N; pz++) for (let px = 0; px < PARCELS_N; px++) {
      if (!this.parcelBuyable(px, pz)) continue;
      // 找到朝向已购地块的方向
      for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const a = px + dx, b = pz + dz;
        if (a < 0 || b < 0 || a >= PARCELS_N || b >= PARCELS_N || !this.parcelOwned(a, b)) continue;
        const mx = -HALF + px * PARCEL + PARCEL / 2 + dx * (PARCEL / 2 - 0.6);
        const mz = -HALF + pz * PARCEL + PARCEL / 2 + dz * (PARCEL / 2 - 0.6);
        this.signs.push({ px, pz, x: mx, z: mz, ry: Math.atan2(dx, dz) });
        break;
      }
    }
  }

  /* ---------------- 实体 ---------------- */
  footprint(e) { return ROTATED(e); }
  center(e) {
    const [w, d] = ROTATED(e);
    return [e.x + w / 2 - HALF, e.z + d / 2 - HALF];
  }
  entityAt(i, j) {
    if (!inB(i, j)) return null;
    const id = this.occ[idx(i, j)];
    return id ? this.entities.get(id) : null;
  }
  blocksMove(e) {
    switch (e.kind) {
      case 'crop': case 'flower': return false;
      case 'tree': return true;
      case 'wild': return WILD_BLOCKS[e.type] !== false;
      case 'decor': return DECOR[e.type]?.block !== false;
      default: return true;
    }
  }
  addEntity(e) {
    e.id = e.id || _uid++;
    if (e.id >= _uid) _uid = e.id + 1;
    e.w = e.w || 1; e.d = e.d || 1; e.rot = e.rot || 0;
    this.entities.set(e.id, e);
    const [w, d] = ROTATED(e);
    for (let j = e.z; j < e.z + d; j++) for (let i = e.x; i < e.x + w; i++) if (inB(i, j)) this.occ[idx(i, j)] = e.id;
    e._pop = 0;
    this.blockedDirty = true;
    this.dirtyEntities = true;
    this.dirtyGround = true;
    if (e.kind === 'decor' && DECOR[e.type]?.auto) this.updateFenceMasks(e);
    if (e.kind === 'pond') this.setupPond(e);
    if (e.kind === 'house') this.house = e;
    return e;
  }
  removeEntity(e) {
    if (!this.entities.has(e.id)) return;
    this.entities.delete(e.id);
    const [w, d] = ROTATED(e);
    for (let j = e.z; j < e.z + d; j++) for (let i = e.x; i < e.x + w; i++) if (inB(i, j) && this.occ[idx(i, j)] === e.id) this.occ[idx(i, j)] = 0;
    this.blockedDirty = true;
    this.dirtyEntities = true;
    this.dirtyGround = true;
    if (e.kind === 'decor' && DECOR[e.type]?.auto) this.updateFenceMasks(e, true);
    if (e.kind === 'pond') this.teardownPond(e);
  }
  setupPond(e) {
    const [ccx, ccz] = this.center(e);
    const [w, d] = ROTATED(e);
    e._cx = ccx; e._cz = ccz;
    e._rx = w / 2 * 0.98; e._rz = d / 2 * 0.98;
    e._carve = this.ctx.terrain.carve(ccx, ccz, e._rx, e._rz, 0.5);
    this.ctx.water.addPond(e.id, ccx, ccz, e._rx * 0.94, e._rz * 0.94);
  }
  teardownPond(e) {
    if (e._carve) this.ctx.terrain.uncarve(e._carve);
    this.ctx.water.removePond(e.id);
  }

  /* 围栏连接 */
  isFence(i, j) {
    const e = this.entityAt(i, j);
    return !!(e && e.kind === 'decor' && DECOR[e.type]?.auto);
  }
  fenceMask(i, j) {
    return (this.isFence(i, j - 1) ? 1 : 0) | (this.isFence(i + 1, j) ? 2 : 0) | (this.isFence(i, j + 1) ? 4 : 0) | (this.isFence(i - 1, j) ? 8 : 0);
  }
  updateFenceMasks(e, removed = false) {
    const cells = [[e.x, e.z], [e.x, e.z - 1], [e.x + 1, e.z], [e.x, e.z + 1], [e.x - 1, e.z]];
    for (const [i, j] of cells) {
      const f = this.entityAt(i, j);
      if (f && f.kind === 'decor' && DECOR[f.type]?.auto) f._mask = this.fenceMask(f.x, f.z);
    }
  }

  /* ---------------- 阻挡 / 寻路 ---------------- */
  recomputeBlocked() {
    this.blocked.fill(0);
    for (const e of this.entities.values()) {
      if (!this.blocksMove(e)) continue;
      const [w, d] = ROTATED(e);
      for (let j = e.z; j < e.z + d; j++) for (let i = e.x; i < e.x + w; i++) if (inB(i, j)) this.blocked[idx(i, j)] = 1;
    }
    this.blockedDirty = false;
  }
  isBlocked(i, j) {
    if (!inB(i, j)) return true;
    if (this.blockedDirty) this.recomputeBlocked();
    return !!this.blocked[idx(i, j)] || !this.owned[idx(i, j)];
  }
  /* 家门入口格(房子正下方一格居中) */
  doorFront() {
    const h = this.house;
    const [w, d] = ROTATED(h);
    return [h.x + Math.floor((w - 1) / 2), h.z + d];
  }
  /* A* 寻路,返回格坐标路径(含起点),失败返回 null */
  findPath(si, sj, goalFn, maxIter = 2500) {
    if (this.blockedDirty) this.recomputeBlocked();
    const key = (i, j) => j * GRID + i;
    const open = [[0, si, sj]];
    const came = new Map(); const g = new Map();
    g.set(key(si, sj), 0);
    let it = 0;
    const goals = goalFn;
    const heur = (i, j) => goals.h ? goals.h(i, j) : 0;
    open[0][0] = heur(si, sj);
    const closed = new Set();
    while (open.length && it++ < maxIter) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [, ci, cj] = open.splice(bi, 1)[0];
      const ck = key(ci, cj);
      if (closed.has(ck)) continue;
      closed.add(ck);
      if (goals.test(ci, cj)) {
        const path = [[ci, cj]];
        let k = ck;
        while (came.has(k)) { const p = came.get(k); path.push([p % GRID, Math.floor(p / GRID)]); k = p; }
        return path.reverse();
      }
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (this.isBlocked(ni, nj)) continue;
        if (di && dj && (this.isBlocked(ci + di, cj) || this.isBlocked(ci, cj + dj))) continue;
        const nk = key(ni, nj);
        if (closed.has(nk)) continue;
        const ng = g.get(ck) + (di && dj ? 1.414 : 1);
        if (ng < (g.get(nk) ?? Infinity)) {
          g.set(nk, ng); came.set(nk, ck);
          open.push([ng + heur(ni, nj), ni, nj]);
        }
      }
    }
    return null;
  }
  pathTo(si, sj, ti, tj) {
    return this.findPath(si, sj, { test: (i, j) => i === ti && j === tj, h: (i, j) => Math.hypot(i - ti, j - tj) });
  }
  /* 走到目标格周围(欧氏距离 ≤ reach)的任一可站位置 */
  pathNear(si, sj, ti, tj, reach = 1.6) {
    return this.findPath(si, sj, { test: (i, j) => Math.hypot(i - ti, j - tj) <= reach, h: (i, j) => Math.max(0, Math.hypot(i - ti, j - tj) - reach) });
  }
  nearestFree(i, j) {
    for (let r = 0; r < 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      if (!this.isBlocked(i + di, j + dj)) return [i + di, j + dj];
    }
    return [i, j];
  }

  /* ---------------- 新游戏生成 ---------------- */
  generateNew(seed = 7) {
    this.clearAll();
    const rng = mulberry32(seed);
    P.reset();
    for (let pz = 0; pz < PARCELS_N; pz++) for (let px = 0; px < PARCELS_N; px++) this.parcels[pz * PARCELS_N + px] = 0;
    this.setParcelOwned(HOME_PARCEL[0], HOME_PARCEL[1], true);
    // 房子:家园地块北侧
    const hx = HOME_PARCEL[0] * PARCEL, hz = HOME_PARCEL[1] * PARCEL;
    const L = HOUSE_LEVELS[0];
    this.addEntity({ kind: 'house', type: 'house', x: hx + 2, z: hz + 0, w: L.w, d: L.d, level: 1 });
    // 门前小路
    const [fi, fj] = this.doorFront();
    for (let j = fj; j < hz + PARCEL; j++) for (let di = 0; di < 2; di++) this.setFloor(fi + di, j, 'path_dirt');
    // 家园点缀:邮箱 / 树 / 灌木
    this.addEntity({ kind: 'decor', type: 'mailbox', x: hx + 6, z: hz + 4, rot: 3 });
    this.addEntity({ kind: 'tree', type: 'oak', x: hx + 0, z: hz + 1, age: 9999, fr: 0 });
    this.addEntity({ kind: 'tree', type: 'apple', x: hx + 7, z: hz + 1, age: 9999, fr: 0 });
    this.addEntity({ kind: 'wild', type: 'bush', x: hx + 1, z: hz + 3, variant: 0 });
    this.addEntity({ kind: 'wild', type: 'flowers', x: hx + 6, z: hz + 3, variant: 1 });
    this.populateWild(rng);
    this.ctx.terrain.recolor();
    this.buildTufts(seed);
    this.rebuildBoundary();
    this.markAll();
  }

  populateWild(rng) {
    for (let pz = 0; pz < PARCELS_N; pz++) for (let px = 0; px < PARCELS_N; px++) {
      const type = this.parcelType(px, pz);
      if (type === 'home') continue;
      const x0 = px * PARCEL, z0 = pz * PARCEL;
      const free = (i, j) => inB(i, j) && !this.occ[idx(i, j)];
      const put = (kind, t, i, j, extra = {}) => { if (free(i, j)) this.addEntity({ kind, type: t, x: i, z: j, variant: Math.floor(rng() * 5), ...extra }); };
      // 湖畔:中央湖
      if (type === 'lake') {
        this.addEntity({ kind: 'pond', type: 'pond_l', x: x0 + 1, z: z0 + 1, w: 6, d: 6, natural: true, fish: [] });
      }
      if (type === 'orchard') {
        [[1, 1], [5, 1], [1, 5], [5, 5], [3, 3]].forEach(([a, b], k) => {
          const t = ['apple', 'pear', 'peach', 'orange', 'cherry'][k];
          put('tree', t, x0 + a, z0 + b, { age: 9999, fr: 0 });
        });
      }
      const density = { forest: 0.55, rocky: 0.4, meadow: 0.22, flowers: 0.5, lake: 0.25, orchard: 0.2 }[type] || 0.3;
      for (let j = 0; j < PARCEL; j++) for (let i = 0; i < PARCEL; i++) {
        const gi = x0 + i, gj = z0 + j;
        if (!free(gi, gj)) continue;
        if (rng() > density) continue;
        const r = rng();
        if (type === 'forest') {
          put('wild', r < 0.34 ? 'tree' : r < 0.6 ? 'pinetree' : r < 0.72 ? 'bush' : r < 0.8 ? 'stump' : r < 0.86 ? 'log' : r < 0.93 ? 'mushroom' : 'fern', gi, gj);
        } else if (type === 'rocky') {
          put('wild', r < 0.35 ? 'rock' : r < 0.5 ? 'boulder' : r < 0.68 ? 'bush' : r < 0.8 ? 'stump' : r < 0.9 ? 'pinetree' : 'fern', gi, gj);
        } else if (type === 'flowers') {
          put('wild', r < 0.65 ? 'flowers' : r < 0.8 ? 'bush' : r < 0.9 ? 'fern' : 'mushroom', gi, gj);
        } else {
          put('wild', r < 0.3 ? 'bush' : r < 0.5 ? 'flowers' : r < 0.65 ? 'rock' : r < 0.75 ? 'tree' : r < 0.82 ? 'mushroom' : r < 0.9 ? 'fern' : 'stump', gi, gj);
        }
      }
    }
  }

  clearAll() {
    for (const e of [...this.entities.values()]) this.removeEntity(e);
    this.entities.clear();
    this.soil.fill(0); this.wet.fill(0); this.floor.fill(0); this.occ.fill(0);
    this.floorIds = [null];
    this.owned.fill(0); this.parcels.fill(0);
    this.house = null;
    this.ctx.water.clearPonds();
    this.blockedDirty = true;
  }
  markAll() { this.dirtyGround = this.dirtyEntities = this.blockedDirty = true; }

  /* 装饰草丛(纯视觉) */
  buildTufts(seed) {
    this.tufts = [];
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const type = this.parcelType(Math.floor(i / PARCEL), Math.floor(j / PARCEL));
      const wildish = type !== 'home';
      const n = 1 + (hash2(i, j, seed) > 0.5 ? 1 : 0) + (wildish ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const h1 = hash2(i * 3 + k, j, seed + 5), h2 = hash2(i, j * 3 + k, seed + 9), h3 = hash2(i + k * 7, j - k, seed + 13);
        const v = h3 < 0.12 ? 3 : wildish && h3 < 0.55 ? 2 : h3 < 0.75 ? 1 : 0;
        this.tufts.push({ i, j, x: cx(i) + (h1 - 0.5) * 0.9, z: cz(j) + (h2 - 0.5) * 0.9, v, s: 0.8 + h1 * 0.7, r: h2 * TAU });
      }
    }
  }

  setFloor(i, j, id) {
    if (!inB(i, j)) return;
    let k = this.floorIds.indexOf(id);
    if (k < 0) { this.floorIds.push(id); k = this.floorIds.length - 1; }
    this.floor[idx(i, j)] = id ? k : 0;
    if (id) this.soil[idx(i, j)] = 0;
    this.dirtyGround = true;
  }
  floorAt(i, j) { return this.floorIds[this.floor[idx(i, j)]] || null; }

  /* ---------------- 存档 ---------------- */
  serialize() {
    const ents = [];
    for (const e of this.entities.values()) {
      const o = {};
      for (const k in e) if (k[0] !== '_') o[k] = e[k];
      ents.push(o);
    }
    const soil = [], floors = [];
    for (let n = 0; n < GRID * GRID; n++) { if (this.soil[n]) soil.push(n); if (this.floor[n]) floors.push([n, this.floorIds[this.floor[n]]]); }
    return { parcels: [...this.parcels], entities: ents, soil, floors, uid: _uid };
  }
  load(d, seed = 7) {
    this.clearAll();
    _uid = d.uid || 1;
    d.parcels.forEach((v, n) => { if (v) this.setParcelOwned(n % PARCELS_N, Math.floor(n / PARCELS_N), true); });
    for (const n of d.soil) this.soil[n] = 1;
    for (const [n, id] of d.floors) this.setFloor(n % GRID, Math.floor(n / GRID), id);
    for (const o of d.entities) this.addEntity({ ...o, _pop: 1 });
    for (const e of this.entities.values()) e._pop = 1;
    this.ctx.terrain.recolor();
    this.buildTufts(seed);
    this.rebuildBoundary();
    this.markAll();
  }

  /* ---------------- 校验 & 放置 ---------------- */
  cellFree(i, j, opts = {}) {
    if (!inB(i, j) || !this.owned[idx(i, j)] || this.occ[idx(i, j)]) return false;
    if (!opts.allowSoil && this.soil[idx(i, j)]) return false;
    if (!opts.allowFloor && this.floor[idx(i, j)]) return false;
    return true;
  }
  canPlaceFootprint(w, d, i, j, opts = {}) {
    for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) if (!this.cellFree(i + a, j + b, opts)) return false;
    return true;
  }
  canPlaceDecor(id, i, j, rot = 0) {
    const def = DECOR[id];
    if (def.cat === 'floor') {
      if (!inB(i, j) || !this.owned[idx(i, j)]) return false;
      const e = this.entityAt(i, j);
      if (e) return false;
      return true;
    }
    const w = rot & 1 ? def.d : def.w, d = rot & 1 ? def.w : def.d;
    return this.canPlaceFootprint(w, d, i, j, { allowSoil: true, allowFloor: true });
  }
  placeDecor(id, i, j, rot = 0, free = false) {
    const def = DECOR[id];
    if (!this.canPlaceDecor(id, i, j, rot)) return null;
    if (!free) {
      if (P.level < def.level) return null;
      if (!P.spend(def.cost)) return null;
    }
    const fx = this.ctx.fx;
    if (def.cat === 'floor') {
      this.setFloor(i, j, id);
      fx.dust(cx(i), cz(j), 4, 0xc8b898);
      this.ctx.audio?.sfx('place');
      P.bump('place'); P.bump('decor');
      return true;
    }
    const w = rot & 1 ? def.d : def.w, d = rot & 1 ? def.w : def.d;
    // 覆盖的耕地清除
    for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) { this.soil[idx(i + a, j + b)] = 0; this.floor[idx(i + a, j + b)] = 0; }
    const e = this.addEntity({ kind: 'decor', type: id, x: i, z: j, w: def.w, d: def.d, rot, timer: 0 });
    const [ex, ez] = this.center(e);
    fx.dust(ex, ez, 8);
    fx.ring(ex, 0.1, ez, 0xffffff, 14, 2);
    this.ctx.audio?.sfx('place');
    P.bump('place'); P.bump('decor');
    this.dirtyGround = true;
    return e;
  }
  canPlacePond(id, i, j) {
    const def = PONDS[id];
    return this.canPlaceFootprint(def.w, def.d, i, j, { allowSoil: false, allowFloor: false });
  }
  placePond(id, i, j) {
    const def = PONDS[id];
    if (!this.canPlacePond(id, i, j) || P.level < def.level || !P.spend(def.cost)) return null;
    const e = this.addEntity({ kind: 'pond', type: id, x: i, z: j, w: def.w, d: def.d, fish: [] });
    this.ctx.fx.splash(e._cx, 0, e._cz, 20);
    this.ctx.audio?.sfx('splash');
    P.bump('pond');
    events.emit('pondPlaced', e);
    return e;
  }
  /* 房屋升级 */
  upgradeHouse() {
    const lv = P.houseLevel;
    if (lv >= 3) return { ok: false, reason: 'max' };
    const L = HOUSE_LEVELS[lv];
    if (P.level < L.needLevel) return { ok: false, reason: 'level', need: L.needLevel };
    if (!P.spend(L.cost)) return { ok: false, reason: 'coins', need: L.cost };
    const h = this.house;
    const hx = HOME_PARCEL[0] * PARCEL, hz = HOME_PARCEL[1] * PARCEL;
    const nx = lv === 1 ? hx + 2 : hx + 1;
    this.removeEntity(h);
    // 清理新占地内的物件
    for (let j = hz; j < hz + L.d; j++) for (let i = nx; i < nx + L.w; i++) {
      const e = this.entityAt(i, j);
      if (e) { if (e.kind === 'decor') P.addCoins(Math.floor((DECOR[e.type]?.cost || 0) * 0.6)); this.removeEntity(e); }
      this.floor[idx(i, j)] = 0; this.soil[idx(i, j)] = 0;
    }
    h.x = nx; h.z = hz; h.w = L.w; h.d = L.d; h.level = lv + 1;
    this.addEntity(h);
    P.houseLevel = lv + 1;
    P.setStat('house', lv + 1);
    P.bump('houseUpgrade');
    const [ex, ez] = this.center(h);
    this.ctx.fx.confetti(ex, 2, ez, 70);
    this.ctx.fx.dust(ex, ez, 20);
    this.ctx.audio?.sfx('levelup');
    return { ok: true };
  }

  /* ---------------- 工具动作 ---------------- */
  plantableFor(item, i, j) {
    if (!inB(i, j) || !this.owned[idx(i, j)] || this.occ[idx(i, j)] || this.floor[idx(i, j)]) return false;
    const soil = this.soil[idx(i, j)] === 1;
    if (item.kind === 'crop') return soil;
    if (item.kind === 'flower') return true;
    return !soil;   // tree
  }
  till(i, j) {
    const n = idx(i, j);
    if (!inB(i, j) || !this.owned[n] || this.occ[n] || this.soil[n] || this.floor[n]) return { ok: false, silent: true };
    this.soil[n] = 1;
    this.dirtyGround = true;
    this.ctx.fx.dust(cx(i), cz(j), 6, 0x9a7248);
    this.ctx.fx.chips(cx(i), 0.15, cz(j), 0x8a5e38, 4, 0.07);
    this.ctx.audio?.sfx('till');
    P.bump('till');
    P.addXp(1, [cx(i), 0.3, cz(j)]);
    return { ok: true };
  }
  plant(item, i, j) {
    if (!this.plantableFor(item, i, j)) return { ok: false, silent: true };
    const def = (item.kind === 'crop' ? CROPS : item.kind === 'flower' ? FLOWERS : TREES)[item.id];
    if (P.level < def.level) return { ok: false, reason: 'locked', need: def.level };
    if (!P.spend(def.cost)) return { ok: false, reason: 'coins', need: def.cost };
    const e = this.addEntity({ kind: item.kind, type: item.id, x: i, z: j, age: 0, fr: 0, fert: false, variant: Math.floor(Math.random() * 3) });
    this.dirtyGround = true;
    const x = cx(i), z = cz(j);
    this.ctx.fx.sparkle(x, 0.3, z, 0xffffcc, 4, 0.3);
    this.ctx.fx.dust(x, z, 3, 0x9a7248);
    this.ctx.audio?.sfx('plant');
    if (item.kind === 'crop') P.bump('plant');
    else if (item.kind === 'flower') P.bump('plantFlower');
    else { P.bump('plantTree'); P.bump('trees'); }
    P.addXp(1, [x, 0.5, z]);
    return { ok: true, entity: e };
  }
  water(i, j) {
    const n = idx(i, j);
    if (!inB(i, j) || !this.owned[n]) return { ok: false, silent: true };
    const e = this.entityAt(i, j);
    if (!this.soil[n] && !(e && (e.kind === 'crop' || e.kind === 'flower' || e.kind === 'tree'))) return { ok: false, silent: true };
    const was = this.wet[n];
    this.wet[n] = WET_TIME;
    this.dirtyGround = true;
    if (was < WET_TIME * 0.5) {
      this.ctx.fx.drops(cx(i), 0.15, cz(j), 5);
      P.bump('water');
    }
    return { ok: true };
  }
  fertilize(i, j) {
    const e = this.entityAt(i, j);
    if (!e || !['crop', 'flower', 'tree'].includes(e.kind) || e.fert) return { ok: false, silent: true };
    if (e.kind !== 'tree' && cropStage(e) >= 3) return { ok: false, silent: true };
    if (!P.spend(FERT_COST)) return { ok: false, reason: 'coins', need: FERT_COST };
    e.fert = true;
    const [x, z] = this.center(e);
    this.ctx.fx.sparkle(x, 0.4, z, 0x8aff6a, 8, 0.35);
    this.ctx.audio?.sfx('fert');
    P.bump('fert');
    return { ok: true };
  }
  /* 开荒:返回 {ok, killed, tool} */
  clearWild(i, j) {
    const e = this.entityAt(i, j);
    if (!e || e.kind !== 'wild') return { ok: false, silent: true };
    const def = WILD[e.type] || { hits: 1, coins: 1, xp: 1, tool: 'scythe' };
    e.hits = (e.hits ?? def.hits) - 1;
    e._shake = 0.3;
    const [x, z] = this.center(e);
    const fx = this.ctx.fx;
    switch (def.tool) {
      case 'pickaxe': fx.chips(x, 0.4, z, 0x9a9ea6, 7, 0.1); fx.dust(x, z, 3, 0xa0a0a0); this.ctx.audio?.sfx('rock'); break;
      case 'axe': fx.chips(x, 0.6, z, 0xa87a48, 6, 0.08); fx.leaves(x, 1.2, z, 0x5cae4a, e.type.includes('tree') ? 6 : 2); this.ctx.audio?.sfx('chop'); break;
      default: fx.leaves(x, 0.4, z, 0x7ac24c, 6); this.ctx.audio?.sfx('cut');
    }
    this.dirtyEntities = true;
    if (e.hits > 0) return { ok: true, killed: false, tool: def.tool };
    this.removeEntity(e);
    const coins = def.coins;
    P.addCoins(coins, [x, 0.8, z]);
    P.addXp(def.xp, [x, 1.0, z]);
    fx.coins(x, 0.6, z, 2);
    P.bump('clear');
    if (e.type === 'mushroom') P.bump('mushroom');
    return { ok: true, killed: true, tool: def.tool };
  }
  /* 收获:作物 / 花 / 果树 / 蜂箱 / 蘑菇 */
  harvest(i, j) {
    const e = this.entityAt(i, j);
    if (!e) return { ok: false, silent: true };
    const [x, z] = this.center(e);
    const fx = this.ctx.fx;
    if (e.kind === 'crop' || e.kind === 'flower') {
      if (cropStage(e) < 3) return { ok: false, silent: true };
      const def = e.kind === 'crop' ? CROPS[e.type] : FLOWERS[e.type];
      const golden = Math.random() < 0.04;
      const coins = def.sell * (golden ? 3 : 1) * (this.inSeason(e) ? SEASON_SELL : 1);
      P.addCoins(coins, [x, 0.9, z]);
      P.addXp(def.xp * (golden ? 2 : 1), [x, 1.2, z]);
      fx.coins(x, 0.5, z, golden ? 10 : 4);
      fx.leaves(x, 0.4, z, 0x8ad058, 5);
      if (golden) { fx.confetti(x, 0.8, z, 20); events.emit('golden', x, z); }
      this.ctx.audio?.sfx(golden ? 'golden' : 'harvest');
      P.bump('harvest');
      if (e.kind === 'crop') P.discover('crop', e.type); else P.discover('flower', e.type);
      if (this.ctx.sky?.rain > 0.4) P.bump('rainHarvest');
      if (def.regrow) {
        e.age = def.grow - def.regrow;
        e.fert = false;
        e._pop = 0.35;
      } else {
        this.removeEntity(e);
        if (this.ctx.autoReplant && e.kind === 'crop') this.plant({ kind: 'crop', id: e.type }, e.x, e.z);
      }
      this.dirtyEntities = true;
      this.dirtyGround = true;
      return { ok: true };
    }
    if (e.kind === 'giant') {
      const def = CROPS[e.type];
      P.addCoins(def.sell * 9 * 2.2, [x, 2.4, z]); P.addXp(def.xp * 14, [x, 2.8, z]);
      fx.coins(x, 1.2, z, 40); fx.confetti(x, 1.6, z, 90); fx.leaves(x, 1.0, z, 0x8ad058, 30); fx.chips(x, 0.8, z, parseInt(def.color.slice(1), 16), 26, 0.14);
      this.ctx.rig.shake = 0.6; this.ctx.audio?.sfx('golden'); this.ctx.audio?.sfx('levelup');
      this.removeEntity(e);
      P.bump('giant'); P.bump('harvest', 9); for (let k = 0; k < 9; k++) P.discover('crop', e.type);
      return { ok: true };
    }
    if (e.kind === 'decor' && e.type === 'firework') {
      const fs = this.ctx.seasons.fest; let k = 0;
      const go = () => { fs.launch(x + rnd(-0.3, 0.3), z + rnd(-0.3, 0.3), rnd(11, 17)); if (++k < 7) setTimeout(go, 260 + Math.random() * 300); };
      go(); e._cd = 5; P.bump('firework');
      return { ok: true };
    }
    if (e.kind === 'tree') {
      const def = TREES[e.type];
      if (treeStage(e) < 3) return { ok: false, silent: true };
      const n = 3 + Math.floor(Math.random() * 3);
      const coins = def.sell * (n / 4) * 1;
      P.addCoins(coins, [x, 2.0, z]);
      P.addXp(def.xp, [x, 2.2, z]);
      fx.coins(x, 1.3, z, 5);
      fx.leaves(x, 1.4, z, 0x6cbc4c, 8);
      this.ctx.audio?.sfx('harvest');
      P.bump('harvestFruit');
      P.bump('harvest');
      P.discover('tree', e.type);
      e.fr = 0;
      e.fert = false;
      e._pop = 0.3;
      e._shake = 0.5;
      this.dirtyEntities = true;
      return { ok: true };
    }
    if (e.kind === 'decor' && e.type === 'beehive') {
      const p = DECOR.beehive.product;
      if ((e.timer || 0) < p.time) return { ok: false, silent: true };
      e.timer = 0;
      P.addCoins(p.sell, [x, 1.0, z]);
      P.addXp(p.xp, [x, 1.2, z]);
      fx.coins(x, 0.7, z, 3);
      this.ctx.audio?.sfx('harvest');
      P.bump('product'); P.discover('product', 'honey');
      return { ok: true };
    }
    if (e.kind === 'decor' && e.type === 'mailbox') {
      if (e.day === this.ctx.dayCount) return { ok: false, silent: true };
      e.day = this.ctx.dayCount;
      const gift = 60 + P.level * 14 + Math.floor(Math.random() * 40);
      P.addCoins(gift, [x, 1.2, z]);
      fx.coins(x, 0.9, z, 6);
      this.ctx.audio?.sfx('quest');
      this.ctx.ui?.toast(this.ctx.t('toast.mail', gift), 'good', 3200);
      P.bump('mail');
      return { ok: true };
    }
    if (e.kind === 'wild' && e.type === 'mushroom') return this.clearWild(i, j);
    return { ok: false, silent: true };
  }
  /* 铲子:移除 */
  shovel(i, j) {
    const n = idx(i, j);
    if (!inB(i, j) || !this.owned[n]) return { ok: false, silent: true };
    const e = this.entityAt(i, j);
    const fx = this.ctx.fx;
    if (e) {
      const [x, z] = this.center(e);
      if (e.kind === 'crop' || e.kind === 'flower' || e.kind === 'tree') {
        fx.leaves(x, 0.4, z, 0x7ac24c, 5); fx.dust(x, z, 4);
        this.removeEntity(e);
        this.ctx.audio?.sfx('dig');
        return { ok: true };
      }
      if (e.kind === 'decor') {
        const def = DECOR[e.type];
        P.addCoins(Math.floor(def.cost * 0.6), [x, 1, z]);
        fx.dust(x, z, 8);
        this.removeEntity(e);
        this.ctx.audio?.sfx('dig');
        return { ok: true };
      }
      if (e.kind === 'pond' && !e.natural) {
        if (e.fish?.length) return { ok: false, reason: 'pondHasFish' };
        P.addCoins(Math.floor(PONDS[e.type].cost * 0.5), [x, 0.5, z]);
        fx.splash(x, 0, z, 12);
        this.removeEntity(e);
        this.ctx.audio?.sfx('dig');
        return { ok: true };
      }
      return { ok: false, silent: true };
    }
    const fid = this.floorAt(i, j);
    if (fid) {
      P.addCoins(Math.floor(DECOR[fid].cost * 0.6), [cx(i), 0.5, cz(j)]);
      this.floor[n] = 0;
      fx.dust(cx(i), cz(j), 4);
      this.dirtyGround = true;
      this.ctx.audio?.sfx('dig');
      return { ok: true };
    }
    if (this.soil[n]) {
      this.soil[n] = 0; this.wet[n] = 0;
      fx.dust(cx(i), cz(j), 4, 0x9a7248);
      this.dirtyGround = true;
      this.ctx.audio?.sfx('dig');
      return { ok: true };
    }
    return { ok: false, silent: true };
  }

  /* 当季?(温室 4 格内全年当季) */
  inSeason(e) {
    const def = (e.kind === 'flower' ? FLOWERS : CROPS)[e.type];
    if (def.season?.includes(this.ctx.seasons?.name)) return true;
    if (this._gh) for (const g of this._gh) { const [x, z] = this.center(g); if (Math.max(Math.abs(cx(e.x) - x) - 2, Math.abs(cz(e.z) - z) - 1.5) <= 4) return true; }
    return false;
  }
  /* 3×3 同种作物全部成熟 → 有几率合体成巨型作物 */
  tryGiant(e, p = P.stats.giantGrown ? 0.012 : 0.35) {
    if (!GIANT[e.type] || !chance(p)) return null;
    for (let b = -2; b <= 0; b++) for (let a = -2; a <= 0; a++) {
      const list = [];
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const f = this.entityAt(e.x + a + i, e.z + b + j); if (f && f.kind === 'crop' && f.type === e.type && cropStage(f) >= 3) list.push(f); }
      if (list.length === 9) return this.makeGiant(e.type, e.x + a, e.z + b);
    }
    return null;
  }
  makeGiant(type, x, z) {
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const f = this.entityAt(x + i, z + j); if (f) this.removeEntity(f); }
    const g = this.addEntity({ kind: 'giant', type, x, z, w: 3, d: 3, rot: 0 });
    const [gx, gz] = this.center(g), fx = this.ctx.fx;
    fx.ring(gx, 0.2, gz, 0xffe680, 36, 5); fx.sparkle(gx, 1, gz, 0xffe680, 40, 1.6); fx.dust(gx, gz, 24, 0x9a7248);
    if (!P.silent) { this.ctx.rig.shake = 0.5; this.ctx.audio?.sfx('giant'); }
    if (!P.silent) { P.bump('giantGrown'); events.emit('giant', type, gx, gz); }
    return g;
  }

  /* ---------------- 模拟 ---------------- */
  update(dt) {
    this.time += dt;
    const raining = this.ctx.sky && Math.max(this.ctx.sky.rain, this.ctx.sky.snow) > 0.5;
    this._ghT = (this._ghT || 0) - dt;
    if (this._ghT <= 0) { this._ghT = 3; this._gh = [...this.entities.values()].filter((e) => e.kind === 'decor' && e.type === 'greenhouse'); }
    // 湿度衰减
    let wetChanged = false;
    for (let n = 0; n < this.wet.length; n++) {
      if (this.wet[n] > 0) {
        const before = this.wet[n];
        this.wet[n] = Math.max(0, before - dt);
        if ((before > 20 && this.wet[n] <= 20) || this.wet[n] === 0) wetChanged = true;
      }
    }
    // 雨水
    if (raining) {
      this.rainT -= dt;
      if (this.rainT <= 0) {
        this.rainT = 2;
        for (const e of this.entities.values()) {
          if (e.kind === 'crop' || e.kind === 'flower' || e.kind === 'tree') this.wet[idx(e.x, e.z)] = WET_TIME;
        }
        for (let n = 0; n < this.soil.length; n++) if (this.soil[n]) this.wet[n] = WET_TIME;
        wetChanged = true;
      }
    }
    // 洒水器
    this.sprinklerT -= dt;
    const doSprinkle = this.sprinklerT <= 0;
    if (doSprinkle) this.sprinklerT = 4;
    for (const e of this.entities.values()) {
      switch (e.kind) {
        case 'crop': case 'flower': {
          const def = e.kind === 'crop' ? CROPS[e.type] : FLOWERS[e.type];
          if (e.age < def.grow && this.wet[idx(e.x, e.z)] > 0) {
            const before = cropStage(e);
            e.age = Math.min(def.grow, e.age + dt * (e.fert ? 1.7 : 1) * (this.inSeason(e) ? SEASON_GROW : 1));
            const after = cropStage(e);
            if (after !== before) this.onStage(e, after);
            else if (Math.floor(e.age / 2) !== Math.floor((e.age - dt) / 2)) this.dirtyEntities = true;   // 连续缓慢长大
            if (after === 3) e.fert = false;
          }
          break;
        }
        case 'tree': {
          const def = TREES[e.type];
          const wetk = this.wet[idx(e.x, e.z)] > 0 ? 1.6 : 1;
          const before = treeStage(e);
          if (e.age < def.grow) e.age = Math.min(def.grow, e.age + dt * wetk * (e.fert ? 1.6 : 1));
          else if (!def.ornamental && e.fr < def.fruit) e.fr += dt * (e.fert ? 1.5 : 1) * (0.7 + wetk * 0.3);
          const after = treeStage(e);
          if (after !== before) this.onStage(e, after);
          else if (Math.floor(e.age) % 3 === 0 && e.age < def.grow) this.dirtyEntities = true;
          break;
        }
        case 'decor': {
          const def = DECOR[e.type];
          if (def.radius && doSprinkle) this.sprinkle(e, def.radius);
          if (def.product) e.timer = Math.min(def.product.time, (e.timer || 0) + dt * (1 + this.nearFlowers(e) * 0.15));
          break;
        }
        default:
      }
      if (e._cd > 0) e._cd -= dt;
      if (e._pop < 1) { e._pop = Math.min(1, e._pop + dt * 3); this.dirtyEntities = true; }
      if (e._shake > 0) { e._shake -= dt; this.dirtyEntities = true; }
    }
    if (this._gq) { const e = this._gq; this._gq = null; if (this.entities.has(e.id)) this.tryGiant(e); }
    if (wetChanged) this.dirtyGround = true;
    this.hasAnimDecor = this.hasAnimDecor ?? true;
  }
  nearFlowers(e) {
    let n = 0;
    for (let j = e.z - 3; j <= e.z + 3; j++) for (let i = e.x - 3; i <= e.x + 3; i++) {
      const f = this.entityAt(i, j);
      if (f && f.kind === 'flower' && cropStage(f) >= 2) n++;
    }
    return Math.min(n, 12);
  }
  sprinkle(e, r) {
    const [x, z] = this.center(e);
    for (let j = e.z - r; j <= e.z + r; j++) for (let i = e.x - r; i <= e.x + r; i++) {
      if (!inB(i, j) || !this.owned[idx(i, j)]) continue;
      if (Math.hypot(i - e.x, j - e.z) > r + 0.4) continue;
      if (this.soil[idx(i, j)] || this.occ[idx(i, j)]) this.wet[idx(i, j)] = Math.max(this.wet[idx(i, j)], WET_TIME * 0.7);
    }
    e._spray = 1.2;
    this.dirtyGround = true;
  }
  onStage(e, stage) {
    e._pop = 0.2;
    this.dirtyEntities = true;
    const [x, z] = this.center(e);
    this.ctx.fx.sparkle(x, e.kind === 'tree' ? 1.2 : 0.5, z, stage === 3 ? 0xffe680 : 0xc8ffb0, stage === 3 ? 8 : 4, 0.4);
    if (stage === 3 && e.kind !== 'tree') this.ctx.audio?.sfx('ripe', 0.6);
    if (stage === 3 && e.kind === 'crop') this._gq = e;
    events.emit('stage', e, stage);
  }

  /* ---------------- 渲染同步 ---------------- */
  renderGround(layer) {
    layer.begin();
    // 耕地
    for (let n = 0; n < this.soil.length; n++) {
      if (!this.soil[n]) continue;
      const i = n % GRID, j = Math.floor(n / GRID);
      const w = this.wet[n];
      const k = w > 0 ? 0.62 + 0.38 * (1 - Math.min(1, w / 20)) * (w < 20 ? 1 : 0) : 1;
      const t = _tint.setRGB(w > 0 ? 0.62 + (w < 20 ? 0.38 * (1 - w / 20) : 0) : 1, w > 0 ? 0.58 + (w < 20 ? 0.42 * (1 - w / 20) : 0) : 1, w > 0 ? 0.6 + (w < 20 ? 0.4 * (1 - w / 20) : 0) : 1);
      layer.place('ground:soil', cx(i), 0, cz(j), 0, 1, 1, 1, t);
    }
    // 地面装饰:泥/沙/碎石/草坪由地形着色器涂出(边缘自然),这里只放石子和铺装
    for (let n = 0; n < this.floor.length; n++) {
      if (!this.floor[n]) continue;
      const i = n % GRID, j = Math.floor(n / GRID);
      const id = this.floorIds[this.floor[n]];
      if (id === 'path_lawn') continue;
      const ry = Math.floor(hash2(i, j, 4) * 4) * (Math.PI / 2);
      layer.place('floor:' + id, cx(i), 0, cz(j), ry);
    }
    // 野花(草叶本身由 gfx/grass.js 画)
    for (const t of this.tufts) {
      const n = idx(t.i, t.j);
      if (t.v !== 3 || this.occ[n] || this.soil[n] || this.floor[n]) continue;
      layer.place('grass:3', t.x, 0, t.z, t.r, t.s * 1.25, t.s * 1.35, t.s * 1.25);
    }
    this.paintGround();
    // 边界绳栏、待售牌
    for (const b of this.borderPosts) layer.place('border:' + b.mask, b.x, 0, b.z);
    for (const s of this.signs) layer.place('misc:forsale', s.x, 0, s.z, s.ry);
    layer.end();
    this.dirtyGround = false;
  }
  /* 把耕地 / 湿润 / 路面 / 草长写进地形遮罩 */
  paintGround() {
    const ter = this.ctx.terrain, M = ter.maskTex.image.data, C = ter.paintTex.image.data;
    for (let n = 0; n < GRID * GRID; n++) {
      const i = n % GRID, j = Math.floor(n / GRID), k = n * 4;
      const e = this.occ[n] ? this.entities.get(this.occ[n]) : null;
      const fid = this.floor[n] ? this.floorIds[this.floor[n]] : null;
      const w = this.wet[n];
      let grass = this.owned[n] ? 0.55 : 0.92;
      if (this.soil[n]) grass = 0;
      else if (fid) grass = fid === 'path_lawn' ? 0.30 : 0;
      else if (e) grass = e.kind === 'house' ? 0 : e.kind === 'pond' ? 0.62 : e.kind === 'decor' ? ((e.w * e.d > 1 && !OPEN_DECOR[e.type]) ? 0 : 0.34) : e.kind === 'crop' || e.kind === 'flower' ? 0.3 : grass * 0.9;
      M[k] = this.soil[n] ? 255 : 0; M[k + 1] = this.soil[n] && w > 0 ? 255 * Math.min(1, w / 20) : 0; M[k + 2] = 0; M[k + 3] = grass * 255;
      const pc = fid ? PAINT[fid] : null;
      if (pc) { C[k] = pc[0]; C[k + 1] = pc[1]; C[k + 2] = pc[2]; C[k + 3] = 255; } else C[k] = C[k + 1] = C[k + 2] = C[k + 3] = 0;
    }
    ter.maskTex.needsUpdate = ter.paintTex.needsUpdate = true;
  }
  entityKey(e) {
    switch (e.kind) {
      case 'crop': return `crop:${e.type}:${cropStage(e)}`;
      case 'flower': return `flower:${e.type}:${cropStage(e)}:${e.variant % 3}`;
      case 'tree': return `tree:${e.type}:${treeStage(e)}`;
      case 'wild': return WILD_MODEL[e.type]?.(e)[0] || 'wild:bush:0';
      case 'decor': {
        const def = DECOR[e.type];
        if (def.auto === 'gate') { const m = this.fenceMask(e.x, e.z); return `fence:${e.type}:${m & 5 && !(m & 10) ? 4 : 2}`; }
        if (def.auto) return `fence:${e.type}:${e._mask ?? this.fenceMask(e.x, e.z)}`;
        return `decor:${e.type}`;
      }
      case 'pond': return `pondrim:${e.w}:${e.d}`;
      case 'giant': return `giant:${e.type}`;
      case 'house': return `house:${e.level}:${P.houseStyle.wall}:${P.houseStyle.roof}`;
      default: return null;
    }
  }
  renderEntities(layer, dt) {
    layer.begin();
    for (const e of this.entities.values()) {
      const key = this.entityKey(e);
      if (!key) continue;
      const [ex, ez] = this.center(e);
      let s = 1, sy = 1, ry = e.rot * (Math.PI / 2), ox = 0, oz = 0;
      if (e.kind === 'crop' || e.kind === 'flower') {
        const def = e.kind === 'crop' ? CROPS[e.type] : FLOWERS[e.type];
        const st = cropStage(e);
        s = st >= 3 ? 1 : lerp(0.72, 1.04, stageProgress(e.age / def.grow, 'crop'));
      } else if (e.kind === 'tree') {
        const def = TREES[e.type];
        s = lerp(0.8, 1.04, stageProgress(e.age / def.grow, 'tree'));
        if (treeStage(e) >= 2) s = 1;
        ry = (e.id * 2.399) % TAU;
      } else if (e.kind === 'giant') { ry = (e.id * 2.399) % TAU; s = 1 + Math.sin(this.time * 1.6) * 0.008;
      } else if (e.kind === 'wild') {
        s = WILD_MODEL[e.type]?.(e)[1] || 1;
        ry = (e.id * 2.399) % TAU;
      }
      if (e._pop < 1) {
        const k = e._pop;
        const b = easeOutBack(clamp(k, 0, 1));
        sy = b; s *= lerp(0.6, 1, Math.min(1, b));
      }
      if (e._shake > 0) { ox = Math.sin(e._shake * 60) * 0.04 * (e._shake / 0.3); oz = Math.cos(e._shake * 50) * 0.03 * (e._shake / 0.3); }
      layer.place(key, ex + ox, 0, ez + oz, ry, s, s * sy, s);
      // 动画部件
      if (e.kind === 'decor') {
        const parts = DECOR_PARTS[e.type];
        if (parts) for (const p of parts) {
          const sp = (p.s || 1);
          const a = this.time * p.speed;
          const cr = Math.cos(e.rot * Math.PI / 2), sr = Math.sin(e.rot * Math.PI / 2);
          const px = ex + p.off[0] * cr + p.off[2] * sr, pz = ez - p.off[0] * sr + p.off[2] * cr;
          if (p.axis === 'z') layer.place(p.key, px, p.off[1], pz, ry, sp, sp, sp, null, 0, a);
          else layer.place(p.key, px, p.off[1], pz, ry + a, sp, sp, sp);
        }
      }
    }
    // 房屋烟囱烟雾
    layer.end();
    this.dirtyEntities = false;
  }
  /* 每帧轻量效果(烟雾、喷水、篝火等) */
  fxTick(dt) {
    const fx = this.ctx.fx;
    const night = this.ctx.sky?.night || 0;
    for (const e of this.entities.values()) {
      if (e.kind === 'house') {
        e._smoke = (e._smoke || 0) - dt;
        if (e._smoke <= 0) {
          e._smoke = 0.35;
          const info = houseInfo(e.level);
          const [ex, ez] = this.center(e);
          fx.smoke(ex + info.chimney[0], info.chimney[1], ez + info.chimney[2], 0xe8e8ee, 0.5);
        }
      } else if (e.kind === 'decor') {
        const def = DECOR[e.type];
        if (def.fire) { const [x, z] = this.center(e); fx.fire(x, 0.18, z); }
        if (def.fx === 'fountain') {
          e._t = (e._t || 0) - dt;
          if (e._t <= 0) {
            e._t = 0.05;
            const [x, z] = this.center(e);
            const a = Math.random() * TAU;
            fx.norm.add({ p: [x, 2.0, z], v: [Math.cos(a) * 0.8, 3.2 + Math.random(), Math.sin(a) * 0.8], life: 0.9, s0: 0.09, s1: 0.05, c0: [0.7, 0.9, 1, 0.9], c1: [0.9, 1, 1, 0.2], spr: 4, grav: 9 });
          }
        }
        if (def.radius && e._spray > 0) {
          e._spray -= dt;
          const [x, z] = this.center(e);
          const a = this.time * 2.5;
          for (let k = 0; k < 2; k++) fx.norm.add({ p: [x, 0.4, z], v: [Math.cos(a + k * 3.14) * (1.5 + def.radius * 0.7), 2.2, Math.sin(a + k * 3.14) * (1.5 + def.radius * 0.7)], life: 0.7, s0: 0.09, s1: 0.05, c0: [0.7, 0.88, 1, 0.9], c1: [0.9, 1, 1, 0.1], spr: 4, grav: 9 });
        }
        if (def.light && night > 0.4 && Math.random() < dt * 0.4) { const [x, z] = this.center(e); fx.add.add({ p: [x + (Math.random() - 0.5) * 0.5, 0.8 + Math.random(), z + (Math.random() - 0.5) * 0.5], v: [0, 0.05, 0], life: 2, s0: 0.04, s1: 0.03, c0: [1, 0.95, 0.5, 0.6], c1: [1, 0.9, 0.4, 0], spr: 0 }); }
      } else if ((e.kind === 'crop' || e.kind === 'flower') && cropStage(e) >= 3 && Math.random() < dt * 0.35) {
        const [x, z] = this.center(e);
        fx.sparkle(x + (Math.random() - 0.5) * 0.5, 0.4 + Math.random() * 0.5, z + (Math.random() - 0.5) * 0.5, 0xfff0a0, 1, 0.05);
      } else if (e.kind === 'tree' && e.type === 'sakura' && this.ctx.seasons?.name === 'spring' && treeStage(e) >= 2 && Math.random() < dt * 1.2) {
        const [x, z] = this.center(e);
        fx.petals(x, 1.6, z);
      }
    }
  }
  /* 气泡提示 */
  showBubbles(bubbles, near, dist = 15, focus = null) {
    const far = dist > 26;
    const crops = [];
    for (const e of this.entities.values()) {
      if (!this.owned[idx(e.x, e.z)]) continue;
      const [x, z] = this.center(e);
      const k = 'e' + e.id;
      if (e.kind === 'crop' || e.kind === 'flower') {
        if (focus && (Math.abs(x - focus.x) > 15 || Math.abs(z - focus.z) > 15)) continue;
        const st = cropStage(e);
        if (st >= 3) crops.push([k, 'ready', x, 1.1, z, dist < 13 ? 0.4 : 0.5]);
        else if (near && this.wet[idx(e.x, e.z)] <= 0) crops.push([k, 'water', x, 0.85, z, dist < 13 ? 0.34 : 0.42]);
      } else if (e.kind === 'giant') bubbles.show(k, 'ready', x, 3.2, z, 0.9);
      else if (e.kind === 'tree' && treeStage(e) >= 3) bubbles.show(k, 'ready', x, 2.6, z, 0.6);
      else if (e.kind === 'decor' && e.type === 'beehive' && (e.timer || 0) >= DECOR.beehive.product.time) bubbles.show(k, 'honey', x, 1.2, z, 0.55);
      else if (e.kind === 'decor' && e.type === 'mailbox' && e.day !== this.ctx.dayCount) bubbles.show(k, 'exclaim', x, 1.25, z, 0.5);
    }
    // 田里作物很多时不再逐株冒气泡(用闪光 + 土色 + 悬停信息代替),避免满屏图标
    if (!far && crops.length <= 12) for (const c of crops) bubbles.show(...c);
  }
}
const _tint = new THREE.Color();
