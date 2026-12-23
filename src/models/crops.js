/* ============================================================
   作物模型:16 种作物 × 4 个生长阶段(0 发芽 / 1 幼苗 / 2 生长 / 3 成熟)
   原点在土面中心,1 格 = 1×1
   ============================================================ */
import { Model, mix, shade } from '../gfx/builder.js';
import { registerModels } from '../gfx/instances.js';
import { mulberry32, TAU } from '../core/util.js';
import { GIANT } from '../game/data.js';

export const GREEN = { dark: 0x3a8437, mid: 0x55a343, light: 0x7bc055, lime: 0x9ad35e, blue: 0x4a9a78, olive: 0x6f9a3a };

/* 围绕中心的一圈叶片 */
export function fan(m, n, len, wid, o = {}) {
  const rng = mulberry32((o.seed || 1) * 977 + n);
  const { y = 0, r0 = 0.02, tilt = 0.6, bend = 0.6, c = GREEN.mid, c2, jl = 0.14, jt = 0.18, start = 0 } = o;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + start + (rng() - 0.5) * 0.35;
    const L = len * (1 + (rng() - 0.5) * 2 * jl);
    m.leaf(L, wid * (o.wm ?? 1.25) * (0.9 + rng() * 0.25), {
      p: [Math.sin(a) * r0, y, Math.cos(a) * r0],
      r: [tilt + (rng() - 0.5) * jt, a, 0],
      bend, c, c2: c2 ?? shade(c, 1.22), seg: o.seg || 3, fold: o.fold ?? 0.2,
    });
  }
}
export function sprout(m, h = 0.08, c = GREEN.light) {
  m.cyl(0.007, 0.011, h, { c: GREEN.mid, seg: 4 });
  m.leaf(h * 1.3, h * 1.0, { p: [0, h * 0.85, 0], r: [1.0, 0.4, 0], c, bend: 0.6, seg: 2 });
  m.leaf(h * 1.3, h * 1.0, { p: [0, h * 0.85, 0], r: [1.0, 0.4 + Math.PI, 0], c, bend: 0.6, seg: 2 });
}
function ball(m, x, y, z, r, c, o = {}) {
  m.sphere(r, { p: [x, y, z], c, seg: o.seg || 8, s: o.s, c2: o.c2, ao: o.ao ?? 0.25 });
}
/* 支撑竹竿 */
function stake(m, h, x = 0, z = 0) {
  m.cyl(0.012, 0.014, h, { p: [x, 0, z], c: 0xb89a5a, seg: 5 });
}

/* ---------------- 各作物 ---------------- */
const builders = {
  radish(m, s) {
    if (s === 0) return sprout(m, 0.07);
    if (s === 1) return fan(m, 5, 0.17, 0.08, { tilt: 0.75, c: GREEN.light });
    if (s === 2) {
      fan(m, 7, 0.27, 0.11, { tilt: 0.7, c: GREEN.mid, seed: 2 });
      ball(m, 0, 0.0, 0, 0.055, 0xe8607a, { s: [1, 0.8, 1] });
      return;
    }
    fan(m, 9, 0.36, 0.13, { tilt: 0.65, c: GREEN.dark, seed: 3 });
    ball(m, 0, 0.02, 0, 0.115, 0xdc2f4b, { s: [1, 0.85, 1], c2: 0xf0637a });
    m.cone(0.035, 0.09, { p: [0, 0.0, 0], c: 0xf4efe6, seg: 6, r: [Math.PI, 0, 0] });
  },

  carrot(m, s) {
    if (s === 0) return sprout(m, 0.07, GREEN.lime);
    const n = [0, 6, 9, 12][s], len = [0, 0.2, 0.32, 0.44][s];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + i * 0.7;
      // 羽状叶:细长叶柄 + 小叶
      const tl = len * (0.8 + ((i * 37) % 10) / 25);
      m.tube([[0, 0.01, 0], [Math.sin(a) * tl * 0.25, tl * 0.6, Math.cos(a) * tl * 0.25], [Math.sin(a) * tl * 0.55, tl * 0.95, Math.cos(a) * tl * 0.55]], 0.006, { c: GREEN.mid, seg: 3, tseg: 4 });
      m.leaf(tl * 0.5, tl * 0.32, { p: [Math.sin(a) * tl * 0.55, tl * 0.95, Math.cos(a) * tl * 0.55], r: [0.8, a, 0], c: GREEN.light, bend: 0.5, seg: 2 });
    }
    if (s >= 2) ball(m, 0, 0.0, 0, 0.05 + s * 0.012, 0xf08a24, { s: [1, 0.6, 1] });
    if (s === 3) m.cyl(0.06, 0.045, 0.06, { p: [0, -0.02, 0], c: 0xf5931f, seg: 8 });
  },

  lettuce(m, s) {
    if (s === 0) return sprout(m, 0.07, GREEN.lime);
    if (s === 1) return fan(m, 6, 0.14, 0.1, { tilt: 0.8, c: GREEN.lime });
    if (s === 2) {
      fan(m, 8, 0.24, 0.17, { tilt: 0.85, c: GREEN.light, seed: 4 });
      fan(m, 5, 0.17, 0.12, { tilt: 0.45, c: GREEN.lime, seed: 5, y: 0.04 });
      return;
    }
    fan(m, 9, 0.32, 0.23, { tilt: 1.0, c: GREEN.mid, seed: 6, jt: 0.3 });
    fan(m, 8, 0.28, 0.2, { tilt: 0.65, c: GREEN.light, seed: 7, y: 0.03, start: 0.3 });
    fan(m, 6, 0.21, 0.16, { tilt: 0.3, c: GREEN.lime, seed: 8, y: 0.06 });
    ball(m, 0, 0.11, 0, 0.09, 0xb6e07a, { ao: 0.1 });
  },

  wheat(m, s) {
    const rng = mulberry32(s * 31 + 5);
    const n = [9, 18, 26, 30][s], h = [0.09, 0.3, 0.6, 0.72][s];
    const gold = [GREEN.lime, GREEN.light, 0xb7c04a, 0xe6b83a][s];
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, r = Math.sqrt(rng()) * 0.36;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      const hh = h * (0.85 + rng() * 0.3);
      const lean = s === 3 ? 0.12 : 0.03;
      const lx = (rng() - 0.5) * 0.14, lz = (rng() - 0.5) * 0.14;
      if (s === 0) {
        m.leaf(hh * 1.2, 0.03, { p: [x, 0, z], r: [0.15 + rng() * 0.4, rng() * TAU, 0], c: GREEN.lime, bend: 0.4, seg: 2 });
        continue;
      }
      const top = [x + lx, hh, z + lz];
      m.tube([[x, 0, z], [x + lx * 0.4, hh * 0.55, z + lz * 0.4], top], 0.008, { c: s === 3 ? 0xd8b04a : GREEN.mid, seg: 3, tseg: 4 });
      if (s === 1) {
        m.leaf(hh * 0.7, 0.04, { p: [x, hh * 0.3, z], r: [0.5, rng() * TAU, 0], c: GREEN.light, bend: 0.7, seg: 2 });
      }
      if (s >= 2) {
        m.leaf(hh * 0.5, 0.045, { p: [x, hh * 0.35, z], r: [0.55, rng() * TAU, 0], c: s === 3 ? 0xc9b555 : GREEN.light, bend: 0.8, seg: 2 });
        // 麦穗:一串小椭球
        const ear = s === 3 ? 0.13 : 0.09;
        const ang = rng() * TAU;
        m.sphere(0.02, { p: [top[0] + Math.sin(ang) * lean * 0.6, top[1] + ear * 0.45, top[2] + Math.cos(ang) * lean * 0.6], s: [1, ear / 0.02 * 0.5, 1], c: gold, c2: shade(gold, 1.18), seg: 6, hseg: 5 });
        if (s === 3) {
          m.around(4, (aa) => m.cone(0.004, 0.05, { p: [top[0] + Math.sin(ang) * lean * 0.6 + Math.sin(aa) * 0.008, top[1] + ear * 0.85, top[2] + Math.cos(ang) * lean * 0.6 + Math.cos(aa) * 0.008], r: [Math.cos(aa) * 0.3, 0, Math.sin(aa) * 0.3], c: 0xf0d67a, seg: 3 }));
        }
      }
    }
  },

  potato(m, s) {
    if (s === 0) return sprout(m, 0.08, GREEN.mid);
    const n = [0, 5, 7, 8][s], h = [0, 0.22, 0.34, 0.38][s];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.4;
      const x = Math.sin(a) * 0.05, z = Math.cos(a) * 0.05;
      m.tube([[x, 0, z], [x + Math.sin(a) * 0.1, h * 0.55, z + Math.cos(a) * 0.1], [x + Math.sin(a) * 0.2, h, z + Math.cos(a) * 0.2]], 0.01, { c: GREEN.dark, seg: 3, tseg: 4 });
      // 复叶:三片小叶
      for (let k = 0; k < 3; k++) {
        const ka = a + (k - 1) * 0.55;
        m.leaf(h * 0.42, h * 0.24, { p: [x + Math.sin(a) * 0.2, h, z + Math.cos(a) * 0.2], r: [0.9 + k * 0.05, ka, 0], c: s === 3 ? 0x6d9c3a : GREEN.mid, bend: 0.5, seg: 2 });
      }
    }
    if (s === 2) {
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7;
        m.sphere(0.03, { p: [Math.sin(a) * 0.17, h + 0.03, Math.cos(a) * 0.17], c: 0xffffff, s: [1, 0.6, 1], seg: 6 });
        m.sphere(0.012, { p: [Math.sin(a) * 0.17, h + 0.045, Math.cos(a) * 0.17], c: 0xffd23a, seg: 4 });
      }
    }
    if (s === 3) {
      [[0.12, 0.02, 0.1], [-0.13, 0.02, 0.05], [0.02, 0.02, -0.16], [-0.06, 0.02, 0.17]].forEach((p, i) =>
        ball(m, p[0], p[1], p[2], 0.065, i % 2 ? 0xc99a55 : 0xd4a862, { s: [1.25, 0.8, 1], seg: 7 }));
    }
  },

  cabbage(m, s) {
    if (s === 0) return sprout(m, 0.07, GREEN.blue);
    if (s === 1) return fan(m, 6, 0.16, 0.12, { tilt: 0.85, c: GREEN.blue });
    if (s === 2) {
      fan(m, 7, 0.26, 0.2, { tilt: 0.95, c: GREEN.blue, seed: 3 });
      ball(m, 0, 0.09, 0, 0.1, 0x9fd18a);
      return;
    }
    fan(m, 8, 0.34, 0.27, { tilt: 1.05, c: 0x3f8f6a, seed: 6, jt: 0.25 });
    fan(m, 6, 0.27, 0.22, { tilt: 0.8, c: 0x5aa680, seed: 9, y: 0.06, start: 0.4 });
    ball(m, 0, 0.17, 0, 0.19, 0x9fd6a0, { s: [1, 0.95, 1], c2: 0xc4ebb0, seg: 10 });
    m.around(5, (a) => m.leaf(0.25, 0.16, { p: [Math.sin(a) * 0.03, 0.1, Math.cos(a) * 0.03], r: [0.35, a, 0], c: 0x8cc79a, bend: 1.0, seg: 3 }));
  },

  strawberry(m, s) {
    if (s === 0) return sprout(m, 0.07, GREEN.mid);
    const n = [0, 5, 7, 8][s], L = [0, 0.16, 0.22, 0.26][s];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.2;
      const lx = Math.sin(a) * 0.05, lz = Math.cos(a) * 0.05;
      m.tube([[lx, 0, lz], [lx * 2, L * 0.6, lz * 2], [Math.sin(a) * (L * 0.9), L * 0.75, Math.cos(a) * (L * 0.9)]], 0.006, { c: GREEN.dark, seg: 3, tseg: 3 });
      const cx = Math.sin(a) * L * 0.9, cz = Math.cos(a) * L * 0.9;
      for (let k = -1; k <= 1; k++)
        m.leaf(L * 0.7, L * 0.55, { p: [cx, L * 0.75, cz], r: [1.05, a + k * 0.7, 0], c: GREEN.mid, bend: 0.5, seg: 2 });
    }
    if (s === 2) {
      for (let i = 0; i < 3; i++) {
        const a = i * 2.2 + 0.5, r = 0.14;
        m.around(5, (aa) => m.sphere(0.018, { p: [Math.sin(a) * r + Math.sin(aa) * 0.024, 0.2, Math.cos(a) * r + Math.cos(aa) * 0.024], c: 0xffffff, s: [1, 0.5, 1], seg: 5 }));
        m.sphere(0.012, { p: [Math.sin(a) * r, 0.205, Math.cos(a) * r], c: 0xffd23a, seg: 4 });
      }
    }
    if (s === 3) {
      [[0.16, 0.08], [-0.14, 0.11], [0.05, -0.17], [-0.1, -0.1], [0.18, -0.06]].forEach(([x, z], i) => {
        m.cone(0.05, 0.1, { p: [x, 0.11, z], r: [Math.PI, 0, 0], c: 0xe0243a, c2: 0xff5a5a, seg: 8, s: [1, 1, 1] });
        m.sphere(0.05, { p: [x, 0.115, z], c: 0xe32b3e, seg: 8, s: [1, 0.75, 1] });
        m.leaf(0.05, 0.05, { p: [x, 0.16, z], r: [1.4, i, 0], c: GREEN.dark, seg: 1 });
        m.leaf(0.05, 0.05, { p: [x, 0.16, z], r: [1.4, i + 2.1, 0], c: GREEN.dark, seg: 1 });
        m.around(4, (aa) => m.sphere(0.006, { p: [x + Math.sin(aa) * 0.035, 0.1 + (aa % 2) * 0.02, z + Math.cos(aa) * 0.035], c: 0xffe9a0, seg: 3 }));
      });
    }
  },

  tomato(m, s) {
    if (s === 0) return sprout(m, 0.08, GREEN.mid);
    const h = [0, 0.32, 0.6, 0.78][s];
    stake(m, h + 0.12);
    m.tube([[0.02, 0, 0], [0.0, h * 0.5, 0.02], [0.02, h, 0]], 0.014, { c: GREEN.dark, seg: 4, tseg: 5 });
    const nb = [0, 3, 5, 6][s];
    for (let i = 0; i < nb; i++) {
      const y = h * (0.25 + (i / nb) * 0.75), a = i * 2.4;
      m.tube([[0.02, y, 0], [Math.sin(a) * 0.1, y + 0.02, Math.cos(a) * 0.1], [Math.sin(a) * 0.19, y - 0.02, Math.cos(a) * 0.19]], 0.007, { c: GREEN.dark, seg: 3, tseg: 3 });
      for (let k = -1; k <= 1; k++)
        m.leaf(0.17, 0.11, { p: [Math.sin(a) * 0.19, y - 0.02, Math.cos(a) * 0.19], r: [0.9, a + k * 0.6, 0], c: GREEN.mid, bend: 0.5, seg: 2 });
      if (s === 2 && i % 2 === 0) {
        m.around(5, (aa) => m.leaf(0.05, 0.03, { p: [Math.sin(a + 0.4) * 0.16, y - 0.05, Math.cos(a + 0.4) * 0.16], r: [1.3, aa, 0], c: 0xffe24a, seg: 1 }));
      }
      if (s === 3 && i > 0) {
        const bx = Math.sin(a + 0.5) * 0.15, bz = Math.cos(a + 0.5) * 0.15;
        ball(m, bx, y - 0.1, bz, 0.075, i % 3 === 0 ? 0xf2a13a : 0xe63a2e, { s: [1.05, 0.9, 1.05], c2: i % 3 === 0 ? 0xf6c04a : 0xff6a52, seg: 9 });
        m.around(5, (aa) => m.leaf(0.05, 0.03, { p: [bx, y - 0.04, bz], r: [1.4, aa, 0], c: GREEN.dark, seg: 1 }));
      }
    }
  },

  corn(m, s) {
    if (s === 0) return sprout(m, 0.09, GREEN.lime);
    const h = [0, 0.42, 0.95, 1.25][s];
    const stalks = [[0, 0]];
    stalks.forEach(([sx, sz], si) => {
      const hh = h * (si ? 0.92 : 1);
      m.cyl(0.02, 0.032, hh, { p: [sx, 0, sz], c: GREEN.dark, c2: GREEN.mid, seg: 6 });
      const nl = [0, 4, 7, 8][s];
      for (let i = 0; i < nl; i++) {
        const a = i * 2.4 + si;
        const y = hh * (0.12 + (i / nl) * 0.75);
        m.leaf(0.24 + h * 0.22, 0.09, { p: [sx, y, sz], r: [0.9, a, 0], c: s === 3 ? 0x6d9c3a : GREEN.mid, bend: 1.05, seg: 4 });
      }
      if (s >= 2) {
        // 雄穗
        m.around(5, (a) => m.cone(0.008, 0.16, { p: [sx, hh, sz], r: [0.5, a, 0], c: s === 3 ? 0xd8c96a : GREEN.light, seg: 3 }));
        m.cyl(0.01, 0.014, 0.12, { p: [sx, hh - 0.02, sz], c: GREEN.light, seg: 4 });
      }
      if (s === 3) {
        for (let k = 0; k < 2; k++) {
          const a = si * 3 + k * 3.1, y = hh * (0.5 + k * 0.14);
          const ox = Math.sin(a), oz = Math.cos(a);
          m.cone(0.055, 0.32, { p: [sx + ox * 0.05, y, sz + oz * 0.05], r: [0.55, a, 0], c: 0x8cc257, c2: 0xa8d46a, seg: 7 });
          m.sphere(0.042, { p: [sx + ox * 0.12, y + 0.29, sz + oz * 0.12 - 0.0], c: 0xf6d640, s: [1, 1.5, 1], seg: 7, r: [0.55, a, 0] });
        }
      }
    });
  },

  eggplant(m, s) {
    if (s === 0) return sprout(m, 0.08, GREEN.dark);
    const h = [0, 0.3, 0.5, 0.58][s];
    m.tube([[0, 0, 0], [0.01, h * 0.5, 0.01], [0, h, 0]], 0.02, { c: 0x5d7a3a, seg: 5, tseg: 4 });
    const nb = [0, 4, 6, 7][s];
    for (let i = 0; i < nb; i++) {
      const a = i * 2.4, y = h * (0.25 + (i / nb) * 0.7);
      const ll = 0.16 + h * 0.2;
      m.leaf(ll, ll * 0.85, { p: [0, y, 0], r: [0.95, a, 0], c: 0x3f8a48, c2: 0x5aa85a, bend: 0.55, seg: 3, fold: 0.25 });
    }
    if (s === 2) {
      m.around(3, (a) => m.around(5, (aa) => m.leaf(0.05, 0.035, { p: [Math.sin(a) * 0.17, h * 0.7, Math.cos(a) * 0.17], r: [1.3, aa, 0], c: 0xb27ae0, seg: 1 })));
    }
    if (s === 3) {
      [[0.15, 0.32, 0.1], [-0.16, 0.26, 0.04], [0.02, 0.3, -0.17]].forEach(([x, y, z], i) => {
        m.capsule(0.06, 0.13, { p: [x, y, z], r: [0.15, 0, 0.1], s: [1, 1, 1], c: 0x5a2a86, c2: 0x8a4cc0, seg: 8 });
        m.cone(0.055, 0.03, { p: [x, y + 0.11, z], c: GREEN.dark, seg: 6 });
      });
    }
  },

  chili(m, s) {
    if (s === 0) return sprout(m, 0.07, GREEN.mid);
    const h = [0, 0.26, 0.42, 0.5][s];
    m.tube([[0, 0, 0], [0.01, h * 0.5, 0], [0, h, 0]], 0.014, { c: GREEN.dark, seg: 4, tseg: 4 });
    const nb = [0, 5, 8, 9][s];
    for (let i = 0; i < nb; i++) {
      const a = i * 2.4, y = h * (0.2 + (i / nb) * 0.75);
      m.leaf(0.13, 0.055, { p: [0, y, 0], r: [0.85, a, 0], c: GREEN.dark, c2: GREEN.mid, bend: 0.5, seg: 2 });
    }
    if (s === 2) m.around(3, (a) => m.sphere(0.022, { p: [Math.sin(a) * 0.1, h * 0.75, Math.cos(a) * 0.1], c: 0xffffff, s: [1, 0.6, 1], seg: 5 }));
    if (s === 3) {
      for (let i = 0; i < 7; i++) {
        const a = i * 2.1, y = h * (0.45 + (i % 3) * 0.16), r = 0.09 + (i % 2) * 0.04;
        const red = i % 3 !== 0;
        m.cone(0.028, 0.15, { p: [Math.sin(a) * r, y, Math.cos(a) * r], r: [Math.PI - 0.1, a, 0.15], c: red ? 0xd8221f : 0x6fb03a, c2: red ? 0xff4a30 : 0x8fcb4a, seg: 6 });
      }
    }
  },

  pumpkin(m, s) {
    if (s === 0) return sprout(m, 0.08, GREEN.mid);
    const v = [0, 0.3, 0.5, 0.55][s];
    // 藤蔓
    m.tube([[0, 0.02, 0], [v * 0.5, 0.03, v * 0.35], [v * 0.9, 0.02, -v * 0.15]], 0.012, { c: GREEN.dark, seg: 4, tseg: 6 });
    m.tube([[0, 0.02, 0], [-v * 0.4, 0.03, -v * 0.5], [-v * 0.6, 0.02, v * 0.2]], 0.012, { c: GREEN.dark, seg: 4, tseg: 6 });
    const nl = [0, 3, 5, 6][s];
    for (let i = 0; i < nl; i++) {
      const a = i * 1.5 + 0.3, r = 0.1 + v * 0.38 * ((i % 3) / 2 + 0.3);
      const big = 0.12 + v * 0.22;
      m.cyl(0.006, 0.006, 0.12, { p: [Math.sin(a) * r, 0.02, Math.cos(a) * r], c: GREEN.dark, seg: 3 });
      m.leaf(big, big * 1.15, { p: [Math.sin(a) * r, 0.14, Math.cos(a) * r], r: [1.45, a + Math.PI, 0], c: GREEN.mid, c2: GREEN.light, bend: 0.4, seg: 3, fold: 0.05 });
    }
    if (s === 2) m.around(5, (a) => m.leaf(0.09, 0.05, { p: [0.2, 0.14, 0.12], r: [1.3, a, 0], c: 0xffc82a, seg: 1 }));
    if (s === 3) {
      const bigp = (x, z, r, c1, c2) => {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * TAU;
          m.sphere(r * 0.62, { p: [x + Math.sin(a) * r * 0.42, r * 0.75, z + Math.cos(a) * r * 0.42], s: [0.72, 0.9, 0.72], c: c1, c2, seg: 8, hseg: 6 });
        }
        m.sphere(r * 0.7, { p: [x, r * 0.75, z], s: [1, 0.85, 1], c: c1, seg: 8 });
        m.cyl(0.028, 0.038, r * 0.45, { p: [x, r * 1.35, z], c: 0x6d7a3a, seg: 5, r: [0.15, 0, 0.1] });
      };
      bigp(0.02, 0.02, 0.24, 0xf08a1e, 0xffa53a);
      bigp(-0.28, 0.2, 0.12, 0xf4a02c, 0xffb44a);
    }
  },

  watermelon(m, s) {
    if (s === 0) return sprout(m, 0.08, GREEN.dark);
    const v = [0, 0.3, 0.5, 0.55][s];
    m.tube([[0, 0.02, 0], [v * 0.5, 0.03, v * 0.3], [v * 0.9, 0.02, -v * 0.2]], 0.011, { c: GREEN.dark, seg: 4, tseg: 6 });
    m.tube([[0, 0.02, 0], [-v * 0.5, 0.03, -v * 0.4], [-v * 0.7, 0.02, v * 0.25]], 0.011, { c: GREEN.dark, seg: 4, tseg: 6 });
    const nl = [0, 3, 6, 7][s];
    for (let i = 0; i < nl; i++) {
      const a = i * 1.3 + 0.6, r = 0.1 + v * 0.4 * ((i % 3) / 2 + 0.3);
      const big = 0.1 + v * 0.18;
      m.leaf(big, big * 0.9, { p: [Math.sin(a) * r, 0.08, Math.cos(a) * r], r: [1.4, a + Math.PI, 0], c: 0x4a9a4a, c2: 0x6bb45a, bend: 0.5, seg: 3, fold: 0.1 });
      m.leaf(big * 0.8, big * 0.5, { p: [Math.sin(a) * r, 0.08, Math.cos(a) * r], r: [1.4, a + Math.PI + 0.9, 0], c: 0x4a9a4a, seg: 2 });
    }
    if (s === 2) m.around(5, (a) => m.leaf(0.08, 0.05, { p: [-0.18, 0.1, 0.16], r: [1.3, a, 0], c: 0xfff0a0, seg: 1 }));
    if (s === 3) {
      const stripe = (x, y, z) => {
        const ang = Math.atan2(x, z);
        const k = Math.sin(ang * 9 + y * 3) > 0.15 ? 0 : 1;
        return k ? 0x2f7a3a : 0x64b552;
      };
      m.sphere(0.27, { p: [0.05, 0.2, 0.02], s: [0.95, 0.85, 1.35], seg: 14, hseg: 10, cf: stripe, r: [0, 0.5, 0] });
      m.sphere(0.13, { p: [-0.3, 0.12, 0.22], s: [1, 0.85, 1.25], seg: 10, hseg: 8, cf: stripe, r: [0, 1.2, 0] });
      m.cyl(0.015, 0.02, 0.1, { p: [0.05, 0.4, 0.02], c: 0x5a7a30, seg: 4 });
    }
  },

  grape(m, s) {
    // 葡萄架:两根立柱 + 横梁
    const h = [0.2, 0.55, 0.85, 0.9][s];
    if (s === 0) return sprout(m, 0.09, GREEN.mid);
    m.cyl(0.03, 0.035, 0.98, { p: [-0.42, 0, -0.42], c: 0x9a6b3a, seg: 6 });
    m.cyl(0.03, 0.035, 0.98, { p: [0.42, 0, -0.42], c: 0x9a6b3a, seg: 6 });
    m.box(0.95, 0.04, 0.05, { p: [0, 0.96, -0.42], c: 0xb08048 });
    m.tube([[0, 0, -0.42], [0.03, h * 0.5, -0.42], [-0.02, h, -0.42]], 0.02, { c: 0x6d5a3a, seg: 5, tseg: 5 });
    const nl = [0, 6, 11, 13][s];
    for (let i = 0; i < nl; i++) {
      const a = i * 2.3, y = h * (0.35 + (i / nl) * 0.65);
      const x = ((i % 5) - 2) * 0.17;
      m.leaf(0.2, 0.22, { p: [x, y, -0.36 + Math.sin(a) * 0.08], r: [1.0, a > 3 ? 0.3 : -0.3, 0], c: GREEN.mid, c2: GREEN.light, bend: 0.6, seg: 3, fold: 0.1 });
      m.leaf(0.17, 0.2, { p: [x + 0.05, y - 0.04, -0.36], r: [0.75, Math.PI + 0.4, 0], c: GREEN.dark, bend: 0.7, seg: 2 });
    }
    if (s === 3) {
      [-0.28, 0, 0.3].forEach((x, i) => {
        for (let k = 0; k < 14; k++) {
          const t = k / 14, rr = 0.06 * (1 - t * 0.8);
          const a = k * 2.4;
          ball(m, x + Math.sin(a) * rr, 0.78 - t * 0.28, -0.3 + Math.cos(a) * rr, 0.038, i % 2 ? 0x6a2d8a : 0x8a3fb0, { seg: 6, c2: 0xa060d0 });
        }
        m.cyl(0.005, 0.005, 0.12, { p: [x, 0.78, -0.32], c: 0x6d5a3a, seg: 3 });
      });
    }
  },

  pineapple(m, s) {
    if (s === 0) return sprout(m, 0.09, GREEN.blue);
    const n = [0, 8, 12, 14][s], L = [0, 0.3, 0.42, 0.5][s];
    fan(m, n, L, 0.06, { tilt: 0.7, bend: 0.9, c: 0x3f8f7a, c2: 0x74c39a, seed: 11, jt: 0.3, seg: 3, fold: 0.3 });
    if (s >= 2) fan(m, n - 4, L * 0.7, 0.05, { tilt: 0.4, bend: 0.7, c: 0x4a9f80, seed: 12, y: 0.03, start: 0.3 });
    if (s === 2) ball(m, 0, 0.06, 0, 0.07, 0xa8b84a, { s: [1, 1.3, 1] });
    if (s === 3) {
      const pat = (x, y, z) => {
        const a = Math.atan2(x, z);
        const d = Math.abs(Math.sin(a * 5 + y * 20)) * Math.abs(Math.sin(a * 5 - y * 20));
        return d > 0.35 ? 0xf2b530 : 0xc98a1e;
      };
      m.sphere(0.15, { p: [0, 0.25, 0], s: [1, 1.45, 1], seg: 12, hseg: 10, cf: pat });
      m.around(9, (a, i) => m.leaf(0.28, 0.06, { p: [0, 0.44, 0], r: [0.3 + (i % 3) * 0.2, a, 0], c: 0x3f8f7a, c2: 0x74c39a, bend: 0.8, seg: 3, fold: 0.3 }));
    }
  },

  blueberry(m, s) {
    if (s === 0) return sprout(m, 0.08, GREEN.dark);
    const rng = mulberry32(s * 91 + 3);
    const h = [0, 0.3, 0.46, 0.55][s];
    // 灌木:多根枝条
    const nb = [0, 4, 6, 7][s];
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * TAU;
      const tx = Math.sin(a) * h * 0.35, tz = Math.cos(a) * h * 0.35;
      m.tube([[0, 0, 0], [tx * 0.5, h * 0.55, tz * 0.5], [tx, h, tz]], 0.011, { c: 0x7a5a3a, seg: 3, tseg: 4 });
      for (let k = 0; k < 4; k++) {
        const t = 0.35 + k * 0.2;
        const px = tx * t, py = h * t, pz = tz * t;
        m.leaf(0.09, 0.06, { p: [px, py, pz], r: [0.9, a + k * 1.6, 0], c: GREEN.dark, c2: GREEN.mid, seg: 2, bend: 0.4 });
        m.leaf(0.09, 0.06, { p: [px, py, pz], r: [0.9, a + k * 1.6 + 3, 0], c: GREEN.mid, seg: 2, bend: 0.4 });
      }
      if (s === 2) m.sphere(0.02, { p: [tx * 0.85, h * 0.85, tz * 0.85], s: [1, 1.3, 1], c: 0xf6f0e8, seg: 5 });
      if (s === 3) {
        for (let k = 0; k < 4; k++) {
          const t = 0.5 + k * 0.13;
          ball(m, tx * t + (rng() - 0.5) * 0.06, h * t * 0.85, tz * t + (rng() - 0.5) * 0.06, 0.032, k % 2 ? 0x3a4a9a : 0x4a5cb8, { seg: 6, c2: 0x7a8ad8 });
        }
      }
    }
  },
};

export const CROP_IDS = Object.keys(builders);

/* 每格多株密植:[x, z, 偏航, 缩放] */
export const G4 = [[-0.235, -0.235, 0.3, 1], [0.235, -0.22, 2.1, 0.95], [-0.22, 0.24, 4.0, 1.05], [0.24, 0.235, 5.3, 0.97]];
export const G3 = [[0, -0.27, 0.5, 1], [-0.25, 0.2, 2.6, 0.95], [0.26, 0.19, 4.4, 1.02]];
export const G2 = [[-0.22, -0.2, 0.7, 1], [0.23, 0.22, 3.9, 0.95]];
const LAYOUT = {
  radish: G4, carrot: G4, lettuce: G4.map((p) => [p[0], p[1], p[2], p[3] * 0.85]),
  potato: G3, cabbage: G2.map((p) => [p[0], p[1], p[2], p[3] * 0.82]),
  strawberry: G3, tomato: G2, corn: G4.map((p) => [p[0], p[1], p[2], p[3] * 0.92]),
  eggplant: G2, chili: G2, pineapple: [[0, 0, 0, 1]],
  wheat: [[0, 0, 0, 1]], blueberry: [[0, 0, 0, 1.15]],
};
const SINGLE_STAGE0 = new Set(['grape', 'pumpkin', 'watermelon']);

export function buildCrop(id, stage) {
  const fn = builders[id] || builders.radish;
  const lay = (SINGLE_STAGE0.has(id) ? null : LAYOUT[id]) || [[0, 0, 0, 1]];
  if (lay.length === 1 && lay[0][3] === 1 && lay[0][0] === 0) {
    const m = new Model();
    fn(m, stage);
    return m;
  }
  const single = new Model();
  fn(single, stage);
  const m = new Model();
  const dupStage0 = stage === 0;
  lay.forEach(([x, z, yaw, sc]) => m.addModel(single, { p: [x, 0, z], r: [0, yaw, 0], s: sc * (dupStage0 ? 1 : 1) }));
  return m;
}

/* 巨型作物:单株成熟模型放大,叶片也跟着变大 */
registerModels('giant', (id) => {
  const one = new Model(), m = new Model();
  builders[id](one, 3);
  m.addModel(one, { s: GIANT[id] || 3.5 });
  return { model: m, mat: 'bush2' };
});
registerModels('crop', (id, stage) => ({ model: buildCrop(id, +stage), mat: 'crop' }));

/* 把单株模型按布局复制成一丛 */
export function clusterOf(fn, stage, lay) {
  const single = new Model();
  fn(single, stage);
  const m = new Model();
  lay.forEach(([x, z, yaw, sc]) => m.addModel(single, { p: [x, 0, z], r: [0, yaw, 0], s: sc }));
  return m;
}
