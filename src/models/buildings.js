/* ============================================================
   房屋外观(3 个等级)/ 池塘边缘 / 待售牌 / 领地边界
   ============================================================ */
import * as THREE from 'three';
import { Model, mix, shade } from '../gfx/builder.js';
import { registerModels } from '../gfx/instances.js';
import { mulberry32, TAU, hash2 } from '../core/util.js';
import { C } from './decor.js';
import { WALL_COLORS, ROOF_COLORS } from '../game/data.js';

/* 窗:外框、十字窗棂、窗台花箱(花随季节)。rot 为朝向 */
function win(m, x, y, z, w, h, rot = 0, box = true) {
  const g = new Model();
  g.box(w + 0.14, h + 0.14, 0.05, { p: [0, -0.07, 0], c: C.woodD });
  g.box(w + 0.05, h + 0.05, 0.07, { p: [0, -0.025, 0], c: 0xf4efe2 });
  g.box(w, h, 0.075, { p: [0, 0, 0], c: 0xffd890, glow: true });
  g.box(0.028, h, 0.09, { p: [0, 0, 0], c: 0xf4efe2 });
  g.box(w, 0.028, 0.09, { p: [0, h * 0.52, 0], c: 0xf4efe2 });
  [-1, 1].forEach((s) => { for (let k = 0; k < 5; k++) g.box(w * 0.40, h / 5 * 0.82, 0.03, { p: [s * (w * 0.5 + 0.07 + w * 0.2), k * h / 5, 0.02], c: shade(0x4f7a72, 0.9 + (k % 2) * 0.14) }); });
  if (box) {
    g.rbox(w + 0.12, 0.11, 0.15, 0.015, { p: [0, -0.2, 0.11], c: C.wood, c2: C.woodL });
    g.foliage({ p: [-w * 0.22, -0.05, 0.12], r: 0.11, n: 9, size: 0.12, c: 0x3f6f2e, c2: 0x86ab48, ever: true, seed: 4 });
    g.foliage({ p: [w * 0.22, -0.05, 0.12], r: 0.11, n: 9, size: 0.12, c: 0x3f6f2e, c2: 0x86ab48, ever: true, seed: 6 });
    for (let i = 0; i < 7; i++) g.sphere(0.026 + hash2(i, 4) * 0.012, { p: [(-0.5 + (i + 0.5) / 7) * (w + 0.02), -0.01 + hash2(i, 1) * 0.07, 0.17 + hash2(i, 2) * 0.05], c: [0xe8486a, 0xffd050, 0xf7f2ea, 0xe87fa6][i % 4], seg: 6 });
  }
  m.addModel(g, { p: [x, y, z], r: [0, rot, 0] });
}
/* 爬藤:沿墙面撒叶簇,秋天变红、冬天落尽 */
function ivy(m, x0, y0, x1, y1, z, rot, n, seed) {
  const g = new Model(), rng = mulberry32(seed);
  for (let i = 0; i < n; i++) { const t = rng(), k = Math.pow(rng(), 0.8); g.foliage({ p: [x0 + (x1 - x0) * t * (0.35 + 0.65 * k), y0 + (y1 - y0) * k * (1 - t * 0.45), 0.02], r: 0.06, n: 3, size: 0.2, c: 0x35602a, c2: 0x7ba044, seed: seed + i }); }
  g.tube([[x0, 0, 0.02], [x0 + 0.04, (y1 - y0) * 0.5, 0.03], [x0 + 0.1, y1 * 0.95, 0.02]], 0.014, { c: 0x5a4634, seg: 4, tseg: 5 });
  m.addModel(g, { p: [rot ? z : 0, 0, rot ? 0 : z], r: [0, rot, 0] });
}
function chimney(m, x, y0, y1, z) {
  m.box(0.40, y1 - y0, 0.40, { p: [x, y0, z], c: 0x6a4a40 });
  const n = Math.round((y1 - y0) / 0.085);
  for (let k = 0; k < n; k++) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const a = i * Math.PI / 2, u = (j - 0.5) * 0.22 + (k % 2 ? 0.05 : -0.05), v = hash2(k * 4 + i, j, 9);
    m.box(0.205, 0.072, 0.05, { p: [x + Math.sin(a) * 0.205 + Math.cos(a) * u, y0 + k * 0.085, z + Math.cos(a) * 0.205 - Math.sin(a) * u], r: [0, a, 0], c: shade(0xa85c44, 0.78 + v * 0.42) });
  }
  m.rbox(0.56, 0.09, 0.56, 0.02, { p: [x, y1 - 0.02, z], c: 0x8a8a86 });
  m.cyl(0.10, 0.13, 0.18, { p: [x, y1 + 0.06, z], c: 0x9c5a40, seg: 10 });
}

function houseModel(level, wallIdx, roofIdx) {
  const wall = WALL_COLORS[wallIdx % WALL_COLORS.length], roof = ROOF_COLORS[roofIdx % ROOF_COLORS.length];
  const m = new Model();
  const W = [3.4, 4.4, 5.4][level - 1], D = [2.4, 2.4, 3.4][level - 1];
  const H = [1.45, 1.6, 2.7][level - 1], RH = [1.15, 1.25, 1.6][level - 1];
  const fz = D / 2, B = 0.34, ry = 0.22 + H;
  // 石砌墙基 + 抹灰墙
  m.box(W + 0.08, B, D + 0.08, { c: 0x66645f });
  m.stones(W + 0.12, D + 0.12, B, { rows: 2, c: 0x9b978e, seed: level });
  m.box(W, H, D, { p: [0, 0.22, 0], c: shade(wall, 0.9), c2: wall, ao: 0.22 });
  // 木骨架:立柱、横梁、斜撑
  const beam = (w, h, d, x, y, z, rz = 0) => m.box(w, h, d, { p: [x, y, z], r: [0, 0, rz], c: shade(C.woodD, 0.86 + hash2(Math.round(x * 9), Math.round(z * 9), 3) * 0.2) });
  for (const s of [-1, 1]) for (const t of [-1, 1]) beam(0.15, H, 0.15, s * W / 2, 0.24, t * fz);
  for (const t of [-1, 1]) {
    beam(W + 0.1, 0.12, 0.1, 0, B - 0.02, t * (fz + 0.02)); beam(W + 0.1, 0.13, 0.12, 0, ry - 0.13, t * (fz + 0.02));
    for (const s of [-1, 1]) { beam(0.1, H - 0.2, 0.09, s * W * 0.155, B, t * (fz + 0.015)); }
    if (level === 3) beam(W + 0.1, 0.13, 0.12, 0, 0.22 + H * 0.52, t * (fz + 0.02));
  }
  for (const s of [-1, 1]) {
    beam(0.1, 0.12, D + 0.1, s * (W / 2 + 0.02), B - 0.02, 0); beam(0.12, 0.13, D + 0.1, s * (W / 2 + 0.02), ry - 0.13, 0);
    if (level === 3) beam(0.12, 0.13, D + 0.1, s * (W / 2 + 0.02), 0.22 + H * 0.52, 0);
    // 山墙:抹灰三角 + 木架
    m.prism(D, 0.10, RH * 0.90, { p: [s * (W / 2 - 0.05), ry, 0], r: [0, Math.PI / 2, 0], c: wall });
    beam(0.12, RH * 0.8, 0.1, s * (W / 2 + 0.01), ry, 0);
    m.cyl(0.17, 0.17, 0.05, { p: [s * (W / 2 + 0.02), ry + RH * 0.36, 0], r: [0, 0, Math.PI / 2], mid: true, c: 0xf4efe2, seg: 14 });
    m.cyl(0.13, 0.13, 0.07, { p: [s * (W / 2 + 0.02), ry + RH * 0.36, 0], r: [0, 0, Math.PI / 2], mid: true, c: 0xffd890, seg: 14, glow: true });
    // 封檐板
    const L = Math.hypot(D / 2 + 0.3, RH), th = Math.atan2(RH, D / 2 + 0.3);
    for (const t of [-1, 1]) m.box(0.07, 0.14, L, { p: [s * (W / 2 + 0.25), ry + RH / 2 - 0.13, t * (D / 2 + 0.3) / 2], r: [t * th, 0, 0], c: 0xf1eadb });
  }
  m.roof(D + 0.62, W + 0.46, RH, { p: [0, ry - 0.04, 0], r: [0, Math.PI / 2, 0], c: roof, tile: 0.17, seed: level, gable: false });
  // 烟囱
  const cx = -W * 0.28, cyTop = ry + RH * 0.9 + [0.4, 0.5, 0.8][level - 1];
  chimney(m, cx, ry + RH * 0.25, cyTop, -0.2);
  // 圆顶木门
  m.box(0.80, 1.22, 0.06, { p: [0, 0.24, fz + 0.01], c: C.woodD }); m.cyl(0.40, 0.40, 0.06, { p: [0, 1.46, fz + 0.04], r: [Math.PI / 2, 0, 0], mid: true, c: C.woodD, seg: 18 });
  for (let i = 0; i < 5; i++) { const x = -0.26 + i * 0.13; m.box(0.118, 1.2 + Math.sqrt(Math.max(0, 0.31 * 0.31 - x * x)), 0.09, { p: [x, 0.26, fz + 0.03], c: shade(0xa8643a, 0.86 + hash2(i, 6) * 0.28) }); }
  [0.5, 1.15].forEach((y) => m.box(0.5, 0.05, 0.11, { p: [-0.04, y, fz + 0.03], c: C.iron }));
  m.sphere(0.04, { p: [0.2, 0.86, fz + 0.10], c: 0xd8b030, seg: 8 });
  m.cyl(0.10, 0.10, 0.10, { p: [0, 1.30, fz + 0.04], r: [Math.PI / 2, 0, 0], mid: true, c: 0xffd890, glow: true, seg: 12 });
  // 门灯
  [-1, 1].forEach((s) => { m.box(0.03, 0.05, 0.14, { p: [s * 0.60, 1.38, fz + 0.08], c: C.iron }); m.box(0.10, 0.15, 0.10, { p: [s * 0.60, 1.22, fz + 0.14], c: 0xffdf9a, glow: true }); m.cone(0.09, 0.07, { p: [s * 0.60, 1.37, fz + 0.14], c: C.iron, seg: 4, r: [0, Math.PI / 4, 0] }); });
  // 石阶
  m.rbox(1.5, 0.11, 0.62, 0.03, { p: [0, 0.0, fz + 0.42], c: 0x9a968e, c2: 0xb0aca4 });
  m.rbox(1.15, 0.12, 0.42, 0.03, { p: [0, 0.10, fz + 0.28], c: 0xa6a29a, c2: 0xbcb8b0 });
  // 窗
  const wx = W * 0.31 + 0.06, side = Math.PI / 2;
  win(m, -wx, 0.88, fz + 0.02, 0.46, 0.52); win(m, wx, 0.88, fz + 0.02, 0.46, 0.52);
  win(m, -W / 2 - 0.02, 0.88, 0, 0.46, 0.5, -side); win(m, W / 2 + 0.02, 0.88, 0, 0.46, 0.5, side);
  // 门廊
  const pw = level === 1 ? 1.7 : 2.2, pd = level === 1 ? 0.62 : 0.86, ph = level === 1 ? 1.78 : 1.84;
  [-1, 1].forEach((s) => { m.box(0.10, ph, 0.10, { p: [s * (pw / 2 - 0.14), 0.0, fz + pd - 0.06], c: C.wood, c2: C.woodL }); m.box(0.07, 0.36, 0.07, { p: [s * (pw / 2 - 0.27), ph - 0.36, fz + pd - 0.06], r: [0, 0, s * 0.8], c: C.wood }); m.rock(0.13, { p: [s * (pw / 2 - 0.14), 0.02, fz + pd - 0.06], detail: 2, seed: s + 5 }); });
  m.box(pw - 0.1, 0.10, 0.10, { p: [0, ph, fz + pd - 0.06], c: C.woodD });
  m.roof(pw + 0.22, pd + 0.32, level === 1 ? 0.52 : 0.6, { p: [0, ph + 0.08, fz + pd / 2 + 0.05], c: roof, tile: 0.14, seed: 9 });
  m.prism(pw - 0.16, 0.05, level === 1 ? 0.40 : 0.48, { p: [0, ph + 0.10, fz + pd + 0.06], c: wall });
  // 爬藤与花圃
  ivy(m, -W / 2 + 0.12, 0.1, -W / 2 + 1.0, ry, fz + 0.06, 0, 26 + level * 6, 31);
  ivy(m, -D / 2 + 0.1, 0.1, 0.5, ry + 0.4, W / 2 + 0.06, Math.PI / 2, 24, 57);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = s * (W / 2 - 0.22 - i * 0.30); if (Math.abs(x) < pw / 2 + 0.12) continue;
    m.foliage({ p: [x, 0.13, fz + 0.28], r: 0.15, n: 12, size: 0.17, c: 0x3f6f2e, c2: 0x8aae48, seed: i * 3 + s });
    for (let k = 0; k < 4; k++) m.sphere(0.034, { p: [x + (hash2(i, k, 2) - 0.5) * 0.26, 0.2 + hash2(i, k, 3) * 0.12, fz + 0.34 + hash2(i, k, 4) * 0.08], c: [0xb088e8, 0xf7f2ea, 0xf0709a][(i + (s > 0 ? 1 : 0)) % 3], seg: 6 });
  }
  if (level === 3) {
    win(m, -wx, 2.02, fz + 0.02, 0.46, 0.5); win(m, wx, 2.02, fz + 0.02, 0.46, 0.5);
    win(m, -W / 2 - 0.02, 2.02, 0, 0.46, 0.5, -side); win(m, W / 2 + 0.02, 2.02, 0, 0.46, 0.5, side);
    win(m, 0, 2.18, fz + 0.02, 0.5, 0.42, 0, false);
  }
  // 老虎窗
  const dorm = (x) => {
    const z = fz - (level === 3 ? 0.62 : 0.5), y = ry + (level === 3 ? 0.22 : 0.16);
    m.box(0.66, 0.62, 0.7, { p: [x, y, z], c: wall });
    m.roof(0.94, 0.95, 0.36, { p: [x, y + 0.60, z - 0.02], c: roof, tile: 0.11, seed: 4 });
    m.prism(0.62, 0.04, 0.24, { p: [x, y + 0.60, z + 0.36], c: wall });
    m.box(0.44, 0.42, 0.04, { p: [x, y + 0.14, z + 0.35], c: 0xf4efe2 });
    m.box(0.34, 0.34, 0.06, { p: [x, y + 0.18, z + 0.35], c: 0xffd890, glow: true });
    m.box(0.025, 0.34, 0.08, { p: [x, y + 0.18, z + 0.35], c: 0xf4efe2 });
  };
  if (level === 3) { dorm(-1.5); dorm(1.5); } else if (level === 2) { dorm(-1.3); dorm(1.3); }
  return { m, chimney: [cx, cyTop, -0.2], front: fz };
}
registerModels('house', (level, wall = 0, roof = 0) => ({ model: houseModel(+level, +wall, +roof).m, mat: 'solid' }));
export const houseInfo = (level) => {
  const W = [3.4, 4.4, 5.4][level - 1], D = [2.4, 2.4, 3.4][level - 1];
  const H = [1.45, 1.6, 2.7][level - 1], RH = [1.15, 1.25, 1.6][level - 1];
  const ry = 0.22 + H;
  return { chimney: [-W * 0.28, ry + RH * 0.9 + [0.4, 0.5, 0.8][level - 1] + 0.2, -0.2], W, D };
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
    m.rock(r * 1.15, { p: [x, r * 0.18, z], s: [1.15, 0.75 + rng() * 0.3, 1], r: [0, rng() * 3, 0], c: [0x8a8a86, 0x969490, 0x7c7e7e, 0xa29e96][i % 4], moss: rng() > 0.55 ? 0.9 : 0, seed: i, detail: 2 });
    if (rng() > 0.6) m.rock(r * 0.55, { p: [x * 1.07, r * 0.08, z * 1.07], c: 0x868682, detail: 2, seed: i + 50 });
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
    // 吊牌:立柱 + 横臂,下面挂一块画着金币的小木板
    m.cyl(0.045, 0.06, 1.35, { c: C.woodD, c2: C.wood, seg: 8 });
    m.box(0.72, 0.07, 0.07, { p: [0.24, 1.22, 0], c: C.woodD }); m.box(0.06, 0.32, 0.05, { p: [0.12, 0.96, 0], r: [0, 0, -0.75], c: C.woodD });
    [0.12, 0.5].forEach((x) => m.cyl(0.008, 0.008, 0.12, { p: [x, 1.12, 0], c: C.iron, seg: 4 }));
    for (let k = 0; k < 3; k++) m.rbox(0.60, 0.135, 0.05, 0.015, { p: [0.31, 0.70 + k * 0.142, 0], c: shade(0xdcb272, 0.9 + k * 0.07) });
    m.cyl(0.145, 0.145, 0.05, { p: [0.31, 0.90, 0.02], r: [Math.PI / 2, 0, 0], mid: true, c: 0xe8a81c, seg: 18 }); m.cyl(0.11, 0.11, 0.06, { p: [0.31, 0.90, 0.02], r: [Math.PI / 2, 0, 0], mid: true, c: 0xffd23a, seg: 18 });
    m.rock(0.13, { p: [0.08, 0.02, 0.1], detail: 2, seed: 3, moss: 0.8 }); m.rock(0.09, { p: [-0.12, 0.01, 0.06], detail: 2, seed: 5 });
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
  m.cone(0.062, 0.07, { p: [0, 0.75, 0], c: C.woodL, seg: 6 });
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
