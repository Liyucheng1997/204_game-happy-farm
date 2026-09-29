/* ============================================================
   InstanceLayer —— 把大量相同模型的实例合批成 InstancedMesh
   模型通过 registry 按 key 惰性构建,如 'crop:radish:2'
   ============================================================ */
import * as THREE from 'three';
import { MAT, glowMat } from './materials.js';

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

class Group {
  constructor(layer, def, cap = 32) {
    this.layer = layer;
    this.def = def;
    this.cap = cap;
    this.count = 0;
    this.solid = null;
    this.glow = null;
    this._make(cap, null);
  }
  _make(cap, old) {
    const def = this.def;
    const mk = (geo, mat) => {
      const im = new THREE.InstancedMesh(geo, mat, cap);
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      im.instanceColor.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = def.shadow;
      im.receiveShadow = def.receive;
      im.count = 0;
      return im;
    };
    const oldS = this.solid, oldG = this.glow;
    this.solid = mk(def.geo, MAT[def.mat]());
    this.layer.root.add(this.solid);
    if (def.glow) {
      this.glow = mk(def.glow, glowMat());
      this.glow.castShadow = false;
      this.glow.receiveShadow = false;
      this.layer.root.add(this.glow);
    }
    if (oldS) {
      this.solid.instanceMatrix.array.set(oldS.instanceMatrix.array);
      this.solid.instanceColor.array.set(oldS.instanceColor.array);
      this.layer.root.remove(oldS);
      oldS.dispose();
    }
    if (oldG && this.glow) {
      this.glow.instanceMatrix.array.set(oldG.instanceMatrix.array);
      this.glow.instanceColor.array.set(oldG.instanceColor.array);
      this.layer.root.remove(oldG);
      oldG.dispose();
    }
    this.cap = cap;
  }
  push(m, r, g, b) {
    if (this.count >= this.cap) this._make(this.cap * 2, true);
    const i = this.count++;
    m.toArray(this.solid.instanceMatrix.array, i * 16);
    const ca = this.solid.instanceColor.array;
    ca[i * 3] = r; ca[i * 3 + 1] = g; ca[i * 3 + 2] = b;
    if (this.glow) {
      m.toArray(this.glow.instanceMatrix.array, i * 16);
      const cg = this.glow.instanceColor.array;
      cg[i * 3] = 1; cg[i * 3 + 1] = 1; cg[i * 3 + 2] = 1;
    }
  }
  finish() {
    const n = this.count;
    this.solid.count = n;
    this.solid.visible = n > 0;
    this.solid.instanceMatrix.needsUpdate = true;
    this.solid.instanceColor.needsUpdate = true;
    if (this.glow) {
      this.glow.count = n;
      this.glow.visible = n > 0;
      this.glow.instanceMatrix.needsUpdate = true;
    }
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
    for (const g of this.groups.values()) {
      g.solid.castShadow = on && g.def.shadow;
    }
    this.shadowsOn = on;
  }
}
