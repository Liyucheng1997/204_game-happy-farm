/* ============================================================
   Model —— 程序化建模工具
   把一堆基础几何体(带顶点色)合并成一个 BufferGeometry。
   约定:box / cyl / cone 的锚点在【底面中心】,sphere / ico / capsule / torus 的锚点在中心。
   选项 o:
     p:[x,y,z] 位置   r:[rx,ry,rz] 旋转(YXZ 顺序)   s:数字或[sx,sy,sz] 缩放
     c:颜色  c2:顶部渐变色(沿零件竖直方向)  ao:底部压暗量(0~1)
     cf:(x,y,z)=>颜色  按【局部坐标】逐顶点着色(条纹、斑点、网格纹)
     jit:顶点抖动幅度   flat:平直着色(低多边形)   vary:每面明暗随机幅度
     glow:true 放入发光层(夜晚点亮)   seg:分段数
   ============================================================ */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash3, TAU } from '../core/util.js';
import { LeafSet } from './foliage.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c1 = new THREE.Color();
const _c2 = new THREE.Color();
const _c3 = new THREE.Color();

export const col = (c) => (c instanceof THREE.Color ? c : new THREE.Color(c));
export function mix(a, b, t) {
  return new THREE.Color().copy(col(a)).lerp(col(b), t);
}
export function shade(c, k) {
  const o = new THREE.Color().copy(col(c));
  if (k < 1) o.multiplyScalar(k);
  else o.lerp(new THREE.Color(1, 1, 1), Math.min(1, k - 1));
  return o;
}

function jitterGeo(g, amt, seed) {
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const qx = Math.round(x * 200), qy = Math.round(y * 200), qz = Math.round(z * 200);
    pos.setXYZ(
      i,
      x + (hash3(qx, qy, qz, seed + 1) - 0.5) * 2 * amt,
      y + (hash3(qx, qy, qz, seed + 2) - 0.5) * 2 * amt,
      z + (hash3(qx, qy, qz, seed + 3) - 0.5) * 2 * amt
    );
  }
  pos.needsUpdate = true;
}

/* 叶片:沿长度弯曲的窄叶,原点在叶基,朝 +Y 生长并向 +Z 弯曲 */
function leafGeo(len, wid, bend = 0.7, fold = 0.18, seg = 4) {
  const pos = [], idx = [];
  let y = 0, z = 0;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    if (i > 0) {
      const th = bend * (t - 0.5 / seg);
      y += (len / seg) * Math.cos(th);
      z += (len / seg) * Math.sin(th);
    }
    const w = wid * 0.5 * (t < 0.3 ? 0.35 + (t / 0.3) * 0.65 : 1 - ((t - 0.3) / 0.7) * 0.97) * (i === seg ? 0.05 : 1);
    const lift = wid * fold * (1 - t * 0.6);
    pos.push(-w, y, z, 0, y + lift, z + lift * 0.2, w, y, z);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 3, b = (i + 1) * 3;
    idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class Model {
  constructor() {
    this.parts = [];
    this.glowParts = [];
    this._geo = null;
    this._glow = null;
    this.leaves = null;
  }
  /* 叶簇(见 foliage.js) */
  foliage(o) { (this.leaves ||= new LeafSet()).blob(o); return this; }
  needles(o) { (this.leaves ||= new LeafSet()).cone(o); return this; }

  /* 添加任意几何体(调用者传入新建的几何体,会被就地修改) */
  add(geo, o = {}) {
    let g = geo;
    const hasColor = !!g.attributes.color;
    if (o.jit) {
      jitterGeo(g, o.jit, o.seed || 0);
      if (!o.flat) g.computeVertexNormals();
    }
    if (g.index) g = g.toNonIndexed();
    if (o.flat) g.computeVertexNormals();
    g.deleteAttribute('uv');
    g.deleteAttribute('uv1');

    // 局部坐标着色
    let cfArr = null;
    if (o.cf) {
      const lp = g.attributes.position;
      cfArr = new Float32Array(lp.count * 3);
      for (let i = 0; i < lp.count; i++) {
        const cc = col(o.cf(lp.getX(i), lp.getY(i), lp.getZ(i), i));
        cfArr[i * 3] = cc.r; cfArr[i * 3 + 1] = cc.g; cfArr[i * 3 + 2] = cc.b;
      }
    }

    // 变换
    if (o.p || o.r || o.s !== undefined) {
      const p = o.p || [0, 0, 0];
      const r = o.r || [0, 0, 0];
      _p.set(p[0], p[1], p[2]);
      _e.set(r[0], r[1], r[2], 'YXZ');
      _q.setFromEuler(_e);
      if (o.s === undefined) _s.set(1, 1, 1);
      else if (typeof o.s === 'number') _s.set(o.s, o.s, o.s);
      else _s.set(o.s[0], o.s[1], o.s[2]);
      _m.compose(_p, _q, _s);
      g.applyMatrix4(_m);
    }

    const pos = g.attributes.position;
    const n = pos.count;
    if (!(hasColor && o.c === undefined && !cfArr)) {
      let ymin = Infinity, ymax = -Infinity;
      if (o.c2 !== undefined || o.ao) {
        for (let i = 0; i < n; i++) {
          const y = pos.getY(i);
          if (y < ymin) ymin = y;
          if (y > ymax) ymax = y;
        }
      }
      const base = col(o.c === undefined ? 0xffffff : o.c);
      const top = o.c2 !== undefined ? col(o.c2) : null;
      const arr = new Float32Array(n * 3);
      const span = Math.max(1e-5, ymax - ymin);
      for (let i = 0; i < n; i++) {
        let t = 0;
        if (top || o.ao) t = (pos.getY(i) - ymin) / span;
        if (cfArr) _c2.setRGB(cfArr[i * 3], cfArr[i * 3 + 1], cfArr[i * 3 + 2]);
        else _c2.copy(base);
        if (top) _c2.lerp(top, t);
        if (o.ao) _c2.multiplyScalar(1 - o.ao * (1 - Math.min(1, t * 1.6)));
        if (o.vary) {
          const f = Math.floor(i / 3);
          const k = 1 + (hash3(f, n, (o.seed || 0) + 7, 5) - 0.5) * 2 * o.vary;
          _c2.multiplyScalar(k);
        }
        arr[i * 3] = _c2.r; arr[i * 3 + 1] = _c2.g; arr[i * 3 + 2] = _c2.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    }
    (o.glow ? this.glowParts : this.parts).push(g);
    this._geo = null;
    this._glow = null;
    return this;
  }

  /* 合并另一个模型(保留其顶点色) */
  addModel(model, o = {}) {
    const g = model.build();
    if (g.attributes.position) this.add(g.clone(), { ...o, c: undefined });
    const gg = model.buildGlow();
    if (gg) this.add(gg.clone(), { ...o, c: undefined, glow: true });
    if (model.leaves) {
      const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0], sc = o.s === undefined ? [1, 1, 1] : typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s;
      _m.compose(_p.set(...p), _q.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ')), _s.set(...sc));
      (this.leaves ||= new LeafSet()).add(model.leaves, _m);
    }
    return this;
  }

  box(w, h, d, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (!o.mid) g.translate(0, h / 2, 0);
    return this.add(g, o);
  }
  /* 圆柱 rt 顶半径 rb 底半径 */
  cyl(rt, rb, h, o = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, o.seg || 10, 1, !!o.open);
    if (!o.mid) g.translate(0, h / 2, 0);
    return this.add(g, o);
  }
  cone(r, h, o = {}) {
    const g = new THREE.ConeGeometry(r, h, o.seg || 10, 1);
    if (!o.mid) g.translate(0, h / 2, 0);
    return this.add(g, o);
  }
  sphere(r, o = {}) {
    const g = new THREE.SphereGeometry(r, o.seg || 10, o.hseg || Math.max(4, Math.round((o.seg || 10) * 0.7)));
    return this.add(g, o);
  }
  /* 二十面体:低多边形团块(树冠、岩石、灌木) */
  ico(r, o = {}) {
    const g = new THREE.IcosahedronGeometry(r, o.detail ?? 1);
    return this.add(g, { flat: true, ...o });
  }
  capsule(r, len, o = {}) {
    const g = new THREE.CapsuleGeometry(r, len, o.cseg || 4, o.seg || 8);
    return this.add(g, o);
  }
  torus(R, r, o = {}) {
    const g = new THREE.TorusGeometry(R, r, o.hseg || 6, o.seg || 14);
    g.rotateX(Math.PI / 2);
    return this.add(g, o);
  }
  /* 旋转体:pts = [[半径, 高度], ...] */
  lathe(pts, o = {}) {
    const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), o.seg || 12);
    return this.add(g, o);
  }
  /* 水平面片(朝上) */
  plane(w, d, o = {}) {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    return this.add(g, o);
  }
  leaf(len, wid, o = {}) {
    return this.add(leafGeo(len, wid, o.bend ?? 0.7, o.fold ?? 0.18, o.seg || 4), o);
  }
  /* 沿曲线的管子 */
  tube(points, radius, o = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const g = new THREE.TubeGeometry(curve, o.tseg || 10, radius, o.seg || 5, false);
    if (o.taper !== undefined) {      // 向末端收细
      const P = g.attributes.position, S = o.tseg || 10, R = (o.seg || 5) + 1, c = new THREE.Vector3();
      for (let i = 0; i <= S; i++) { curve.getPointAt(i / S, c); const k = 1 + (o.taper - 1) * (i / S); for (let j = 0; j < R; j++) { const q = i * R + j; P.setXYZ(q, c.x + (P.getX(q) - c.x) * k, c.y + (P.getY(q) - c.y) * k, c.z + (P.getZ(q) - c.z) * k); } }
    }
    return this.add(g, o);
  }
  /* 三角棱柱(人字屋顶):底宽 w,进深 d,高 h;沿 z 拉伸,底面在 y=0 */
  prism(w, d, h, o = {}) {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0);
    sh.lineTo(w / 2, 0);
    sh.lineTo(0, h);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    return this.add(g, { flat: true, ...o });
  }
  /* 多边形柱体:pts=[[x,z],...],高 h */
  poly(pts, h, o = {}) {
    const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], -p[1])));
    const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    return this.add(g, { flat: true, ...o });
  }
  /* 带圆角倒边的方块(视觉更柔和) */
  rbox(w, h, d, r = 0.04, o = {}) {
    const rr = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
    const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    const hx = w / 2 - rr, hy = h / 2 - rr, hz = d / 2 - rr;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const cx = THREE.MathUtils.clamp(v.x, -hx, hx);
      const cy = THREE.MathUtils.clamp(v.y, -hy, hy);
      const cz = THREE.MathUtils.clamp(v.z, -hz, hz);
      const dx = v.x - cx, dy = v.y - cy, dz = v.z - cz;
      const len = Math.hypot(dx, dy, dz) || 1;
      pos.setXYZ(i, cx + (dx / len) * rr, cy + (dy / len) * rr, cz + (dz / len) * rr);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    if (!o.mid) g.translate(0, h / 2, 0);
    return this.add(g, o);
  }

  /* 石头:球面被几个随机平面削过,再加细小起伏;法线平滑但保留棱线。moss:顶部青苔量 */
  rock(r, o = {}) {
    const g0 = new THREE.IcosahedronGeometry(1, o.detail ?? 3);
    g0.deleteAttribute('uv'); g0.deleteAttribute('normal');
    const g = mergeVertices(g0, 1e-4), P = g.attributes.position, sd = (o.seed || 0) * 13 + 1;
    const cuts = [];
    for (let i = 0; i < 9; i++) { const u = hash3(i, 1, sd) * 2 - 1, a = hash3(i, 2, sd) * TAU, q = Math.sqrt(1 - u * u); cuts.push([q * Math.cos(a), u, q * Math.sin(a), 0.62 + hash3(i, 3, sd) * 0.26]); }
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      let k = 1;
      for (const c of cuts) { const d = x * c[0] + y * c[1] + z * c[2]; if (d * k > c[3]) k = c[3] / d; }
      k *= 1 + (hash3(Math.round(x * 90), Math.round(y * 90), Math.round(z * 90), sd) - 0.5) * 0.035;
      P.setXYZ(i, x * k * r * 1.12, y * k * r * 1.12, z * k * r * 1.12);
    }
    g.computeVertexNormals();
    const N = g.attributes.normal, base = col(o.c ?? 0x8a8c8c), top = col(o.c2 ?? shade(base, 1.22)), moss = new THREE.Color(0x5f7f38), CC = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const ny = N.getY(i), h = P.getY(i) / r;
      _c1.copy(base).lerp(top, Math.max(0, ny) * 0.7 + 0.15).multiplyScalar(0.72 + 0.28 * Math.min(1, h * 0.8 + 0.9));
      _c1.multiplyScalar(0.92 + hash3(i, 5, sd) * 0.16);
      if (o.moss) _c1.lerp(moss, Math.max(0, Math.min(1, (ny - 1.05 + o.moss * 0.7 + (hash3(Math.round(P.getX(i) / r * 3), 7, Math.round(P.getZ(i) / r * 3), sd) - 0.5) * 0.6) * 3)) * 0.85);
      CC[i * 3] = _c1.r; CC[i * 3 + 1] = _c1.g; CC[i * 3 + 2] = _c1.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(CC, 3));
    return this.add(g, { p: o.p, r: o.r, s: o.s });
  }
  /* 瓦片人字屋顶:参数与 prism 相同,屋脊沿 z */
  roof(w, d, h, o = {}) {
    const m = new Model(), c = o.c, sd = o.seed || 3;
    const th = Math.atan2(h, w / 2), L = Math.hypot(w / 2, h), t = o.tile || Math.min(0.19, Math.max(0.07, w * 0.085));
    for (const s of [-1, 1]) m.box(L, t * 0.22, d * 0.99, { p: [s * w / 4, h / 2, 0], r: [0, 0, -s * th], mid: true, c: shade(c, 0.42) });
    if (o.gable !== false) m.prism(w * 0.88, d * 0.84, h * 0.88, { c: o.gable ?? shade(c, 0.55) });
    const rows = Math.max(3, Math.round(L / (t * 0.95))), rl = L / rows, cols = Math.max(3, Math.round(d / (t * 1.15))), cw = d / cols;
    for (const s of [-1, 1]) for (let i = 0; i < rows; i++) for (let j = 0; j <= cols; j++) {
      const off = i % 2 ? 0.5 : 0; if (!off && j === cols) continue;
      let z = -d / 2 + (j + 0.5 - (off ? 0.5 : 0)) * cw, ww = cw * 0.95;
      if (off && (j === 0 || j === cols)) { ww *= 0.5; z += j ? -cw * 0.25 : cw * 0.25; }
      const q = (i + 0.5) * rl, r1 = hash3(i, j, s + 5, sd), px = s * (w / 2 - Math.cos(th) * q), py = Math.sin(th) * q;
      const g = new THREE.BoxGeometry(rl * 1.32, t * 0.17, ww);
      m.add(g, { p: [px + s * Math.sin(th) * t * 0.10, py + Math.cos(th) * t * 0.10, z], r: [0, 0, -s * (th - 0.085)], c: shade(c, 0.80 + r1 * 0.34 + (r1 > 0.93 ? -0.18 : 0)) });
    }
    const rc = Math.max(4, Math.round(d / (t * 1.5)));
    for (let i = 0; i < rc; i++) m.cyl(t * 0.36, t * 0.42, d / rc * 1.08, { p: [0, h + t * 0.02, -d / 2 + (i + 0.5) * d / rc], r: [Math.PI / 2, 0, 0], mid: true, c: shade(c, 0.72 + hash3(i, 1, sd) * 0.14), seg: 7 });
    return this.addModel(m, { p: o.p, r: o.r });
  }
  /* 瓦片锥顶(凉亭 / 风车) */
  coneRoof(R, h, o = {}) {
    const m = new Model(), c = o.c, seg = o.seg || 24, t = o.tile || 0.16, L = Math.hypot(R, h), th = Math.atan2(h, R), rows = Math.max(4, Math.round(L / t));
    m.cone(R * 0.97, h * 0.97, { c: shade(c, 0.45), seg });
    const poly = (a) => o.poly ? Math.cos(Math.PI / seg) / Math.cos(((a % (TAU / seg)) + TAU / seg) % (TAU / seg) - Math.PI / seg) : 1;
    for (let i = 0; i < rows; i++) {
      const q = (i + 0.5) / rows, r = R * (1 - q), n = Math.max(5, Math.round((TAU * r) / (t * 1.12)));
      for (let j = 0; j < n; j++) {
        const a = ((j + (i % 2) * 0.5) / n) * TAU, rr = r * poly(a), v = hash3(i, j, 4, o.seed || 1);
        const g = new THREE.BoxGeometry((TAU * rr) / n * 0.96, t * 0.16, (L / rows) * 1.35);
        m.add(g, { p: [Math.sin(a) * (rr + 0.015), q * h + 0.015, Math.cos(a) * (rr + 0.015)], r: [th - 0.08, a, 0], c: shade(c, 0.80 + v * 0.34) });
      }
    }
    return this.addModel(m, { p: o.p, r: o.r });
  }
  /* 碎石墙基:沿矩形周边两层石块 */
  stones(w, d, h, o = {}) {
    const rows = o.rows || 2, rh = h / rows, sd = o.seed || 1;
    for (let k = 0; k < rows; k++) for (const [len, fix, ax] of [[w, d / 2, 0], [w, -d / 2, 0], [d, w / 2, 1], [d, -w / 2, 1]]) {
      const n = Math.max(2, Math.round(len / (rh * 1.7)));
      for (let i = 0; i < n; i++) {
        const u = -len / 2 + (i + 0.5 + (k % 2 ? 0.35 : -0.1)) * (len / n), v = hash3(i, k, ax * 2 + (fix > 0 ? 1 : 0), sd);
        const c = shade(o.c || 0x92928e, 0.80 + v * 0.36);
        const s = [(len / n) * 0.96, rh * 0.94, 0.12 + v * 0.04];
        this.rbox(ax ? s[2] : s[0], s[1], ax ? s[0] : s[2], 0.03, { p: [ax ? fix : Math.min(len / 2 - s[0] / 2, Math.max(-len / 2 + s[0] / 2, u)), k * rh + (o.y || 0), ax ? Math.min(len / 2 - s[0] / 2, Math.max(-len / 2 + s[0] / 2, u)) : fix], c });
      }
    }
    return this;
  }
  /* 竖木板墙:一面。x 宽 w 高 h,朝 +z */
  planks(w, h, o = {}) {
    const m = new Model(), n = Math.max(2, Math.round(w / (o.pw || 0.17)));
    for (let i = 0; i < n; i++) { const v = hash3(i, 3, 1, o.seed || 2); m.box((w / n) * 0.94, h, 0.045 + v * 0.012, { p: [-w / 2 + (i + 0.5) * w / n, 0, 0], c: shade(o.c, 0.84 + v * 0.26), ao: 0.18 }); }
    return this.addModel(m, { p: o.p, r: o.r });
  }

  around(n, fn, start = 0) {
    for (let i = 0; i < n; i++) fn((i / n) * TAU + start, i);
    return this;
  }

  build() {
    if (!this._geo) {
      this._geo = this.parts.length ? mergeGeometries(this.parts, false) : new THREE.BufferGeometry();
      if (this.parts.length) {
        this._geo.computeBoundingBox();
        this._geo.computeBoundingSphere();
      }
    }
    return this._geo;
  }
  buildLeaves() { return this.leaves ? (this._leaf ||= this.leaves.build()) : null; }
  buildGlow() {
    if (!this.glowParts.length) return null;
    if (!this._glow) {
      this._glow = mergeGeometries(this.glowParts, false);
      this._glow.computeBoundingSphere();
    }
    return this._glow;
  }
}
