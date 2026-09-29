/* ============================================================
   房屋外观(3 个等级)/ 池塘边缘 / 待售牌 / 领地边界
   ============================================================ */
import * as THREE from 'three';
import { Model, mix, shade } from '../gfx/builder.js';
import { registerModels } from '../gfx/instances.js';
import { mulberry32, TAU, hash2 } from '../core/util.js';
import { C } from './decor.js';
import { WALL_COLORS, ROOF_COLORS } from '../game/data.js';

const shingle = (base, k = 0.86) => (x, y, z) => (Math.floor(y * 9) % 2 ? shade(base, k) : base);

function win(m, x, y, z, w, h, rot = 0) {
  const s = Math.sin(rot), c = Math.cos(rot);
  const off = (d) => [x + s * d, z + c * d];
  const [fx, fz] = off(0);
  m.box(w + 0.1, h + 0.1, 0.06, { p: [fx, y - 0.05, fz], r: [0, rot, 0], c: 0xffffff });
  const [gx, gz] = off(0.02);
  m.box(w, h, 0.06, { p: [gx, y, gz], r: [0, rot, 0], c: 0xffe4a0, glow: true });
  const [mx, mz] = off(0.05);
  m.box(0.03, h, 0.03, { p: [mx, y, mz], r: [0, rot, 0], c: 0xffffff });
  m.box(w, 0.03, 0.03, { p: [mx, y + h / 2 - 0.0, mz], r: [0, rot, 0], c: 0xffffff });
  const [sx, sz] = off(0.09);
  m.box(w + 0.16, 0.05, 0.14, { p: [sx, y - 0.07, sz], r: [0, rot, 0], c: 0xc9a06a });
  // 窗边小花盆
  const [px, pz] = off(0.14);
  m.box(w * 0.7, 0.07, 0.07, { p: [px, y - 0.08, pz], r: [0, rot, 0], c: 0x8a5e34 });
  for (let i = 0; i < 3; i++) m.sphere(0.035, { p: [px + Math.cos(rot) * (i - 1) * w * 0.2, y + 0.0, pz - Math.sin(rot) * (i - 1) * w * 0.2], c: [0xff6a8a, 0xffd23a, 0xff8ab0][i], seg: 5 });
}

function houseModel(level, wallIdx, roofIdx) {
  const wall = WALL_COLORS[wallIdx % WALL_COLORS.length], roof = ROOF_COLORS[roofIdx % ROOF_COLORS.length];
  const m = new Model();
  const W = [3.4, 4.4, 5.4][level - 1], D = [2.4, 2.4, 3.4][level - 1];
  const H = [1.45, 1.6, 2.7][level - 1], RH = [1.0, 1.1, 1.5][level - 1];
  const fz = D / 2; // 正面 z
  // 地基
  m.rbox(W + 0.2, 0.28, D + 0.2, 0.03, { c: 0x8f949c, c2: 0xb0b4ba, ao: 0.2 });
  // 墙体
  m.rbox(W, H, D, 0.03, { p: [0, 0.22, 0], c: wall, c2: shade(wall, 1.1), ao: 0.15 });
  // 木梁
  [-1, 1].forEach((s) => m.box(0.12, H, 0.12, { p: [s * W / 2, 0.22, fz], c: C.woodD }));
  [-1, 1].forEach((s) => m.box(0.12, H, 0.12, { p: [s * W / 2, 0.22, -fz], c: C.woodD }));
  m.box(W + 0.05, 0.1, 0.14, { p: [0, 0.22 + H - 0.1, fz], c: C.woodD });
  if (level === 3) m.box(W + 0.05, 0.1, D + 0.05, { p: [0, 0.22 + H * 0.5, 0], c: C.woodD });
  // 屋顶(屋脊沿 x)
  const ry = 0.22 + H;
  m.prism(D + 0.5, W + 0.45, RH, { p: [0, ry, 0], r: [0, Math.PI / 2, 0], cf: shingle(roof) });
  m.prism(D + 0.6, 0.12, RH + 0.04, { p: [W / 2 + 0.22, ry - 0.02, 0], r: [0, Math.PI / 2, 0], c: shade(roof, 0.8) });
  m.box(W + 0.5, 0.08, 0.08, { p: [0, ry + RH, 0], c: shade(roof, 0.75) });
  // 山墙三角(墙体色)
  [-1, 1].forEach((s) => m.prism(D, 0.08, RH * 0.82, { p: [s * (W / 2 - 0.02), ry, 0], r: [0, Math.PI / 2, 0], c: shade(wall, 0.95) }));
  // 烟囱
  const cx = -W * 0.28, cyTop = ry + RH * 0.9 + [0.4, 0.5, 0.8][level - 1];
  m.box(0.45, cyTop - ry + 0.1, 0.45, { p: [cx, ry - 0.1, -0.2], c: 0xa85a44, c2: 0xc47a5c, ao: 0.1 });
  m.box(0.55, 0.1, 0.55, { p: [cx, cyTop - 0.02, -0.2], c: 0x7a7e86 });
  // 门
  m.box(0.62, 1.05, 0.1, { p: [0, 0.28, fz + 0.01], c: 0xd8a860, c2: 0xe6bc74 });
  m.cyl(0.31, 0.31, 0.1, { p: [0, 1.33, fz + 0.01], r: [Math.PI / 2, 0, 0], c: 0xd8a860, seg: 10, mid: true, s: [1, 1, 1] });
  m.box(0.8, 0.08, 0.14, { p: [0, 1.4, fz], c: 0xffffff });
  m.box(0.74, 1.12, 0.06, { p: [0, 0.26, fz - 0.02], c: 0xffffff });
  m.sphere(0.04, { p: [0.2, 0.8, fz + 0.09], c: 0xd8b030, seg: 6 });
  m.box(0.18, 0.2, 0.03, { p: [0, 0.98, fz + 0.07], c: 0xffe4a0, glow: true });
  // 台阶
  m.rbox(1.3, 0.1, 0.55, 0.02, { p: [0, 0.0, fz + 0.36], c: 0xaeb2b8 });
  m.rbox(1.0, 0.1, 0.4, 0.02, { p: [0, 0.1, fz + 0.28], c: 0xc0c4ca });
  // 窗户
  const wx = W * 0.3;
  win(m, -wx - 0.15, 0.95, fz, 0.5, 0.52);
  win(m, wx + 0.15, 0.95, fz, 0.5, 0.52);
  win(m, -W / 2 - 0.0, 0.95, 0.0, 0.5, 0.5, Math.PI / 2 * -1);
  win(m, W / 2, 0.95, 0.0, 0.5, 0.5, Math.PI / 2);
  if (level === 1) {
    m.rbox(1.4, 0.06, 0.7, 0.02, { p: [0, 1.55, fz + 0.25], c: shade(roof, 0.9) });
    m.cyl(0.04, 0.05, 1.3, { p: [-0.62, 0.15, fz + 0.5], c: C.woodD, seg: 6 });
    m.cyl(0.04, 0.05, 1.3, { p: [0.62, 0.15, fz + 0.5], c: C.woodD, seg: 6 });
    m.prism(1.6, 0.9, 0.4, { p: [0, 1.5, fz + 0.32], r: [0, 0, 0], cf: shingle(roof) });
  }
  if (level >= 2) {
    // 门廊 + 前置山墙
    m.cyl(0.05, 0.06, 1.4, { p: [-0.75, 0.1, fz + 0.62], c: 0xffffff, seg: 6 });
    m.cyl(0.05, 0.06, 1.4, { p: [0.75, 0.1, fz + 0.62], c: 0xffffff, seg: 6 });
    m.rbox(2.0, 0.08, 0.85, 0.02, { p: [0, 1.5, fz + 0.3], c: 0xffffff });
    m.prism(2.2, 1.0, 0.5, { p: [0, 1.56, fz + 0.36], r: [0, 0, 0], cf: shingle(roof) });
    m.rbox(2.1, 0.1, 0.9, 0.02, { p: [0, 0.0, fz + 0.4], c: 0xc9a06a });
    m.box(1.9, 0.5, 0.03, { p: [0, 0.1, fz + 0.82], c: 0xf5f0e0 });
    for (let i = 0; i < 9; i++) m.box(0.03, 0.5, 0.03, { p: [-0.9 + i * 0.225, 0.1, fz + 0.83], c: 0xffffff });
    // 花箱
    [-1.5, 1.5].forEach((x) => { m.box(0.6, 0.2, 0.25, { p: [x, 0.05, fz + 0.2], c: C.woodD }); for (let i = 0; i < 4; i++) m.sphere(0.06, { p: [x - 0.2 + i * 0.13, 0.3, fz + 0.2], c: [0xff6a8a, 0xffd23a, 0xffffff, 0xa06ae0][i], seg: 5 }); });
  }
  if (level === 3) {
    // 二层窗 + 阳台
    win(m, -wx - 0.15, 2.0, fz, 0.5, 0.52);
    win(m, wx + 0.15, 2.0, fz, 0.5, 0.52);
    m.box(0.62, 0.8, 0.08, { p: [0, 1.72, fz + 0.0], c: 0xffffff });
    m.box(0.5, 0.75, 0.09, { p: [0, 1.74, fz + 0.01], c: 0xffe4a0, glow: true });
    m.rbox(1.6, 0.08, 0.6, 0.02, { p: [0, 1.62, fz + 0.32], c: 0xc9a06a });
    for (let i = 0; i < 8; i++) m.box(0.035, 0.38, 0.035, { p: [-0.72 + i * 0.205, 1.7, fz + 0.6], c: 0xffffff });
    m.box(1.6, 0.05, 0.05, { p: [0, 2.08, fz + 0.6], c: 0xffffff });
    win(m, -W / 2, 2.0, 0.0, 0.5, 0.5, -Math.PI / 2);
    win(m, W / 2, 2.0, 0.0, 0.5, 0.5, Math.PI / 2);
    // 屋顶老虎窗
    [-1.4, 1.4].forEach((x) => {
      m.box(0.7, 0.5, 0.5, { p: [x, ry + 0.25, fz - 0.55], c: wall });
      m.prism(0.9, 0.7, 0.4, { p: [x, ry + 0.72, fz - 0.55], cf: shingle(roof) });
      m.box(0.32, 0.34, 0.05, { p: [x, ry + 0.33, fz - 0.28], c: 0xffe4a0, glow: true });
    });
  } else if (level === 2) {
    m.box(0.8, 0.5, 0.5, { p: [0, ry + 0.2, fz - 0.55], c: wall });
    m.prism(1.0, 0.7, 0.45, { p: [0, ry + 0.66, fz - 0.55], cf: shingle(roof) });
    m.box(0.36, 0.34, 0.05, { p: [0, ry + 0.32, fz - 0.29], c: 0xffe4a0, glow: true });
  }
  return { m, chimney: [cx, cyTop, -0.2], front: fz };
}
registerModels('house', (level, wall = 0, roof = 0) => ({ model: houseModel(+level, +wall, +roof).m, mat: 'solid' }));
export const houseInfo = (level) => {
  const W = [3.4, 4.4, 5.4][level - 1], D = [2.4, 2.4, 3.4][level - 1];
  const H = [1.45, 1.6, 2.7][level - 1], RH = [1.0, 1.1, 1.5][level - 1];
  const ry = 0.22 + H;
  return { chimney: [-W * 0.28, ry + RH * 0.9 + [0.4, 0.5, 0.8][level - 1] + 0.05, -0.2], W, D };
};

/* ---------- 池塘边缘:围绕椭圆的岩石 + 芦苇 + 睡莲 ---------- */
registerModels('pondrim', (w, d) => {
  w = +w; d = +d;
  const m = new Model();
  const rx = w / 2 - 0.05, rz = d / 2 - 0.05;
  const rng = mulberry32(w * 31 + d * 7);
  const n = Math.round((rx + rz) * 4.5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rng() * 0.15;
    const k = 1 + (rng() - 0.5) * 0.06;
    const x = Math.cos(a) * rx * k, z = Math.sin(a) * rz * k;
    const r = 0.16 + rng() * 0.12;
    m.ico(r, { p: [x, r * 0.25, z], s: [1.15, 0.7 + rng() * 0.3, 1], r: [0, rng() * 3, 0], c: [0x8f949c, 0x9ca0a8, 0x80858d, 0xa8acb2][i % 4], c2: 0xc4c8ce, detail: 1, jit: 0.03, seed: i, vary: 0.05, ao: 0.3 });
    if (rng() > 0.65) m.ico(r * 0.55, { p: [x * 1.06, r * 0.1, z * 1.06], s: [1, 0.6, 1], c: 0x8a8f96, detail: 0, seed: i + 50 });
  }
  // 芦苇丛
  for (let k = 0; k < 3; k++) {
    const a = 0.6 + k * 2.2 + rng();
    const x = Math.cos(a) * (rx + 0.1), z = Math.sin(a) * (rz + 0.1);
    for (let i = 0; i < 5; i++) {
      const h = 0.6 + rng() * 0.5, ox = (rng() - 0.5) * 0.25, oz = (rng() - 0.5) * 0.25, lx = (rng() - 0.5) * 0.15;
      m.tube([[x + ox, 0, z + oz], [x + ox + lx * 0.4, h * 0.5, z + oz], [x + ox + lx, h, z + oz]], 0.01, { c: 0x6a9a48, seg: 3, tseg: 4 });
      if (i % 2 === 0) m.cyl(0.02, 0.02, 0.16, { p: [x + ox + lx, h - 0.1, z + oz], c: 0x6a4428, seg: 5 });
    }
  }
  // 睡莲
  for (let k = 0; k < 3 + Math.round(w * d / 12); k++) {
    const a = rng() * TAU, rr = Math.sqrt(rng()) * 0.62;
    const x = Math.cos(a) * rx * rr, z = Math.sin(a) * rz * rr;
    m.cyl(0.2, 0.2, 0.012, { p: [x, -0.115, z], c: 0x4a9a52, c2: 0x62b862, seg: 10 });
    if (rng() > 0.55) m.around(8, (aa) => m.leaf(0.09, 0.05, { p: [x + 0.03, -0.1, z], r: [1.15, aa, 0], c: [0xffb8d8, 0xffffff][k % 2], c2: 0xffffff, seg: 1, bend: 0.5 }));
  }
  return { model: m, mat: 'solid' };
});

/* ---------- 待售牌 ---------- */
registerModels('misc', (id) => {
  const m = new Model();
  if (id === 'forsale') {
    m.cyl(0.05, 0.06, 1.5, { c: C.woodD, seg: 6 });
    m.rbox(1.0, 0.62, 0.08, 0.03, { p: [0, 1.0, 0.03], c: 0xe6c47a, c2: 0xf6dc98 });
    m.box(1.06, 0.1, 0.1, { p: [0, 1.62, 0.03], c: 0xc8382e });
    m.cyl(0.22, 0.22, 0.04, { p: [0, 1.31, 0.09], r: [Math.PI / 2, 0, 0], mid: true, c: 0xffd23a, c2: 0xffe680, seg: 14 });
    m.cyl(0.15, 0.15, 0.05, { p: [0, 1.31, 0.095], r: [Math.PI / 2, 0, 0], mid: true, c: 0xe8b41c, seg: 14 });
    m.box(0.72, 0.09, 0.03, { p: [0, 1.12, 0.09], c: 0x6a4a2a });
    m.box(0.55, 0.09, 0.03, { p: [0, 0.95, 0.09], c: 0x6a4a2a });
    m.box(0.16, 0.16, 0.16, { p: [0.62, 0, 0.1], c: 0x8a8f96 });
    m.ico(0.25, { p: [-0.35, 0.1, 0.2], s: [1.3, 0.7, 1], c: 0x8a8f96, detail: 0 });
  } else if (id === 'post') {
    m.cyl(0.07, 0.09, 0.8, { c: C.woodD, c2: C.wood, seg: 6 });
    m.cone(0.09, 0.12, { p: [0, 0.8, 0], c: C.wood, seg: 6 });
  }
  return { model: m, mat: 'solid' };
});
/* 领地边界绳栏(未购买地块用):arm 沿 +x */
registerModels('border', (mask = 0) => {
  mask = +mask;
  const m = new Model();
  m.cyl(0.05, 0.07, 0.75, { c: C.woodD, c2: C.wood, seg: 6 });
  m.sphere(0.07, { p: [0, 0.78, 0], c: 0xc8382e, seg: 6 });
  const am = new Model();
  [0.25, 0.55].forEach((y, i) => am.tube([[0, y, 0], [0.25, y - 0.09, 0], [0.5, y, 0]], 0.014, { c: 0xd8c090, seg: 3, tseg: 6 }));
  const ang = { 1: Math.PI / 2, 2: 0, 4: -Math.PI / 2, 8: Math.PI };
  for (const b of [1, 2, 4, 8]) if (mask & b) m.addModel(am, { r: [0, ang[b], 0] });
  return { model: m, mat: 'solid' };
});

export function galleryScene({ addModel }) {
  [1, 2, 3].forEach((lv, i) => addModel(`house:${lv}:${i}:${i}`, i * 7, 0));
  addModel('pondrim:3:3', 0, 6); addModel('pondrim:4:4', 6, 6); addModel('pondrim:6:5', 14, 6);
  addModel('misc:forsale', 0, 12); addModel('border:3', 3, 12); addModel('border:6', 5, 12);
  return '房屋/池塘/待售牌';
}
