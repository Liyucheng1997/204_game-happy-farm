/* ============================================================
   农场装饰模型:围栏(自动连接)/ 地面 / 建筑 / 摆件 / 功能物件
   本地坐标:占地中心在原点,正面朝 +Z
   ============================================================ */
import * as THREE from 'three';
import { Model, mix, shade } from '../gfx/builder.js';
import { registerModels } from '../gfx/instances.js';
import { mulberry32, TAU, hash2 } from '../core/util.js';
import { DECOR } from '../game/data.js';

export const C = {
  wood: 0xb98a52, woodD: 0x8a5e34, woodL: 0xdcb476, white: 0xf7f4ec, cream: 0xf0e2c0,
  stone: 0xa3a8b0, stoneD: 0x7d828a, stoneL: 0xc4c8ce, red: 0xc8382e, redD: 0x9a2a22,
  blue: 0x4a80c8, green: 0x4a9a48, straw: 0xe4c060, strawD: 0xc8a040, iron: 0x3c3f48, ironL: 0x6a6f7a,
  glass: 0xffe6a8, brick: 0xb8563a, soil: 0x6b4a2e,
};
const shingle = (base, k = 0.88) => (x, y, z) => (Math.floor(y * 9 + z * 0.0) % 2 ? shade(base, k) : base);

/* ---------- 围栏 ---------- */
const ARM_ANG = { 1: Math.PI / 2, 2: 0, 4: -Math.PI / 2, 8: Math.PI };
function fenceFrom(postFn, armFn, mask, stub = true) {
  const m = new Model();
  postFn(m);
  const arms = [1, 2, 4, 8].filter((b) => mask & b);
  const am = new Model();
  armFn(am);
  for (const b of arms) m.addModel(am, { r: [0, ARM_ANG[b], 0] });
  if (!arms.length && stub) {
    m.addModel(am, { s: [0.45, 1, 1] });
    m.addModel(am, { r: [0, Math.PI, 0], s: [0.45, 1, 1] });
  }
  return m;
}
const FENCES = {
  fence_wood: (mask) => fenceFrom(
    (m) => { m.box(0.11, 0.62, 0.11, { c: C.wood, c2: C.woodL, ao: 0.2 }); m.cone(0.085, 0.09, { p: [0, 0.62, 0], c: C.woodL, seg: 4, r: [0, Math.PI / 4, 0] }); },
    (m) => { [0.18, 0.4].forEach((y) => m.box(0.5, 0.07, 0.045, { p: [0.25, y, 0], c: C.wood, c2: C.woodL })); },
    mask),
  fence_picket: (mask) => fenceFrom(
    (m) => { m.box(0.1, 0.62, 0.1, { c: C.white }); m.sphere(0.06, { p: [0, 0.66, 0], c: C.white, seg: 6 }); },
    (m) => {
      [0.16, 0.42].forEach((y) => m.box(0.5, 0.05, 0.03, { p: [0.25, y, -0.03], c: shade(C.white, 0.94) }));
      [0.12, 0.25, 0.38].forEach((x) => { m.box(0.075, 0.52, 0.025, { p: [x, 0, 0.0], c: C.white }); m.prism(0.075, 0.025, 0.06, { p: [x, 0.52, 0], r: [0, 0, 0], c: C.white }); });
    }, mask),
  hedge: (mask) => {
    const m = new Model();
    const hc = [0x2c5a28, 0x4a7a36];
    m.ico(0.36, { p: [0, 0.34, 0], s: [1, 1, 1], c: hc[0], c2: hc[1], detail: 1, jit: 0.03, vary: 0.05, ao: 0.3, seed: 1 });
    m.ico(0.28, { p: [0.05, 0.62, -0.03], c: hc[0], c2: hc[1], detail: 1, jit: 0.03, vary: 0.05, seed: 2 });
    m.foliage({ p: [0, 0.4, 0], r: 0.44, sy: 1.02, n: 30, size: 0.3, c: 0x3f7a34, c2: 0x76ac4a, ever: true, seed: 3 });
    const am = new Model();
    am.foliage({ p: [0.3, 0.4, 0], r: 0.38, sy: 1.05, n: 22, size: 0.3, c: 0x3f7a34, c2: 0x76ac4a, ever: true, seed: 5 });
    am.ico(0.3, { p: [0.28, 0.32, 0], s: [1.1, 1, 1], c: hc[0], c2: hc[1], detail: 1, jit: 0.025, vary: 0.05, ao: 0.3, seed: 3 });
    am.ico(0.24, { p: [0.3, 0.6, 0], s: [1.2, 1, 1], c: hc[0], c2: hc[1], detail: 1, jit: 0.025, vary: 0.05, seed: 4 });
    for (const b of [1, 2, 4, 8]) if (mask & b) m.addModel(am, { r: [0, ARM_ANG[b], 0] });
    return m;
  },
  fence_stone: (mask) => {
    const m = new Model();
    const wall = (w, h) => (mm, px, pz, rot = 0) => {
      mm.rbox(w, h, 0.34, 0.04, { p: [px, 0, pz], c: C.stone, c2: C.stoneL, ao: 0.25, r: [0, rot, 0] });
    };
    m.rbox(0.46, 0.78, 0.46, 0.05, { c: C.stoneD, c2: C.stone, ao: 0.3 });
    m.rbox(0.52, 0.09, 0.52, 0.03, { p: [0, 0.78, 0], c: C.stoneL });
    const am = new Model();
    am.rbox(0.28, 0.5, 0.32, 0.04, { p: [0.36, 0, 0], c: C.stone, c2: C.stoneL, ao: 0.25 });
    am.rbox(0.24, 0.3, 0.33, 0.04, { p: [0.14, 0, 0], c: shade(C.stone, 0.94), ao: 0.2 });
    am.rbox(0.4, 0.06, 0.38, 0.02, { p: [0.28, 0.5, 0], c: C.stoneL });
    for (const b of [1, 2, 4, 8]) if (mask & b) m.addModel(am, { r: [0, ARM_ANG[b], 0] });
    else if (!mask && b === 2) { m.addModel(am, { s: [0.5, 1, 1] }); m.addModel(am, { r: [0, Math.PI, 0], s: [0.5, 1, 1] }); }
    return m;
  },
  fence_iron: (mask) => fenceFrom(
    (m) => { m.box(0.1, 0.78, 0.1, { c: C.iron, c2: C.ironL }); m.sphere(0.07, { p: [0, 0.85, 0], c: 0xd8b030, seg: 8 }); m.box(0.14, 0.05, 0.14, { p: [0, 0.0, 0], c: C.iron }); },
    (m) => {
      [0.12, 0.6].forEach((y) => m.box(0.5, 0.045, 0.045, { p: [0.25, y, 0], c: C.iron }));
      [0.09, 0.19, 0.29, 0.39].forEach((x) => { m.cyl(0.013, 0.013, 0.66, { p: [x, 0.05, 0], c: C.iron, seg: 4 }); m.cone(0.024, 0.08, { p: [x, 0.71, 0], c: 0xc9a030, seg: 4 }); });
    }, mask),
  gate_wood: (axisMask) => {
    const m = new Model();
    const vert = axisMask & 5; // 南北向
    const g = new Model();
    [-0.45, 0.45].forEach((x) => { g.box(0.12, 0.78, 0.12, { p: [x, 0, 0], c: C.woodD, c2: C.wood }); g.cone(0.09, 0.1, { p: [x, 0.78, 0], c: C.wood, seg: 4, r: [0, Math.PI / 4, 0] }); });
    [0.18, 0.5].forEach((y) => g.box(0.8, 0.07, 0.05, { p: [0, y, 0], c: C.wood }));
    [-0.3, -0.15, 0, 0.15, 0.3].forEach((x) => g.box(0.09, 0.55, 0.035, { p: [x, 0.08, 0.02], c: C.woodL, c2: C.wood }));
    g.box(0.05, 0.6, 0.03, { p: [0, 0.24, 0.045], r: [0, 0, 0.9], c: C.woodD });
    g.sphere(0.03, { p: [0.14, 0.32, 0.06], c: C.ironL, seg: 5 });
    m.addModel(g, { r: [0, vert ? Math.PI / 2 : 0, 0] });
    return m;
  },
};
registerModels('fence', (id, mask = 0) => ({ model: FENCES[id](+mask), mat: 'solid' }));

/* ---------- 地面(平铺) ---------- */
const FLOORS = {
  path_dirt(m) {
    for (let i = 0; i < 6; i++) m.ico(0.022 + hash2(i, 8) * 0.02, { p: [(hash2(i, 1) - 0.5) * 0.8, 0.008, (hash2(i, 2) - 0.5) * 0.8], s: [1, 0.6, 1], c: i % 2 ? 0x9a8a70 : 0x8a6a44, detail: 1, seed: i, jit: 0.004 });
  },
  path_lawn(m) {   // 仅图标使用,游戏里由草地着色器画出修剪草坪
    m.box(1.0, 0.05, 1.0, { cf: (x, y, z) => (Math.floor((z + 0.5) * 4) % 2 ? 0x8fd25a : 0x7ec44c) });
  },
  path_gravel(m) {
    for (let i = 0; i < 26; i++) m.ico(0.034 + hash2(i, 5) * 0.03, { p: [(hash2(i, 1) - 0.5) * 0.96, 0.006, (hash2(i, 2) - 0.5) * 0.92], s: [1, 0.55, 1], c: [0xb4b6bc, 0x9a9ca4, 0xc8c6c0, 0x84878e][i % 4], detail: 0, seed: i });
  },
  path_wood(m) {
    for (let i = 0; i < 4; i++) m.box(1.0, 0.07, 0.23, { p: [0, 0, -0.375 + i * 0.25], c: [0xb98a52, 0xa97c46, 0xc39660, 0xb08050][i], c2: 0xd0a468 });
    [-0.38, 0.38].forEach((x) => [-0.375, 0.125].forEach((z) => m.cyl(0.018, 0.018, 0.01, { p: [x, 0.07, z], c: 0x4a4a52, seg: 5 })));
  },
  path_cobble(m) {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const ox = (hash2(i, j, 1) - 0.5) * 0.06, oz = (hash2(i, j, 2) - 0.5) * 0.06;
      m.ico(0.17, { p: [-0.32 + i * 0.32 + ox, 0.03, -0.32 + j * 0.32 + oz], s: [1, 0.45, 1], c: [0xaaa49a, 0x9a948c, 0xb8b2a6, 0xa49c90][(i + j * 3) % 4], detail: 2, flat: false, jit: 0.006, seed: i * 3 + j });
    }
  },
  path_stone(m) {
    m.box(1.0, 0.03, 1.0, { c: 0x6c7078 });
    [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]].forEach(([x, z], i) =>
      m.rbox(0.46, 0.06, 0.46, 0.02, { p: [x, 0, z], c: [0xb4b8c0, 0xa8acb4, 0xbcc0c6, 0xaeb2ba][i], c2: 0xd0d4da }));
  },
  path_sand(m) {
    for (let i = 0; i < 4; i++) m.ico(0.018, { p: [(hash2(i, 1) - 0.5) * 0.8, 0.006, (hash2(i, 2) - 0.5) * 0.8], s: [1, 0.6, 1], c: 0xf6ecc8, detail: 1 });
  },
  path_brick(m) {
    m.box(1.0, 0.03, 1.0, { c: 0x8a6a58 });
    for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) {
      const off = r % 2 ? 0.25 : 0;
      m.box(0.44, 0.06, 0.17, { p: [-0.25 + c * 0.5 + off - (r % 2 && c ? 0.5 : 0), 0, -0.4 + r * 0.2], c: [0xb85a3c, 0xa84e34, 0xc4664a][(r + c) % 3] });
    }
  },
};
registerModels('floor', (id) => { const m = new Model(); FLOORS[id](m); return { model: m, mat: 'solid', shadow: false }; });

/* ---------- 建筑与摆件 ---------- */
function windowAt(m, x, y, z, w, h, rot = 0) {
  m.box(w + 0.08, h + 0.08, 0.05, { p: [x, y - 0.04, z], c: C.white, r: [0, rot, 0] });
  m.box(w, h, 0.06, { p: [x, y, z], c: C.glass, glow: true, r: [0, rot, 0] });
  m.box(0.025, h, 0.07, { p: [x, y, z], c: C.white, r: [0, rot, 0] });
  m.box(w, 0.025, 0.07, { p: [x, y + h / 2, z], c: C.white, r: [0, rot, 0] });
}
function gableRoof(m, w, d, h, y, color, over = 0.12) {
  m.prism(w + over * 2, d + over * 2, h, { p: [0, y, 0], cf: shingle(color) });
}

const DECOS = {
  haybale(m) {
    m.cyl(0.36, 0.36, 0.7, { p: [0, 0.36, 0], r: [0, 0, Math.PI / 2], mid: true, c: C.straw, c2: 0xf0d078, seg: 12 });
    [-0.2, 0.2].forEach((x) => m.cyl(0.365, 0.365, 0.03, { p: [x, 0.36, 0], r: [0, 0, Math.PI / 2], mid: true, c: 0xb8683a, seg: 12 }));
    m.cyl(0.36, 0.36, 0.01, { p: [0.351, 0.36, 0], r: [0, 0, Math.PI / 2], mid: true, cf: (x, y, z) => (Math.floor(Math.hypot(x, z) * 16) % 2 ? 0xe8c868 : 0xd8b050), seg: 12 });
    m.around(8, (a) => m.cone(0.012, 0.16, { p: [0.0, 0.36 + Math.sin(a) * 0.36, Math.cos(a) * 0.36], r: [Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8], c: 0xe8c868, seg: 3 }));
  },
  barrel(m) {
    m.lathe([[0, 0], [0.26, 0], [0.33, 0.18], [0.36, 0.42], [0.33, 0.66], [0.26, 0.84], [0, 0.84]], { c: C.wood, c2: C.woodL, seg: 12, ao: 0.2 });
    [0.12, 0.38, 0.62].forEach((y, i) => m.torus(0.335 - (i === 1 ? 0 : 0.02), 0.022, { p: [0, y + 0.04, 0], c: C.iron, seg: 14, hseg: 4 }));
    m.cyl(0.24, 0.24, 0.02, { p: [0, 0.83, 0], c: C.woodD, seg: 12 });
  },
  crates(m) {
    const crate = (x, y, z, s, rot, c) => {
      m.rbox(s, s, s, 0.02, { p: [x, y, z], r: [0, rot, 0], c, c2: shade(c, 1.15), ao: 0.2 });
      [-1, 1].forEach((k) => { m.box(s * 1.02, s * 0.12, s * 1.02, { p: [x, y + s * 0.5 + k * s * 0.32 - s * 0.06 - (k > 0 ? 0 : 0), z], r: [0, rot, 0], c: shade(c, 0.85) }); });
    };
    crate(-0.15, 0, -0.1, 0.5, 0.15, C.wood);
    crate(0.25, 0, 0.18, 0.44, -0.3, C.woodD);
    crate(-0.1, 0.5, -0.08, 0.4, 0.5, C.woodL);
    m.sphere(0.07, { p: [0.25, 0.5, 0.18], c: 0xe0282e, seg: 6 });
    m.sphere(0.07, { p: [0.32, 0.49, 0.1], c: 0xf58a1c, seg: 6 });
  },
  sign(m) {
    m.cyl(0.035, 0.04, 1.0, { c: C.woodD, seg: 6 });
    m.rbox(0.62, 0.22, 0.05, 0.02, { p: [0.14, 0.62, 0.04], c: C.woodL, c2: C.wood });
    m.prism(0.22, 0.05, 0.12, { p: [0.45, 0.62, 0.04], r: [0, 0, -Math.PI / 2], c: C.woodL });
    m.rbox(0.5, 0.18, 0.05, 0.02, { p: [-0.12, 0.34, 0.04], c: C.wood });
    m.box(0.35, 0.025, 0.06, { p: [0.1, 0.71, 0.05], c: 0x6a4a2a });
    m.box(0.3, 0.025, 0.06, { p: [-0.1, 0.4, 0.05], c: 0x6a4a2a });
  },
  mailbox(m) {
    m.cyl(0.03, 0.035, 0.7, { c: C.woodD, seg: 6 });
    m.box(0.3, 0.06, 0.18, { p: [0, 0.68, 0], c: C.woodD });
    m.lathe([[0, 0], [0.13, 0], [0.13, 0.16], [0.09, 0.24], [0, 0.26]], { p: [0, 0.71, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 1], c: C.red, c2: 0xe05a4a, seg: 10 });
    m.box(0.02, 0.15, 0.03, { p: [0.15, 0.85, 0.0], c: 0xf6d030 });
    m.box(0.09, 0.05, 0.03, { p: [0.19, 1.0, 0.0], c: 0xf6d030 });
    m.rbox(0.1, 0.02, 0.14, 0.005, { p: [0.0, 0.94, -0.0], c: 0xffffff });
  },
  scarecrow(m) {
    m.cyl(0.035, 0.04, 1.35, { c: C.woodD, seg: 6 });
    m.cyl(0.03, 0.03, 1.0, { p: [-0.5, 0.92, 0], r: [0, 0, Math.PI / 2], c: C.wood, seg: 6 });
    m.box(0.36, 0.5, 0.2, { p: [0, 0.6, 0], c: 0x4a6ab8, c2: 0x5a7ac8, ao: 0.2 });
    m.box(0.12, 0.12, 0.02, { p: [0.06, 0.8, 0.11], c: 0xd8a03a });
    m.box(0.1, 0.1, 0.02, { p: [-0.07, 0.7, 0.11], c: 0xc8382e });
    m.sphere(0.17, { p: [0, 1.28, 0], c: 0xe8d29a, c2: 0xf0dfae, seg: 10 });
    m.sphere(0.02, { p: [-0.06, 1.3, 0.16], c: 0x222222, seg: 4 }); m.sphere(0.02, { p: [0.06, 1.3, 0.16], c: 0x222222, seg: 4 });
    m.box(0.09, 0.015, 0.02, { p: [0, 1.2, 0.16], c: 0x442222, mid: true });
    m.cyl(0.3, 0.3, 0.03, { p: [0, 1.4, 0], c: 0xd8b060, seg: 12 });
    m.cyl(0.14, 0.17, 0.2, { p: [0, 1.42, 0], c: 0xc8a050, seg: 10 });
    m.cyl(0.175, 0.175, 0.04, { p: [0, 1.44, 0], c: 0x8a3a2a, seg: 10 });
    [-1, 1].forEach((s) => m.around(5, (a, i) => m.cone(0.012, 0.15, { p: [s * 0.5, 0.92, 0], r: [0, 0, s * -1.4 + (i - 2) * 0.15], c: C.straw, seg: 3 })));
    m.around(6, (a, i) => m.cone(0.012, 0.16, { p: [(i - 2.5) * 0.05, 0.34, 0.06], r: [0.2, 0, (i - 2.5) * 0.12], c: C.straw, seg: 3 }));
  },
  lamp_post(m) {
    m.cyl(0.09, 0.12, 0.12, { c: C.iron, seg: 8 });
    m.cyl(0.03, 0.04, 1.3, { p: [0, 0.1, 0], c: C.iron, c2: C.ironL, seg: 6 });
    m.box(0.22, 0.05, 0.22, { p: [0, 1.4, 0], c: C.iron });
    m.box(0.16, 0.24, 0.16, { p: [0, 1.45, 0], c: 0xffe9a8, glow: true });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => m.box(0.02, 0.26, 0.02, { p: [sx * 0.085, 1.44, sz * 0.085], c: C.iron }));
    m.cone(0.17, 0.16, { p: [0, 1.7, 0], c: C.iron, seg: 4, r: [0, Math.PI / 4, 0] });
    m.sphere(0.03, { p: [0, 1.88, 0], c: C.iron, seg: 5 });
  },
  bench(m) {
    m.rbox(1.5, 0.08, 0.42, 0.02, { p: [0, 0.42, 0], c: C.wood, c2: C.woodL });
    m.rbox(1.5, 0.3, 0.06, 0.02, { p: [0, 0.6, -0.2], r: [-0.12, 0, 0], c: C.wood, c2: C.woodL });
    m.box(1.5, 0.05, 0.06, { p: [0, 0.48, -0.2], c: C.woodD });
    [-0.62, 0.62].forEach((x) => { m.box(0.07, 0.42, 0.4, { p: [x, 0, 0], c: C.iron }); m.box(0.07, 0.4, 0.06, { p: [x, 0.42, -0.2], r: [-0.12, 0, 0], c: C.iron }); });
  },
  planter(m) {
    m.rbox(0.78, 0.36, 0.42, 0.03, { p: [0, 0, 0], c: C.wood, c2: C.woodL });
    m.box(0.72, 0.03, 0.36, { p: [0, 0.35, 0], c: C.soil });
    [-0.3, -0.1, 0.1, 0.3].forEach((x, i) => {
      m.cyl(0.01, 0.01, 0.2 + (i % 2) * 0.06, { p: [x, 0.36, (i % 2 ? 0.05 : -0.05)], c: C.green, seg: 3 });
      m.around(5, (a) => m.leaf(0.09, 0.06, { p: [x, 0.56 + (i % 2) * 0.06, i % 2 ? 0.05 : -0.05], r: [1.3, a, 0], c: [0xff5c8a, 0xffd23a, 0xffffff, 0xa06ae0][i], seg: 1 }));
      m.leaf(0.12, 0.08, { p: [x, 0.38, 0], r: [0.8, i * 2, 0], c: C.green, seg: 2 });
    });
  },
  gnome(m) {
    m.cyl(0.13, 0.15, 0.3, { p: [0, 0.06, 0], c: 0x3a70c8, c2: 0x4a80d8, seg: 8 });
    m.box(0.3, 0.05, 0.1, { p: [0, 0.2, 0.12], c: 0x3a2a22 });
    [-1, 1].forEach((s) => { m.cyl(0.05, 0.05, 0.1, { p: [s * 0.07, 0, 0.04], c: 0x4a3222, seg: 6 }); m.sphere(0.06, { p: [s * 0.15, 0.24, 0.06], c: 0xffdcb8, seg: 6 }); });
    m.sphere(0.13, { p: [0, 0.48, 0], c: 0xffdcb8, seg: 10 });
    m.sphere(0.05, { p: [0, 0.47, 0.13], c: 0xf0a0a0, seg: 6 });
    m.cone(0.14, 0.24, { p: [0, 0.42, 0.0], r: [0.25, 0, 0], s: [1.15, 1, 1.15], c: 0xf6f6f6, seg: 8, ao: 0.1 });
    m.cone(0.16, 0.42, { p: [0, 0.56, -0.02], r: [-0.15, 0, 0], c: 0xd8322a, c2: 0xf05a48, seg: 8 });
    m.sphere(0.03, { p: [0.0, 0.57, 0.12], c: 0x111111, seg: 4 });
    [-1, 1].forEach((s) => m.sphere(0.014, { p: [s * 0.05, 0.52, 0.12], c: 0x111111, seg: 4 }));
  },
  wheelbarrow(m) {
    m.box(0.62, 0.24, 0.5, { p: [0.05, 0.3, 0], c: 0x3a8a4a, c2: 0x4a9a5a, ao: 0.2 });
    m.box(0.56, 0.05, 0.44, { p: [0.05, 0.53, 0], c: C.soil });
    [0.2, 0.55].forEach((x) => m.sphere(0.06, { p: [x * 0.4, 0.55, 0.1 * (x > 0.4 ? -1 : 1)], c: [0xff5c8a, 0xffd23a][(x > 0.4) | 0], seg: 5 }));
    m.cyl(0.19, 0.19, 0.08, { p: [-0.34, 0.19, 0], r: [Math.PI / 2, 0, 0], mid: true, c: C.iron, seg: 12 });
    m.cyl(0.13, 0.13, 0.1, { p: [-0.34, 0.19, 0], r: [Math.PI / 2, 0, 0], mid: true, c: C.ironL, seg: 8 });
    [-1, 1].forEach((s) => { m.box(0.7, 0.04, 0.04, { p: [0.55, 0.32, s * 0.2], r: [0, s * 0.15, 0.1], c: C.woodD }); m.box(0.04, 0.3, 0.04, { p: [0.38, 0.02, s * 0.2], c: C.woodD }); });
  },
  picnic(m) {
    m.rbox(1.6, 0.07, 0.8, 0.02, { p: [0, 0.68, 0], c: C.wood, c2: C.woodL });
    m.box(1.62, 0.02, 0.82, { p: [0, 0.75, 0], cf: (x, y, z) => ((Math.floor((x + 1) * 5) + Math.floor((z + 1) * 5)) % 2 ? 0xffffff : 0xe8484a) });
    [-1, 1].forEach((s) => {
      m.rbox(1.6, 0.06, 0.28, 0.02, { p: [0, 0.4, s * 0.62], c: C.wood });
      [-0.6, 0.6].forEach((x) => { m.box(0.07, 0.4, 0.07, { p: [x, 0, s * 0.62], c: C.woodD }); });
    });
    [-0.6, 0.6].forEach((x) => { m.box(0.08, 0.7, 0.08, { p: [x, 0, 0.16], r: [-0.4, 0, 0], c: C.woodD }); m.box(0.08, 0.7, 0.08, { p: [x, 0, -0.16], r: [0.4, 0, 0], c: C.woodD }); });
    m.cyl(0.13, 0.11, 0.04, { p: [-0.3, 0.77, 0.1], c: 0xf8f8f8, seg: 10 });
    m.sphere(0.07, { p: [-0.3, 0.83, 0.1], c: 0xe0282e, seg: 6 });
    m.cyl(0.05, 0.05, 0.14, { p: [0.4, 0.77, -0.1], c: 0x8ac0e8, seg: 8 });
  },
  birdhouse(m) {
    m.cyl(0.035, 0.04, 1.2, { c: C.woodD, seg: 6 });
    m.box(0.36, 0.34, 0.3, { p: [0, 1.15, 0], c: 0xe8a8b8, c2: 0xf8c8d0, ao: 0.1 });
    m.cyl(0.075, 0.075, 0.02, { p: [0, 1.28, 0.152], r: [Math.PI / 2, 0, 0], mid: true, c: 0x2a2020, seg: 10 });
    m.box(0.12, 0.03, 0.09, { p: [0, 1.12, 0.19], c: C.woodD });
    m.roof(0.5, 0.42, 0.22, { p: [0, 1.49, 0], c: C.redD });
  },
  campfire(m) {
    m.around(9, (a, i) => m.rock(0.12, { p: [Math.sin(a) * 0.33, 0.05, Math.cos(a) * 0.33], s: [1, 0.8, 1], c: [0x8a8a88, 0x747676, 0x9a9a96][i % 3], detail: 2, seed: i }));
    [0, 1, 2].forEach((i) => m.cyl(0.05, 0.05, 0.6, { p: [0, 0.08, 0], r: [0.9, i * 2.1, 0], mid: true, c: C.woodD, seg: 6 }));
    m.cone(0.16, 0.34, { p: [0, 0.1, 0], c: 0xff8a1e, c2: 0xffd23a, seg: 6, glow: true });
    m.cone(0.09, 0.3, { p: [0, 0.14, 0], c: 0xffe066, seg: 5, glow: true });
  },
  lantern(m) {
    m.cyl(0.22, 0.26, 0.1, { c: C.stoneD, seg: 8 });
    m.cyl(0.07, 0.09, 0.5, { p: [0, 0.1, 0], c: C.stone, c2: C.stoneL, seg: 8 });
    m.cyl(0.2, 0.15, 0.06, { p: [0, 0.6, 0], c: C.stoneD, seg: 8 });
    m.cyl(0.12, 0.12, 0.26, { p: [0, 0.66, 0], c: 0xffe6a8, glow: true, seg: 8 });
    [0, 1, 2, 3].forEach((i) => m.box(0.05, 0.26, 0.05, { p: [Math.sin(i * 1.57 + 0.78) * 0.115, 0.66, Math.cos(i * 1.57 + 0.78) * 0.115], c: C.stone }));
    m.cone(0.32, 0.22, { p: [0, 0.92, 0], c: C.stone, c2: C.stoneL, seg: 8 });
    m.sphere(0.06, { p: [0, 1.15, 0], c: C.stoneL, seg: 6 });
  },
  birdbath(m) {
    m.cyl(0.18, 0.22, 0.1, { c: C.stone, seg: 10 });
    m.lathe([[0.06, 0], [0.09, 0.15], [0.07, 0.4], [0.1, 0.55]], { p: [0, 0.08, 0], c: C.stoneL, seg: 8 });
    m.lathe([[0, 0], [0.22, 0.03], [0.34, 0.1], [0.36, 0.14], [0.33, 0.14], [0.2, 0.08], [0, 0.06]], { p: [0, 0.62, 0], c: C.stoneL, c2: C.stone, seg: 14 });
    m.cyl(0.29, 0.29, 0.01, { p: [0, 0.73, 0], c: 0x7ac0e8, seg: 14 });
    m.sphere(0.04, { p: [0.1, 0.78, 0.05], c: 0x4a8ad8, seg: 5 });
    m.sphere(0.03, { p: [0.14, 0.82, 0.06], c: 0x4a8ad8, s: [1.4, 1, 0.8], seg: 5 });
  },
  tent(m) {
    for (let i = 0; i < 6; i++) m.prism(1.6, 1.7 / 6 + 0.002, 1.1, { p: [0, 0, -0.85 + (i + 0.5) * (1.7 / 6)], c: i % 2 ? 0xe8623a : 0xf7f3e8 });
    m.prism(0.5, 0.05, 0.68, { p: [0, 0, 0.86], c: 0x2a2a34 });
    m.prism(0.56, 0.02, 0.74, { p: [0, 0, 0.87], c: 0x3a3a44 });
    [-1, 1].forEach((s) => m.cyl(0.02, 0.02, 0.5, { p: [s * 0.95, 0, 0.6], r: [0, 0, s * 0.25], c: C.woodD, seg: 4 }));
    m.box(0.6, 0.08, 0.6, { p: [0.8, 0, -0.5], r: [0, 0.3, 0], c: 0x6a8ac8 });
    m.cyl(0.03, 0.03, 0.9, { p: [0, 1.1, -0.85], c: C.woodD, seg: 4 });
    m.box(0.3, 0.16, 0.02, { p: [0.16, 1.85, -0.85], c: 0xe83a3a });
  },
  swing(m) {
    [-1.3, 1.3].forEach((x) => { m.cyl(0.05, 0.05, 1.7, { p: [x, 0, 0.5], r: [-0.25, 0, 0], c: C.woodD, seg: 6 }); m.cyl(0.05, 0.05, 1.7, { p: [x, 0, -0.5], r: [0.25, 0, 0], c: C.woodD, seg: 6 }); });
    m.cyl(0.055, 0.055, 2.75, { p: [0, 1.6, 0], r: [0, 0, Math.PI / 2], mid: true, c: C.wood, seg: 6 });
    [-0.5, 0.5].forEach((x) => {
      [-0.15, 0.15].forEach((dx) => m.cyl(0.008, 0.008, 1.15, { p: [x + dx, 0.45, 0], c: 0x3a3a44, seg: 3 }));
      m.rbox(0.42, 0.05, 0.22, 0.015, { p: [x, 0.42, 0], c: [0xe8484a, 0x4a90d8][x > 0 ? 1 : 0] });
    });
  },
  pinwheel(m) {
    m.cyl(0.02, 0.02, 0.75, { c: C.woodL, seg: 4 });
    m.around(4, (a, i) => m.leaf(0.22, 0.18, { p: [0, 0.78, 0.03], r: [Math.PI / 2 - 0.05, 0, 0], c: 0xffffff, seg: 1, bend: 0.0, fold: 0 }));
    [[0, 0xe8484a], [1, 0xffd23a], [2, 0x4a90d8], [3, 0x5ab84a]].forEach(([i, c]) => {
      m.prism(0.2, 0.01, 0.2, { p: [Math.cos(i * 1.57) * 0.07, 0.78 + Math.sin(i * 1.57) * 0.07, 0.04], r: [Math.PI / 2, 0, i * 1.57 + 0.4], c });
    });
    m.sphere(0.03, { p: [0, 0.78, 0.06], c: 0xffffff, seg: 6 });
  },
  rockery(m) {
    m.rock(0.52, { p: [-0.2, 0.28, 0.1], s: [1.2, 0.95, 1], moss: 1.0, seed: 1 });
    m.rock(0.4, { p: [0.4, 0.2, -0.2], s: [1.1, 0.9, 1], moss: 0.8, seed: 2 });
    m.rock(0.28, { p: [0.1, 0.14, 0.5], seed: 3 });
    m.needles({ y: 0.5, h: 0.75, r: 0.26, n: 46, tiers: 4, size: 0.15, c: 0x2a5a30, c2: 0x5d8c48, seed: 4 });
    m.foliage({ p: [0.42, 0.42, -0.12], r: 0.16, n: 14, size: 0.16, c: 0x3f6f2e, c2: 0x86ab48, seed: 5 });
    [0xff7aa8, 0xfff06a, 0xffffff].forEach((c, i) => m.sphere(0.04, { p: [-0.5 + i * 0.3, 0.22 + i * 0.05, 0.55 - i * 0.1], c, seg: 5 }));
  },
  parasol(m) {
    m.cyl(0.42, 0.42, 0.06, { p: [0, 0.68, 0], c: 0xf0e8d8, seg: 14 });
    m.cyl(0.04, 0.06, 0.68, { c: C.woodD, seg: 6 });
    m.cyl(0.04, 0.04, 1.85, { p: [0, 0.68, 0], c: C.ironL, seg: 5 });
    for (let i = 0; i < 8; i++) {
      const g = new THREE.ConeGeometry(1.0, 0.36, 3, 1, false, (i / 8) * TAU, TAU / 8);
      g.translate(0, 0.18, 0);
      m.add(g, { p: [0, 2.0, 0], c: i % 2 ? 0xffffff : 0xe8484a, flat: true });
    }
    m.sphere(0.05, { p: [0, 2.38, 0], c: C.woodL, seg: 6 });
    [[0.85, 0], [-0.85, 0], [0, 0.85], [0, -0.85]].forEach(([x, z], i) => {
      m.rbox(0.42, 0.06, 0.42, 0.02, { p: [x, 0.38, z], r: [0, i * 1.57, 0], c: C.wood });
      m.box(0.08, 0.38, 0.08, { p: [x, 0, z], c: C.woodD });
      m.rbox(0.42, 0.34, 0.05, 0.02, { p: [x + (i < 2 ? (x > 0 ? 0.2 : -0.2) : 0), 0.44, z + (i >= 2 ? (z > 0 ? 0.2 : -0.2) : 0)], r: [0, i * 1.57 + (i < 2 ? 1.57 : 0), 0], c: C.wood });
    });
  },
  arch(m) {
    [-0.45, 0.45].forEach((x) => m.cyl(0.05, 0.06, 1.9, { p: [x, 0, 0], c: C.white, seg: 6 }));
    const pts = [];
    for (let i = 0; i <= 8; i++) { const a = Math.PI * (i / 8); pts.push([-0.45 * Math.cos(a), 1.85 + Math.sin(a) * 0.5, 0]); }
    m.tube(pts, 0.05, { c: C.white, seg: 5, tseg: 16 });
    const rng = mulberry32(5);
    for (let i = 0; i < 34; i++) {
      const t = rng();
      let x, y;
      if (t < 0.3) { x = -0.45; y = 0.4 + rng() * 1.4; } else if (t < 0.6) { x = 0.45; y = 0.4 + rng() * 1.4; } else { const a = rng() * Math.PI; x = -0.45 * Math.cos(a); y = 1.85 + Math.sin(a) * 0.5; }
      const z = (rng() - 0.5) * 0.12;
      m.ico(0.09, { p: [x, y, z], c: 0x3a8a3a, detail: 0, s: [1, 0.8, 1] });
      if (rng() > 0.5) { m.sphere(0.055, { p: [x + (rng() - 0.5) * 0.08, y + 0.03, z + 0.07], c: [0xe83a5a, 0xff8ab0, 0xffffff][i % 3], seg: 6 }); }
    }
  },
  statue(m) {
    m.rbox(0.8, 0.22, 0.8, 0.03, { c: C.stoneD, c2: C.stone });
    m.rbox(0.6, 0.55, 0.6, 0.03, { p: [0, 0.22, 0], c: C.stone, c2: C.stoneL, ao: 0.2 });
    m.rbox(0.7, 0.08, 0.7, 0.02, { p: [0, 0.77, 0], c: C.stoneL });
    // 坐姿石猫
    m.capsule(0.19, 0.22, { p: [0, 1.15, -0.02], r: [-0.25, 0, 0], c: 0xb8bcc4, c2: 0xd0d4da, seg: 10 });
    m.sphere(0.2, { p: [0, 1.62, 0.07], c: 0xc4c8d0, c2: 0xd8dce2, seg: 12 });
    [-1, 1].forEach((s) => { m.cone(0.08, 0.17, { p: [s * 0.13, 1.72, 0.05], r: [0, 0, s * -0.3], c: 0xc4c8d0, seg: 4 }); m.sphere(0.03, { p: [s * 0.08, 1.65, 0.25], c: 0x333333, seg: 5 }); m.box(0.16, 0.16, 0.16, { p: [s * 0.1, 0.85, 0.15], c: 0xb8bcc4 }); });
    m.tube([[0.1, 0.92, -0.2], [0.34, 0.95, -0.28], [0.42, 1.2, -0.12], [0.36, 1.5, 0.0]], 0.055, { c: 0xb4b8c0, seg: 6, tseg: 8 });
  },
  fountain(m) {
    m.lathe([[0, 0.02], [1.35, 0.02], [1.5, 0.15], [1.5, 0.5], [1.38, 0.5], [1.38, 0.2], [0, 0.2]], { c: C.stoneL, c2: C.stone, seg: 24, ao: 0.2 });
    m.cyl(1.3, 1.3, 0.02, { p: [0, 0.4, 0], c: 0x62b8e0, seg: 24 });
    m.lathe([[0.18, 0], [0.22, 0.4], [0.16, 0.9], [0.2, 1.05]], { p: [0, 0.2, 0], c: C.stoneL, seg: 12 });
    m.lathe([[0, 0], [0.4, 0.05], [0.62, 0.2], [0.55, 0.22], [0.36, 0.1], [0, 0.08]], { p: [0, 1.15, 0], c: C.stoneL, c2: C.stone, seg: 16 });
    m.lathe([[0.08, 0], [0.12, 0.3], [0.08, 0.5]], { p: [0, 1.3, 0], c: C.stoneL, seg: 8 });
    m.lathe([[0, 0], [0.24, 0.04], [0.34, 0.14], [0.3, 0.15], [0.2, 0.08], [0, 0.06]], { p: [0, 1.75, 0], c: C.stoneL, seg: 12 });
    m.sphere(0.09, { p: [0, 1.95, 0], c: 0xa0e0ff, seg: 8 });
    m.cyl(0.55, 0.55, 0.02, { p: [0, 1.36, 0], c: 0x62b8e0, seg: 16 });
  },
  sprinkler(m) {
    m.cyl(0.14, 0.17, 0.09, { c: C.ironL, seg: 8 });
    m.cyl(0.04, 0.05, 0.24, { p: [0, 0.08, 0], c: 0xc9a030, seg: 6 });
    m.cyl(0.05, 0.05, 0.2, { p: [0, 0.32, 0], r: [0, 0, Math.PI / 2], mid: true, c: 0xd8b040, seg: 6 });
    m.sphere(0.06, { p: [0, 0.32, 0], c: 0xe0c050, seg: 6 });
    m.cyl(0.02, 0.02, 0.06, { p: [0.12, 0.38, 0], c: 0xb89030, seg: 4 });
    m.cyl(0.02, 0.02, 0.06, { p: [-0.12, 0.38, 0], c: 0xb89030, seg: 4 });
  },
  sprinkler2(m) {
    m.cyl(0.17, 0.2, 0.1, { c: 0x6a7080, seg: 8 });
    m.cyl(0.05, 0.06, 0.4, { p: [0, 0.08, 0], c: 0x4a9ad8, c2: 0x7ac0f0, seg: 8 });
    m.around(4, (a) => m.cyl(0.03, 0.03, 0.2, { p: [Math.sin(a) * 0.1, 0.5, Math.cos(a) * 0.1], r: [Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2], mid: true, c: 0xc9a030, seg: 5 }));
    m.sphere(0.075, { p: [0, 0.5, 0], c: 0xe0c050, seg: 8 });
    m.cone(0.05, 0.08, { p: [0, 0.54, 0], c: 0xd8b040, seg: 6 });
  },
  beehive(m) {
    [-1, 1].forEach((x) => [-1, 1].forEach((z) => m.box(0.05, 0.28, 0.05, { p: [x * 0.24, 0, z * 0.2], c: C.woodD })));
    m.box(0.62, 0.05, 0.52, { p: [0, 0.28, 0], c: C.woodD });
    [0, 1, 2].forEach((i) => m.rbox(0.5, 0.17, 0.42, 0.015, { p: [0, 0.33 + i * 0.17, 0], c: i % 2 ? 0xfff2cc : 0xf6e6b0, c2: 0xffffff }));
    m.rbox(0.36, 0.05, 0.03, 0.01, { p: [0, 0.4, 0.22], c: 0x3a2a1a });
    m.box(0.62, 0.05, 0.52, { p: [0, 0.86, 0], c: 0xc8482e });
    m.roof(0.62, 0.52, 0.18, { p: [0, 0.9, 0], c: 0xc8482e });
    m.around(3, (a) => m.sphere(0.02, { p: [Math.sin(a * 2) * 0.1 + 0.05, 0.6 + Math.sin(a) * 0.1, 0.3], c: 0xffd23a, seg: 4, s: [1, 0.8, 1.4] }));
  },
  doghouse(m) {
    m.rbox(0.76, 0.5, 0.8, 0.03, { p: [0, 0, 0], c: 0xd8a860, c2: 0xe8c078, ao: 0.2 });
    m.roof(0.98, 0.98, 0.42, { p: [0, 0.5, 0], c: 0xb8452e, r: [0, 0, 0], gable: 0xd8a860 });
    m.cyl(0.19, 0.19, 0.03, { p: [0, 0.2, 0.4], r: [Math.PI / 2, 0, 0], mid: true, c: 0x2e2620, seg: 12 });
    m.box(0.38, 0.2, 0.03, { p: [0, 0.1, 0.4], c: 0x2e2620 });
    m.box(0.3, 0.02, 0.1, { p: [0, 0.0, 0.5], c: C.woodD });
    m.box(0.3, 0.06, 0.02, { p: [0, 0.46, 0.42], c: 0xffffff });
  },
  well(m) {
    m.lathe([[0.40, 0], [0.46, 0.0], [0.46, 0.55], [0.40, 0.55], [0.38, 0.05]], { c: 0x6a6a66, seg: 16 });
    for (let k = 0; k < 4; k++) for (let i = 0; i < 12; i++) { const a = ((i + (k % 2) * 0.5) / 12) * TAU, v = hash2(i, k, 5); m.rbox(0.235, 0.135, 0.1, 0.03, { p: [Math.sin(a) * 0.46, k * 0.142, Math.cos(a) * 0.46], r: [0, a, 0], c: shade(0x96948e, 0.8 + v * 0.36) }); }
    m.cyl(0.4, 0.4, 0.02, { p: [0, 0.3, 0], c: 0x1a4a6a, seg: 12 });
    [-1, 1].forEach((s) => m.cyl(0.045, 0.045, 1.2, { p: [s * 0.45, 0.5, 0], c: C.woodD, seg: 6 }));
    m.cyl(0.03, 0.03, 0.9, { p: [0, 1.15, 0], r: [0, 0, Math.PI / 2], mid: true, c: C.wood, seg: 6 });
    m.roof(1.3, 1.0, 0.45, { p: [0, 1.65, 0], c: C.redD, r: [0, Math.PI / 2, 0] });
    m.cyl(0.13, 0.11, 0.18, { p: [0.0, 0.6, 0.0], c: C.wood, seg: 8 });
    m.cyl(0.006, 0.006, 0.5, { p: [0, 0.85, 0], c: 0xc8b078, seg: 3 });
  },
  shed(m) {
    m.rbox(1.6, 1.0, 1.4, 0.02, { c: 0x8a949e, c2: 0xa0aab4, ao: 0.2 });
    [[1.6, 0, 0.7, 0], [1.4, 0.8, 0, Math.PI / 2], [1.4, -0.8, 0, -Math.PI / 2], [1.6, 0, -0.7, Math.PI]].forEach(([w, x, z, r], i) => m.planks(w, 1.0, { p: [x, 0, z], r: [0, r, 0], c: 0x7e8a94, seed: i + 9 }));
    m.roof(1.9, 1.7, 0.6, { p: [0, 1.0, 0], c: 0x5a6a7e, gable: 0x7e8a94 });
    m.box(0.5, 0.75, 0.04, { p: [-0.2, 0, 0.72], c: 0x6a4e34 });
    m.box(0.04, 0.04, 0.05, { p: [-0.02, 0.35, 0.75], c: 0xd8b040 });
    windowAt(m, 0.45, 0.55, 0.71, 0.36, 0.3);
    m.cyl(0.015, 0.015, 0.9, { p: [0.72, 0, 0.78], r: [0, 0, -0.15], c: C.woodD, seg: 4 });
    m.box(0.08, 0.12, 0.02, { p: [0.68, 0.7, 0.78], c: C.iron });
  },
  coop(m) {
    m.rbox(1.5, 0.85, 1.3, 0.03, { p: [0, 0.25, -0.1], c: 0xc8382e, c2: 0xd8503e, ao: 0.2 });
    [[1.5, 0, 0.55, 0], [1.3, 0.75, -0.1, Math.PI / 2], [1.3, -0.75, -0.1, -Math.PI / 2], [1.5, 0, -0.75, Math.PI]].forEach(([w, x, z, r], i) => m.planks(w, 0.86, { p: [x, 0.25, z], r: [0, r, 0], c: 0xb03a2e, seed: i + 5, pw: 0.15 }));
    [-0.6, 0.6].forEach((x) => [-0.7, 0.5].forEach((z) => m.box(0.1, 0.25, 0.1, { p: [x, 0, z], c: C.woodD })));
    m.roof(1.75, 1.6, 0.55, { p: [0, 1.1, -0.1], c: 0x7a4e34, gable: 0xb03a2e });
    m.prism(0.5, 0.03, 0.3, { p: [0, 1.1, 0.72], c: 0xf0e8d8 });
    m.box(0.36, 0.44, 0.04, { p: [0, 0.25, 0.54], c: 0x3a2a22 });
    m.cyl(0.18, 0.18, 0.05, { p: [0, 0.69, 0.54], r: [Math.PI / 2, 0, 0], c: 0x3a2a22, seg: 10 });
    m.box(0.4, 0.04, 0.9, { p: [0, 0.0, 1.0], r: [-0.36, 0, 0], c: C.wood });
    for (let i = 0; i < 5; i++) m.box(0.4, 0.03, 0.03, { p: [0, 0.07 + i * 0.1, 0.6 + i * 0.16], c: C.woodD });
    m.rbox(0.42, 0.3, 0.5, 0.02, { p: [0.95, 0.5, -0.1], c: C.wood });
    m.box(0.46, 0.04, 0.55, { p: [0.95, 0.8, -0.1], r: [0, 0, -0.15], c: 0x7a4e34 });
    windowAt(m, -0.5, 0.8, 0.56, 0.3, 0.22);
    m.cone(0.09, 0.16, { p: [0.95, 0.8, 0.28], c: C.straw, seg: 6 });
  },
  stall(m) {
    m.rbox(1.7, 0.75, 0.6, 0.02, { p: [0, 0, 0.1], c: C.wood, c2: C.woodL });
    m.box(1.75, 0.06, 0.66, { p: [0, 0.75, 0.1], c: C.woodD });
    [-0.85, 0.85].forEach((x) => m.cyl(0.04, 0.04, 1.95, { p: [x, 0, -0.18], c: C.woodD, seg: 6 }));
    for (let i = 0; i < 8; i++) m.prism(2.1, 0.15 + 0.002, 0.34, { p: [0, 1.85, -0.7 + (i + 0.5) * 0.15], c: i % 2 ? 0xffffff : 0xe8484a });
    // 商品
    [[-0.55, 0xe0282e], [-0.3, 0xf58a1c], [-0.05, 0xf8e02a], [0.2, 0x8ac84a], [0.45, 0xe0282e], [0.68, 0xf58a1c]].forEach(([x, c], i) => {
      m.sphere(0.09, { p: [x, 0.87, 0.02 + (i % 2) * 0.12], c, seg: 7 });
      m.sphere(0.09, { p: [x + 0.08, 0.87, 0.14 - (i % 2) * 0.1], c: [0xf8e02a, 0xe0282e][i % 2], seg: 7 });
    });
    m.rbox(0.6, 0.2, 0.36, 0.02, { p: [-0.5, 0.81, 0.06], c: C.woodL });
    m.rbox(0.6, 0.2, 0.36, 0.02, { p: [0.45, 0.81, 0.06], c: C.wood });
    m.box(0.5, 0.2, 0.03, { p: [0, 1.28, 0.5], c: C.woodL });
  },
  silo(m) {
    m.cyl(0.85, 0.9, 2.6, { c: 0xd8dde2, c2: 0xf0f2f4, seg: 20, ao: 0.15 });
    [0.5, 1.1, 1.7, 2.3].forEach((y) => m.cyl(0.9, 0.9, 0.06, { p: [0, y, 0], c: 0x9aa0a8, seg: 20 }));
    m.lathe([[0, 0], [0.9, 0], [0.8, 0.28], [0.5, 0.55], [0.2, 0.7], [0, 0.72]], { p: [0, 2.6, 0], c: 0xc8382e, c2: 0xe0503e, seg: 20 });
    m.sphere(0.1, { p: [0, 3.35, 0], c: 0x9aa0a8, seg: 6 });
    m.box(0.5, 0.85, 0.06, { p: [0, 0, 0.87], c: 0x7a4e34 });
    m.cyl(0.05, 0.05, 2.3, { p: [0.75, 0.2, 0.5], c: C.ironL, seg: 5 });
  },
  barn(m) {
    m.rbox(3.5, 1.6, 2.5, 0.03, { c: 0xb8382e, c2: 0xd04a3e, ao: 0.2 });
    [[3.5, 0, 1.25, 0], [3.5, 0, -1.25, Math.PI], [2.5, 1.75, 0, Math.PI / 2], [2.5, -1.75, 0, -Math.PI / 2]].forEach(([w, x, z, r], i) => m.planks(w, 1.62, { p: [x, 0, z], r: [0, r, 0], c: 0xa8382c, seed: i + 2 }));
    m.stones(3.6, 2.6, 0.24, { rows: 1 });
    [[-1.75, 1.25], [1.75, 1.25], [-1.75, -1.25], [1.75, -1.25]].forEach(([x, z]) => m.box(0.14, 1.62, 0.14, { p: [x, 0, z], c: 0xefe9dc }));
    m.roof(3.9, 3.0, 1.15, { p: [0, 1.6, 0], c: 0x4a4e58, r: [0, 0, 0], gable: 0xa8382c });
    m.prism(3.5, 0.06, 1.05, { p: [0, 1.6, 1.26], r: [0, 0, 0], c: 0xb8382e });
    // 大门
    m.box(1.2, 1.25, 0.08, { p: [0, 0, 1.27], c: 0xa82c24 });
    [-1, 1].forEach((s) => { m.box(0.08, 1.25, 0.1, { p: [s * 0.62, 0, 1.27], c: 0xffffff }); m.box(0.08, 1.4, 0.1, { p: [s * 0.3, -0.05, 1.3], r: [0, 0, s * 0.7], c: 0xffffff, mid: false }); });
    m.box(1.3, 0.08, 0.1, { p: [0, 1.25, 1.27], c: 0xffffff });
    m.box(1.22, 0.05, 0.1, { p: [0, 0.6, 1.27], c: 0xffffff });
    // 阁楼窗
    m.box(0.5, 0.5, 0.1, { p: [0, 1.75, 1.28], c: 0xf5f0e0 });
    m.box(0.36, 0.36, 0.11, { p: [0, 1.82, 1.28], c: 0x3a2a22 });
    m.cyl(0.02, 0.02, 0.3, { p: [0, 2.0, 1.3], c: C.iron, seg: 4 });
    windowAt(m, -1.3, 0.85, 1.25, 0.34, 0.34);
    windowAt(m, 1.3, 0.85, 1.25, 0.34, 0.34);
  },
  gazebo(m) {
    m.cyl(1.36, 1.4, 0.10, { c: 0x8e8a84, seg: 8 });
    m.cyl(1.3, 1.3, 0.14, { c: C.woodD, seg: 8 });
    for (let i = 0; i < 13; i++) { const x = -1.2 + i * 0.2, L = Math.sqrt(Math.max(0, 1.22 * 1.22 - x * x)) * 2; if (L > 0.2) m.box(0.18, 0.02, L, { p: [x, 0.135, 0], c: shade(C.woodL, 0.86 + hash2(i, 3) * 0.24) }); }
    m.around(8, (a, i) => {
      const x = Math.sin(a) * 1.18, z = Math.cos(a) * 1.18;
      m.cyl(0.055, 0.06, 1.75, { p: [x, 0.14, z], c: C.white, seg: 6 });
      if (i !== 0) {
        const nx = Math.sin(a + TAU / 16) * 1.18, nz = Math.cos(a + TAU / 16) * 1.18;
        m.box(0.88, 0.05, 0.05, { p: [nx, 0.34, nz], r: [0, a + TAU / 16, 0], c: C.white });
        m.box(0.88, 0.06, 0.08, { p: [nx, 0.85, nz], r: [0, a + TAU / 16, 0], c: C.white });
        [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36].forEach((o) => m.box(0.03, 0.48, 0.03, { p: [nx + Math.cos(a + TAU / 16) * o, 0.37, nz - Math.sin(a + TAU / 16) * o], c: C.white }));
      }
    });
    m.cyl(1.35, 1.35, 0.1, { p: [0, 1.9, 0], c: C.white, seg: 8 });
    m.coneRoof(1.62, 0.98, { p: [0, 1.98, 0], c: 0x3f7f80, seg: 8, poly: true, r: [0, TAU / 16, 0] });
    m.around(8, (a) => { m.box(0.07, 0.34, 0.07, { p: [Math.sin(a) * 1.02, 1.62, Math.cos(a) * 1.02], r: [0.7, a, 0], c: C.white }); });
    m.box(0.12, 0.2, 0.12, { p: [0, 1.62, 0], c: 0xffe0a0, glow: true });
    m.cyl(0.01, 0.01, 0.3, { p: [0, 1.8, 0], c: C.iron, seg: 4 });
    m.sphere(0.09, { p: [0, 3.0, 0], c: 0xd8b040, seg: 6 });
    m.cyl(0.42, 0.42, 0.05, { p: [0, 0.62, 0], c: C.wood, c2: C.woodL, seg: 16 }); m.cyl(0.07, 0.12, 0.5, { p: [0, 0.14, 0], c: C.woodD, seg: 8 });
    m.sphere(0.08, { p: [0.1, 0.74, 0], c: 0xe0282e, seg: 8 }); m.sphere(0.07, { p: [-0.05, 0.73, 0.1], c: 0xf2b530, seg: 8 });
  },
  greenhouse(m) {
    const glass = 0xcfeaf4, frame = 0xf2f5f2;
    m.box(3.7, 0.3, 2.5, { c: 0x8a8e94 });
    m.box(3.6, 1.0, 2.4, { p: [0, 0.3, 0], c: glass, c2: 0xe8f6fb });
    m.prism(3.7, 2.5, 0.8, { p: [0, 1.3, 0], c: glass, c2: 0xe4f4fa, r: [0, 0, 0] });
    [-1.8, -0.9, 0, 0.9, 1.8].forEach((x) => { m.box(0.06, 1.0, 2.44, { p: [x, 0.3, 0], c: frame }); m.prism(0.06, 2.5, 0.8, { p: [x, 1.3, 0], c: frame }); });
    [-1.2, 0, 1.2].forEach((z) => m.box(3.64, 0.05, 0.05, { p: [0, 0.6 + (z > 0 ? 0 : 0), z], c: frame }));
    m.box(3.72, 0.06, 0.06, { p: [0, 2.05, 0], c: frame });
    m.box(0.9, 1.0, 0.06, { p: [0, 0.3, 1.22], c: frame }); m.box(0.78, 0.94, 0.07, { p: [0, 0.34, 1.22], c: 0xaedde8 });
    // 内部种植床
    [-1.1, 0.4].forEach((x) => { m.rbox(1.0, 0.25, 0.5, 0.02, { p: [x, 0.3, -0.5], c: C.woodD }); m.box(0.9, 0.03, 0.42, { p: [x, 0.55, -0.5], c: C.soil }); });
    [-1.3, -1.0, -0.7, 0.2, 0.5, 0.8].forEach((x, i) => { m.sphere(0.1, { p: [x, 0.66, -0.5], c: [0xe0282e, 0x62b04a, 0xf58a1c][i % 3], seg: 6 }); m.leaf(0.2, 0.1, { p: [x, 0.56, -0.5], r: [0.5, i, 0], c: C.green, seg: 2 }); });
  },
  windmill(m) {
    m.lathe([[1.0, 0], [0.95, 0.4], [0.62, 2.3], [0.55, 2.5]], { c: 0xe6dccb, c2: 0xf4ecdd, seg: 24, ao: 0.15 });
    m.lathe([[1.02, 0], [1.02, 0.5]], { c: 0x9a8a78, seg: 12 });
    m.coneRoof(0.82, 0.9, { p: [0, 2.45, 0], c: 0xb04a32, seg: 20, tile: 0.14 });
    m.stones(1.36, 1.36, 0.42, { rows: 3, c: 0x9a948a });
    [0.9, 1.75].forEach((y) => m.cyl(0.98 - y * 0.16, 1.0 - y * 0.16, 0.07, { p: [0, y, 0], c: C.woodD, seg: 20 }));
    m.box(0.5, 0.8, 0.08, { p: [0, 0, 0.92], c: 0x6a4e34 });
    windowAt(m, 0, 1.3, 0.8, 0.28, 0.32);
    windowAt(m, 0, 1.95, 0.66, 0.24, 0.28);
    m.cyl(0.12, 0.12, 0.3, { p: [0, 2.15, 0.58], r: [Math.PI / 2, 0, 0], c: C.ironL, seg: 8 });
  },
};
DECOS.snowman = (m) => {
  const W = 0xf2f6fc, B = 0xd4e0f0;
  m.sphere(0.34, { p: [0, 0.28, 0], c: B, c2: W, seg: 18, s: [1, 0.92, 1] }); m.sphere(0.25, { p: [0, 0.74, 0], c: B, c2: W, seg: 18 }); m.sphere(0.19, { p: [0, 1.10, 0], c: B, c2: W, seg: 18 });
  m.cone(0.035, 0.22, { p: [0, 1.09, 0.17], r: [Math.PI / 2, 0, 0], c: 0xf08a24, seg: 8 });
  [-1, 1].forEach((s) => { m.sphere(0.024, { p: [s * 0.07, 1.16, 0.165], c: 0x22242a, seg: 6 }); m.tube([[s * 0.22, 0.80, 0], [s * 0.42, 0.94, 0.04], [s * 0.56, 1.06, 0.02]], 0.014, { c: 0x5a4230, seg: 4, tseg: 4 }); m.tube([[s * 0.44, 0.96, 0.04], [s * 0.50, 0.94, 0.12]], 0.010, { c: 0x5a4230, seg: 4, tseg: 2 }); });
  [0.66, 0.78].forEach((y) => m.sphere(0.024, { p: [0, y, 0.245], c: 0x22242a, seg: 6 }));
  m.torus(0.17, 0.05, { p: [0, 0.94, 0], c: 0xc8382c, seg: 16, hseg: 8 }); m.rbox(0.09, 0.26, 0.05, 0.02, { p: [0.10, 0.70, 0.22], r: [-0.15, 0, -0.15], c: 0xc8382c });
  m.cyl(0.20, 0.20, 0.03, { p: [0, 1.25, 0], c: 0x2a2c34, seg: 16 }); m.cyl(0.13, 0.13, 0.22, { p: [0, 1.27, 0], c: 0x2a2c34, seg: 16 }); m.cyl(0.133, 0.133, 0.05, { p: [0, 1.29, 0], c: 0xc8382c, seg: 16 });
};
DECOS.lights = (m) => {
  m.cyl(0.04, 0.055, 1.75, { c: C.woodD, seg: 7 }); m.rbox(0.09, 0.05, 0.09, 0.01, { p: [0, 1.75, 0], c: C.woodL });
  const cols = [0xffd070, 0xff8a60, 0x8ad0ff, 0xffa0c0, 0xa0f0a0];
  for (let i = 0; i < 18; i++) { const t = i / 18, a = t * TAU * 3; m.sphere(0.036, { p: [Math.sin(a) * (0.07 + t * 0.02), 0.25 + t * 1.45, Math.cos(a) * (0.07 + t * 0.02)], c: cols[i % 5], glow: true, seg: 8 }); }
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.78; const pts = []; for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push([Math.sin(a) * t * 0.66, 1.72 - Math.sin(t * Math.PI) * 0.18 - t * 0.35, Math.cos(a) * t * 0.66]); if (i) m.sphere(0.036, { p: [pts[i][0], pts[i][1] - 0.05, pts[i][2]], c: cols[(i + k) % 5], glow: true, seg: 8 }); } m.tube(pts, 0.007, { c: 0x2a3a2a, seg: 3, tseg: 8 }); }
};
DECOS.xmastree = (m) => {
  m.cyl(0.14, 0.18, 0.4, { c: 0x5c4028, seg: 9 }); m.lathe([[0, 0], [0.30, 0], [0.36, 0.28], [0, 0.28]], { c: 0xb83a30, seg: 14 });
  m.needles({ y: 0.42, h: 2.5, r: 0.98, n: 330, tiers: 7, size: 0.40, c: 0x1f4a2c, c2: 0x4a7e44, seed: 6 });
  const cols = [0xff6a5a, 0xffd070, 0x7ac0ff, 0xffa0d0, 0x9af0a0];
  for (let i = 0; i < 64; i++) { const t = i / 64, a = t * TAU * 5.5, r = 0.93 * (1 - t) + 0.05; m.sphere(0.042, { p: [Math.sin(a) * r, 0.62 + t * 2.15, Math.cos(a) * r], c: cols[i % 5], glow: true, seg: 7 }); }
  for (let i = 0; i < 22; i++) { const t = hash2(i, 2) * 0.85, a = i * 2.4, r = 0.92 * (1 - t) + 0.04; m.sphere(0.07, { p: [Math.sin(a) * r, 0.58 + t * 2.15, Math.cos(a) * r], c: [0xc8302a, 0xe8b030, 0xe8ecf2][i % 3], seg: 10 }); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; m.cone(0.06, 0.20, { p: [Math.sin(a) * 0.03, 3.02 + Math.cos(a) * 0.03, 0], r: [0, 0, -a], c: 0xffd860, glow: true, seg: 4 }); } m.sphere(0.07, { p: [0, 3.02, 0], c: 0xffe890, glow: true, seg: 8 });
  [[0.62, 0.42, 0xc8382c, 0xf0d060], [-0.6, 0.5, 0x3a78c0, 0xf4f4f4], [0.12, 0.8, 0x4a9a50, 0xc8382c]].forEach(([x, z, c, r], i) => { const s = 0.24 + i * 0.04; m.rbox(s, s * 0.8, s, 0.02, { p: [x, 0, z], r: [0, i, 0], c }); m.box(s * 1.03, s * 0.82, s * 0.2, { p: [x, 0, z], r: [0, i, 0], c: r }); m.box(s * 0.2, s * 0.82, s * 1.03, { p: [x, 0, z], r: [0, i, 0], c: r }); });
};
DECOS.firework = (m) => {
  m.rbox(0.62, 0.30, 0.62, 0.03, { c: 0xb8322c, c2: 0xd04a3c }); m.box(0.64, 0.07, 0.64, { p: [0, 0.11, 0], c: 0xe8b83a });
  for (let i = 0; i < 9; i++) { const x = (i % 3 - 1) * 0.19, z = (Math.floor(i / 3) - 1) * 0.19; m.cyl(0.075, 0.075, 0.20, { p: [x, 0.26, z], c: [0xe8b83a, 0x3a78b0, 0xe8e0d0][i % 3], seg: 12 }); m.cyl(0.055, 0.055, 0.01, { p: [x, 0.46, z], c: 0x2a2020, seg: 12 }); }
  m.tube([[0.30, 0.30, 0.30], [0.40, 0.34, 0.38], [0.46, 0.18, 0.46]], 0.010, { c: 0xd8c8a0, seg: 4, tseg: 5 });
};
DECOS.windmill_blades = (m) => {
  m.cyl(0.08, 0.08, 0.3, { r: [Math.PI / 2, 0, 0], mid: true, c: C.ironL, seg: 8 });
  m.sphere(0.15, { p: [0, 0, 0.14], c: 0xb8452e, seg: 8 });
  m.around(4, (a) => {
    m.box(0.09, 2.15, 0.06, { p: [0, 0, 0.0], c: C.woodD, r: [0, 0, -a], });
  });
  m.around(4, (a) => {
    const sx = Math.sin(a) * 1.05, sy = Math.cos(a) * 1.05;
    m.box(0.5, 1.4, 0.03, { p: [Math.cos(a) * 0.28 + Math.sin(a) * 0.55 - Math.sin(a) * 0.0, Math.sin(a) * -0.28 + Math.cos(a) * 0.55, 0.0], r: [0, 0, -a], c: 0xf1e7cf, mid: false });
    for (let k = 0; k < 7; k++) { const q = 0.62 + k * 0.22; m.box(0.54, 0.03, 0.05, { p: [Math.cos(a) * 0.28 + Math.sin(a) * q, -Math.sin(a) * 0.28 + Math.cos(a) * q, 0], r: [0, 0, -a], c: C.wood }); }
    m.box(0.035, 1.42, 0.05, { p: [Math.cos(a) * 0.53 + Math.sin(a) * 0.55, -Math.sin(a) * 0.53 + Math.cos(a) * 0.55, 0], r: [0, 0, -a], c: C.wood });
  });
};
DECOS.pinwheel_head = (m) => {
  [[0, 0xe8484a], [1, 0xffd23a], [2, 0x4a90d8], [3, 0x5ab84a]].forEach(([i, c]) => {
    m.prism(0.2, 0.012, 0.19, { p: [0, 0, 0], r: [0, 0, i * 1.5708], c });
  });
  m.sphere(0.03, { p: [0, 0, 0.02], c: 0xffffff, seg: 6 });
};
DECOS.sprinkler_head = (m) => {
  m.cyl(0.028, 0.028, 0.32, { r: [0, 0, Math.PI / 2], mid: true, c: 0xd8b040, seg: 6 });
  m.sphere(0.05, { c: 0xe0c050, seg: 6 });
};

/* 无动画的主体里去掉会转的部分 */
DECOS.pinwheel = (m) => {
  m.cyl(0.02, 0.02, 0.75, { c: C.woodL, seg: 4 });
};
registerModels('decor', (id) => {
  const m = new Model();
  (DECOS[id] || DECOS.crates)(m);
  return { model: m, mat: id === 'scarecrow' ? 'flag' : 'solid' };
});

/* 每个装饰的动画部件:{key, offset:[x,y,z], spin:轴('z'|'y'), speed} */
export const DECOR_PARTS = {
  windmill: [{ key: 'decor:windmill_blades', off: [0, 2.15, 0.85], axis: 'z', speed: 0.6 }],
  pinwheel: [{ key: 'decor:pinwheel_head', off: [0, 0.78, 0.04], axis: 'z', speed: 3.0 }],
  sprinkler: [{ key: 'decor:sprinkler_head', off: [0, 0.32, 0], axis: 'y', speed: 2.0 }],
  sprinkler2: [{ key: 'decor:sprinkler_head', off: [0, 0.5, 0], axis: 'y', speed: 2.5, s: 1.2 }],
};

export function galleryScene({ addModel, tile }) {
  let z = 0;
  for (const mask of [0, 2, 3, 5, 15]) {
    Object.keys(FENCES).forEach((id, i) => {
      if (id === 'gate_wood') addModel(`fence:${id}:${mask & 5 ? 4 : 2}`, i * 1.4, z);
      else addModel(`fence:${id}:${mask}`, i * 1.4, z);
    });
    z += 1.4;
  }
  Object.keys(FLOORS).forEach((id, i) => addModel(`floor:${id}`, i * 1.1, z + 0.5));
  z += 2.5;
  const ids = Object.keys(DECOS).filter((k) => DECOR[k] && DECOR[k].cat !== 'building');
  let x = 0;
  ids.forEach((id) => {
    const d = DECOR[id];
    addModel(`decor:${id}`, x + d.w / 2, z + d.d / 2);
    (DECOR_PARTS[id] || []).forEach((p) => addModel(p.key, x + d.w / 2 + p.off[0], z + d.d / 2 + p.off[2]).position.y = p.off[1]);
    x += d.w + 0.6;
    if (x > 22) { x = 0; z += 3.6; }
  });
  z += 4;
  x = 0;
  Object.keys(DECOS).filter((k) => DECOR[k] && DECOR[k].cat === 'building').forEach((id) => {
    const d = DECOR[id];
    addModel(`decor:${id}`, x + d.w / 2, z + d.d / 2);
    (DECOR_PARTS[id] || []).forEach((p) => { const mm = addModel(p.key, x + d.w / 2 + p.off[0], z + d.d / 2 + p.off[2]); mm.position.y = p.off[1]; });
    x += d.w + 0.8;
    if (x > 20) { x = 0; z += 4; }
  });
  return '装饰/围栏/地面/建筑';
}
