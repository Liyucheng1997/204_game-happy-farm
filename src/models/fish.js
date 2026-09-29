/* ============================================================
   鱼类模型:朝向 +Z,带尾巴摆动动画
   ============================================================ */
import * as THREE from 'three';
import { Model, mix, shade, col } from '../gfx/builder.js';
import { MAT } from '../gfx/materials.js';
import { TAU } from '../core/util.js';

const SP = {
  goldfish:  { len: 0.5,  h: 0.3,  w: 0.22, top: 0xff7a14, mid: 0xff9a2e, belly: 0xffd08a, fin: 0xff8a20, tail: 'fan',  big: 1.5 },
  crucian:   { len: 0.6,  h: 0.3,  w: 0.2,  top: 0x8a8a5a, mid: 0xb4b47c, belly: 0xece8c8, fin: 0x9a9a68, tail: 'fork', big: 1 },
  grasscarp: { len: 0.85, h: 0.26, w: 0.2,  top: 0x5a6a3a, mid: 0x86985a, belly: 0xdfe4b8, fin: 0x707f50, tail: 'fork', big: 1 },
  koi:       { len: 0.85, h: 0.27, w: 0.22, top: 0xfff5ee, mid: 0xfff5ee, belly: 0xffffff, fin: 0xfff0e8, tail: 'fan', big: 1.3, pattern: 'koi' },
  bass:      { len: 0.8,  h: 0.29, w: 0.2,  top: 0x4a6a3a, mid: 0x7f9c58, belly: 0xe6e8c4, fin: 0x5a7a48, tail: 'fork', big: 1, pattern: 'stripe', spiny: true },
  trout:     { len: 0.8,  h: 0.25, w: 0.18, top: 0x7a8a7a, mid: 0xb6c4b2, belly: 0xf0f2e8, fin: 0xa0aa98, tail: 'fork', big: 1, pattern: 'trout' },
  catfish:   { len: 0.95, h: 0.24, w: 0.32, top: 0x40382e, mid: 0x6a5a48, belly: 0xc8b8a0, fin: 0x54483a, tail: 'round', big: 1, whiskers: true },
  sturgeon:  { len: 1.2,  h: 0.22, w: 0.22, top: 0x505862, mid: 0x8a929c, belly: 0xe8e8e0, fin: 0x606870, tail: 'shark', big: 1, snout: true, scutes: true },
  arowana:   { len: 1.15, h: 0.3,  w: 0.15, top: 0xc8a850, mid: 0xefd48a, belly: 0xfff2c8, fin: 0xd8a848, tail: 'round', big: 1, whiskers: true, longFin: true, sheen: true },
};
export const FISH_IDS = Object.keys(SP);

function koiPattern(x, y, z) {
  const a = Math.sin(z * 9 + 1.3) * Math.sin(x * 22 + y * 12 + 2) + Math.sin(z * 4.5 + 3) * 0.6;
  if (a > 0.72) return 0xe83a1c;
  if (a < -1.0) return 0x1e1c22;
  return 0xfff5ee;
}

/* 返回 { body:Model, tail:Model, tailPivotZ } —— 单位:总长约为 sp.len */
function buildFish(id) {
  const sp = SP[id];
  const L = sp.len, H = sp.h, W = sp.w;
  const body = new Model();
  // cf 在球体局部坐标(半径 0.5)里计算,yn/zn ∈ [-1,1],zn=+1 为鼻端
  const cf = (x, y, z) => {
    if (sp.pattern === 'koi') return koiPattern(x, y, z);
    const yn = y / 0.5, zn = z / 0.5, xn = x / 0.5;
    const t = THREE.MathUtils.clamp((yn + 1) * 0.5, 0, 1);
    let c = mix(sp.belly, sp.mid, THREE.MathUtils.smoothstep(t, 0.3, 0.5));
    c = mix(c, sp.top, THREE.MathUtils.smoothstep(t, 0.62, 0.95));
    if (sp.pattern === 'stripe' && Math.abs(yn - 0.05) < 0.1 && zn < 0.7) c = mix(c, 0x2a3a22, 0.75);
    if (sp.pattern === 'trout') {
      if (Math.abs(yn - 0.05) < 0.16) c = mix(c, 0xe86a7a, 0.8);
      if (yn > 0.1 && Math.sin(zn * 25 + xn * 9) > 0.9) c = mix(c, 0x30382e, 0.85);
    }
    if (sp.sheen) c = mix(c, 0xfff6c8, 0.35 + 0.25 * Math.sin(zn * 14 + yn * 10));
    return c;
  };
  // 身体:拉长椭球
  body.sphere(0.5, { s: [W, H, L * 0.85], seg: 14, hseg: 10, cf, p: [0, 0, L * 0.02] });
  // 尾柄
  body.cone(H * 0.24, L * 0.28, { p: [0, 0, -L * 0.34], r: [-Math.PI / 2, 0, 0], c: mix(sp.mid, sp.top, 0.6), seg: 8 });
  // 头部的眼睛和嘴
  [-1, 1].forEach((s) => {
    body.sphere(H * 0.11, { p: [s * W * 0.42, H * 0.14, L * 0.3], c: 0x111111, seg: 6 });
    body.sphere(H * 0.04, { p: [s * W * 0.45, H * 0.19, L * 0.33], c: 0xffffff, seg: 4 });
    // 胸鳍
    body.leaf(L * 0.2, L * 0.1, { p: [s * W * 0.48, -H * 0.08, L * 0.15], r: [1.4, s > 0 ? 1.0 : -1.0, s * 0.25], c: sp.fin, seg: 1, bend: 0.5 });
  });
  if (sp.snout) body.cone(H * 0.16, L * 0.22, { p: [0, -H * 0.05, L * 0.46], r: [Math.PI / 2, 0, 0], c: sp.mid, seg: 8 });
  if (sp.whiskers) [-1, 1].forEach((s) => {
    body.tube([[s * W * 0.18, -H * 0.1, L * 0.45], [s * W * 0.4, -H * 0.12, L * 0.55], [s * W * 0.6, -H * 0.05, L * 0.6]], 0.006, { c: mix(sp.mid, 0xffffff, 0.3), seg: 3, tseg: 4 });
  });
  // 背鳍
  const dh = sp.longFin ? H * 0.5 : H * 0.7;
  body.leaf(dh, L * 0.32, { p: [0, H * 0.4, L * 0.15 - (sp.longFin ? L * 0.1 : 0)], r: [-Math.PI / 2 + 0.05, Math.PI, 0], c: sp.fin, c2: shade(sp.fin, 1.15), seg: 2, bend: -0.5, fold: 0.02 });
  if (sp.spiny) for (let i = 0; i < 4; i++) body.cone(0.008, H * 0.5, { p: [0, H * 0.38, -L * 0.02 + i * L * 0.05], r: [-0.2, 0, 0], c: shade(sp.fin, 0.8), seg: 3 });
  if (sp.scutes) for (let i = 0; i < 5; i++) body.cone(H * 0.07, H * 0.12, { p: [0, H * 0.45, L * 0.25 - i * L * 0.11], c: 0xa8a8a0, seg: 4 });
  // 腹鳍/臀鳍
  body.leaf(H * 0.4, L * 0.16, { p: [0, -H * 0.42, -L * 0.15], r: [Math.PI / 2 + 0.1, 0, 0], c: sp.fin, seg: 1, bend: 0.3 });

  const tail = new Model();
  const tc = sp.fin;
  const tl = L * (sp.tail === 'fan' ? 0.42 : 0.32);
  const th = H * (sp.tail === 'fan' ? 1.05 : 0.9);
  if (sp.tail === 'fork') {
    [-1, 1].forEach((s) => tail.sphere(0.5, { p: [0, s * th * 0.28, -tl * 0.42], s: [0.03, th * 0.55, tl * 0.9], r: [s * -0.4, 0, 0], c: tc, seg: 6, hseg: 5 }));
  } else if (sp.tail === 'shark') {
    tail.sphere(0.5, { p: [0, th * 0.35, -tl * 0.45], s: [0.03, th * 0.9, tl * 0.9], r: [-0.55, 0, 0], c: tc, seg: 6, hseg: 5 });
    tail.sphere(0.5, { p: [0, -th * 0.15, -tl * 0.35], s: [0.03, th * 0.4, tl * 0.6], r: [0.5, 0, 0], c: tc, seg: 6, hseg: 5 });
  } else {
    tail.sphere(0.5, { p: [0, 0, -tl * 0.5], s: [0.035, th, tl], c: tc, c2: shade(tc, 1.2), seg: 8, hseg: 6 });
    if (sp.tail === 'fan') tail.sphere(0.5, { p: [0.0, 0, -tl * 0.5], s: [0.02, th * 1.15, tl * 1.15], c: shade(tc, 1.15), seg: 8, hseg: 6, r: [0, 0.25, 0] });
  }
  return { body, tail, sp, tailZ: -L * 0.46 };
}

export class FishRig {
  constructor(id, size = 1) {
    this.id = id;
    const { body, tail, sp, tailZ } = buildFish(id);
    this.sp = sp;
    this.group = new THREE.Group();
    this.inner = new THREE.Group();
    this.group.add(this.inner);
    const bm = new THREE.Mesh(body.build(), MAT.solid());
    bm.castShadow = false;
    this.inner.add(bm);
    this.tail = new THREE.Group();
    this.tail.position.set(0, 0, tailZ);
    const tm = new THREE.Mesh(tail.build(), MAT.double());
    this.tail.add(tm);
    this.inner.add(this.tail);
    this.group.scale.setScalar(size);
    this.t = Math.random() * 10;
    this.len = sp.len;
  }
  update(dt, speed = 1) {
    this.t += dt * (2 + speed * 4);
    this.tail.rotation.y = Math.sin(this.t * 2.2) * (0.35 + 0.25 * speed);
    this.inner.rotation.y = Math.sin(this.t * 2.2 - 1.2) * 0.1 * speed;
  }
  dispose() {
    this.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }
}

export function galleryScene({ stage, animated }) {
  FISH_IDS.forEach((id, i) => {
    const f = new FishRig(id, 1.5);
    f.group.position.set(i * 1.6, 0.35, 0);
    f.group.rotation.y = 0.6;
    stage.add(f.group);
    animated.push((dt) => f.update(dt, 1));
    const g = new FishRig(id, 1.5);
    g.group.position.set(i * 1.6, 0.35, 2);
    g.group.rotation.y = Math.PI / 2;
    stage.add(g.group);
    animated.push((dt) => g.update(dt, 1));
  });
  return '鱼类';
}
