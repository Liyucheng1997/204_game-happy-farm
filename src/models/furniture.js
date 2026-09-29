/* ============================================================
   室内家具 / 墙饰 / 地毯 —— 全部程序化建模
   本地坐标:占地中心在原点,正面朝 +Z;墙饰的“背面”贴在 z=0,向 +z 伸出。
   ============================================================ */
import * as THREE from 'three';
import { Model, shade, mix } from '../gfx/builder.js';
import { registerModels } from '../gfx/instances.js';
import { mulberry32, TAU } from '../core/util.js';

const N = (zh, en) => ({ zh, en });
const W = { wood: 0xb98a52, woodD: 0x8a5e34, woodL: 0xdcb476, white: 0xf7f4ec, cream: 0xf0e2c0, iron: 0x3c3f48, metal: 0xc4c9d2, glass: 0xbfe6f4 };
/* 布料配色 [主色, 深色] */
export const FABRICS = [[0x4a90d9, 0x2f6db0], [0xe0685a, 0xb84a3e], [0x6ab04a, 0x4a8a32], [0xf0b93a, 0xc8922a], [0x9a6ae0, 0x744ac0], [0xf08aa8, 0xc86a86]];

const D = (id, cat, zh, en, w, d, cost, level, extra = {}) => ({ id, cat, name: N(zh, en), w, d, cost, level, layer: 'floor', colors: 0, ...extra });
export const FURN = {};
[
  // 床铺
  D('bed_single', 'bed', '单人床', 'Single Bed', 1, 2, 120, 1, { colors: 6, sleep: true }),
  D('bed_double', 'bed', '双人床', 'Double Bed', 2, 2, 350, 4, { colors: 6, sleep: true }),
  // 座椅
  D('stool', 'seat', '木凳', 'Stool', 1, 1, 30, 1),
  D('chair', 'seat', '木椅', 'Chair', 1, 1, 45, 1, { colors: 6 }),
  D('armchair', 'seat', '扶手椅', 'Armchair', 1, 1, 140, 2, { colors: 6 }),
  D('sofa2', 'seat', '双人沙发', 'Loveseat', 2, 1, 260, 3, { colors: 6 }),
  D('sofa3', 'seat', '三人沙发', 'Sofa', 3, 1, 380, 5, { colors: 6 }),
  // 桌子
  D('nightstand', 'table', '床头柜', 'Nightstand', 1, 1, 60, 1),
  D('table_dining', 'table', '餐桌', 'Dining Table', 2, 1, 110, 1),
  D('table_round', 'table', '圆桌', 'Round Table', 2, 2, 180, 3),
  D('table_coffee', 'table', '茶几', 'Coffee Table', 2, 1, 90, 2),
  D('desk', 'table', '书桌', 'Desk', 2, 1, 160, 3),
  // 收纳
  D('chest', 'storage', '木箱', 'Chest', 1, 1, 80, 1),
  D('cabinet', 'storage', '小柜子', 'Cabinet', 1, 1, 100, 2),
  D('dresser', 'storage', '五斗柜', 'Dresser', 2, 1, 180, 2),
  D('bookshelf', 'storage', '书架', 'Bookshelf', 1, 1, 140, 2),
  D('bookshelf2', 'storage', '大书架', 'Large Bookshelf', 2, 1, 240, 4),
  D('wardrobe', 'storage', '衣柜', 'Wardrobe', 2, 1, 220, 3),
  D('toybox', 'storage', '玩具箱', 'Toy Box', 1, 1, 70, 2),
  // 厨房
  D('counter', 'kitchen', '橱柜', 'Counter', 1, 1, 90, 2),
  D('counter_sink', 'kitchen', '水槽橱柜', 'Sink Counter', 1, 1, 120, 2),
  D('stove', 'kitchen', '炉灶', 'Stove', 1, 1, 200, 3),
  D('fridge', 'kitchen', '冰箱', 'Fridge', 1, 1, 250, 4),
  D('island', 'kitchen', '中岛台', 'Kitchen Island', 2, 1, 300, 5),
  // 灯具
  D('floor_lamp', 'light', '落地灯', 'Floor Lamp', 1, 1, 70, 1, { light: true }),
  D('table_lamp', 'light', '台灯', 'Table Lamp', 1, 1, 50, 1, { light: true }),
  D('chandelier', 'light', '吊灯', 'Chandelier', 1, 1, 200, 5, { light: true, layer: 'ceiling' }),
  // 装饰
  D('plant_small', 'deco', '盆栽', 'Potted Plant', 1, 1, 25, 1),
  D('plant_big', 'deco', '大绿植', 'Big Plant', 1, 1, 60, 2),
  D('cactus', 'deco', '仙人掌', 'Cactus', 1, 1, 30, 1),
  D('bonsai', 'deco', '盆景', 'Bonsai', 1, 1, 90, 4),
  D('vase', 'deco', '花瓶', 'Flower Vase', 1, 1, 40, 1),
  D('globe', 'deco', '地球仪', 'Globe', 1, 1, 100, 3),
  D('easel', 'deco', '画架', 'Easel', 1, 1, 120, 3),
  D('guitar', 'deco', '吉他架', 'Guitar Stand', 1, 1, 150, 4),
  D('catbed', 'deco', '猫窝', 'Cat Bed', 1, 1, 60, 2),
  D('mirror_stand', 'deco', '落地镜', 'Standing Mirror', 1, 1, 110, 4),
  D('gramophone', 'deco', '留声机', 'Gramophone', 1, 1, 250, 5, { play: 'music' }),
  D('telescope', 'deco', '望远镜', 'Telescope', 1, 1, 300, 6),
  D('armor', 'deco', '骑士盔甲', 'Suit of Armor', 1, 1, 400, 9),
  D('fireplace', 'deco', '壁炉', 'Fireplace', 2, 1, 450, 6, { fire: true, wallOnly: true }),
  D('piano', 'deco', '钢琴', 'Piano', 2, 1, 800, 8, { play: 'piano' }),
  D('tv', 'deco', '电视柜', 'TV Set', 2, 1, 500, 7, { play: 'tv' }),
  D('fishtank', 'deco', '鱼缸', 'Fish Tank', 2, 1, 420, 6, { tank: true }),
  // 墙饰
  D('painting_a', 'wall', '风景画', 'Landscape Painting', 1, 0, 60, 1, { layer: 'wall', y: 1.7 }),
  D('painting_b', 'wall', '肖像画', 'Portrait', 1, 0, 60, 2, { layer: 'wall', y: 1.7 }),
  D('painting_c', 'wall', '大幅油画', 'Grand Painting', 2, 0, 120, 4, { layer: 'wall', y: 1.75 }),
  D('window_a', 'wall', '格子窗', 'Cottage Window', 1, 0, 100, 1, { layer: 'wall', y: 1.55, window: true, colors: 6 }),
  D('window_b', 'wall', '大落地窗', 'Bay Window', 2, 0, 200, 4, { layer: 'wall', y: 1.5, window: true, colors: 6 }),
  D('clock', 'wall', '挂钟', 'Wall Clock', 1, 0, 80, 2, { layer: 'wall', y: 2.3 }),
  D('shelf_wall', 'wall', '搁板', 'Wall Shelf', 2, 0, 70, 2, { layer: 'wall', y: 1.7 }),
  D('mirror_wall', 'wall', '壁镜', 'Wall Mirror', 1, 0, 90, 3, { layer: 'wall', y: 1.7 }),
  D('banner', 'wall', '挂旗', 'Banner', 1, 0, 50, 1, { layer: 'wall', y: 1.9, colors: 6 }),
  D('antlers', 'wall', '鹿角', 'Antlers', 1, 0, 130, 5, { layer: 'wall', y: 2.1 }),
  D('wreath', 'wall', '花环', 'Wreath', 1, 0, 40, 1, { layer: 'wall', y: 1.9 }),
  // 地毯
  D('rug_round', 'rug', '圆地毯', 'Round Rug', 2, 2, 60, 1, { layer: 'rug', colors: 6 }),
  D('rug_rect', 'rug', '长方地毯', 'Rectangle Rug', 3, 2, 90, 2, { layer: 'rug', colors: 6 }),
  D('rug_runner', 'rug', '走廊地毯', 'Runner Rug', 1, 3, 50, 1, { layer: 'rug', colors: 6 }),
  D('rug_flower', 'rug', '花朵地毯', 'Flower Rug', 2, 2, 120, 4, { layer: 'rug', colors: 6 }),
].forEach((d) => (FURN[d.id] = d));
export const FURN_CATS = ['bed', 'seat', 'table', 'storage', 'kitchen', 'light', 'deco', 'wall', 'rug'];
export const FURN_CAT_NAMES = {
  bed: N('床铺', 'Beds'), seat: N('座椅', 'Seating'), table: N('桌子', 'Tables'), storage: N('收纳', 'Storage'), kitchen: N('厨房', 'Kitchen'),
  light: N('灯具', 'Lights'), deco: N('摆设', 'Decor'), wall: N('墙饰', 'Wall'), rug: N('地毯', 'Rugs'),
};

/* ---------------- 建模 ---------------- */
const F = {
  bed_single(m, c) { bed(m, 0.95, 2, c); },
  bed_double(m, c) { bed(m, 1.9, 2, c); },
  stool(m) {
    m.cyl(0.24, 0.22, 0.06, { p: [0, 0.42, 0], c: W.woodL, seg: 10 });
    [0, 1, 2, 3].forEach((i) => m.cyl(0.03, 0.035, 0.44, { p: [Math.sin(i * 1.57 + 0.78) * 0.15, 0, Math.cos(i * 1.57 + 0.78) * 0.15], c: W.woodD, seg: 5 }));
  },
  chair(m, c) {
    const f = FABRICS[c % 6];
    m.rbox(0.5, 0.06, 0.5, 0.02, { p: [0, 0.42, 0], c: W.wood });
    m.rbox(0.44, 0.06, 0.44, 0.03, { p: [0, 0.47, 0], c: f[0] });
    m.rbox(0.5, 0.55, 0.06, 0.02, { p: [0, 0.5, -0.22], c: W.wood });
    m.rbox(0.4, 0.4, 0.05, 0.03, { p: [0, 0.55, -0.19], c: f[0] });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => m.box(0.05, 0.42, 0.05, { p: [x * 0.21, 0, z * 0.21], c: W.woodD }));
  },
  armchair(m, c) {
    const f = FABRICS[c % 6];
    m.rbox(0.86, 0.3, 0.8, 0.06, { p: [0, 0.12, 0], c: f[1] });
    m.rbox(0.62, 0.16, 0.66, 0.07, { p: [0, 0.4, 0.06], c: f[0] });
    m.rbox(0.86, 0.7, 0.24, 0.08, { p: [0, 0.3, -0.3], c: f[0] });
    [-1, 1].forEach((s) => m.rbox(0.16, 0.42, 0.76, 0.07, { p: [s * 0.36, 0.28, 0.0], c: f[0] }));
    [-1, 1].forEach((s) => m.cyl(0.04, 0.03, 0.14, { p: [s * 0.34, 0, 0.3], c: W.woodD, seg: 5 }));
  },
  sofa2(m, c) { sofa(m, 2, c); },
  sofa3(m, c) { sofa(m, 3, c); },
  nightstand(m) {
    m.rbox(0.7, 0.62, 0.55, 0.03, { c: W.wood, c2: W.woodL });
    m.box(0.6, 0.02, 0.02, { p: [0, 0.4, 0.28], c: W.woodD });
    [0.08, 0.35].forEach((y) => { m.rbox(0.56, 0.2, 0.03, 0.01, { p: [0, y, 0.28], c: W.woodL }); m.sphere(0.025, { p: [0, y + 0.1, 0.31], c: 0xd8b030, seg: 5 }); });
    [-1, 1].forEach((s) => m.box(0.06, 0.08, 0.06, { p: [s * 0.29, -0.0, 0.2], c: W.woodD }));
  },
  table_dining(m) { table(m, 1.85, 0.85, 0.75); },
  table_round(m) {
    m.cyl(0.9, 0.9, 0.07, { p: [0, 0.7, 0], c: W.wood, c2: W.woodL, seg: 20 });
    m.cyl(0.14, 0.2, 0.7, { c: W.woodD, seg: 8 });
    m.cyl(0.4, 0.4, 0.04, { p: [0, 0, 0], c: W.woodD, seg: 10 });
    m.cyl(0.42, 0.42, 0.015, { p: [0, 0.77, 0], c: 0xffffff, seg: 16 });
    m.sphere(0.12, { p: [0, 0.9, 0], c: 0xe8484a, seg: 7 });
  },
  table_coffee(m) {
    m.rbox(1.5, 0.06, 0.78, 0.03, { p: [0, 0.42, 0], c: W.wood, c2: W.woodL });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => m.cyl(0.04, 0.03, 0.42, { p: [x * 0.65, 0, z * 0.3], c: W.woodD, seg: 6 }));
    m.rbox(0.5, 0.03, 0.4, 0.01, { p: [0.15, 0.48, 0], c: 0xf0e2c0 });
    m.cyl(0.07, 0.06, 0.09, { p: [-0.35, 0.48, 0.05], c: 0xffffff, seg: 8 });
  },
  desk(m) {
    m.rbox(1.85, 0.06, 0.85, 0.03, { p: [0, 0.72, 0], c: W.wood, c2: W.woodL });
    m.rbox(0.5, 0.68, 0.75, 0.03, { p: [-0.65, 0.04, 0], c: W.woodD });
    [0.12, 0.34, 0.54].forEach((y) => { m.box(0.44, 0.17, 0.03, { p: [-0.65, y, 0.39], c: W.wood }); m.sphere(0.022, { p: [-0.65, y + 0.085, 0.42], c: 0xd8b030, seg: 5 }); });
    [0.7, 0.85].forEach((x) => m.box(0.06, 0.7, 0.06, { p: [x * 0.98 + (x > 0.8 ? 0.05 : 0), 0, 0.3], c: W.woodD }));
    m.box(0.35, 0.03, 0.26, { p: [0.3, 0.78, 0.0], c: 0xf6f6f6 });
    m.box(0.02, 0.1, 0.02, { p: [0.55, 0.78, -0.2], c: W.iron });
    m.cyl(0.05, 0.05, 0.1, { p: [0.62, 0.78, -0.22], c: 0x6a8ac8, seg: 8 });
  },
  chest(m) {
    m.rbox(0.8, 0.45, 0.55, 0.03, { c: 0x9a6a3a, c2: 0xb88650 });
    m.add(new THREE.CylinderGeometry(0.28, 0.28, 0.8, 12, 1, false, 0, Math.PI), { p: [0, 0.45, 0], r: [0, 0, Math.PI / 2], c: 0x8a5a2e, c2: 0xa87848 });
    [-0.28, 0.28].forEach((x) => m.box(0.06, 0.5, 0.58, { p: [x, 0, 0], c: 0x3c3f48 }));
    m.box(0.12, 0.14, 0.05, { p: [0, 0.3, 0.29], c: 0xd8b030 });
  },
  cabinet(m) {
    m.rbox(0.8, 1.05, 0.55, 0.03, { c: W.wood, c2: W.woodL });
    [-1, 1].forEach((s) => { m.rbox(0.34, 0.9, 0.03, 0.01, { p: [s * 0.19, 0.08, 0.28], c: W.woodL }); m.sphere(0.025, { p: [s * 0.06, 0.55, 0.31], c: 0xd8b030, seg: 5 }); });
    m.rbox(0.86, 0.05, 0.6, 0.02, { p: [0, 1.05, 0], c: W.woodD });
  },
  dresser(m) {
    m.rbox(1.85, 0.9, 0.6, 0.03, { c: W.wood, c2: W.woodL });
    m.rbox(1.9, 0.05, 0.64, 0.02, { p: [0, 0.9, 0], c: W.woodD });
    [-0.6, 0, 0.6].forEach((x) => [0.1, 0.5].forEach((y) => { m.rbox(0.56, 0.32, 0.03, 0.01, { p: [x, y, 0.3], c: W.woodL }); m.sphere(0.025, { p: [x, y + 0.16, 0.33], c: 0xd8b030, seg: 5 }); }));
  },
  bookshelf(m) { shelf(m, 0.85, 2.0, 5); },
  bookshelf2(m) { shelf(m, 1.85, 2.0, 5); },
  wardrobe(m) {
    m.rbox(1.85, 2.15, 0.7, 0.04, { c: 0x9a6a3a, c2: 0xb88650 });
    m.rbox(1.95, 0.1, 0.75, 0.03, { p: [0, 2.15, 0], c: W.woodD });
    [-1, 1].forEach((s) => { m.rbox(0.86, 1.95, 0.04, 0.02, { p: [s * 0.45, 0.1, 0.36], c: W.wood }); m.rbox(0.66, 1.55, 0.02, 0.02, { p: [s * 0.45, 0.32, 0.385], c: W.woodL }); m.sphere(0.03, { p: [s * 0.08, 1.05, 0.4], c: 0xd8b030, seg: 5 }); });
  },
  toybox(m) {
    m.rbox(0.8, 0.5, 0.55, 0.03, { c: 0x5ab0e8, c2: 0x7ac8f8 });
    m.rbox(0.86, 0.08, 0.6, 0.02, { p: [0, 0.5, 0], c: 0xffd23a });
    m.sphere(0.13, { p: [-0.15, 0.68, 0], c: 0xe8484a, seg: 8 });
    m.box(0.2, 0.2, 0.2, { p: [0.18, 0.55, 0.02], r: [0, 0.5, 0], c: 0x6ac850 });
    m.cone(0.1, 0.16, { p: [0.0, 0.58, 0.14], c: 0xffc21a, seg: 5 });
  },
  counter(m) { counter(m, false); },
  counter_sink(m) { counter(m, true); },
  stove(m) {
    m.rbox(0.9, 0.92, 0.7, 0.03, { c: 0xe8e8ee, c2: 0xffffff });
    m.rbox(0.94, 0.05, 0.74, 0.02, { p: [0, 0.92, 0], c: 0x3a3d46 });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => { m.torus(0.1, 0.018, { p: [x * 0.2, 0.98, z * 0.16], c: 0x22252c, seg: 12, hseg: 4 }); });
    m.rbox(0.68, 0.5, 0.03, 0.02, { p: [0, 0.25, 0.36], c: 0x2a2d36 });
    m.box(0.5, 0.03, 0.05, { p: [0, 0.78, 0.38], c: 0xc4c9d2 });
    [-0.3, -0.1, 0.1, 0.3].forEach((x) => m.cyl(0.03, 0.03, 0.03, { p: [x, 0.84, 0.38], r: [Math.PI / 2, 0, 0], c: 0x22252c, seg: 8, mid: true }));
    m.cyl(0.17, 0.17, 0.14, { p: [-0.2, 0.98, -0.16], c: 0x8a9aa8, seg: 10 });
  },
  fridge(m) {
    m.rbox(0.9, 1.9, 0.8, 0.06, { c: 0xdfe8ee, c2: 0xf4f8fa });
    m.box(0.92, 0.03, 0.02, { p: [0, 1.12, 0.4], c: 0x9aa8b4 });
    m.box(0.04, 0.4, 0.05, { p: [0.34, 1.3, 0.42], c: 0xb0bac4 });
    m.box(0.04, 0.6, 0.05, { p: [0.34, 0.3, 0.42], c: 0xb0bac4 });
    m.sphere(0.03, { p: [-0.3, 1.7, 0.42], c: 0xe8484a, seg: 5 });
  },
  island(m) {
    m.rbox(1.85, 0.9, 0.85, 0.03, { c: 0x6a8ab8, c2: 0x7a9ac8 });
    m.rbox(1.95, 0.07, 0.95, 0.03, { p: [0, 0.9, 0], c: 0xf0e8d8 });
    [-0.6, 0, 0.6].forEach((x) => m.rbox(0.5, 0.6, 0.03, 0.01, { p: [x, 0.12, 0.44], c: 0x5a7aa8 }));
    m.cyl(0.2, 0.15, 0.1, { p: [-0.4, 0.97, 0], c: 0xe8e0d0, seg: 12 });
    [0.2, 0.45].forEach((x, i) => m.sphere(0.07, { p: [x, 1.05, 0.05], c: [0xe0282e, 0x8ac84a][i], seg: 8 }));
  },
  floor_lamp(m) {
    m.cyl(0.2, 0.24, 0.05, { c: W.iron, seg: 10 });
    m.cyl(0.02, 0.02, 1.55, { p: [0, 0.05, 0], c: 0xd8b030, seg: 5 });
    m.cyl(0.24, 0.32, 0.4, { p: [0, 1.35, 0], c: 0xfff0c8, seg: 12, open: true });
    m.cyl(0.2, 0.28, 0.36, { p: [0, 1.37, 0], c: 0xffe8a0, seg: 10, glow: true });
  },
  table_lamp(m) {
    m.cyl(0.14, 0.17, 0.05, { c: W.woodD, seg: 8 });
    m.sphere(0.12, { p: [0, 0.2, 0], c: 0x6a8ac8, seg: 8 });
    m.cyl(0.06, 0.06, 0.12, { p: [0, 0.3, 0], c: 0xd8b030, seg: 5 });
    m.cyl(0.11, 0.2, 0.26, { p: [0, 0.4, 0], c: 0xfff0c8, seg: 10, open: true });
    m.cyl(0.09, 0.17, 0.22, { p: [0, 0.42, 0], c: 0xffe8a0, seg: 10, glow: true });
  },
  chandelier(m) {
    m.cyl(0.02, 0.02, 0.6, { p: [0, 0.0, 0], c: W.iron, seg: 4 });
    m.torus(0.42, 0.03, { p: [0, -0.15, 0], c: 0xd8b030, seg: 16, hseg: 5 });
    m.sphere(0.08, { p: [0, -0.1, 0], c: 0xd8b030, seg: 6 });
    m.around(6, (a) => {
      m.cyl(0.02, 0.02, 0.08, { p: [Math.sin(a) * 0.42, -0.14, Math.cos(a) * 0.42], c: 0xf6f6f0, seg: 5 });
      m.cone(0.035, 0.09, { p: [Math.sin(a) * 0.42, -0.06, Math.cos(a) * 0.42], c: 0xffe066, glow: true, seg: 5 });
    });
  },
  plant_small(m) {
    m.cyl(0.13, 0.1, 0.2, { c: 0xc8683a, c2: 0xd8804a, seg: 8 });
    m.cyl(0.14, 0.14, 0.04, { p: [0, 0.2, 0], c: 0xb85a30, seg: 8 });
    m.around(7, (a, i) => m.leaf(0.28, 0.1, { p: [0, 0.22, 0], r: [0.5 + (i % 3) * 0.2, a, 0], c: 0x3f8f3a, c2: 0x6ab04a, seg: 3, bend: 0.7 }));
  },
  plant_big(m) {
    m.cyl(0.24, 0.18, 0.42, { c: 0xe8dcc0, c2: 0xf8f0d8, seg: 10 });
    m.torus(0.24, 0.03, { p: [0, 0.4, 0], c: 0xd8ccb0, seg: 12, hseg: 4 });
    m.around(12, (a, i) => m.leaf(0.7 + (i % 3) * 0.15, 0.28, { p: [0, 0.4, 0], r: [0.3 + (i % 4) * 0.22, a, 0], c: 0x2e7a3a, c2: 0x62b04e, seg: 4, bend: 0.9, fold: 0.2 }));
  },
  cactus(m) {
    m.cyl(0.14, 0.11, 0.16, { c: 0xd8b060, seg: 8 });
    m.capsule(0.09, 0.3, { p: [0, 0.38, 0], c: 0x4a9a58, c2: 0x62b86a, seg: 8 });
    m.capsule(0.05, 0.14, { p: [0.14, 0.42, 0], c: 0x4a9a58, seg: 6 });
    m.capsule(0.045, 0.1, { p: [0.14, 0.52, 0], c: 0x4a9a58, seg: 6 });
    m.sphere(0.035, { p: [0.0, 0.6, 0], c: 0xff7aa8, seg: 5 });
  },
  bonsai(m) {
    m.rbox(0.5, 0.1, 0.34, 0.02, { c: 0x6a4a3a });
    m.tube([[0, 0.1, 0], [0.05, 0.25, 0.02], [-0.04, 0.4, 0]], 0.03, { c: 0x6a4a2a, seg: 5, tseg: 6 });
    [[0, 0.5, 0, 0.17], [0.16, 0.38, 0.03, 0.12], [-0.14, 0.34, -0.02, 0.11]].forEach(([x, y, z, r], i) => m.ico(r, { p: [x, y, z], s: [1.2, 0.8, 1], c: 0x3d8a3a, c2: 0x62b04a, detail: 1, jit: 0.01, seed: i }));
  },
  vase(m) {
    m.lathe([[0.08, 0], [0.13, 0.1], [0.12, 0.22], [0.06, 0.3], [0.07, 0.36]], { c: 0x6a9ad8, c2: 0x9ac0f0, seg: 10 });
    [[0, 0.5, 0], [0.09, 0.44, 0.02], [-0.08, 0.46, -0.03]].forEach(([x, y, z], i) => {
      m.cyl(0.006, 0.006, y - 0.3, { p: [x * 0.4, 0.34, z * 0.4], r: [0, 0, -x * 2], c: 0x4a9a3a, seg: 3 });
      m.around(5, (a) => m.leaf(0.07, 0.05, { p: [x, y, z], r: [1.2, a, 0], c: [0xff6a8a, 0xffd23a, 0xffffff][i], seg: 1 }));
    });
  },
  globe(m) {
    m.cyl(0.15, 0.18, 0.05, { c: W.woodD, seg: 10 });
    m.cyl(0.02, 0.02, 0.32, { p: [0, 0.05, 0], c: 0xd8b030, seg: 5 });
    m.sphere(0.24, { p: [0, 0.5, 0], r: [0.4, 0, 0.4], seg: 16, hseg: 12, cf: (x, y, z) => (Math.sin(x * 10) * Math.sin(y * 8) + Math.sin(z * 9) > 0.25 ? 0x6ab04a : 0x3a80c8) });
    m.torus(0.27, 0.012, { p: [0, 0.5, 0], r: [0.4, 0, 0.4], c: 0xd8b030, seg: 20, hseg: 4 });
  },
  easel(m) {
    [[-0.3, 0.2], [0.3, 0.2], [0, -0.3]].forEach(([x, z]) => m.cyl(0.025, 0.03, 1.5, { p: [x * 0.6, 0, z], r: [z < 0 ? 0.25 : -0.12, 0, x * -0.3], c: W.woodD, seg: 5 }));
    m.rbox(0.8, 0.6, 0.03, 0.01, { p: [0, 0.75, 0.18], c: 0xfff8e8 });
    m.box(0.85, 0.03, 0.06, { p: [0, 0.68, 0.22], c: W.wood });
    [[-0.2, 0.9, 0xe8484a], [0.0, 0.85, 0x4a90d9], [0.2, 0.95, 0xf0c02a], [-0.05, 1.0, 0x6ab04a]].forEach(([x, y, c]) => m.sphere(0.08, { p: [x, y, 0.2], s: [1.2, 1, 0.3], c, seg: 6 }));
  },
  guitar(m) {
    m.box(0.05, 0.05, 0.4, { p: [0, 0, 0], c: W.woodD });
    m.box(0.4, 0.04, 0.05, { p: [0, 0.25, -0.1], c: W.woodD });
    m.sphere(0.2, { p: [0, 0.4, 0.05], s: [1, 1, 0.3], c: 0xc8783a, c2: 0xe09850, seg: 10 });
    m.sphere(0.15, { p: [0, 0.72, 0.05], s: [1, 1, 0.3], c: 0xc8783a, seg: 10 });
    m.cyl(0.02, 0.02, 0.5, { p: [0, 0.8, 0.06], c: 0x5a3a20, seg: 4 });
    m.cyl(0.07, 0.07, 0.02, { p: [0, 0.45, 0.09], r: [Math.PI / 2, 0, 0], c: 0x2a1a10, seg: 10 });
  },
  catbed(m) {
    m.torus(0.32, 0.12, { p: [0, 0.14, 0], c: 0xf08aa8, seg: 16, hseg: 8 });
    m.cyl(0.32, 0.3, 0.1, { p: [0, 0.02, 0], c: 0xf6c8d4, seg: 14 });
    m.sphere(0.12, { p: [0.05, 0.2, 0.0], s: [1.4, 0.8, 1], c: 0xe89a4a, seg: 8 });
    m.sphere(0.07, { p: [0.16, 0.24, 0.02], c: 0xe89a4a, seg: 7 });
  },
  mirror_stand(m) {
    m.add(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 20), { p: [0, 0.95, 0.0], r: [Math.PI / 2, 0, 0], s: [1, 1, 1.55], c: 0xb8e4f8, c2: 0xe8f8ff });
    m.torus(0.335, 0.03, { p: [0, 0.95, 0], r: [Math.PI / 2, 0, 0], s: [1, 1.55, 1], c: 0xd8b030, seg: 20, hseg: 5 });
    [-1, 1].forEach((s) => m.box(0.05, 0.4, 0.05, { p: [s * 0.25, 0, -0.1], r: [-0.25, 0, 0], c: W.woodD }));
  },
  gramophone(m) {
    m.rbox(0.5, 0.42, 0.5, 0.03, { c: W.wood, c2: W.woodL });
    m.cyl(0.22, 0.22, 0.03, { p: [0, 0.42, 0], c: 0x22252c, seg: 14 });
    m.cyl(0.03, 0.03, 0.4, { p: [0.12, 0.45, -0.05], c: 0xd8b030, seg: 5 });
    m.add(new THREE.CylinderGeometry(0.28, 0.04, 0.34, 14, 1, true), { p: [0.15, 0.95, -0.02], r: [0, 0, -0.5], c: 0xd8b030, c2: 0xf0d060 });
  },
  telescope(m) {
    [[0, 1], [-0.28, -0.4], [0.28, -0.4]].forEach(([x, z]) => m.cyl(0.02, 0.03, 0.9, { p: [x * 0.6, 0, z * 0.3 + 0.1], r: [z * 0.2, 0, x * -0.6], c: W.woodD, seg: 5 }));
    m.cyl(0.07, 0.09, 0.9, { p: [0, 0.85, 0.15], r: [-1.0, 0, 0], c: 0x2a4a8a, c2: 0x4a6aaa, seg: 10 });
    m.cyl(0.09, 0.09, 0.08, { p: [0, 1.33, 0.55], r: [-1.0, 0, 0], c: 0xd8b030, seg: 10 });
    m.sphere(0.06, { p: [0, 0.85, 0.12], c: 0xd8b030, seg: 6 });
  },
  armor(m) {
    const st = 0xb4bcc8, st2 = 0xdde3ea;
    m.cyl(0.26, 0.3, 0.08, { c: W.woodD, seg: 8 });
    [-1, 1].forEach((s) => m.cyl(0.07, 0.06, 0.6, { p: [s * 0.1, 0.06, 0], c: st, seg: 7 }));
    m.cyl(0.22, 0.16, 0.5, { p: [0, 0.64, 0], c: st, c2: st2, seg: 10 });
    m.sphere(0.13, { p: [0, 1.28, 0], c: st, c2: st2, seg: 10 });
    m.box(0.16, 0.04, 0.02, { p: [0, 1.28, 0.12], c: 0x22252c });
    m.cone(0.03, 0.12, { p: [0, 1.4, 0], c: 0xe8484a, seg: 5 });
    [-1, 1].forEach((s) => m.cyl(0.05, 0.04, 0.5, { p: [s * 0.28, 0.7, 0], r: [0, 0, s * 0.3], c: st, seg: 6 }));
    m.box(0.05, 1.1, 0.05, { p: [0.4, 0.06, 0.05], c: W.woodD });
    m.cone(0.06, 0.25, { p: [0.4, 1.16, 0.05], c: st2, seg: 4 });
  },
  fireplace(m) {
    m.rbox(1.85, 1.35, 0.6, 0.03, { c: 0xa85a44, c2: 0xc47a5c });
    m.box(1.95, 0.1, 0.7, { p: [0, 1.35, 0], c: W.woodD });
    m.box(1.0, 0.86, 0.1, { p: [0, 0.1, 0.28], c: 0x22252c });
    m.add(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16, 1, false, 0, Math.PI), { p: [0, 0.94, 0.28], r: [Math.PI / 2, 0, 0], c: 0x22252c });
    [-0.2, 0.2].forEach((x) => m.cyl(0.05, 0.05, 0.5, { p: [x, 0.16, 0.34], r: [0, 0, Math.PI / 2 + x], mid: true, c: 0x6a4a2a, seg: 6 }));
    m.cone(0.22, 0.5, { p: [0, 0.16, 0.3], c: 0xff8a1e, c2: 0xffd23a, seg: 7, glow: true });
    m.cone(0.11, 0.36, { p: [0.0, 0.18, 0.32], c: 0xffe680, seg: 6, glow: true });
    // 壁炉上的蜡烛
    [-0.6, 0.6].forEach((x) => { m.cyl(0.03, 0.03, 0.16, { p: [x, 1.45, 0], c: 0xf8f0e0, seg: 6 }); m.cone(0.025, 0.06, { p: [x, 1.61, 0], c: 0xffd23a, seg: 5, glow: true }); });
    m.rbox(0.36, 0.28, 0.03, 0.01, { p: [0.0, 1.5, -0.1], c: 0x6ab0e8 });
  },
  piano(m) {
    m.rbox(1.85, 1.1, 0.72, 0.04, { c: 0x2a2a34, c2: 0x3c3c48 });
    m.box(1.75, 0.04, 0.3, { p: [0, 0.75, 0.42], c: 0xf6f6f0 });
    m.rbox(1.8, 0.1, 0.35, 0.02, { p: [0, 0.74, 0.4], c: 0x2a2a34 });
    for (let i = 0; i < 14; i++) m.box(0.11, 0.02, 0.24, { p: [-0.85 + i * 0.13, 0.8, 0.42], c: 0xfffff8 });
    for (let i = 0; i < 13; i++) if (![2, 6, 9].includes(i % 7)) m.box(0.065, 0.04, 0.15, { p: [-0.78 + i * 0.13, 0.82, 0.36], c: 0x22232a });
    m.rbox(1.5, 0.35, 0.03, 0.01, { p: [0, 0.9, 0.05], c: 0x1e1e26 });
    m.box(0.35, 0.02, 0.5, { p: [0, 1.1, 0.02], c: 0xfff8e8 });
    // 琴凳
    m.rbox(0.7, 0.06, 0.4, 0.02, { p: [0, 0.42, 0.85], c: 0x2a2a34 });
    [-1, 1].forEach((s) => m.box(0.05, 0.42, 0.05, { p: [s * 0.28, 0, 0.85], c: 0x2a2a34 }));
  },
  tv(m) {
    m.rbox(1.85, 0.5, 0.6, 0.03, { c: W.wood, c2: W.woodL });
    [-0.45, 0.45].forEach((x) => m.rbox(0.8, 0.36, 0.03, 0.01, { p: [x, 0.06, 0.3], c: W.woodL }));
    m.rbox(1.35, 0.85, 0.08, 0.03, { p: [0, 0.75, -0.02], c: 0x1e1e26 });
    m.box(1.22, 0.72, 0.03, { p: [0, 0.81, 0.03], c: 0x3a6a9a, c2: 0x6ac0e8, glow: true });
    m.box(0.12, 0.28, 0.06, { p: [0, 0.5, -0.02], c: 0x1e1e26 });
    m.rbox(0.5, 0.03, 0.22, 0.01, { p: [0, 0.52, 0.02], c: 0x1e1e26 });
  },
  fishtank(m) {
    m.rbox(1.85, 0.7, 0.6, 0.03, { c: W.wood, c2: W.woodL });
    m.rbox(1.75, 0.08, 0.56, 0.02, { p: [0, 0.7, 0], c: 0x2a2a34 });
    m.box(1.7, 0.62, 0.5, { p: [0, 0.78, 0], c: 0x8ad0f0, glow: true });
    m.box(1.72, 0.04, 0.52, { p: [0, 1.4, 0], c: 0x2a2a34 });
    [-0.85, 0.85].forEach((x) => [-0.25, 0.25].forEach((z) => m.box(0.04, 0.62, 0.04, { p: [x, 0.78, z], c: 0x2a2a34 })));
    m.box(1.68, 0.06, 0.48, { p: [0, 0.78, 0], c: 0xe8d8a0 });
    [[-0.5, 0x4a9a3a], [0.0, 0x3a8a4a], [0.55, 0x4aa85a]].forEach(([x, c]) => m.around(4, (a, i) => m.leaf(0.35 + i * 0.05, 0.08, { p: [x, 0.84, -0.1], r: [0.2 + i * 0.1, a, 0], c, seg: 3, bend: 0.5 })));
    m.ico(0.1, { p: [0.2, 0.9, 0.1], c: 0x9a8a7a, detail: 0 });
  },
  // ------ 墙饰 ------
  painting_a(m) { frame(m, 0.85, 0.65, (mm) => {
    mm.box(0.75, 0.55, 0.01, { p: [0, 0, 0.0], c: 0x9ad0f0, c2: 0xd8f0ff, mid: true });
    mm.box(0.75, 0.2, 0.012, { p: [0, -0.17, 0.0], c: 0x6ab04a, mid: true });
    mm.cone(0.18, 0.28, { p: [0.15, -0.05, 0.01], r: [Math.PI / 2, 0, 0], c: 0x8a9aa8, seg: 4, s: [1, 0.05, 1] });
    mm.sphere(0.06, { p: [-0.22, 0.12, 0.012], c: 0xffe066, seg: 8, s: [1, 1, 0.1] });
  }); },
  painting_b(m) { frame(m, 0.62, 0.8, (mm) => {
    mm.box(0.52, 0.7, 0.01, { p: [0, 0, 0.0], c: 0xe8d4a8, mid: true });
    mm.sphere(0.12, { p: [0, 0.1, 0.012], c: 0xffdcc0, seg: 8, s: [1, 1.1, 0.1] });
    mm.cyl(0.16, 0.2, 0.28, { p: [0, -0.34, 0.006], r: [Math.PI / 2, 0, 0], c: 0x4a6ab8, seg: 8, s: [1, 0.06, 1] });
    mm.sphere(0.14, { p: [0, 0.16, 0.008], c: 0x6a4a2a, seg: 8, s: [1, 0.7, 0.1] });
  }); },
  painting_c(m) { frame(m, 1.75, 0.95, (mm) => {
    mm.box(1.65, 0.85, 0.01, { p: [0, 0, 0.0], c: 0xffc98a, c2: 0xffa25a, mid: true });
    mm.box(1.65, 0.36, 0.012, { p: [0, -0.24, 0.0], c: 0x3a6ab0, mid: true });
    mm.sphere(0.18, { p: [0.2, 0.05, 0.012], c: 0xfff0a0, seg: 10, s: [1, 1, 0.1] });
    [-0.5, -0.1, 0.5].forEach((x, i) => mm.cone(0.3 + i * 0.05, 0.4, { p: [x, -0.02, 0.008], r: [Math.PI / 2, 0, 0], c: [0x5a7a4a, 0x4a6a3a, 0x6a8a5a][i], seg: 4, s: [1, 0.05, 0.7] }));
  }); },
  window_a(m, c) { windowItem(m, 0.95, 1.2, c); },
  window_b(m, c) { windowItem(m, 1.85, 1.5, c); },
  clock(m) {
    m.cyl(0.3, 0.3, 0.07, { r: [Math.PI / 2, 0, 0], mid: true, p: [0, 0, 0.04], c: W.woodD, seg: 20 });
    m.cyl(0.26, 0.26, 0.02, { r: [Math.PI / 2, 0, 0], mid: true, p: [0, 0, 0.08], c: 0xfffaf0, seg: 20 });
    m.around(12, (a, i) => m.box(0.02, i % 3 ? 0.03 : 0.06, 0.01, { p: [Math.sin(a) * 0.21, Math.cos(a) * 0.21, 0.1], r: [0, 0, -a], c: 0x3a2a1a, mid: true }));
    m.box(0.025, 0.14, 0.01, { p: [0, 0.06, 0.11], c: 0x22252c, mid: true });
    m.box(0.02, 0.2, 0.01, { p: [0.06, 0.05, 0.115], r: [0, 0, -1.0], c: 0x22252c, mid: true });
    m.sphere(0.03, { p: [0, 0, 0.12], c: 0xd8b030, seg: 6 });
  },
  shelf_wall(m) {
    m.rbox(1.75, 0.06, 0.28, 0.02, { p: [0, -0.03, 0.14], c: W.wood, c2: W.woodL });
    [-0.75, 0.75].forEach((x) => m.box(0.05, 0.14, 0.2, { p: [x, -0.15, 0.1], c: W.woodD }));
    m.cyl(0.08, 0.06, 0.12, { p: [-0.5, 0, 0.14], c: 0xe8dcc0, seg: 8 });
    m.around(4, (a, i) => m.leaf(0.16, 0.06, { p: [-0.5, 0.12, 0.14], r: [0.6, a, 0], c: 0x4a9a3a, seg: 2 }));
    [0.0, 0.08, 0.16].forEach((x, i) => m.box(0.06, 0.2 - i * 0.02, 0.15, { p: [0.15 + x, 0, 0.14], c: [0xe8484a, 0x4a90d9, 0x6ab04a][i] }));
    m.cyl(0.07, 0.07, 0.1, { p: [0.65, 0, 0.14], c: 0xf0c02a, seg: 8 });
  },
  mirror_wall(m) {
    m.add(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 20), { p: [0, 0, 0.03], r: [Math.PI / 2, 0, 0], c: 0xb8e4f8, c2: 0xe8f8ff });
    m.torus(0.35, 0.035, { p: [0, 0, 0.05], r: [Math.PI / 2, 0, 0], c: 0xd8b030, seg: 20, hseg: 5 });
  },
  banner(m, c) {
    const f = FABRICS[c % 6];
    m.cyl(0.02, 0.02, 0.6, { p: [0, 0.32, 0.04], r: [0, 0, Math.PI / 2], mid: true, c: W.woodD, seg: 5 });
    m.box(0.5, 0.8, 0.02, { p: [0, -0.5, 0.05], c: f[0], c2: f[1] });
    m.prism(0.5, 0.02, 0.2, { p: [0, -0.7, 0.05], r: [0, 0, Math.PI], c: f[0] });
    m.sphere(0.09, { p: [0, -0.35, 0.07], c: 0xffe066, s: [1, 1, 0.2], seg: 6 });
  },
  antlers(m) {
    m.rbox(0.4, 0.3, 0.05, 0.02, { p: [0, -0.15, 0.03], c: W.woodD });
    [-1, 1].forEach((s) => {
      m.tube([[s * 0.1, 0.0, 0.08], [s * 0.3, 0.12, 0.1], [s * 0.4, 0.4, 0.1], [s * 0.35, 0.6, 0.1]], 0.025, { c: 0xe6d8b8, seg: 5, tseg: 8 });
      m.tube([[s * 0.3, 0.14, 0.1], [s * 0.5, 0.3, 0.1]], 0.02, { c: 0xe6d8b8, seg: 4, tseg: 4 });
      m.tube([[s * 0.4, 0.4, 0.1], [s * 0.2, 0.55, 0.1]], 0.02, { c: 0xe6d8b8, seg: 4, tseg: 4 });
    });
  },
  wreath(m) {
    m.torus(0.28, 0.08, { p: [0, 0, 0.1], r: [Math.PI / 2, 0, 0], c: 0x3f8f3a, seg: 16, hseg: 6 });
    m.around(8, (a, i) => m.sphere(0.05, { p: [Math.sin(a) * 0.28, Math.cos(a) * 0.28, 0.17], c: [0xe8484a, 0xffd23a, 0xffffff][i % 3], seg: 5 }));
    m.prism(0.28, 0.04, 0.16, { p: [0, -0.28, 0.16], r: [0, 0, Math.PI], c: 0xe8484a });
  },
};
/* 地毯:高度极低的扁平物 */
const RUGS = {
  rug_round(m, c) {
    const f = FABRICS[c % 6];
    const layers = [[0.94, 0xfff6dc], [0.86, f[1]], [0.62, 0xfff6dc], [0.54, f[0]], [0.26, f[1]]];
    layers.forEach(([r, col], i) => m.cyl(r, r, 0.03, { p: [0, i * 0.004, 0], c: col, seg: 32 }));
  },
  rug_rect(m, c) {
    const f = FABRICS[c % 6];
    [[2.9, 1.9, 0xfff6dc], [2.72, 1.72, f[1]], [2.28, 1.28, 0xfff6dc], [2.16, 1.16, f[0]]].forEach(([w, d, col], i) => m.box(w, 0.03, d, { p: [0, i * 0.004, 0], c: col }));
    m.around(4, (a, i) => m.cyl(0.32, 0.32, 0.03, { p: [(i < 2 ? -1 : 1) * 0.6 * (i % 2 ? 1 : -1) + 0, 0.02, 0], seg: 6, c: f[1] }));
    [-0.8, 0, 0.8].forEach((x) => m.cyl(0.24, 0.24, 0.03, { p: [x, 0.02, 0], c: 0xfff6dc, seg: 12 }));
    [-0.8, 0, 0.8].forEach((x) => m.cyl(0.14, 0.14, 0.03, { p: [x, 0.024, 0], c: f[1], seg: 12 }));
  },
  rug_runner(m, c) {
    const f = FABRICS[c % 6];
    m.box(0.9, 0.03, 2.9, { c: 0xfff6dc });
    m.box(0.76, 0.03, 2.76, { p: [0, 0.004, 0], c: f[0] });
    for (let k = 0; k < 6; k++) m.box(0.76, 0.03, 0.22, { p: [0, 0.008, -1.15 + k * 0.46], c: k % 2 ? f[1] : 0xfff6dc });
    for (let k = 0; k < 8; k++) [-1, 1].forEach((s) => m.box(0.04, 0.03, 0.12, { p: [s * 0.46, 0, -1.5 + k * 0.42], c: 0xfff6dc }));
  },
  rug_flower(m, c) {
    const f = FABRICS[c % 6];
    m.cyl(0.94, 0.94, 0.03, { seg: 32, c: 0xfff6dc });
    m.around(8, (a, i) => m.cyl(0.3, 0.3, 0.03, { p: [Math.sin(a) * 0.56, 0.004 + (i % 2) * 0.002, Math.cos(a) * 0.56], c: i % 2 ? f[0] : f[1], seg: 14 }));
    m.cyl(0.3, 0.3, 0.03, { p: [0, 0.012, 0], c: 0xffd23a, seg: 16 });
    m.cyl(0.16, 0.16, 0.03, { p: [0, 0.016, 0], c: 0xd8902a, seg: 12 });
  },
};

/* ---------- 公共构件 ---------- */
function bed(m, w, d, c) {
  const f = FABRICS[c % 6];
  const L = d - 0.1;
  m.rbox(w + 0.06, 0.3, L, 0.03, { c: W.woodD, c2: W.wood });
  m.rbox(w - 0.06, 0.2, L - 0.1, 0.06, { p: [0, 0.3, 0.03], c: 0xfff6ec });
  m.rbox(w - 0.02, 0.14, L * 0.62, 0.05, { p: [0, 0.4, L * 0.2], c: f[0], c2: f[1] });
  m.rbox(w + 0.06, 0.95, 0.1, 0.03, { p: [0, 0, -L / 2 + 0.03], c: W.wood, c2: W.woodL });
  m.rbox(w + 0.06, 0.5, 0.1, 0.03, { p: [0, 0, L / 2 - 0.04], c: W.wood });
  const nP = w > 1.2 ? 2 : 1;
  for (let i = 0; i < nP; i++) m.rbox((w - 0.2) / nP - 0.06, 0.12, 0.34, 0.05, { p: [(i - (nP - 1) / 2) * (w / nP), 0.46, -L / 2 + 0.3], c: 0xffffff, r: [0.15, 0, 0] });
}
function sofa(m, n, c) {
  const f = FABRICS[c % 6];
  const w = n * 0.95;
  m.rbox(w, 0.3, 0.88, 0.06, { c: f[1] });
  for (let i = 0; i < n; i++) m.rbox(w / n - 0.06, 0.18, 0.62, 0.07, { p: [(i - (n - 1) / 2) * (w / n), 0.3, 0.1], c: f[0] });
  m.rbox(w, 0.62, 0.24, 0.08, { p: [0, 0.28, -0.32], c: f[0] });
  [-1, 1].forEach((s) => m.rbox(0.18, 0.44, 0.84, 0.07, { p: [s * (w / 2 - 0.09), 0.26, 0.0], c: f[0] }));
  [-1, 1].forEach((s) => m.rbox(0.28, 0.28, 0.1, 0.05, { p: [s * (w / 2 - 0.42), 0.55, -0.1], r: [-0.3, s * 0.3, 0], c: mix(f[0], 0xffffff, 0.45) }));
  [-1, 1].forEach((s) => [-1, 1].forEach((z) => m.cyl(0.035, 0.03, 0.1, { p: [s * (w / 2 - 0.1), 0, z * 0.36], c: W.woodD, seg: 5 })));
}
function table(m, w, d, h) {
  m.rbox(w, 0.07, d, 0.03, { p: [0, h - 0.07, 0], c: W.wood, c2: W.woodL });
  m.box(w - 0.2, 0.08, d - 0.2, { p: [0, h - 0.15, 0], c: W.woodD });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => m.cyl(0.05, 0.04, h - 0.07, { p: [x * (w / 2 - 0.1), 0, z * (d / 2 - 0.1)], c: W.woodD, seg: 6 }));
  m.box(0.5, 0.02, 0.5, { p: [0, h, 0], c: 0xfff6dc });
  m.cyl(0.11, 0.09, 0.1, { p: [0, h + 0.02, 0], c: 0xe8dcc0, seg: 8 });
  m.around(5, (a) => m.leaf(0.14, 0.05, { p: [0, h + 0.12, 0], r: [0.7, a, 0], c: 0x4a9a3a, seg: 2 }));
  m.sphere(0.04, { p: [0, h + 0.25, 0], c: 0xff6a8a, seg: 5 });
}
function shelf(m, w, h, rows) {
  m.rbox(w, h, 0.42, 0.03, { c: W.wood, c2: W.woodL });
  const rng = mulberry32(w * 100 + rows);
  const bookCols = [0xe8484a, 0x4a90d9, 0x6ab04a, 0xf0b93a, 0x9a6ae0, 0xf08aa8, 0x2a5a4a, 0x8a4a2a];
  for (let r = 0; r < rows; r++) {
    const y = 0.1 + r * ((h - 0.2) / rows);
    m.box(w - 0.1, 0.05, 0.4, { p: [0, y, 0.01], c: W.woodD });
    let x = -w / 2 + 0.1;
    while (x < w / 2 - 0.16) {
      const bw = 0.06 + rng() * 0.06, bh = 0.25 + rng() * 0.12;
      if (rng() < 0.12) { x += 0.14; continue; }
      m.box(bw, bh, 0.28, { p: [x + bw / 2, y + 0.03, 0.04], c: bookCols[Math.floor(rng() * 8)], r: [0, 0, rng() < 0.05 ? 0.3 : 0] });
      x += bw + 0.005;
    }
  }
  m.box(w + 0.05, 0.05, 0.46, { p: [0, h, 0], c: W.woodD });
}
function counter(m, sink) {
  m.rbox(0.92, 0.85, 0.7, 0.03, { c: 0xf0e2c0, c2: 0xfff6dc });
  m.rbox(0.98, 0.06, 0.76, 0.02, { p: [0, 0.85, 0], c: 0x8a7a6a, c2: 0xb0a090 });
  m.rbox(0.36, 0.55, 0.03, 0.01, { p: [-0.22, 0.12, 0.36], c: 0xe8d8b0 }); m.rbox(0.36, 0.55, 0.03, 0.01, { p: [0.22, 0.12, 0.36], c: 0xe8d8b0 });
  [-0.1, 0.1].forEach((x) => m.sphere(0.022, { p: [x, 0.42, 0.39], c: 0xd8b030, seg: 5 }));
  if (sink) {
    m.rbox(0.5, 0.04, 0.4, 0.02, { p: [0, 0.9, 0.02], c: 0xb0bac4 });
    m.cyl(0.03, 0.03, 0.22, { p: [0, 0.9, -0.22], c: 0xc4c9d2, seg: 6 });
    m.tube([[0, 1.12, -0.22], [0, 1.2, -0.12], [0, 1.1, -0.02]], 0.02, { c: 0xc4c9d2, seg: 5, tseg: 6 });
  } else {
    m.cyl(0.13, 0.11, 0.07, { p: [-0.2, 0.9, 0], c: 0xe8e0d0, seg: 10 });
    m.box(0.3, 0.03, 0.2, { p: [0.15, 0.9, 0], c: 0xc8783a });
  }
}
function frame(m, w, h, inner) {
  m.rbox(w, h, 0.06, 0.02, { p: [0, 0, 0.03], mid: true, c: W.wood, c2: W.woodL });
  const sub = new Model();
  inner(sub);
  m.addModel(sub, { p: [0, 0, 0.065] });
}
function windowItem(m, w, h, c) {
  const f = FABRICS[c % 6];
  m.rbox(w + 0.14, h + 0.14, 0.1, 0.03, { p: [0, 0, 0.05], mid: true, c: W.white });
  m.box(w, h, 0.05, { p: [0, 0, 0.09], mid: true, c: 0xbfe6f4, c2: 0xe8f8ff, glow: true });
  const nx = w > 1.3 ? 3 : 2;
  for (let i = 1; i < nx; i++) m.box(0.04, h, 0.06, { p: [-w / 2 + (i * w) / nx, 0, 0.1], mid: true, c: W.white });
  m.box(w, 0.04, 0.06, { p: [0, 0, 0.1], mid: true, c: W.white });
  m.rbox(w + 0.3, 0.06, 0.2, 0.02, { p: [0, -h / 2 - 0.06, 0.13], mid: true, c: W.woodL });
  // 窗帘
  [-1, 1].forEach((s) => {
    m.box(w * 0.28, h + 0.16, 0.06, { p: [s * (w / 2 - w * 0.06), 0.02, 0.15], mid: true, c: f[0], c2: f[1] });
    m.around(3, (a, i) => m.box(0.02, h + 0.12, 0.04, { p: [s * (w / 2 - w * 0.06) + (i - 1) * w * 0.07, 0.02, 0.19], mid: true, c: f[1] }));
    m.sphere(0.045, { p: [s * (w * 0.32), -0.05, 0.19], c: 0xffe066, seg: 6 });
  });
  m.cyl(0.02, 0.02, w + 0.3, { p: [0, h / 2 + 0.12, 0.17], r: [0, 0, Math.PI / 2], mid: true, c: 0xd8b030, seg: 6 });
}

registerModels('furn', (id, c = 0) => {
  const m = new Model();
  const v = +c;
  if (RUGS[id]) RUGS[id](m, v);
  else (F[id] || F.stool)(m, v);
  return { model: m, mat: 'solid', shadow: !RUGS[id] };
});
export const isRug = (id) => !!RUGS[id];

export function galleryScene({ addModel }) {
  let x = 0, z = 0;
  Object.values(FURN).forEach((d) => {
    const w = d.layer === 'wall' ? d.w : d.w;
    const mm = addModel(`furn:${d.id}:${d.colors ? 1 : 0}`, x + w / 2, z + (d.layer === 'wall' ? 0 : d.d / 2));
    if (d.layer === 'wall') mm.position.y = d.y;
    if (d.layer === 'ceiling') mm.position.y = 2.6;
    x += w + 0.7;
    if (x > 22) { x = 0; z += 3.2; }
  });
  return '家具';
}
