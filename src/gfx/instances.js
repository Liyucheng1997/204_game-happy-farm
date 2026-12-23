/* ============================================================
   InstanceLayer —— 把大量相同模型的实例合批成 InstancedMesh
   模型通过 registry 按 key 惰性构建,如 'crop:radish:2'
   ============================================================ */
import * as THREE from 'three';
import { WORLD_MAT, glowMat } from './materials.js';
import { leafMat, leafDepthMat } from './foliage.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/* -------- 模型注册表 -------- */
const resolvers = new Map();
const defCache = new Map();

/* resolver(args:string[]) => { model:Model, mat:'solid'|'crop'|..., shadow?:bool } */
export function registerModels(prefix, resolver) {
  resolvers.set(prefix, resolver);
}
export function getDef(key) {
  let d = defCache.get(key);
  if (d) return d;
  const i = key.indexOf(':');
  const prefix = i < 0 ? key : key.slice(0, i);
  const args = i < 0 ? [] : key.slice(i + 1).split(':');
  const r = resolvers.get(prefix);
  if (!r) throw new Error('未注册的模型: ' + key);
  const res = r(...args);
  d = {
    key,
    geo: res.model.build(),
    glow: res.model.buildGlow(),
    leaf: res.model.buildLeaves(),
    mat: res.mat || 'solid',
    shadow: res.shadow !== false,
    receive: res.receive !== false,
    model: res.model,
  };
  defCache.set(key, d);
  return d;
}
export function hasModel(key) {
  try { getDef(key); return true; } catch (e) { return false; }
}

/* 一种模型的实例组:实体 / 发光 / 树叶 三个 InstancedMesh 共用同一份矩阵 */
class Group {
  constructor(layer, def, cap = 32) {
    this.layer = layer;
    this.def = def;
    this.count = 0;
    this.meshes = [];
    this._make(cap);
  }
  _make(cap) {
    const def = this.def, layer = this.layer;
    const old = this.matrix;
    this.matrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16).setUsage(THREE.DynamicDrawUsage);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);
    if (old) { this.matrix.array.set(old.array); this.tint.array.set(this._oldTint.array); }
    this._oldTint = this.tint;
    for (const m of this.meshes) { layer.root.remove(m); m.dispose(); }
    this.meshes = [];
    const mk = (geo, mat, cast, recv, tinted) => {
      if (!geo || !geo.attributes.position) return null;
      const im = new THREE.InstancedMesh(geo, mat, 0);
      im.frustumCulled = false;
      im.instanceMatrix = this.matrix;
      if (tinted) im.instanceColor = this.tint;
      im.castShadow = cast && layer.shadowsOn !== false; im.receiveShadow = recv;
      im.userData.cast = cast;
      layer.root.add(im); this.meshes.push(im);
      return im;
    };
    this.solid = mk(def.geo, WORLD_MAT[def.mat](), def.shadow, def.receive, true);
    this.glow = mk(def.glow, glowMat(), false, false, false);
    this.leaf = mk(def.leaf, leafMat(), def.shadow, true, false);
    if (this.leaf) this.leaf.customDepthMaterial = leafDepthMat();
    this.cap = cap;
  }
  push(m, r, g, b) {
    if (this.count >= this.cap) this._make(this.cap * 2);
    const i = this.count++;
    m.toArray(this.matrix.array, i * 16);
    const ca = this.tint.array;
    ca[i * 3] = r; ca[i * 3 + 1] = g; ca[i * 3 + 2] = b;
  }
  finish() {
    const n = this.count;
    for (const m of this.meshes) { m.count = n; m.visible = n > 0; }
    this.matrix.clearUpdateRanges(); this.matrix.addUpdateRange(0, n * 16); this.matrix.needsUpdate = true;
    this.tint.clearUpdateRanges(); this.tint.addUpdateRange(0, n * 3); this.tint.needsUpdate = true;
  }
}

export class InstanceLayer {
  constructor(parent) {
    this.root = new THREE.Group();
    this.root.name = 'instances';
    parent.add(this.root);
    this.groups = new Map();
  }
  begin() {
    for (const g of this.groups.values()) g.count = 0;
  }
  /* 放置一个实例;sx/sy/sz 缩放,tint 为 THREE.Color 或 undefined */
  place(key, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, tint = null, rx = 0, rz = 0) {
    let g = this.groups.get(key);
    if (!g) {
      g = new Group(this, getDef(key));
      this.groups.set(key, g);
    }
    _p.set(x, y, z);
    _e.set(rx, ry, rz, 'YXZ');
    _q.setFromEuler(_e);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    if (tint) g.push(_m, tint.r, tint.g, tint.b);
    else g.push(_m, 1, 1, 1);
  }
  end() {
    for (const g of this.groups.values()) g.finish();
  }
  setShadows(on) {
    this.shadowsOn = on;
    for (const g of this.groups.values()) for (const m of g.meshes) m.castShadow = on && m.userData.cast;
  }
}
