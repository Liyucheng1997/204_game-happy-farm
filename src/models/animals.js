/* ============================================================
   动物模型 + 程序化动画
   朝向 +Z,原点在脚底中心。
   ============================================================ */
import * as THREE from 'three';
import { Model, shade, mix } from '../gfx/builder.js';
import { MAT } from '../gfx/materials.js';
import { TAU, damp, lerp, clamp, mulberry32, hash2 } from '../core/util.js';

const _mat = () => MAT.solid();

function meshOf(model) {
  const me = new THREE.Mesh(model.build(), _mat());
  me.castShadow = true;
  me.receiveShadow = true;
  return me;
}
/* 在父节点下创建带枢轴的部件 */
function part(parent, x, y, z, model) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (model) g.add(meshOf(model));
  parent.add(g);
  return g;
}
function eyes(m, x, y, z, r = 0.02, spread = 1) {
  [-1, 1].forEach((s) => {
    m.sphere(r, { p: [s * x, y, z], c: 0x1a1210, seg: 6, s: [1, 1.1, 0.8] });
    m.sphere(r * 0.35, { p: [s * x + r * 0.3, y + r * 0.4, z + r * 0.6], c: 0xffffff, seg: 4 });
  });
}
function leg(len, r, c, hoof) {
  const m = new Model();
  m.cyl(r * 0.85, r, len, { p: [0, -len, 0], c, seg: 6 });
  if (hoof) m.cyl(r * 0.9, r * 0.95, len * 0.18, { p: [0, -len, 0], c: hoof, seg: 6 });
  return m;
}

/* ---------------- 各物种构造 ---------------- */
const B = {
  chicken(root, o) {
    const baby = o.baby;
    const c = baby ? 0xffe25a : o.variant ? 0xc4783a : 0xfaf6ee;
    const c2 = baby ? 0xfff09a : o.variant ? 0xe09a52 : 0xffffff;
    const body = part(root, 0, 0.2, 0);
    const bm = new Model();
    bm.sphere(0.15, { c, c2, s: [0.88, 0.9, 1.18], seg: 12, ao: 0.2 });
    bm.sphere(0.09, { p: [0, -0.02, 0.1], c: c2, s: [1, 1, 0.8], seg: 8 });
    if (!baby) {
      [-1, 1].forEach((s) => bm.sphere(0.1, { p: [s * 0.125, 0.0, -0.02], s: [0.25, 0.75, 1.1], c: shade(c, 0.93), r: [0.25, 0, s * 0.15], seg: 8 }));
      const tc = o.variant ? [0x6a3a1c, 0x3a2a20] : [0xffffff, 0xe8e2d4];
      for (let i = -1; i <= 1; i++) bm.leaf(0.2, 0.08, { p: [i * 0.03, 0.02, -0.14], r: [-0.5 - Math.abs(i) * 0.1, i * 0.4, 0], c: tc[i ? 1 : 0], seg: 3, bend: 0.4 });
    } else {
      [-1, 1].forEach((s) => bm.sphere(0.05, { p: [s * 0.1, 0, -0.01], s: [0.4, 0.8, 1], c: shade(c, 0.95), seg: 6 }));
    }
    body.add(meshOf(bm));
    const head = part(body, 0, 0.16, 0.115);
    const hm = new Model();
    hm.sphere(baby ? 0.085 : 0.075, { c, c2, seg: 10 });
    hm.cone(0.025, 0.055, { p: [0, -0.005, 0.07], r: [Math.PI / 2, 0, 0], c: 0xffa026, seg: 5 });
    eyes(hm, 0.045, 0.018, 0.055, 0.014);
    if (!baby) {
      for (let i = 0; i < 3; i++) hm.sphere(0.022, { p: [0, 0.075 - Math.abs(i - 1) * 0.008, -0.012 + (i - 1) * 0.03], c: 0xe02c2c, seg: 5 });
      hm.sphere(0.02, { p: [0, -0.06, 0.055], c: 0xe02c2c, s: [0.8, 1.3, 0.8], seg: 5 });
    }
    head.add(meshOf(hm));
    const legs = [-1, 1].map((s) => {
      const lm = leg(0.13, 0.014, 0xf0a030);
      [-1, 0, 1].forEach((k) => lm.box(0.012, 0.01, 0.05, { p: [k * 0.015, -0.13, 0.03], r: [0, k * 0.4, 0], c: 0xf0a030 }));
      return part(root, s * 0.05, 0.14, 0.0, lm);
    });
    return { body, head, legs, gait: 'biped', h: 0.36, amp: 0.9, bob: 0.02 };
  },

  duck(root, o) {
    const baby = o.baby;
    const c = baby ? 0xffe25a : o.variant ? 0x9a6a3a : 0xfdfdfb;
    const body = part(root, 0, 0.17, 0);
    const bm = new Model();
    bm.sphere(0.16, { c, c2: shade(c, 1.1), s: [0.85, 0.75, 1.3], seg: 12, ao: 0.2 });
    if (!baby) {
      [-1, 1].forEach((s) => bm.sphere(0.1, { p: [s * 0.125, 0.02, -0.02], s: [0.25, 0.7, 1.1], c: shade(c, 0.92), r: [0.2, 0, s * 0.1], seg: 8 }));
      bm.cone(0.06, 0.12, { p: [0, 0.05, -0.2], r: [-1.5, 0, 0], c: shade(c, 0.9), seg: 6 });
    }
    body.add(meshOf(bm));
    const head = part(body, 0, 0.13, 0.15);
    const hm = new Model();
    const hc = baby ? 0xffe25a : o.variant ? 0x3f7a4a : 0x3f8a5a;
    hm.sphere(baby ? 0.09 : 0.075, { c: baby ? c : (o.variant ? hc : c), seg: 10 });
    hm.box(0.05, 0.016, 0.07, { p: [0, -0.03, 0.06], c: 0xffa826, s: [1, 1, 1] });
    eyes(hm, 0.045, 0.02, 0.05, 0.013);
    head.add(meshOf(hm));
    const legs = [-1, 1].map((s) => {
      const lm = leg(0.09, 0.013, 0xf09a26);
      lm.box(0.05, 0.008, 0.06, { p: [0, -0.09, 0.02], c: 0xf09a26 });
      return part(root, s * 0.06, 0.09, 0.0, lm);
    });
    return { body, head, legs, gait: 'biped', h: 0.36, amp: 0.7, bob: 0.015, waddle: 0.12 };
  },

  rabbit(root, o) {
    const cols = [[0xf6f2ec, 0xffffff], [0xb89870, 0xd0b48c], [0x9a9a9e, 0xb8b8bc]][o.variant % 3];
    const c = cols[0];
    const body = part(root, 0, 0.13, 0);
    const bm = new Model();
    bm.sphere(0.14, { c, c2: cols[1], s: [0.88, 0.85, 1.2], seg: 12, ao: 0.2 });
    [-1, 1].forEach((s) => bm.sphere(0.075, { p: [s * 0.08, -0.03, -0.07], s: [0.6, 1, 1.3], c: shade(c, 0.95), seg: 8 }));
    bm.sphere(0.045, { p: [0, 0.0, -0.17], c: 0xffffff, seg: 8 });
    body.add(meshOf(bm));
    const head = part(body, 0, 0.09, 0.14);
    const hm = new Model();
    hm.sphere(0.085, { c, c2: cols[1], s: [1, 0.95, 1.1], seg: 10 });
    hm.sphere(0.02, { p: [0, -0.015, 0.09], c: 0xf08a9a, seg: 5 });
    eyes(hm, 0.05, 0.02, 0.06, 0.016);
    [-1, 1].forEach((s) => {
      hm.capsule(0.03, 0.13, { p: [s * 0.04, 0.16, -0.02], r: [-0.15, 0, s * 0.18], c, c2: cols[1], seg: 6, s: [0.85, 1, 0.6] });
      hm.capsule(0.015, 0.11, { p: [s * 0.04, 0.16, -0.005], r: [-0.15, 0, s * 0.18], c: 0xf4b0be, seg: 5, s: [0.7, 1, 0.5] });
    });
    head.add(meshOf(hm));
    const legs = [-1, 1].map((s) => {
      const lm = new Model();
      lm.sphere(0.03, { p: [0, -0.02, 0.02], c, s: [0.8, 0.8, 1.4], seg: 6 });
      return part(root, s * 0.06, 0.06, 0.1, lm);
    });
    return { body, head, legs, gait: 'hop', h: 0.4, amp: 0.6 };
  },

  sheep(root, o) {
    const wool = 0xf6f0e2;
    const body = part(root, 0, 0.36, 0);
    const wm = new Model();
    const rng = mulberry32(5);
    wm.ico(0.24, { p: [0, 0, 0], s: [0.95, 0.9, 1.3], c: wool, c2: 0xffffff, detail: 1, jit: 0.02, vary: 0.04, ao: 0.25 });
    for (let i = 0; i < 12; i++) {
      const a = rng() * TAU, y = (rng() - 0.3) * 0.2;
      wm.ico(0.11 + rng() * 0.04, { p: [Math.sin(a) * 0.2, y, (rng() - 0.5) * 0.4], c: wool, c2: 0xffffff, detail: 1, vary: 0.05, seed: i });
    }
    const woolMesh = meshOf(wm);
    body.add(woolMesh);
    const sm = new Model(); // 剪毛后
    sm.sphere(0.19, { c: 0xecd0bc, c2: 0xf4dccb, s: [0.85, 0.8, 1.25], seg: 10 });
    [0.1, -0.12].forEach((z, i) => sm.ico(0.07, { p: [0.0, 0.12, z], c: wool, detail: 0 }));
    const shornMesh = meshOf(sm);
    shornMesh.visible = false;
    body.add(shornMesh);
    const head = part(body, 0, 0.1, 0.27);
    const hm = new Model();
    hm.sphere(0.095, { c: 0x4a423c, c2: 0x5a5048, s: [0.9, 1, 1.15], seg: 10 });
    hm.ico(0.1, { p: [0, 0.09, -0.02], c: wool, detail: 1, s: [1, 0.6, 1] });
    [-1, 1].forEach((s) => hm.sphere(0.045, { p: [s * 0.1, 0.03, -0.02], s: [1.4, 0.5, 0.8], r: [0, 0, s * -0.4], c: 0x4a423c, seg: 6 }));
    eyes(hm, 0.055, 0.02, 0.075, 0.017);
    hm.sphere(0.02, { p: [0, -0.02, 0.105], c: 0x2a2220, seg: 5 });
    head.add(meshOf(hm));
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => part(root, sx * 0.1, 0.2, sz * 0.14, leg(0.2, 0.026, 0x4a423c)));
    const tail = part(body, 0, 0.02, -0.28, (() => { const t = new Model(); t.ico(0.05, { c: wool, detail: 0 }); return t; })());
    return { body, head, legs, tail, gait: 'quad', h: 0.62, amp: 0.55, bob: 0.015, woolMesh, shornMesh };
  },

  pig(root, o) {
    const pink = 0xf6a9b4, pinkD = 0xe08a98;
    const body = part(root, 0, 0.28, 0);
    const bm = new Model();
    bm.sphere(0.25, { c: pink, c2: 0xffc4cc, s: [0.9, 0.85, 1.25], seg: 14, ao: 0.2 });
    body.add(meshOf(bm));
    const head = part(body, 0, 0.05, 0.27);
    const hm = new Model();
    hm.sphere(0.13, { c: pink, c2: 0xffc4cc, s: [1, 0.95, 1], seg: 12 });
    hm.cyl(0.06, 0.065, 0.05, { p: [0, -0.04, 0.1], r: [Math.PI / 2, 0, 0], c: pinkD, seg: 10, mid: true });
    [-1, 1].forEach((s) => hm.sphere(0.012, { p: [s * 0.022, -0.04, 0.128], c: 0x8a4a58, seg: 4 }));
    eyes(hm, 0.065, 0.03, 0.105, 0.017);
    [-1, 1].forEach((s) => hm.cone(0.05, 0.09, { p: [s * 0.09, 0.09, 0.0], r: [0.3, 0, s * -0.8], c: pinkD, c2: pink, seg: 4 }));
    head.add(meshOf(hm));
    const tail = part(body, 0, 0.08, -0.29, (() => { const t = new Model(); t.tube([[0, 0, 0], [0, 0.05, -0.03], [0.03, 0.09, -0.02], [0.03, 0.06, 0.02]], 0.01, { c: pinkD, seg: 4, tseg: 8 }); return t; })());
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => part(root, sx * 0.12, 0.15, sz * 0.16, leg(0.15, 0.04, pink, 0x8a5a4a)));
    return { body, head, legs, tail, gait: 'quad', h: 0.5, amp: 0.55, bob: 0.012 };
  },

  cow(root, o) {
    const patterns = [
      (x, y, z) => (Math.sin(x * 7 + 1) * Math.sin(z * 6.5) + Math.sin(y * 9 + z * 3) * 0.6 > 0.35 ? 0x2a2624 : 0xfbf8f2),
      (x, y, z) => (Math.sin(x * 5 + 2) * Math.sin(z * 5.5 + 1) + Math.sin(y * 7) * 0.5 > 0.2 ? 0x8a4a22 : 0xfbf3e8),
    ];
    const pf = patterns[o.variant % 2];
    const body = part(root, 0, 0.5, 0);
    const bm = new Model();
    bm.rbox(0.46, 0.4, 0.86, 0.16, { mid: true, cf: pf, seg: 8 });
    bm.sphere(0.09, { p: [0, -0.22, -0.18], s: [1.1, 0.7, 1.4], c: 0xf6b0b8, seg: 8 });
    [-1, 1].forEach((s) => bm.sphere(0.025, { p: [s * 0.06, -0.3, -0.22], c: 0xf09aa4, seg: 5 }));
    body.add(meshOf(bm));
    const head = part(body, 0, 0.1, 0.47);
    const hm = new Model();
    hm.rbox(0.24, 0.24, 0.26, 0.08, { mid: true, cf: (x, y, z) => pf(x * 1.2 + 1, y, z * 1.4 + 3), seg: 8 });
    hm.rbox(0.19, 0.12, 0.12, 0.05, { p: [0, -0.07, 0.15], mid: true, c: 0xf6b0b8 });
    [-1, 1].forEach((s) => {
      hm.sphere(0.014, { p: [s * 0.04, -0.06, 0.212], c: 0x8a4a58, seg: 4 });
      hm.cone(0.03, 0.12, { p: [s * 0.1, 0.14, -0.02], r: [0, 0, s * -0.5], c: 0xf0e2c0, seg: 6 });
      hm.sphere(0.055, { p: [s * 0.155, 0.06, -0.03], s: [1.6, 0.5, 0.9], r: [0, 0, s * -0.3], c: 0x3a3230, seg: 6 });
    });
    eyes(hm, 0.09, 0.05, 0.11, 0.022);
    head.add(meshOf(hm));
    const tail = part(body, 0, 0.12, -0.45, (() => { const t = new Model(); t.tube([[0, 0, 0], [0, -0.14, -0.04], [0, -0.3, -0.02]], 0.012, { c: 0x2a2624, seg: 4, tseg: 5 }); t.sphere(0.035, { p: [0, -0.33, -0.02], s: [1, 1.5, 1], c: 0x2a2624, seg: 6 }); return t; })());
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => part(root, sx * 0.16, 0.3, sz * 0.3, leg(0.3, 0.05, 0xf3ede4, 0x3a3230)));
    return { body, head, legs, tail, gait: 'quad', h: 0.85, amp: 0.45, bob: 0.01 };
  },

  goat(root, o) {
    const c = o.variant ? 0xa8845a : 0xf4f0e6, c2 = o.variant ? 0xc8a478 : 0xffffff;
    const body = part(root, 0, 0.36, 0);
    const bm = new Model();
    bm.capsule(0.15, 0.3, { r: [Math.PI / 2, 0, 0], c, c2, seg: 8, s: [1, 1, 1] });
    body.add(meshOf(bm));
    const head = part(body, 0, 0.14, 0.3);
    const hm = new Model();
    hm.sphere(0.09, { c, c2, s: [0.9, 1, 1.15], seg: 10 });
    hm.box(0.07, 0.07, 0.1, { p: [0, -0.1, 0.06], c: shade(c, 0.95) });
    hm.cone(0.03, 0.09, { p: [0, -0.16, 0.03], r: [Math.PI, 0, 0], c: 0xe8e2d4, seg: 4 });
    eyes(hm, 0.06, 0.02, 0.07, 0.018);
    [-1, 1].forEach((s) => {
      hm.tube([[s * 0.04, 0.07, -0.01], [s * 0.05, 0.16, -0.06], [s * 0.05, 0.2, -0.14]], 0.014, { c: 0xd8cfae, seg: 5, tseg: 6 });
      hm.sphere(0.04, { p: [s * 0.11, 0.0, -0.01], s: [1.6, 0.5, 0.9], r: [0, 0, s * -0.3], c: shade(c, 0.92), seg: 6 });
    });
    head.add(meshOf(hm));
    const tail = part(body, 0, 0.1, -0.3, (() => { const t = new Model(); t.cone(0.03, 0.09, { r: [-0.7, 0, 0], c, seg: 5 }); return t; })());
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => part(root, sx * 0.08, 0.24, sz * 0.2, leg(0.24, 0.022, shade(c, 0.9), 0x3a3230)));
    return { body, head, legs, tail, gait: 'quad', h: 0.68, amp: 0.55, bob: 0.012 };
  },

  alpaca(root, o) {
    const c = [0xf3e6d0, 0xb8946a, 0xefefef][o.variant % 3], c2 = shade(c, 1.12);
    const body = part(root, 0, 0.5, 0);
    const bm = new Model();
    bm.ico(0.26, { s: [0.85, 0.9, 1.25], c, c2, detail: 1, jit: 0.015, vary: 0.03, ao: 0.2 });
    for (let i = 0; i < 8; i++) bm.ico(0.1, { p: [Math.sin(i * 1.2) * 0.17, (i % 3 - 1) * 0.07, ((i * 7) % 9 - 4) * 0.055], c, c2, detail: 1, vary: 0.04, seed: i });
    body.add(meshOf(bm));
    const neck = part(body, 0, 0.1, 0.24);
    const nm = new Model();
    nm.tube([[0, 0, 0], [0, 0.16, 0.05], [0, 0.34, 0.06]], 0.065, { c, c2, seg: 8, tseg: 6 });
    neck.add(meshOf(nm));
    const head = part(neck, 0, 0.36, 0.07);
    const hm = new Model();
    hm.sphere(0.08, { c, c2, s: [0.9, 1, 1.15], seg: 10 });
    hm.ico(0.085, { p: [0, 0.07, -0.02], c, c2, detail: 1, s: [1, 0.8, 1] });
    hm.sphere(0.05, { p: [0, -0.03, 0.07], s: [0.9, 0.8, 1], c: shade(c, 0.95), seg: 8 });
    hm.sphere(0.012, { p: [0, -0.025, 0.115], c: 0x3a2a24, seg: 4 });
    eyes(hm, 0.05, 0.03, 0.06, 0.018);
    [-1, 1].forEach((s) => hm.cone(0.024, 0.11, { p: [s * 0.05, 0.1, -0.02], r: [0, 0, s * -0.15], c: shade(c, 0.95), seg: 5 }));
    head.add(meshOf(hm));
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => part(root, sx * 0.1, 0.35, sz * 0.2, leg(0.35, 0.03, shade(c, 0.95), 0x5a4a3a)));
    return { body, head: neck, legs, gait: 'quad', h: 1.05, amp: 0.45, bob: 0.01, headPivot: head };
  },

  dog(root, o) {
    const c = o.variant ? 0x6a5040 : 0xe0a04a, c2 = o.variant ? 0x8a6a54 : 0xf4c072;
    const body = part(root, 0, 0.27, 0);
    const bm = new Model();
    bm.capsule(0.1, 0.24, { r: [Math.PI / 2, 0, 0], c, c2, seg: 8 });
    bm.torus(0.105, 0.017, { p: [0, 0, 0.16], r: [0, 0, 0], c: 0xd8322a, seg: 12, hseg: 4, s: [1, 1, 1] });
    body.add(meshOf(bm));
    const head = part(body, 0, 0.1, 0.22);
    const hm = new Model();
    hm.sphere(0.095, { c, c2, seg: 10 });
    hm.rbox(0.08, 0.07, 0.1, 0.03, { p: [0, -0.04, 0.09], mid: true, c: shade(c2, 1.1) });
    hm.sphere(0.024, { p: [0, -0.01, 0.145], c: 0x1e1614, seg: 6 });
    eyes(hm, 0.05, 0.03, 0.075, 0.017);
    [-1, 1].forEach((s) => hm.sphere(0.05, { p: [s * 0.09, 0.02, -0.01], s: [0.45, 1.25, 0.85], r: [0, 0, s * -0.3], c: shade(c, 0.78), seg: 7 }));
    head.add(meshOf(hm));
    const tail = part(body, 0, 0.06, -0.24, (() => { const t = new Model(); t.tube([[0, 0, 0], [0, 0.07, -0.05], [0, 0.17, -0.06]], 0.024, { c, c2, seg: 5, tseg: 5 }); return t; })());
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => part(root, sx * 0.06, 0.18, sz * 0.15, leg(0.18, 0.03, shade(c, 0.95), shade(c2, 1.1))));
    return { body, head, legs, tail, gait: 'quad', h: 0.5, amp: 0.8, bob: 0.02, wag: 1 };
  },

  cat(root, o) {
    const c = [0xe8903a, 0x9a9aa2, 0x2e2a2c, 0xf2ece0][o.variant % 4], c2 = shade(c, 1.15);
    const body = part(root, 0, 0.2, 0);
    const bm = new Model();
    bm.capsule(0.075, 0.24, { r: [Math.PI / 2, 0, 0], c, c2, seg: 8 });
    if (o.variant % 4 < 2) for (let i = 0; i < 4; i++) bm.box(0.16, 0.012, 0.015, { p: [0, 0.06, -0.08 + i * 0.05], c: shade(c, 0.72), mid: true });
    body.add(meshOf(bm));
    const head = part(body, 0, 0.09, 0.2);
    const hm = new Model();
    hm.sphere(0.085, { c, c2, s: [1.08, 0.95, 0.95], seg: 10 });
    hm.sphere(0.03, { p: [0, -0.03, 0.075], s: [1, 0.7, 0.7], c: 0xf4dcd0, seg: 6 });
    hm.sphere(0.011, { p: [0, -0.012, 0.098], c: 0xf08a9a, seg: 4 });
    eyes(hm, 0.045, 0.018, 0.068, 0.017);
    [-1, 1].forEach((s) => {
      hm.cone(0.035, 0.07, { p: [s * 0.055, 0.06, 0.0], r: [0, 0, s * -0.25], c, seg: 4 });
      hm.cone(0.018, 0.045, { p: [s * 0.055, 0.065, 0.012], r: [0, 0, s * -0.25], c: 0xf4a8b4, seg: 4 });
      for (let k = 0; k < 2; k++) hm.box(0.09, 0.004, 0.004, { p: [s * 0.075, -0.02 - k * 0.01, 0.085], r: [0, s * (0.5 + k * 0.2), 0], c: 0xffffff, mid: true });
    });
    head.add(meshOf(hm));
    const tail = part(body, 0, 0.03, -0.2, (() => { const t = new Model(); t.tube([[0, 0, 0], [0, 0.02, -0.1], [0, 0.12, -0.16], [0, 0.22, -0.13]], 0.017, { c, seg: 5, tseg: 8 }); return t; })());
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => part(root, sx * 0.05, 0.13, sz * 0.12, leg(0.13, 0.02, shade(c, 0.95), c2)));
    return { body, head, legs, tail, gait: 'quad', h: 0.35, amp: 0.8, bob: 0.012, wag: 0.6 };
  },
};

export const ANIMAL_IDS = Object.keys(B);

export class AnimalRig {
  constructor(species, { variant = 0, baby = false } = {}) {
    this.species = species;
    this.variant = variant;
    this.group = new THREE.Group();
    this.root = new THREE.Group();
    this.group.add(this.root);
    this.baby = baby;
    const r = (B[species] || B.chicken)(this.root, { variant, baby });
    Object.assign(this, r);
    this.phase = Math.random() * 10;
    this.t = Math.random() * 10;
    this.speed = 0;
    this.eatT = 0;
    this.hopT = 0;
    this.headBase = this.head.rotation.x;
    this.sheared = false;
    this.age01 = baby ? 0.4 : 1;
    this.applyAge();
  }
  setSheared(v) {
    this.sheared = v;
    if (this.woolMesh) {
      this.woolMesh.visible = !v;
      this.shornMesh.visible = v;
    }
  }
  setAge(a) {
    this.age01 = a;
    this.applyAge();
  }
  applyAge() {
    const s = 0.55 + 0.45 * this.age01;
    this.root.scale.setScalar(s);
    if (this.headPivot) return;
    const hs = lerp(1.35, 1, this.age01);
    this.head.scale.setScalar(hs);
  }
  /* 进食/互动动作:duration 秒 */
  eat(dur = 1.4) { this.eatT = dur; }
  jump() { this.hopT = 0.5; }

  update(dt, speed, opts = {}) {
    this.t += dt;
    this.speed = damp(this.speed, speed, 10, dt);
    const sp = this.speed;
    const moving = sp > 0.08;
    if (moving) this.phase += dt * (6 + sp * 5) * (this.gait === 'hop' ? 0.9 : 1);
    const ph = this.phase;
    const s = clamp(sp / 1.2, 0, 1);
    const g = this.gait;
    let bodyY = 0, pitch = 0;
    if (g === 'quad') {
      const off = [0, Math.PI, Math.PI, 0];
      this.legs.forEach((l, i) => (l.rotation.x = Math.sin(ph + off[i]) * this.amp * s));
      bodyY = Math.abs(Math.sin(ph * 2)) * (this.bob || 0.01) * s;
      pitch = Math.sin(ph) * 0.03 * s;
    } else if (g === 'biped') {
      this.legs[0].rotation.x = Math.sin(ph) * this.amp * s;
      this.legs[1].rotation.x = -Math.sin(ph) * this.amp * s;
      bodyY = Math.abs(Math.sin(ph)) * (this.bob || 0.01) * s;
      this.root.rotation.z = Math.sin(ph) * (this.waddle || 0.06) * s;
    } else if (g === 'hop') {
      const hp = moving ? Math.abs(Math.sin(ph * 0.75)) : 0;
      bodyY = hp * 0.16 * s;
      pitch = moving ? -Math.cos(ph * 0.75) * 0.3 * s : 0;
      this.legs.forEach((l) => (l.rotation.x = -hp * 0.6));
    }
    // 跳跃(开心)
    if (this.hopT > 0) {
      this.hopT -= dt;
      const k = 1 - this.hopT / 0.5;
      bodyY += Math.sin(clamp(k, 0, 1) * Math.PI) * 0.18;
    }
    // 呼吸
    const breath = Math.sin(this.t * 2.4) * 0.01;
    this.body.position.y = (this.body.userData.y0 ??= this.body.position.y);
    this.body.position.y += bodyY + breath * 0.5;
    this.body.rotation.x = pitch;
    // 头部动作:进食低头 / 观望
    let headX = this.headBase, headY = 0;
    if (this.eatT > 0) {
      this.eatT -= dt;
      const pk = Math.max(0, Math.sin(this.t * 14)) * 0.25;
      headX = (this.headPivot ? 0.4 : 0.75) + pk;
    } else if (!moving) {
      headY = Math.sin(this.t * 0.9) * 0.4 * Math.max(0, Math.sin(this.t * 0.27));
      headX = this.headBase + Math.sin(this.t * 1.3) * 0.05;
    }
    this.head.rotation.x = damp(this.head.rotation.x, headX, 12, dt);
    this.head.rotation.y = damp(this.head.rotation.y, headY, 6, dt);
    if (this.tail) {
      this.tail.rotation.y = Math.sin(this.t * (this.wag ? 9 : 3)) * (this.wag ? 0.55 : 0.2) * (opts.happy ? 1.5 : 1);
    }
    // 睡觉:压低身体
    const sleepK = opts.sleep ? 1 : 0;
    this.root.position.y = damp(this.root.position.y, -0.08 * sleepK, 4, dt);
  }
  dispose() {
    this.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }
}

export function animalHeight(species) {
  return { chicken: 0.4, duck: 0.4, rabbit: 0.45, sheep: 0.7, pig: 0.55, cow: 0.95, goat: 0.75, alpaca: 1.2, dog: 0.55, cat: 0.4 }[species] || 0.6;
}
