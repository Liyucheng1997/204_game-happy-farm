/* ============================================================
   花卉 / 树木 / 野外植被 / 草丛 模型
   ============================================================ */
import * as THREE from 'three';
import { Model, mix, shade } from '../gfx/builder.js';
import { registerModels } from '../gfx/instances.js';
import { mulberry32, TAU } from '../core/util.js';
import { GREEN, fan, sprout, G2, G3, G4, clusterOf } from './crops.js';

/* ======================= 花 ======================= */
/* 每种花 3 个配色 */
export const FLOWER_COLORS = {
  tulip: [[0xe8323c, 0xff6a70], [0xffd230, 0xffec7a], [0xf7a1c4, 0xffd5e6]],
  daisy: [[0xffffff, 0xf4f4ff], [0xffe4f0, 0xffffff], [0xfff3b0, 0xffffff]],
  sunflower: [[0xffc81e, 0xffe066], [0xff9d1e, 0xffc84a], [0xffe45a, 0xfff2a0]],
  rose: [[0xd81e3c, 0xf2506a], [0xf59ab8, 0xffd0e0], [0xfff0d8, 0xffffff]],
  lavender: [[0x8a5cd0, 0xb08ae8], [0x6a7ae0, 0x9aa8f4], [0xc07ad8, 0xe0a8f0]],
  lily: [[0xffffff, 0xfff2f8], [0xff8fb8, 0xffc4d8], [0xff9a3a, 0xffc06a]],
  cosmos: [[0xff5c9a, 0xff9ac0], [0xffffff, 0xf0e8ff], [0xc23a8a, 0xe86ab0]],
  hydrangea: [[0x5a86e8, 0x9ab8ff], [0xf07ab0, 0xffb0d0], [0x9a6ae0, 0xc8a0ff]],
};

function flowerLeaves(m, n, len, wid, tilt = 0.9, y = 0) {
  fan(m, n, len, wid, { tilt, c: GREEN.mid, c2: GREEN.light, seg: 3, seed: 21, y, r0: 0.01 });
}

const flowerBuilders = {
  tulip(m, s, v) {
    const [c1, c2] = FLOWER_COLORS.tulip[v];
    if (s === 0) return sprout(m, 0.08, GREEN.lime);
    const h = [0, 0.22, 0.34, 0.4][s];
    if (s >= 1) flowerLeaves(m, s === 1 ? 3 : 4, 0.16 + h * 0.4, 0.075, 0.35);
    if (s === 1) return;
    m.tube([[0, 0, 0], [0.01, h * 0.5, 0], [0, h, 0]], 0.011, { c: GREEN.mid, seg: 4, tseg: 4 });
    if (s === 2) {
      m.sphere(0.04, { p: [0, h + 0.03, 0], s: [1, 1.5, 1], c: shade(c1, 0.9), c2: GREEN.light, seg: 6 });
    } else {
      m.lathe([[0.0, 0], [0.03, 0.02], [0.062, 0.08], [0.058, 0.14], [0.035, 0.19], [0.008, 0.21], [0, 0.21]], { p: [0, h - 0.02, 0], c: c1, c2, seg: 6, ao: 0.2 });
      m.lathe([[0.0, 0], [0.025, 0.03], [0.04, 0.09], [0.02, 0.16], [0, 0.17]], { p: [0, h - 0.02, 0], c: shade(c1, 0.85), seg: 6, r: [0, 0.5, 0] });
    }
  },
  daisy(m, s, v) {
    const [c1] = FLOWER_COLORS.daisy[v];
    if (s === 0) return sprout(m, 0.07, GREEN.lime);
    const h = [0, 0.14, 0.26, 0.3][s];
    flowerLeaves(m, s === 1 ? 4 : 6, 0.1 + h * 0.3, 0.05, 0.8);
    if (s === 1) return;
    m.tube([[0, 0, 0], [0.02, h * 0.5, 0.01], [0, h, 0]], 0.007, { c: GREEN.mid, seg: 3, tseg: 4 });
    if (s === 2) return m.sphere(0.03, { p: [0, h + 0.015, 0], c: 0xdff0c0, seg: 6 });
    m.sphere(0.036, { p: [0, h + 0.01, 0], s: [1, 0.5, 1], c: 0xffc51e, c2: 0xffe36a, seg: 8 });
    m.around(14, (a, i) => m.leaf(0.075, 0.03, { p: [Math.sin(a) * 0.02, h + 0.01, Math.cos(a) * 0.02], r: [1.42, a, 0], c: c1, c2: 0xffffff, seg: 1, bend: 0.2, fold: 0.05 }));
  },
  sunflower(m, s, v) {
    const [c1, c2] = FLOWER_COLORS.sunflower[v];
    if (s === 0) return sprout(m, 0.09, GREEN.mid);
    const h = [0, 0.34, 0.75, 0.95][s];
    m.cyl(0.014, 0.024, h, { c: GREEN.dark, c2: GREEN.mid, seg: 5 });
    const nl = [0, 3, 5, 5][s];
    for (let i = 0; i < nl; i++) {
      const a = i * 2.4, y = h * (0.2 + (i / nl) * 0.6);
      m.leaf(0.17 + h * 0.1, 0.14 + h * 0.06, { p: [0, y, 0], r: [1.0, a, 0], c: GREEN.mid, c2: GREEN.light, bend: 0.6, seg: 3, fold: 0.15 });
    }
    if (s === 1) return;
    if (s === 2) {
      m.sphere(0.06, { p: [0.0, h + 0.03, 0.01], s: [1, 0.9, 1], c: GREEN.light, c2: 0xc7d84a, seg: 7 });
      m.around(6, (a) => m.leaf(0.09, 0.05, { p: [0, h + 0.02, 0.01], r: [0.4, a, 0], c: GREEN.mid, seg: 1 }));
      return;
    }
    // 花盘朝前上方倾斜
    const tilt = 0.85;
    m.cyl(0.19, 0.19, 0.05, {
      p: [0, h, 0.02], r: [tilt, 0, 0], seg: 16,
      cf: (x, y, z) => {
        const d = Math.hypot(x, z);
        return d > 0.14 ? 0x7a4a1a : d > 0.08 ? 0x4a2c10 : 0x3a2008;
      },
    });
    // 花瓣环:先在水平面建好,再整体随花盘倾斜
    const ring = new Model();
    ring.around(18, (a) => ring.leaf(0.2, 0.115, { p: [Math.sin(a) * 0.14, 0, Math.cos(a) * 0.14], r: [1.5, a, 0], c: c1, c2, seg: 2, bend: 0.15, fold: 0.02 }));
    ring.around(14, (a) => ring.leaf(0.17, 0.11, { p: [Math.sin(a + 0.22) * 0.13, 0.014, Math.cos(a + 0.22) * 0.13], r: [1.42, a + 0.22, 0], c: shade(c1, 0.9), seg: 2, bend: 0.15, fold: 0.02 }));
    m.addModel(ring, { p: [0, h + 0.005, 0.02], r: [tilt, 0, 0] });
  },
  rose(m, s, v) {
    const [c1, c2] = FLOWER_COLORS.rose[v];
    if (s === 0) return sprout(m, 0.08, GREEN.dark);
    const h = [0, 0.22, 0.32, 0.36][s];
    m.tube([[0, 0, 0], [0.02, h * 0.5, 0], [0, h, 0]], 0.012, { c: 0x4a7a32, seg: 4, tseg: 4 });
    m.tube([[0, h * 0.3, 0], [0.09, h * 0.6, 0.03], [0.13, h * 0.85, 0.05]], 0.008, { c: 0x4a7a32, seg: 3, tseg: 3 });
    const nl = [0, 4, 6, 6][s];
    for (let i = 0; i < nl; i++) {
      const a = i * 2.1;
      m.leaf(0.12, 0.08, { p: [0, h * (0.2 + i * 0.1), 0], r: [0.95, a, 0], c: 0x2e7a3a, c2: 0x4a9a4a, seg: 2, bend: 0.4 });
    }
    const bloomAt = (x, y, z, sc) => {
      if (s === 2) return m.sphere(0.035 * sc, { p: [x, y, z], s: [1, 1.3, 1], c: shade(c1, 0.85), seg: 6 });
      m.sphere(0.03 * sc, { p: [x, y, z], c: shade(c1, 0.7), seg: 6 });
      for (let ring = 0; ring < 3; ring++) {
        const n = 3 + ring * 2;
        m.around(n, (a) => m.leaf(0.07 * sc, 0.06 * sc, { p: [x + Math.sin(a) * 0.012 * ring, y - 0.015 + ring * 0.005, z + Math.cos(a) * 0.012 * ring], r: [0.45 + ring * 0.42, a + ring, 0], c: ring === 2 ? c1 : shade(c1, 0.9), c2: ring === 2 ? c2 : c1, seg: 1, bend: 0.9 - ring * 0.2 }));
      }
      m.around(5, (a) => m.leaf(0.05, 0.03, { p: [x, y - 0.04 * sc, z], r: [1.6, a, 0], c: 0x2e7a3a, seg: 1 }));
    };
    if (s >= 2) { bloomAt(0, h + 0.02, 0, 1); bloomAt(0.13, h * 0.85 + 0.02, 0.05, 0.85); }
  },
  lavender(m, s, v) {
    const [c1, c2] = FLOWER_COLORS.lavender[v];
    if (s === 0) return sprout(m, 0.07, 0x8aa88a);
    const n = [0, 3, 5, 6][s], h = [0, 0.2, 0.34, 0.4][s];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, lean = 0.05 + (i % 2) * 0.04;
      const tx = Math.sin(a) * lean, tz = Math.cos(a) * lean, hh = h * (0.8 + (i % 3) * 0.12);
      m.tube([[0, 0, 0], [tx * 0.5, hh * 0.5, tz * 0.5], [tx, hh, tz]], 0.006, { c: 0x7a9a6a, seg: 3, tseg: 4 });
      m.leaf(0.16, 0.024, { p: [0, 0, 0], r: [0.55, a + 1, 0], c: 0x8aae8a, seg: 2, bend: 0.5 });
      if (s === 1) continue;
      const nb = s === 2 ? 4 : 8;
      for (let k = 0; k < nb; k++) {
        const t = k / nb;
        const rr = 0.014 * (1 - t * 0.5);
        const col = s === 2 ? mix(0x9ab88a, c1, 0.3) : mix(c1, c2, t);
        m.sphere(rr * 1.4, { p: [tx + Math.sin(k * 2) * 0.006, hh + k * 0.02, tz + Math.cos(k * 2) * 0.006], s: [1, 1.15, 1], c: col, seg: 5, hseg: 4 });
      }
    }
  },
  lily(m, s, v) {
    const [c1, c2] = FLOWER_COLORS.lily[v];
    if (s === 0) return sprout(m, 0.09, GREEN.mid);
    const h = [0, 0.26, 0.4, 0.46][s];
    if (s >= 1) fan(m, s === 1 ? 4 : 6, 0.15 + h * 0.3, 0.06, { tilt: 0.55, c: GREEN.mid, c2: GREEN.light, seed: 3 });
    if (s === 1) return;
    m.tube([[0, 0, 0], [0.01, h * 0.5, 0], [0, h, 0]], 0.01, { c: GREEN.dark, seg: 4, tseg: 4 });
    if (s === 2) return m.cone(0.035, 0.13, { p: [0, h, 0], c: mix(c1, GREEN.light, 0.4), c2: c1, seg: 6 });
    m.around(6, (a, i) => m.leaf(0.19, 0.085, { p: [0, h, 0], r: [0.85, a, 0], c: c1, c2, seg: 3, bend: 1.15, fold: 0.25 }));
    m.around(4, (a) => m.cyl(0.004, 0.004, 0.11, { p: [0, h + 0.02, 0], r: [0.4, a, 0], c: 0x8a5a2a, seg: 3 }));
    m.around(4, (a) => m.sphere(0.01, { p: [Math.sin(a) * 0.044, h + 0.13, Math.cos(a) * 0.044], c: 0xffb01e, seg: 4 }));
  },
  cosmos(m, s, v) {
    const [c1, c2] = FLOWER_COLORS.cosmos[v];
    if (s === 0) return sprout(m, 0.07, GREEN.lime);
    const h = [0, 0.28, 0.5, 0.56][s];
    m.tube([[0, 0, 0], [0.02, h * 0.5, 0.01], [0, h, 0]], 0.008, { c: GREEN.mid, seg: 3, tseg: 5 });
    for (let i = 0; i < 5; i++) {
      const y = h * (0.15 + i * 0.13), a = i * 2.4;
      m.leaf(0.13, 0.014, { p: [0, y, 0], r: [1.0, a, 0], c: GREEN.light, seg: 2, bend: 0.4 });
      m.leaf(0.13, 0.014, { p: [0, y, 0], r: [1.0, a + 1.1, 0], c: GREEN.light, seg: 2, bend: 0.4 });
    }
    if (s === 1) return;
    const bloom = (x, y, z, sc) => {
      if (s === 2) return m.sphere(0.028 * sc, { p: [x, y, z], c: mix(c1, GREEN.light, 0.4), seg: 5 });
      m.sphere(0.02 * sc, { p: [x, y, z], s: [1, 0.6, 1], c: 0xffc51e, seg: 6 });
      m.around(8, (a) => m.leaf(0.075 * sc, 0.06 * sc, { p: [x, y, z], r: [1.38, a, 0], c: c1, c2, seg: 1, bend: 0.2, fold: 0.05 }));
    };
    bloom(0, h + 0.01, 0, 1);
    bloom(0.1, h * 0.72, 0.04, 0.85);
    bloom(-0.08, h * 0.55, -0.06, 0.8);
  },
  hydrangea(m, s, v) {
    const [c1, c2] = FLOWER_COLORS.hydrangea[v];
    if (s === 0) return sprout(m, 0.08, GREEN.dark);
    const h = [0, 0.2, 0.3, 0.34][s];
    fan(m, [0, 5, 7, 8][s], 0.14 + h * 0.5, 0.15, { tilt: 0.65, c: 0x2f7a3a, c2: 0x4a9a4a, seed: 5, seg: 3, fold: 0.25, y: 0 });
    if (s === 1) return;
    m.cyl(0.012, 0.016, h, { c: GREEN.dark, seg: 4 });
    const cnt = s === 2 ? 10 : 42;
    const rng = mulberry32(v * 13 + s);
    for (let k = 0; k < cnt; k++) {
      const u = Math.acos(1 - rng() * 0.95), a = rng() * TAU;
      const R = s === 2 ? 0.09 : 0.17;
      const x = Math.sin(u) * Math.sin(a) * R, y = Math.cos(u) * R * 0.85, z = Math.sin(u) * Math.cos(a) * R;
      const col = s === 2 ? mix(0xbdd8a0, c1, 0.3) : mix(c1, c2, rng());
      m.sphere(0.036, { p: [x, h + 0.02 + y, z], c: col, seg: 5, hseg: 4, s: [1, 0.8, 1] });
    }
  },
};

export const FLOWER_IDS = Object.keys(flowerBuilders);
const FLOWER_LAYOUT = {
  tulip: G4, daisy: G4, sunflower: G2.map((p) => [p[0] * 0.9, p[1] * 0.9, p[2], p[3]]),
  rose: G3, lavender: G3, lily: G3, cosmos: G4, hydrangea: G2.map((p) => [p[0] * 0.75, p[1] * 0.75, p[2], p[3]]),
};
registerModels('flower', (id, stage, variant = 0) => {
  const v = +variant % 3;
  const fn = (m, s) => flowerBuilders[id](m, s, v);
  return { model: clusterOf(fn, +stage, FLOWER_LAYOUT[id] || G3), mat: 'crop' };
});

/* ======================= 树 ======================= */
/* 树冠由朝向镜头的叶簇组成(gfx/foliage.js)。alt = 春季花色,ever = 常绿 */
function blobAt(m, x, y, z, r, c, c2, seed, o = {}) {
  m.foliage({ p: [x, y, z], r, sy: 0.86, n: Math.round((o.dense ?? 1) * (12 + r * 46)), size: (o.size ?? 0.62) * Math.pow(r, 0.62) * 0.92, c, c2, seed, ...o });
}
/* 圆形树冠:围绕中心的一簇团块 */
function roundCanopy(m, cy, R, c, c2, seed, n = 6, o = {}) {
  const rng = mulberry32(seed);
  blobAt(m, 0, cy + R * 0.3, 0, R * 0.8, c, c2, seed, { dense: 0.7, ...o });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rng() * 0.4;
    const rr = R * (0.55 + rng() * 0.2);
    blobAt(m, Math.sin(a) * rr, cy + (rng() - 0.3) * R * 0.55, Math.cos(a) * rr, R * (0.48 + rng() * 0.2), c, c2, seed + i + 1, o);
  }
  blobAt(m, (rng() - 0.5) * R * 0.4, cy + R * 0.85, (rng() - 0.5) * R * 0.4, R * 0.52, c, c2, seed + 20, o);
}
function trunkOf(m, h, r, c, lean = 0, R = 0.6) {
  m.tube([[0, 0, 0], [lean * 0.4 + 0.02, h * 0.5, 0.01], [lean, h, 0], [lean * 1.2 - 0.03, h + R * 0.95, 0.02]], r, { c: shade(c, 0.86), c2: shade(c, 1.12), seg: 8, tseg: 9, ao: 0.3, taper: 0.22 });
  // 树根扩张
  m.around(5, (a) => m.cone(r * 0.8, r * 2.4, { p: [Math.sin(a) * r * 0.7, -0.02, Math.cos(a) * r * 0.7], r: [0.62, a, 0], c: shade(c, 0.8), seg: 5 }));
  // 枝杈:冬天叶落后露出来
  const rng = mulberry32(Math.round(h * 100) + 7);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + rng(), y0 = h * (0.62 + i * 0.09), L = R * (0.85 + rng() * 0.35);
    const ex = lean + Math.sin(a) * L * 0.85, ez = Math.cos(a) * L * 0.85, ey = y0 + L * (0.55 + rng() * 0.5);
    m.tube([[lean * 0.8, y0, 0], [lean + Math.sin(a) * L * 0.42, y0 + L * 0.2, Math.cos(a) * L * 0.42], [ex, ey, ez]], r * 0.42, { c, seg: 5, tseg: 5, taper: 0.25 });
    for (let k = 0; k < 2; k++) {
      const b = a + (k ? 0.9 : -0.8), q = 0.55 + k * 0.2;
      const sx = lean + (ex - lean) * q, sy = y0 + (ey - y0) * q * 0.9, sz = ez * q;
      m.tube([[sx, sy, sz], [sx + Math.sin(b) * L * 0.2, sy + L * 0.2, sz + Math.cos(b) * L * 0.2], [sx + Math.sin(b) * L * 0.38, sy + L * 0.5, sz + Math.cos(b) * L * 0.38]], r * 0.20, { c: shade(c, 1.05), seg: 3, tseg: 3, taper: 0.2 });
    }
  }
}
function scatterFruits(m, cy, R, n, fn, seed) {
  const rng = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU, e = 0.15 + rng() * 0.6;
    const rr = R * (0.78 + rng() * 0.2);
    fn(Math.sin(a) * rr * Math.cos(e), cy + Math.sin(e) * R * 0.55 - R * 0.15, Math.cos(a) * rr * Math.cos(e), i);
  }
}

const TS = [0.34, 0.62, 1, 1]; // 各阶段缩放
const treeBuilders = {
  oak(m, s) {
    const k = TS[s];
    if (s === 0) return sapling(m, 0x7a5a3a, 0x5cae4a);
    trunkOf(m, 0.9 * k + 0.2, 0.09 * k + 0.02, 0x6e5038, 0, 0.72 * k);
    roundCanopy(m, 0.85 * k + 0.35, 0.62 * k + 0.1, 0x3c6b2c, 0x86ad46, 11, s === 1 ? 4 : 7);
  },
  apple(m, s) {
    const k = TS[s];
    if (s === 0) return sapling(m, 0x7a5a3a, 0x6cbe50);
    trunkOf(m, 0.7 * k + 0.2, 0.075 * k + 0.02, 0x7d5a38);
    const cy = 0.65 * k + 0.35, R = 0.55 * k + 0.1;
    roundCanopy(m, cy, R, 0x47782f, 0x93b84c, 21, s === 1 ? 4 : 6, { alt: 0xf6d9e2, alt2: 0xffffff });
    if (s === 3) scatterFruits(m, cy, R, 13, (x, y, z, i) => {
      m.sphere(0.095, { p: [x, y, z], c: 0xe0282e, c2: 0xff5a4a, seg: 8, ao: 0.2 });
      m.cyl(0.008, 0.008, 0.04, { p: [x, y + 0.085, z], c: 0x5a3a1a, seg: 3 });
    }, 5);
  },
  orange(m, s) {
    const k = TS[s];
    if (s === 0) return sapling(m, 0x6a4a2a, 0x3f8f3a);
    trunkOf(m, 0.6 * k + 0.2, 0.07 * k + 0.02, 0x6a4a2a);
    const cy = 0.6 * k + 0.35, R = 0.52 * k + 0.1;
    roundCanopy(m, cy, R, 0x2c5f2b, 0x5f9440, 31, s === 1 ? 4 : 6, { ever: true });
    if (s === 3) scatterFruits(m, cy, R, 14, (x, y, z) => m.sphere(0.1, { p: [x, y, z], c: 0xf58a1c, c2: 0xffb038, seg: 8, ao: 0.2 }), 6);
  },
  pear(m, s) {
    const k = TS[s];
    if (s === 0) return sapling(m, 0x7a5a3a, 0x8cc850);
    trunkOf(m, 0.8 * k + 0.2, 0.07 * k + 0.02, 0x86603a);
    const cy = 0.75 * k + 0.4, R = 0.5 * k + 0.1;
    const pr = { alt: 0xf4f2e4, alt2: 0xffffff };
    blobAt(m, 0, cy + R * 0.5, 0, R * 0.75, 0x56852f, 0xa4c456, 41, pr);
    blobAt(m, 0.05, cy + R * 1.1, 0, R * 0.55, 0x64933a, 0xb0cc60, 42, pr);
    blobAt(m, -R * 0.45, cy + R * 0.2, R * 0.2, R * 0.5, 0x4f7c2e, 0x9abd50, 43, pr);
    blobAt(m, R * 0.45, cy + R * 0.25, -R * 0.2, R * 0.5, 0x4f7c2e, 0x9abd50, 44, pr);
    if (s === 3) scatterFruits(m, cy, R * 1.05, 11, (x, y, z) => {
      m.sphere(0.075, { p: [x, y - 0.04, z], c: 0xc8d44a, c2: 0xe8ee78, seg: 7 });
      m.sphere(0.052, { p: [x, y + 0.04, z], c: 0xd0dc52, seg: 6 });
    }, 7);
  },
  peach(m, s) {
    const k = TS[s];
    if (s === 0) return sapling(m, 0x7a4a3a, 0xf2a0b8);
    trunkOf(m, 0.6 * k + 0.2, 0.07 * k + 0.02, 0x7a4a36, 0.06);
    const cy = 0.6 * k + 0.35, R = 0.55 * k + 0.1;
    roundCanopy(m, cy, R, 0x4f8034, 0x98bb50, 51, s === 1 ? 4 : 6, { alt: 0xe87fa6, alt2: 0xffc6d8 });
    if (s === 3) scatterFruits(m, cy, R, 13, (x, y, z) => m.sphere(0.098, { p: [x, y, z], c: 0xf59a7a, c2: 0xffc8a0, seg: 8, ao: 0.2 }), 8);
  },
  cherry(m, s) {
    const k = TS[s];
    if (s === 0) return sapling(m, 0x6a3a2a, 0x62b04a);
    trunkOf(m, 0.7 * k + 0.2, 0.065 * k + 0.02, 0x6a3a2c);
    const cy = 0.7 * k + 0.35, R = 0.55 * k + 0.1;
    roundCanopy(m, cy, R, 0x3e702e, 0x82ac48, 61, s === 1 ? 4 : 6, { alt: 0xf3c3d2, alt2: 0xfff2f6 });
    if (s === 3) scatterFruits(m, cy, R, 12, (x, y, z) => {
      m.tube([[x, y + 0.09, z], [x + 0.01, y + 0.03, z], [x + 0.03, y - 0.01, z]], 0.004, { c: 0x5a7a2a, seg: 3, tseg: 3 });
      m.sphere(0.062, { p: [x + 0.03, y - 0.04, z], c: 0xb0102a, c2: 0xe03048, seg: 7 });
      m.tube([[x, y + 0.09, z], [x - 0.02, y + 0.03, z], [x - 0.04, y - 0.01, z]], 0.004, { c: 0x5a7a2a, seg: 3, tseg: 3 });
      m.sphere(0.062, { p: [x - 0.04, y - 0.04, z], c: 0xa00e28, c2: 0xd82c44, seg: 7 });
    }, 9);
  },
  lemon(m, s) {
    const k = TS[s];
    if (s === 0) return sapling(m, 0x6a5a3a, 0x7cc44a);
    trunkOf(m, 0.55 * k + 0.2, 0.065 * k + 0.02, 0x6f5533);
    const cy = 0.55 * k + 0.3, R = 0.5 * k + 0.1;
    roundCanopy(m, cy, R, 0x44752c, 0x94b844, 71, s === 1 ? 4 : 6, { ever: true });
    if (s === 3) scatterFruits(m, cy, R, 13, (x, y, z, i) => m.sphere(0.088, { p: [x, y, z], s: [1, 0.85, 1.25], r: [0, i, 0.3], c: 0xf8e02a, c2: 0xfff06a, seg: 8 }), 10);
  },
  coconut(m, s) {
    const k = TS[s];
    if (s === 0) return sapling(m, 0x8a6a3a, 0x5cae4a);
    const h = 1.15 * k + 0.5;
    const pts = [[0, 0, 0], [0.12 * k, h * 0.4, 0], [0.22 * k, h * 0.75, 0], [0.16 * k, h, 0]];
    m.tube(pts, 0.065 * k + 0.02, { c: 0x9a7a4a, c2: 0xb59a68, seg: 7, tseg: 8, ao: 0.2 });
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
      const y = h * t, x = 0.22 * k * Math.sin(t * 2.2);
      m.torus(0.06 * k + 0.02, 0.008, { p: [x * 0.9, y, 0], c: 0x7a5a30, seg: 8, hseg: 3 });
    }
    const tx = 0.16 * k, ty = h;
    const nf = s === 1 ? 6 : 9;
    for (let i = 0; i < nf; i++) {
      const a = (i / nf) * TAU;
      m.leaf(0.55 * k + 0.25, 0.16, { p: [tx, ty, 0], r: [0.5 + (i % 2) * 0.3, a, 0], c: 0x2f8a3a, c2: 0x62b850, bend: 1.15, seg: 5, fold: 0.3 });
    }
    if (s === 3) for (let i = 0; i < 4; i++) {
      const a = i * 1.6;
      m.sphere(0.075, { p: [tx + Math.sin(a) * 0.09, ty - 0.08, Math.cos(a) * 0.09], c: 0x5a7a2a, c2: 0x8a9a3a, seg: 8 });
    }
  },
  pine(m, s) {
    const k = TS[s];
    if (s === 0) return sapling(m, 0x6a4a2a, 0x2f6a3a);
    m.cyl(0.02, 0.09 * k + 0.02, 2.0 * k + 0.2, { c: 0x5c4028, seg: 7 });
    m.needles({ y: 0.28 * k + 0.12, h: 1.95 * k + 0.35, r: 0.78 * k + 0.08, n: s === 1 ? 110 : 230, tiers: s === 1 ? 4 : 7, size: 0.33 * k + 0.1, c: 0x25502e, c2: 0x5d8c48, seed: 9 });
  },
  birch(m, s) {
    const k = TS[s];
    if (s === 0) return sapling(m, 0xe6e2d4, 0x94d060);
    const cf = (x, y, z) => (Math.sin(y * 21 + x * 90) > 0.86 ? 0x3a3630 : 0xece8dc);
    { const g = new THREE.CylinderGeometry(0.03 * k + 0.015, 0.07 * k + 0.02, 1.75 * k + 0.3, 8, 26); g.translate(0, (1.75 * k + 0.3) / 2, 0); m.add(g, { cf }); }
    for (let i = 0; i < 7; i++) { const a = i * 2.4, y = 0.85 * k + 0.25 + i * 0.1 * k, L = 0.34 * k + 0.08; m.tube([[0, y, 0], [Math.sin(a) * L * 0.5, y + L * 0.45, Math.cos(a) * L * 0.5], [Math.sin(a) * L, y + L * 1.05, Math.cos(a) * L]], 0.012, { c: 0xb8b0a0, seg: 3, tseg: 3 }); }
    const cy = 1.0 * k + 0.35, R = 0.42 * k + 0.1;
    blobAt(m, 0, cy + R * 0.7, 0, R * 0.72, 0x6d9a38, 0xb8d062, 81, { size: 0.5 });
    blobAt(m, R * 0.4, cy + R * 0.15, 0.1, R * 0.5, 0x628f34, 0xaeca5a, 82, { size: 0.5 });
    blobAt(m, -R * 0.35, cy + R * 0.35, -0.1, R * 0.52, 0x628f34, 0xaeca5a, 83, { size: 0.5 });
    blobAt(m, 0.05, cy + R * 1.4, 0, R * 0.46, 0x7aa540, 0xc2d86c, 84, { size: 0.5 });
  },
  maple(m, s) {
    const k = TS[s];
    if (s === 0) return sapling(m, 0x6a4a3a, 0xe0603a);
    trunkOf(m, 0.85 * k + 0.2, 0.08 * k + 0.02, 0x6a4a36);
    roundCanopy(m, 0.85 * k + 0.35, 0.6 * k + 0.1, 0xb03a1c, 0xe8843a, 91, s === 1 ? 4 : 7);
  },
  sakura(m, s) {
    const k = TS[s];
    if (s === 0) return sapling(m, 0x5a3a30, 0xf4a8c0);
    trunkOf(m, 0.75 * k + 0.2, 0.08 * k + 0.02, 0x5a3a30, 0.08);
    roundCanopy(m, 0.8 * k + 0.35, 0.62 * k + 0.1, 0x4b7a34, 0x92b650, 101, s === 1 ? 4 : 7, { alt: 0xee8fb4, alt2: 0xffdbe8 });
  },
};

function sapling(m, trunkC, leafC) {
  m.cyl(0.012, 0.02, 0.32, { c: trunkC, seg: 5 });
  m.around(5, (a, i) => m.leaf(0.16, 0.1, { p: [0, 0.2 + (i % 2) * 0.08, 0], r: [0.75, a, 0], c: leafC, c2: shade(leafC, 1.2), seg: 2, bend: 0.5 }));
  m.sphere(0.06, { p: [0, 0.36, 0], c: leafC, seg: 5 });
}

export const TREE_IDS = Object.keys(treeBuilders);
registerModels('tree', (id, stage) => {
  const m = new Model();
  treeBuilders[id](m, +stage);
  return { model: m, mat: 'tree' };
});

/* ======================= 野外植被 ======================= */
const wildBuilders = {
  bush(m, v) {
    const rng = mulberry32(v * 7 + 1);
    const cols = [[0x3f6f2e, 0x86ab48], [0x4a7a30, 0x98b850], [0x35622c, 0x749c44]][v % 3];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      blobAt(m, Math.sin(a) * 0.22, 0.22 + rng() * 0.05, Math.cos(a) * 0.22, 0.24 + rng() * 0.05, cols[0], cols[1], v * 10 + i, { dense: 0.75 });
    }
    blobAt(m, 0, 0.36, 0, 0.3, cols[0], cols[1], v * 10 + 9, { dense: 0.9 });
    if (v % 3 === 1) for (let i = 0; i < 6; i++) m.sphere(0.03, { p: [Math.sin(i * 1.1) * 0.35, 0.28 + (i % 3) * 0.08, Math.cos(i * 1.1) * 0.35], c: 0xd8283a, seg: 5 });
  },
  rock(m, v) {
    const gray = [0x8b8a86, 0x97928a, 0x7c8084][v % 3];
    m.rock(0.40, { p: [0, 0.17, 0], s: [1.15, 0.85, 1], c: gray, moss: v % 3 === 1 ? 1.1 : 0.5, seed: v + 1 });
    m.rock(0.22, { p: [0.32, 0.08, 0.12], s: [1, 0.85, 1], c: shade(gray, 0.94), seed: v + 6, detail: 2 });
    if (v % 2 === 0) m.rock(0.15, { p: [-0.3, 0.05, 0.22], c: shade(gray, 1.05), seed: v + 9, detail: 2 });
  },
  boulder(m, v) {
    m.rock(0.70, { p: [0, 0.32, 0], s: [1.1, 0.9, 1], c: 0x84847f, moss: 1.0, seed: 3 + v });
    m.rock(0.36, { p: [0.46, 0.15, 0.22], s: [1, 0.85, 1], c: 0x7a7a76, moss: 0.5, seed: 9 + v });
    m.rock(0.2, { p: [-0.45, 0.07, 0.32], c: 0x8e8c86, seed: 14 + v, detail: 2 });
    m.foliage({ p: [-0.42, 0.12, -0.2], r: 0.2, n: 12, size: 0.2, c: 0x3f6f2e, c2: 0x86ab48, seed: v + 3 });
  },
  stump(m, v) {
    const c = 0x7a5533;
    m.cyl(0.24, 0.3, 0.32, { c, c2: shade(c, 1.15), seg: 9, ao: 0.3 });
    m.cyl(0.22, 0.22, 0.02, { p: [0, 0.3, 0], seg: 9, cf: (x, y, z) => (Math.floor(Math.hypot(x, z) * 22) % 2 ? 0xd8b880 : 0xc4a468) });
    m.around(5, (a) => m.cone(0.07, 0.3, { p: [Math.sin(a) * 0.24, 0, Math.cos(a) * 0.24], r: [1.1, a, 0], c: shade(c, 0.9), seg: 4 }));
    if (v % 2) m.ico(0.12, { p: [0.15, 0.32, 0.05], s: [1, 0.4, 1], c: 0x5c8a3c, detail: 0 });
  },
  log(m, v) {
    const c = 0x7a5533;
    m.cyl(0.14, 0.14, 0.75, { p: [0, 0.14, 0], r: [0, 0, Math.PI / 2], mid: true, c, seg: 8 });
    m.cyl(0.13, 0.13, 0.01, { p: [0.375, 0.14, 0], r: [0, 0, -Math.PI / 2], mid: true, cf: (x, y, z) => (Math.floor(Math.hypot(x, z) * 22) % 2 ? 0xd8b880 : 0xc4a468), seg: 8 });
    m.ico(0.12, { p: [-0.15, 0.27, 0], s: [2, 0.4, 1], c: 0x5c8a3c, detail: 0 });
  },
  mushroom(m, v) {
    const rng = mulberry32(v * 3 + 2);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.3, r = i ? 0.16 : 0, sc = i ? 0.6 + rng() * 0.2 : 1;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      m.cyl(0.035 * sc, 0.05 * sc, 0.16 * sc, { p: [x, 0, z], c: 0xf2ead8, seg: 7 });
      m.sphere(0.12 * sc, { p: [x, 0.17 * sc, z], s: [1, 0.62, 1], c: v % 2 ? 0xd8322a : 0xc47a3a, c2: v % 2 ? 0xf05a48 : 0xe0a060, seg: 9, hseg: 6 });
      if (v % 2) for (let k = 0; k < 4; k++) m.sphere(0.02 * sc, { p: [x + Math.sin(k * 1.7) * 0.07 * sc, 0.2 * sc + 0.03, z + Math.cos(k * 1.7) * 0.07 * sc], c: 0xffffff, seg: 4, s: [1, 0.4, 1] });
    }
  },
  fern(m, v) {
    fan(m, 9, 0.5, 0.2, { tilt: 0.7, bend: 1.0, c: 0x2f7a3a, c2: 0x62b04e, seed: v + 3, seg: 5, fold: 0.1, jl: 0.25 });
  },
  wildflower(m, v) {
    const cols = [0xff7aa8, 0xfff06a, 0xffffff, 0xa88aff, 0xff9a4a];
    const rng = mulberry32(v + 4);
    fan(m, 5, 0.18, 0.05, { tilt: 0.5, c: GREEN.mid, seed: v });
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + v, r = 0.08 + rng() * 0.12, h = 0.2 + rng() * 0.12;
      m.cyl(0.005, 0.006, h, { p: [Math.sin(a) * r, 0, Math.cos(a) * r], c: GREEN.mid, seg: 3 });
      const cc = cols[(v + i) % cols.length];
      m.around(5, (aa) => m.leaf(0.045, 0.03, { p: [Math.sin(a) * r, h, Math.cos(a) * r], r: [1.35, aa, 0], c: cc, seg: 1 }));
      m.sphere(0.012, { p: [Math.sin(a) * r, h + 0.005, Math.cos(a) * r], c: 0xffd23a, seg: 4 });
    }
  },
  reed(m, v) {
    const rng = mulberry32(v + 8);
    for (let i = 0; i < 7; i++) {
      const a = rng() * TAU, r = rng() * 0.16, h = 0.6 + rng() * 0.45;
      const x = Math.sin(a) * r, z = Math.cos(a) * r, lx = (rng() - 0.5) * 0.14, lz = (rng() - 0.5) * 0.14;
      m.tube([[x, 0, z], [x + lx * 0.4, h * 0.5, z + lz * 0.4], [x + lx, h, z + lz]], 0.009, { c: 0x6a9a48, seg: 3, tseg: 4 });
      if (i % 2 === 0) m.cyl(0.02, 0.02, 0.15, { p: [x + lx, h - 0.1, z + lz], c: 0x6a4428, seg: 5 });
      else m.leaf(h * 0.7, 0.04, { p: [x, 0.05, z], r: [0.5, a, 0], c: 0x7aaa52, bend: 0.8, seg: 3 });
    }
  },
  cattailPad(m, v) { // 睡莲叶
    m.cyl(0.24, 0.24, 0.015, { c: 0x4a9a52, c2: 0x62b862, seg: 12 });
    m.box(0.02, 0.016, 0.24, { p: [0.0, 0, 0.11], c: 0x2a6a3a });
    if (v % 2) {
      m.around(8, (a) => m.leaf(0.1, 0.05, { p: [0.05, 0.02, 0.02], r: [1.15, a, 0], c: 0xffb8d8, c2: 0xffffff, seg: 1, bend: 0.5 }));
      m.sphere(0.02, { p: [0.05, 0.03, 0.02], c: 0xffd23a, seg: 4 });
    }
  },
};
export const WILD_IDS = Object.keys(wildBuilders);
registerModels('wild', (id, v = 0) => {
  const m = new Model();
  wildBuilders[id](m, +v);
  return { model: m, mat: id === 'rock' || id === 'boulder' || id === 'stump' || id === 'log' ? 'solid' : 'bush' };
});

/* ======================= 草丛 ======================= */
/* 一丛草:variant 0 短草 1 中草 2 高草 3 带小花 */
registerModels('grass', (v = 0) => {
  v = +v;
  const m = new Model();
  const rng = mulberry32(v * 31 + 7);
  const n = [7, 8, 9, 7][v % 4], L = [0.2, 0.28, 0.42, 0.24][v % 4];
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU, r = rng() * 0.07;
    m.leaf(L * (0.7 + rng() * 0.6), 0.045 + rng() * 0.02, {
      p: [Math.sin(a) * r, 0, Math.cos(a) * r], r: [0.15 + rng() * 0.7, a, 0],
      c: 0x4f9c3c, c2: 0x9ad450, bend: 0.5 + rng() * 0.5, seg: 2, fold: 0.05,
    });
  }
  if (v === 3) {
    const cc = [0xfff06a, 0xffffff, 0xff8ab0][Math.floor(rng() * 3)];
    m.cyl(0.004, 0.005, 0.2, { p: [0.04, 0, 0.02], c: GREEN.mid, seg: 3 });
    m.around(5, (a) => m.leaf(0.04, 0.03, { p: [0.04, 0.2, 0.02], r: [1.35, a, 0], c: cc, seg: 1 }));
  }
  return { model: m, mat: 'grass', shadow: false };
});
