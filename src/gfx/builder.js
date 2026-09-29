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
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash3, TAU } from '../core/util.js';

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
  }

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
  buildGlow() {
    if (!this.glowParts.length) return null;
    if (!this._glow) {
      this._glow = mergeGeometries(this.glowParts, false);
      this._glow.computeBoundingSphere();
    }
    return this._glow;
  }
}
