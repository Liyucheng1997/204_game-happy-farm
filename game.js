/* ============================================================
   开心农场 · Happy Farm  —  2.5D 等距卡通农场
   纯 Canvas 程序化绘制,无任何外部素材
   ============================================================ */
'use strict';

/* ---------------- 常量 ---------------- */
const COLS = 5, ROWS = 4;              // 田地网格
const TW = 120, TH = 60;               // 等距菱形尺寸
const TW2 = TW / 2, TH2 = TH / 2;
const PLOT_W = 54, PLOT_H = 27;        // 土块菱形半宽/半高
const SAVE_KEY = 'happy-farm-save-v2';
const MOIST_DECAY = 1 / 120;           // 湿度每秒衰减
const DRY_LINE = 0.25;                 // 低于此值算干旱
const WEED_CHANCE = 0.0045;            // 每秒长草概率
const PEST_CHANCE = 0.0032;            // 每秒生虫概率

/* ---------------- 作物图鉴 ----------------
   grow: 成熟耗时(秒)  cost: 种子价  sell: 出售价  xp: 收获经验  unlock: 解锁等级 */
const CROPS = {
  radish:     { name: '萝卜', unlock: 1, cost: 10,  sell: 24,  xp: 6,  grow: 60,
                leaf: '#4da32f', flower: '#fff3f3' },
  strawberry: { name: '草莓', unlock: 2, cost: 25,  sell: 56,  xp: 10, grow: 100,
                leaf: '#2e8b2e', flower: '#ffffff' },
  corn:       { name: '玉米', unlock: 3, cost: 45,  sell: 100, xp: 16, grow: 150,
                leaf: '#57a832', flower: '#f7e78e' },
  tomato:     { name: '番茄', unlock: 4, cost: 70,  sell: 158, xp: 24, grow: 210,
                leaf: '#3d8b30', flower: '#fff2ad' },
  eggplant:   { name: '茄子', unlock: 5, cost: 100, sell: 228, xp: 34, grow: 280,
                leaf: '#3f7d34', flower: '#c9a6e8' },
  pumpkin:    { name: '南瓜', unlock: 6, cost: 150, sell: 345, xp: 48, grow: 360,
                leaf: '#4a8f2e', flower: '#ffd76e' },
  watermelon: { name: '西瓜', unlock: 7, cost: 220, sell: 505, xp: 66, grow: 460,
                leaf: '#3c8b3c', flower: '#fff0b8' },
  grape:      { name: '葡萄', unlock: 8, cost: 320, sell: 730, xp: 90, grow: 600,
                leaf: '#4a7d2f', flower: '#e8d9f5' },
};
const CROP_KEYS = Object.keys(CROPS);

/* ---------------- 游戏状态 ---------------- */
let state = null;

function newState() {
  const plots = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    plots.push({
      c, r,
      unlocked: (r >= 1 && r <= 2 && c >= 1 && c <= 3),   // 初始 6 块地
      crop: null, progress: 0, moisture: 1,
      weed: false, pest: false,
      seed: Math.random() * 1000 | 0,
    });
  }
  return { coins: 100, level: 1, xp: 0, plots, savedAt: Date.now(), sound: true };
}

function xpNeed(lv) { return Math.round(40 * Math.pow(lv, 1.5)); }
function unlockedCount() { return state.plots.filter(p => p.unlocked).length; }
function plotUnlockCost() {
  const extra = unlockedCount() - 6;                       // 已额外开垦数
  return Math.round(120 * Math.pow(1.28, extra) / 10) * 10;
}
function cropStage(p) {
  if (!p.crop) return -1;
  const g = CROPS[p.crop].grow;
  return Math.min(4, Math.floor(p.progress / g * 4 + 1e-9));
}
function isMature(p) { return p.crop && p.progress >= CROPS[p.crop].grow; }
function isExpandable(p) {   // 荒地是否与已开垦土地相邻(可购买)
  return [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dc, dr]) => {
    const c = p.c + dc, r = p.r + dr;
    return c >= 0 && c < COLS && r >= 0 && r < ROWS && state.plots[r * COLS + c].unlocked;
  });
}

/* ---------------- 存档 ---------------- */
function save() {
  state.savedAt = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {}
}
function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s.plots || s.plots.length !== COLS * ROWS) return null;
    return s;
  } catch (e) { return null; }
}
/* 离线期间的粗略生长结算 */
function applyOffline(s) {
  let dt = (Date.now() - (s.savedAt || Date.now())) / 1000;
  if (dt < 10) return;
  dt = Math.min(dt, 6 * 3600);
  let grew = false;
  for (const p of s.plots) {
    if (!p.crop) continue;
    p.moisture = Math.max(0, p.moisture - dt * MOIST_DECAY);
    if (!isMature(p) && !p.weed && !p.pest) {
      p.progress = Math.min(CROPS[p.crop].grow, p.progress + dt * 0.7);
      grew = true;
    }
    if (!isMature(p) && cropStage(p) >= 1) {
      if (Math.random() < Math.min(0.45, dt / 600 * 0.15)) p.weed = true;
      if (Math.random() < Math.min(0.35, dt / 600 * 0.10)) p.pest = true;
    }
  }
  if (grew) setTimeout(() => toast('🌙 离开期间,作物悄悄长大了~'), 600);
}

/* ---------------- 画布与镜头 ---------------- */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.style.touchAction = 'none';
let DPR = 1, VW = 0, VH = 0;
const cam = { scale: 1, ox: 0, oy: 0 };
let bgCanvas = null;                                   // 预渲染背景

function tileCenter(c, r) { return { x: (c - r) * TW2, y: (c + r) * TH2 }; }

function layout() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  VW = window.innerWidth; VH = window.innerHeight;
  canvas.width = VW * DPR; canvas.height = VH * DPR;
  canvas.style.width = VW + 'px'; canvas.style.height = VH + 'px';

  // 田地世界包围盒
  const minX = tileCenter(0, ROWS - 1).x - TW2, maxX = tileCenter(COLS - 1, 0).x + TW2;
  const minY = -TH2, maxY = tileCenter(COLS - 1, ROWS - 1).y + TH2;
  const padX = 230, padTop = 260, padBot = 190;
  cam.scale = Math.min((VW) / (maxX - minX + padX * 2), (VH) / (maxY - minY + padTop + padBot));
  cam.scale = Math.max(0.5, Math.min(1.7, cam.scale));
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2 + (padTop - padBot) / 2 * 0.4;
  cam.ox = VW / 2 - cx * cam.scale;
  cam.oy = VH / 2 - cy * cam.scale + 20;
  renderBackground();
}
window.addEventListener('resize', layout);

function worldToScreen(x, y) { return { x: x * cam.scale + cam.ox, y: y * cam.scale + cam.oy }; }
function screenToWorld(x, y) { return { x: (x - cam.ox) / cam.scale, y: (y - cam.oy) / cam.scale }; }
function pickPlot(sx, sy) {
  const w = screenToWorld(sx, sy);
  // 支持点击到作物身体:向下探几次
  for (const dy of [0, 20, 40, 60]) {
    const wx = w.x, wy = w.y + dy;
    const c = Math.round((wx / TW2 + wy / TH2) / 2);
    const r = Math.round((wy / TH2 - wx / TW2) / 2);
    if (c >= 0 && c < COLS && r >= 0 && r < ROWS) {
      const ce = tileCenter(c, r);
      if (Math.abs(wx - ce.x) / PLOT_W + Math.abs(wy - ce.y) / PLOT_H <= 1.25) {
        return state.plots[r * COLS + c];
      }
    }
  }
  return null;
}

/* ---------------- 随机工具 ---------------- */
function srand(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646;
  return () => (s = s * 16807 % 2147483647) / 2147483647; }

/* ============================================================
   背景(草地、栅栏、树、木牌等)—— 预渲染
   ============================================================ */
function renderBackground() {
  bgCanvas = document.createElement('canvas');
  bgCanvas.width = VW * DPR; bgCanvas.height = VH * DPR;
  const g = bgCanvas.getContext('2d');
  g.setTransform(DPR, 0, 0, DPR, 0, 0);

  // ---- 草地底色 ----
  const grad = g.createLinearGradient(0, 0, 0, VH);
  grad.addColorStop(0, '#9ed964');
  grad.addColorStop(0.5, '#7ec850');
  grad.addColorStop(1, '#63b03c');
  g.fillStyle = grad; g.fillRect(0, 0, VW, VH);

  const rnd = srand(20260710);
  // 光斑
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `rgba(255,255,210,${0.03 + rnd() * 0.05})`;
    g.beginPath();
    g.ellipse(rnd() * VW, rnd() * VH, 60 + rnd() * 160, 30 + rnd() * 70, rnd(), 0, Math.PI * 2);
    g.fill();
  }
  // 草丛
  for (let i = 0; i < Math.min(260, VW * VH / 4500); i++) {
    const x = rnd() * VW, y = rnd() * VH, s = 0.6 + rnd() * 0.9;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(70,140,40,.5)' : 'rgba(150,210,90,.6)';
    g.lineWidth = 1.6 * s; g.lineCap = 'round';
    for (let b = -1; b <= 1; b++) {
      g.beginPath(); g.moveTo(x + b * 3 * s, y);
      g.quadraticCurveTo(x + b * 5 * s, y - 5 * s, x + b * 7 * s, y - 9 * s);
      g.stroke();
    }
  }
  // 小花
  for (let i = 0; i < Math.min(60, VW * VH / 22000); i++) {
    const x = rnd() * VW, y = rnd() * VH, s = 0.7 + rnd() * 0.7;
    const col = ['#fff7fa', '#ffd9e8', '#fff3b0', '#d9ecff'][rnd() * 4 | 0];
    g.fillStyle = col;
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2;
      g.beginPath(); g.ellipse(x + Math.cos(a) * 3 * s, y + Math.sin(a) * 3 * s, 2.2 * s, 2.2 * s, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#f5b53f';
    g.beginPath(); g.arc(x, y, 1.8 * s, 0, Math.PI * 2); g.fill();
  }

  // ---- 世界坐标装饰 ----
  g.save();
  g.translate(cam.ox, cam.oy); g.scale(cam.scale, cam.scale);

  // 田地外圈的浅色泥土台(承托整片田)
  const pad = 26;
  const top = tileCenter(0, 0), right = tileCenter(COLS - 1, 0),
        bottom = tileCenter(COLS - 1, ROWS - 1), left = tileCenter(0, ROWS - 1);
  g.fillStyle = '#a8d977';
  g.strokeStyle = 'rgba(90,150,60,.7)'; g.lineWidth = 3;
  g.beginPath();
  g.moveTo(top.x, top.y - TH2 - pad * 0.5);
  g.lineTo(right.x + TW2 + pad, right.y);
  g.lineTo(bottom.x, bottom.y + TH2 + pad * 0.5);
  g.lineTo(left.x - TW2 - pad, left.y);
  g.closePath(); g.fill(); g.stroke();

  drawFence(g);
  drawTree(g, left.x - TW2 - 150, left.y - 70, 1.15, 0);
  drawTree(g, right.x + TW2 + 155, right.y - 55, 0.95, 7);
  drawBush(g, bottom.x + 130, bottom.y + TH2 + 55, 1);
  drawBush(g, left.x - 90, left.y + TH2 + 70, 0.8);
  drawStones(g, right.x + TW2 + 60, bottom.y + 45);
  drawSign(g, top.x - 195, top.y - 108);
  g.restore();
}

function drawFence(g) {
  // 沿田地上方两条边围栅栏
  const post = (x, y) => {
    g.fillStyle = '#8a5a2b';
    g.fillRect(x - 4, y - 34, 8, 36);
    g.fillStyle = '#a8743c';
    g.fillRect(x - 4, y - 34, 3.5, 36);
    g.fillStyle = '#6e4520';
    g.beginPath(); g.moveTo(x - 5, y - 34); g.lineTo(x, y - 41); g.lineTo(x + 5, y - 34); g.closePath(); g.fill();
  };
  const rail = (x1, y1, x2, y2) => {
    g.strokeStyle = '#9c6a33'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x1, y1 - 26); g.lineTo(x2, y2 - 26); g.stroke();
    g.beginPath(); g.moveTo(x1, y1 - 13); g.lineTo(x2, y2 - 13); g.stroke();
  };
  const off = 40;
  // 左上边: 从左角到顶角
  const L = tileCenter(0, ROWS - 1), T = tileCenter(0, 0), R = tileCenter(COLS - 1, 0);
  const l = { x: L.x - TW2 - off, y: L.y - off / 2 }, t1 = { x: T.x - off * 0.2, y: T.y - TH2 - off * 0.72 },
        r = { x: R.x + TW2 + off, y: R.y - off / 2 };
  const N1 = ROWS + 1, N2 = COLS + 1;
  for (let i = 0; i < N1; i++) {
    const k = i / (N1 - 1), x = l.x + (t1.x - l.x) * k, y = l.y + (t1.y - l.y) * k;
    if (i > 0) rail(l.x + (t1.x - l.x) * (i - 1) / (N1 - 1), l.y + (t1.y - l.y) * (i - 1) / (N1 - 1), x, y);
  }
  for (let i = 0; i < N2; i++) {
    const k = i / (N2 - 1), x = t1.x + (r.x - t1.x) * k, y = t1.y + (r.y - t1.y) * k;
    if (i > 0) rail(t1.x + (r.x - t1.x) * (i - 1) / (N2 - 1), t1.y + (r.y - t1.y) * (i - 1) / (N2 - 1), x, y);
  }
  for (let i = 0; i < N1; i++) post(l.x + (t1.x - l.x) * i / (N1 - 1), l.y + (t1.y - l.y) * i / (N1 - 1));
  for (let i = 1; i < N2; i++) post(t1.x + (r.x - t1.x) * i / (N2 - 1), t1.y + (r.y - t1.y) * i / (N2 - 1));
}

function drawTree(g, x, y, s, seed) {
  const rnd = srand(seed + 3);
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = 'rgba(40,80,20,.25)';
  g.beginPath(); g.ellipse(0, 6, 52, 15, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#8a5a2b';
  g.beginPath();
  g.moveTo(-9, 4); g.quadraticCurveTo(-6, -40, -3, -62);
  g.lineTo(6, -62); g.quadraticCurveTo(8, -38, 11, 4); g.closePath(); g.fill();
  g.strokeStyle = '#8a5a2b'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, -40); g.quadraticCurveTo(-18, -52, -30, -66); g.stroke();
  g.beginPath(); g.moveTo(2, -50); g.quadraticCurveTo(16, -60, 26, -72); g.stroke();
  const blob = (bx, by, br, col) => {
    g.fillStyle = col; g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill();
  };
  blob(-32, -80, 30, '#4a9032'); blob(30, -84, 28, '#4a9032'); blob(0, -104, 34, '#559e3a');
  blob(-14, -78, 26, '#63ad46'); blob(16, -76, 24, '#63ad46'); blob(0, -96, 26, '#78c257');
  // 果子
  g.fillStyle = '#e8574a';
  for (let i = 0; i < 5; i++) {
    g.beginPath(); g.arc(-30 + rnd() * 60, -110 + rnd() * 38, 4.2, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

function drawBush(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = 'rgba(40,80,20,.22)';
  g.beginPath(); g.ellipse(0, 5, 34, 9, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#4f9636';
  g.beginPath(); g.arc(-16, -8, 16, 0, Math.PI * 2); g.arc(14, -7, 14, 0, Math.PI * 2); g.arc(0, -16, 17, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#68b34a';
  g.beginPath(); g.arc(-8, -12, 12, 0, Math.PI * 2); g.arc(10, -12, 10, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f2c94c';
  [[-18, -6], [4, -20], [16, -4]].forEach(([fx, fy]) => { g.beginPath(); g.arc(fx, fy, 3, 0, Math.PI * 2); g.fill(); });
  g.restore();
}

function drawStones(g, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(40,80,20,.2)';
  g.beginPath(); g.ellipse(0, 8, 34, 8, 0, 0, Math.PI * 2); g.fill();
  const st = (sx, sy, r, col) => {
    g.fillStyle = col; g.beginPath();
    g.ellipse(sx, sy, r, r * 0.75, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.3)';
    g.beginPath(); g.ellipse(sx - r * 0.25, sy - r * 0.3, r * 0.45, r * 0.3, -0.4, 0, Math.PI * 2); g.fill();
  };
  st(-14, 0, 15, '#9aa3a8'); st(12, 4, 11, '#aab4ba'); st(2, -8, 8, '#8d979c');
  g.restore();
}

function drawSign(g, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(40,80,20,.25)';
  g.beginPath(); g.ellipse(0, 66, 46, 10, 0, 0, Math.PI * 2); g.fill();
  // 柱子
  g.fillStyle = '#8a5a2b'; g.fillRect(-34, -6, 10, 72); g.fillRect(24, -6, 10, 72);
  g.fillStyle = '#a8743c'; g.fillRect(-34, -6, 4, 72); g.fillRect(24, -6, 4, 72);
  // 牌面
  const b = (bx, by, bw, bh) => { g.beginPath();
    g.moveTo(bx + 8, by); g.lineTo(bx + bw - 8, by);
    g.quadraticCurveTo(bx + bw, by, bx + bw, by + 8); g.lineTo(bx + bw, by + bh - 8);
    g.quadraticCurveTo(bx + bw, by + bh, bx + bw - 8, by + bh); g.lineTo(bx + 8, by + bh);
    g.quadraticCurveTo(bx, by + bh, bx, by + bh - 8); g.lineTo(bx, by + 8);
    g.quadraticCurveTo(bx, by, bx + 8, by); g.closePath(); };
  g.fillStyle = '#6e4520'; b(-58, -34, 116, 58); g.fill();
  g.fillStyle = '#d9a45a'; b(-53, -29, 106, 48); g.fill();
  g.strokeStyle = 'rgba(110,69,32,.5)'; g.lineWidth = 1.5;
  for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(-53, -29 + i * 16); g.lineTo(53, -29 + i * 16); g.stroke(); }
  g.fillStyle = '#5a3a10';
  g.font = '900 26px "Microsoft YaHei", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('开心农场', 0, -4);
  // 顶上的小草帽装饰
  g.fillStyle = '#f2c94c';
  g.beginPath(); g.ellipse(38, -38, 16, 6, 0.15, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(38, -42, 8, 6, 0.15, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#d4820a'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(38, -40, 9, 4, 0.15, 0, Math.PI * 2); g.stroke();
  g.restore();
}

/* ============================================================
   土地绘制
   ============================================================ */
function diamond(g, x, y, hw, hh) {
  g.beginPath();
  g.moveTo(x, y - hh); g.lineTo(x + hw, y); g.lineTo(x, y + hh); g.lineTo(x - hw, y);
  g.closePath();
}

function drawPlot(g, p, t, hovered) {
  const { x, y } = tileCenter(p.c, p.r);

  if (!p.unlocked) {           // ---- 荒地 ----
    const canBuy = isExpandable(p);
    g.save();
    diamond(g, x, y, PLOT_W, PLOT_H);
    g.fillStyle = canBuy ? '#8fbf5e' : '#87b458'; g.fill();
    if (canBuy || hovered) {
      g.strokeStyle = hovered ? '#fff2ad' : 'rgba(90,140,50,.75)';
      g.lineWidth = hovered ? 3 : 2;
      g.setLineDash([7, 5]); g.stroke(); g.setLineDash([]);
    }
    const rnd = srand(p.seed + 5);
    g.strokeStyle = 'rgba(80,130,45,.8)'; g.lineWidth = 1.6; g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const gx = x + (rnd() - 0.5) * PLOT_W * 1.2, gy = y + (rnd() - 0.5) * PLOT_H * 1.2;
      g.beginPath(); g.moveTo(gx, gy); g.quadraticCurveTo(gx + 2, gy - 5, gx + 4, gy - 8); g.stroke();
      g.beginPath(); g.moveTo(gx, gy); g.quadraticCurveTo(gx - 2, gy - 5, gx - 4, gy - 8); g.stroke();
    }
    if (canBuy) {
      // 开垦小木牌(仅相邻可买的荒地显示)
      g.translate(x, y + 6);
      const s = hovered ? 0.95 : 0.8;
      g.scale(s, s);
      g.fillStyle = '#8a5a2b'; g.fillRect(-2.5, -18, 5, 20);
      g.fillStyle = '#6e4520'; g.fillRect(-26, -47, 52, 33);
      g.fillStyle = '#d9a45a'; g.fillRect(-23, -44, 46, 27);
      g.fillStyle = '#5a3a10'; g.font = '900 11px "Microsoft YaHei"';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('开 垦', 0, -37.5);
      // 手绘小金币 + 价格
      g.fillStyle = '#f2c94c';
      g.beginPath(); g.arc(-13, -24.5, 4.6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#c8930a'; g.lineWidth = 1.3;
      g.beginPath(); g.arc(-13, -24.5, 3, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#5a3a10';
      g.textAlign = 'left';
      g.fillText(String(plotUnlockCost()), -6, -24.5);
    }
    g.restore();
    return;
  }

  // ---- 已开垦土地 ----
  g.save();
  // 侧立面(厚度)
  g.fillStyle = '#7a4e22';
  g.beginPath();
  g.moveTo(x - PLOT_W, y); g.lineTo(x, y + PLOT_H); g.lineTo(x + PLOT_W, y);
  g.lineTo(x + PLOT_W, y + 7); g.lineTo(x, y + PLOT_H + 7); g.lineTo(x - PLOT_W, y + 7);
  g.closePath(); g.fill();

  // 土面
  const wet = p.moisture > 0.5, dry = p.moisture < DRY_LINE;
  diamond(g, x, y, PLOT_W, PLOT_H);
  g.fillStyle = dry ? '#c29a5f' : (wet ? '#8a5a2e' : '#a5713a');
  g.fill();
  g.strokeStyle = '#6e4017'; g.lineWidth = 2.5; g.stroke();

  // 田垄(顺着菱形方向的条纹)
  g.save();
  diamond(g, x, y, PLOT_W - 4, PLOT_H - 2); g.clip();
  g.strokeStyle = dry ? 'rgba(120,80,35,.5)' : 'rgba(60,35,10,.4)';
  g.lineWidth = 4;
  for (let i = -2; i <= 2; i++) {
    const oxx = i * 17;
    g.beginPath();
    g.moveTo(x - PLOT_W + oxx, y + oxx * PLOT_H / PLOT_W - 14);
    g.lineTo(x + oxx + 14, y + PLOT_H * (oxx / PLOT_W) + PLOT_H - 14 * PLOT_H / PLOT_W - 7);
    g.stroke();
  }
  // 湿润高光
  if (wet) {
    g.fillStyle = 'rgba(70,110,160,.14)';
    diamond(g, x, y, PLOT_W - 4, PLOT_H - 2); g.fill();
  }
  if (dry) {
    // 干裂纹
    const rnd = srand(p.seed + 9);
    g.strokeStyle = 'rgba(120,80,35,.55)'; g.lineWidth = 1.3;
    for (let i = 0; i < 4; i++) {
      const cx = x + (rnd() - 0.5) * PLOT_W, cy = y + (rnd() - 0.5) * PLOT_H;
      g.beginPath(); g.moveTo(cx - 8, cy);
      g.lineTo(cx - 2, cy + (rnd() - 0.5) * 5); g.lineTo(cx + 4, cy + (rnd() - 0.5) * 5); g.lineTo(cx + 9, cy);
      g.stroke();
    }
  }
  g.restore();

  // 悬停高亮
  if (hovered) {
    diamond(g, x, y, PLOT_W, PLOT_H);
    g.strokeStyle = 'rgba(255,245,180,.95)'; g.lineWidth = 3; g.stroke();
    diamond(g, x, y, PLOT_W, PLOT_H);
    g.fillStyle = 'rgba(255,245,180,.12)'; g.fill();
  }
  g.restore();
}

/* ============================================================
   作物绘制(锚点 = 土地中心,向上生长)
   ============================================================ */
function drawLeafShape(g, len, w, color, darker) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.35, -w, len, -w * 0.15);
  g.quadraticCurveTo(len * 0.4, w * 0.55, 0, 0);
  g.closePath(); g.fill();
  if (darker) {
    g.strokeStyle = darker; g.lineWidth = 1;
    g.beginPath(); g.moveTo(2, -1); g.quadraticCurveTo(len * 0.5, -w * 0.45, len * 0.92, -w * 0.16); g.stroke();
  }
}
function leafAt(g, x, y, len, w, ang, color, darker) {
  g.save(); g.translate(x, y); g.rotate(ang); drawLeafShape(g, len, w, color, darker); g.restore();
}
function shade(hex, f) {   // 简单调明暗
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, ((n >> 16) & 255) * f | 0));
  const gg = Math.min(255, Math.max(0, ((n >> 8) & 255) * f | 0));
  const b = Math.min(255, Math.max(0, (n & 255) * f | 0));
  return `rgb(${r},${gg},${b})`;
}

/* ---- 通用生长阶段 0~3 ---- */
function drawStageCommon(g, def, stage, t, seed) {
  const rnd = srand(seed + stage * 13);
  if (stage === 0) {          // 播种:小土包 + 种子
    g.fillStyle = '#8a5a2e';
    g.beginPath(); g.ellipse(0, -2, 15, 7, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f0dfa8';
    for (let i = 0; i < 3; i++) {
      g.beginPath(); g.ellipse(-8 + i * 8, -4 - (i % 2) * 3, 2.4, 1.7, 0.5, 0, Math.PI * 2); g.fill();
    }
    return;
  }
  const leaf = def.leaf, dk = shade(def.leaf, 0.72);
  if (stage === 1) {          // 发芽
    g.strokeStyle = dk; g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(1, -8, 0, -14); g.stroke();
    leafAt(g, 0, -13, 13, 6, -2.6, leaf, dk);
    leafAt(g, 0, -13, 13, 6, -0.55, shade(leaf, 1.15), dk);
    return;
  }
  const s = stage === 2 ? 0.72 : 1;   // 阶段3更大且带花
  g.strokeStyle = dk; g.lineWidth = 3.4 * s; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(2 * s, -22 * s, 0, -42 * s); g.stroke();
  const L = [[-4, -0.35, 24], [-14, -0.9, 22], [-26, -0.15, 26], [-34, -1.0, 20], [-40, -0.55, 18]];
  for (let i = 0; i < L.length; i++) {
    const [yy, aa, ll] = L[i];
    const side = i % 2 === 0 ? 1 : -1;
    leafAt(g, 0, yy * s, ll * s, 9 * s, side === 1 ? aa : Math.PI - aa, i % 2 ? leaf : shade(leaf, 1.12), dk);
  }
  if (stage === 3) {          // 开花
    g.fillStyle = def.flower;
    const F = [[-3, -46], [9, -34], [-11, -30]];
    for (const [fx, fy] of F) {
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * Math.PI * 2 + rnd();
        g.beginPath(); g.ellipse(fx + Math.cos(a) * 3.4, fy + Math.sin(a) * 3.4, 2.6, 2.6, 0, 0, Math.PI * 2); g.fill();
      }
    }
    g.fillStyle = '#f5b53f';
    for (const [fx, fy] of F) { g.beginPath(); g.arc(fx, fy, 2, 0, Math.PI * 2); g.fill(); }
  }
}

/* ---- 成熟形态(每种作物独立绘制) ---- */
const MATURE = {
  radish(g) {
    // 半露的橙红萝卜
    g.fillStyle = '#e86830';
    g.beginPath();
    g.moveTo(-13, -4); g.quadraticCurveTo(-15, -22, 0, -24);
    g.quadraticCurveTo(15, -22, 13, -4); g.quadraticCurveTo(7, 3, 0, 3);
    g.quadraticCurveTo(-7, 3, -13, -4); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.beginPath(); g.ellipse(-5, -16, 4.5, 7, -0.4, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#c24d1d'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(-6, -3); g.quadraticCurveTo(0, -1, 6, -3); g.stroke();
    // 叶
    const leaf = '#4da32f', dk = '#357520';
    leafAt(g, 0, -22, 26, 10, -1.85, leaf, dk);
    leafAt(g, 0, -22, 26, 10, -1.25, shade(leaf, 1.15), dk);
    leafAt(g, 0, -22, 24, 9, -2.5, shade(leaf, 0.9), dk);
    leafAt(g, 0, -22, 22, 9, -0.7, leaf, dk);
  },
  strawberry(g) {
    const leaf = '#2e8b2e', dk = '#1e661e';
    // 低矮叶丛
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI * (0.08 + i / 7 * 0.84);
      leafAt(g, 0, -4, 24 + (i % 2) * 5, 10, a, i % 2 ? leaf : shade(leaf, 1.18), dk);
    }
    // 草莓
    const berry = (x, y, s) => {
      g.save(); g.translate(x, y); g.scale(s, s);
      g.fillStyle = '#e8322f';
      g.beginPath();
      g.moveTo(-7, -6); g.quadraticCurveTo(-8, 0, 0, 7);
      g.quadraticCurveTo(8, 0, 7, -6); g.quadraticCurveTo(0, -11, -7, -6);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,.4)';
      g.beginPath(); g.ellipse(-2.5, -4, 2, 3, -0.4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffe9a8';
      [[-3, -2], [2, -3], [0, 2], [4, 0]].forEach(([px, py]) => { g.beginPath(); g.arc(px, py, 0.8, 0, Math.PI * 2); g.fill(); });
      g.fillStyle = '#3d9932';
      g.beginPath(); g.moveTo(-4, -8); g.lineTo(0, -5); g.lineTo(4, -8); g.lineTo(0, -10); g.closePath(); g.fill();
      g.restore();
    };
    berry(-22, -2, 1); berry(20, -4, 0.9); berry(-6, 4, 1.1); berry(9, 1, 0.85);
    // 一朵小白花
    g.fillStyle = '#fff';
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2;
      g.beginPath(); g.ellipse(4 + Math.cos(a) * 3, -26 + Math.sin(a) * 3, 2.4, 2.4, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#f5b53f'; g.beginPath(); g.arc(4, -26, 1.8, 0, Math.PI * 2); g.fill();
  },
  corn(g) {
    const dk = '#3a7a1e';
    // 主秆
    g.strokeStyle = '#57a832'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(3, -45, 0, -84); g.stroke();
    // 长叶
    const blade = (y0, dir, len) => {
      g.strokeStyle = dir > 0 ? '#5fb238' : '#4d9a2c'; g.lineWidth = 7; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, y0);
      g.quadraticCurveTo(dir * len * 0.6, y0 - 10, dir * len, y0 + 8);
      g.stroke();
    };
    blade(-18, 1, 34); blade(-30, -1, 38); blade(-46, 1, 32); blade(-58, -1, 28);
    // 玉米棒
    const cob = (x, y, ang) => {
      g.save(); g.translate(x, y); g.rotate(ang);
      g.fillStyle = '#f5c832';
      g.beginPath(); g.ellipse(0, 0, 7.5, 15, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#d9a20e'; g.lineWidth = 1;
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * 3.5, -13); g.lineTo(i * 3.5, 13); g.stroke(); }
      g.fillStyle = '#7cc247';   // 包叶
      g.beginPath(); g.moveTo(-7, 10); g.quadraticCurveTo(-10, -6, -4, -14);
      g.quadraticCurveTo(-9, -2, -3, 12); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(7, 10); g.quadraticCurveTo(10, -6, 4, -14);
      g.quadraticCurveTo(9, -2, 3, 12); g.closePath(); g.fill();
      g.restore();
    };
    cob(-11, -38, -0.35); cob(11, -52, 0.3);
    // 顶穗
    g.strokeStyle = '#e8cd6a'; g.lineWidth = 2.2;
    for (let i = -2; i <= 2; i++) {
      g.beginPath(); g.moveTo(0, -84);
      g.quadraticCurveTo(i * 5, -95, i * 8, -100); g.stroke();
    }
  },
  tomato(g) {
    const dk = '#2c6b22';
    // 支架
    g.strokeStyle = '#8a5a2b'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(4, 0); g.lineTo(2, -72); g.stroke();
    // 主茎与叶
    g.strokeStyle = '#3d8b30'; g.lineWidth = 3.6;
    g.beginPath(); g.moveTo(-2, 0); g.quadraticCurveTo(-5, -35, -1, -66); g.stroke();
    leafAt(g, -3, -22, 24, 10, Math.PI - 0.35, '#3d8b30', dk);
    leafAt(g, -3, -40, 22, 9, -0.5, '#4d9e3c', dk);
    leafAt(g, -2, -58, 20, 9, Math.PI - 0.7, '#3d8b30', dk);
    leafAt(g, -2, -64, 18, 8, -1.2, '#4d9e3c', dk);
    // 番茄串
    const tom = (x, y, r) => {
      g.fillStyle = '#e8402f';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.4)';
      g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.35, r * 0.35, r * 0.25, -0.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3d9932';
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * Math.PI * 2;
        g.beginPath(); g.ellipse(x + Math.cos(a) * 2.2, y - r + Math.sin(a) * 1.4, 2.6, 1.1, a, 0, Math.PI * 2); g.fill();
      }
    };
    tom(-14, -30, 8); tom(-19, -46, 7); tom(9, -38, 8.5); tom(13, -24, 7); tom(-2, -18, 7.5);
  },
  eggplant(g) {
    const dk = '#2c5c24';
    g.strokeStyle = '#3f7d34'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(3, -28, 0, -52); g.stroke();
    leafAt(g, 0, -26, 30, 13, Math.PI - 0.4, '#3f7d34', dk);
    leafAt(g, 0, -38, 28, 12, -0.45, '#4f9440', dk);
    leafAt(g, 0, -50, 24, 11, Math.PI - 0.9, '#3f7d34', dk);
    leafAt(g, 0, -50, 24, 11, -0.9, '#4f9440', dk);
    const egg = (x, y, ang, s) => {
      g.save(); g.translate(x, y); g.rotate(ang); g.scale(s, s);
      const grd = g.createLinearGradient(-8, 0, 8, 0);
      grd.addColorStop(0, '#7a3ba8'); grd.addColorStop(0.5, '#5c2a86'); grd.addColorStop(1, '#431e66');
      g.fillStyle = grd;
      g.beginPath();
      g.moveTo(0, -12);
      g.bezierCurveTo(7, -10, 10, 2, 8, 12);
      g.quadraticCurveTo(4, 20, 0, 20);
      g.quadraticCurveTo(-4, 20, -8, 12);
      g.bezierCurveTo(-10, 2, -7, -10, 0, -12);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.beginPath(); g.ellipse(-3, 4, 2.5, 8, 0.1, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3d8b30';   // 萼
      g.beginPath(); g.moveTo(-6, -9); g.lineTo(0, -4); g.lineTo(6, -9); g.lineTo(3, -13); g.lineTo(0, -10); g.lineTo(-3, -13);
      g.closePath(); g.fill();
      g.strokeStyle = '#3d8b30'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, -12); g.quadraticCurveTo(1, -17, -2, -20); g.stroke();
      g.restore();
    };
    egg(-16, -20, 0.35, 1); egg(15, -26, -0.3, 0.92); egg(0, -10, 0.05, 1.05);
  },
  pumpkin(g) {
    const dk = '#356b1e';
    // 地面藤蔓
    g.strokeStyle = '#4a8f2e'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-38, 2); g.quadraticCurveTo(-10, -14, 18, -2); g.quadraticCurveTo(34, 5, 42, -4); g.stroke();
    g.beginPath(); g.moveTo(30, -3); g.quadraticCurveTo(38, -12, 33, -16); g.quadraticCurveTo(29, -12, 34, -9); g.stroke();
    leafAt(g, -34, -2, 26, 13, -1.9, '#4a8f2e', dk);
    leafAt(g, -12, -8, 28, 14, -1.3, '#5aa53a', dk);
    leafAt(g, 26, -6, 24, 12, -1.7, '#4a8f2e', dk);
    // 大南瓜
    g.save(); g.translate(4, -12);
    g.fillStyle = '#e07818';
    g.beginPath(); g.ellipse(0, 0, 24, 19, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ef8f2c';
    g.beginPath(); g.ellipse(0, 0, 16, 19, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f7a848';
    g.beginPath(); g.ellipse(0, 0, 7, 19, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(160,80,10,.55)'; g.lineWidth = 1.6;
    [[-16, 19], [16, 19], [-7, 19], [7, 19]].forEach(([rx]) => {
      g.beginPath(); g.ellipse(0, 0, Math.abs(rx), 19, 0, -Math.PI / 2, Math.PI / 2, rx < 0); g.stroke();
    });
    g.fillStyle = 'rgba(255,255,255,.28)';
    g.beginPath(); g.ellipse(-9, -8, 6, 4, -0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6e8a2a';
    g.fillRect(-3, -25, 6, 9);
    g.beginPath(); g.ellipse(0, -25, 3.6, 2, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  },
  watermelon(g) {
    const dk = '#2c6b2c';
    g.strokeStyle = '#3c8b3c'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-40, 0); g.quadraticCurveTo(-12, -12, 14, -4); g.quadraticCurveTo(32, 2, 44, -6); g.stroke();
    g.beginPath(); g.moveTo(-28, -4); g.quadraticCurveTo(-34, -14, -28, -17); g.quadraticCurveTo(-25, -12, -30, -9); g.stroke();
    leafAt(g, -36, -2, 24, 12, -1.8, '#3c8b3c', dk);
    leafAt(g, 30, -4, 24, 12, -1.4, '#4d9e4d', dk);
    // 大西瓜
    g.save(); g.translate(2, -12);
    g.fillStyle = '#2f8f3f';
    g.beginPath(); g.ellipse(0, 0, 26, 19, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#1d6b2a'; g.lineWidth = 4.5;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(i * 10, -18);
      g.quadraticCurveTo(i * 13 + 2, 0, i * 10, 18.5);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,.3)';
    g.beginPath(); g.ellipse(-10, -8, 7, 4.5, -0.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#5a7a2a'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(2, -18); g.quadraticCurveTo(6, -24, 12, -24); g.stroke();
    g.restore();
  },
  grape(g) {
    // 木架
    g.strokeStyle = '#8a5a2b'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-26, 0); g.lineTo(-26, -62); g.stroke();
    g.beginPath(); g.moveTo(26, 0); g.lineTo(26, -62); g.stroke();
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(-34, -60); g.lineTo(34, -60); g.stroke();
    g.beginPath(); g.moveTo(-31, -40); g.lineTo(31, -40); g.stroke();
    // 藤与叶
    const dk = '#35611e';
    g.strokeStyle = '#4a7d2f'; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-6, -30, -20, -58); g.stroke();
    g.beginPath(); g.moveTo(0, -20); g.quadraticCurveTo(12, -40, 24, -58); g.stroke();
    leafAt(g, -18, -56, 20, 10, -0.4, '#5a9440', dk);
    leafAt(g, 8, -60, 20, 10, Math.PI + 0.4, '#4a7d2f', dk);
    leafAt(g, 22, -54, 17, 9, -0.9, '#5a9440', dk);
    leafAt(g, -8, -38, 17, 9, Math.PI + 0.7, '#4a7d2f', dk);
    // 葡萄串
    const cluster = (x, y, s) => {
      g.save(); g.translate(x, y); g.scale(s, s);
      const P = [[-6, 0], [0, 0], [6, 0], [-3, 6], [3, 6], [0, 12], [-6, -6], [0, -6], [6, -6]];
      for (const [px, py] of P) {
        g.fillStyle = '#6a3f9e';
        g.beginPath(); g.arc(px, py - 6, 4.4, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,.35)';
        g.beginPath(); g.arc(px - 1.4, py - 7.4, 1.4, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    };
    cluster(-14, -34, 1); cluster(14, -28, 0.9); cluster(2, -46, 0.8);
  },
};

function drawCrop(g, p, t) {
  const stage = cropStage(p);
  if (stage < 0) return;
  const { x, y } = tileCenter(p.c, p.r);
  const sway = stage >= 1 ? Math.sin(t * 1.7 + p.seed) * 0.035 : 0;
  g.save();
  g.translate(x, y);
  // 影子
  if (stage >= 2) {
    g.fillStyle = 'rgba(60,35,10,.25)';
    g.beginPath(); g.ellipse(0, 2, 16 + stage * 4, 5 + stage, 0, 0, Math.PI * 2); g.fill();
  }
  g.rotate(sway);
  if (stage === 4) MATURE[p.crop](g, t);
  else drawStageCommon(g, CROPS[p.crop], stage, t, p.seed);
  g.restore();

  // 成熟金光
  if (isMature(p)) {
    g.save(); g.translate(x, y);
    const tw = t * 2.4 + p.seed;
    for (let i = 0; i < 3; i++) {
      const a = tw + i * 2.1;
      const sx = Math.cos(a) * 30, sy = -46 - Math.sin(a * 0.7) * 16;
      const sc = 0.6 + 0.4 * Math.sin(a * 3);
      if (sc <= 0.15) continue;
      g.fillStyle = `rgba(255,225,110,${0.5 + 0.4 * sc})`;
      g.save(); g.translate(sx, sy); g.scale(sc, sc); g.rotate(a);
      g.beginPath();
      g.moveTo(0, -6); g.quadraticCurveTo(1.4, -1.4, 6, 0); g.quadraticCurveTo(1.4, 1.4, 0, 6);
      g.quadraticCurveTo(-1.4, 1.4, -6, 0); g.quadraticCurveTo(-1.4, -1.4, 0, -6);
      g.closePath(); g.fill();
      g.restore();
    }
    g.restore();
  }

  // 状态气泡(草/虫/干旱)
  const issues = [];
  if (p.weed) issues.push('weed');
  if (p.pest) issues.push('pest');
  if (p.moisture < DRY_LINE && p.crop && !isMature(p)) issues.push('dry');
  if (issues.length) {
    const bob = Math.sin(t * 3.2 + p.seed) * 3;
    let bx = x - (issues.length - 1) * 14;
    for (const iss of issues) {
      drawBubble(g, bx, y - 78 + bob, iss);
      bx += 28;
    }
  }
  // 地面上的杂草与害虫本体
  if (p.weed) drawWeeds(g, x, y, p.seed, t);
  if (p.pest) drawBug(g, x, y, p.seed, t);
}

function drawBubble(g, x, y, kind) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(255,255,255,.95)';
  g.strokeStyle = 'rgba(120,90,40,.8)'; g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-4, 10); g.lineTo(0, 17); g.lineTo(4, 10); g.closePath();
  g.fillStyle = 'rgba(255,255,255,.95)'; g.fill();
  if (kind === 'dry') {
    g.fillStyle = '#3aa0e8';
    g.beginPath(); g.moveTo(0, -7);
    g.quadraticCurveTo(6, 1, 6, 4);
    g.arc(0, 4, 6, 0, Math.PI);
    g.quadraticCurveTo(-6, 1, 0, -7);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.5)';
    g.beginPath(); g.ellipse(-2, 3, 1.6, 2.4, 0.3, 0, Math.PI * 2); g.fill();
  } else if (kind === 'weed') {
    g.strokeStyle = '#4d9a2c'; g.lineWidth = 2.2; g.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      g.beginPath(); g.moveTo(i * 3, 7);
      g.quadraticCurveTo(i * 6, -1, i * 8, -6); g.stroke();
    }
  } else {
    g.fillStyle = '#8a5a2b';
    g.beginPath(); g.ellipse(0, 1, 6, 4.4, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5a3a10';
    g.beginPath(); g.arc(-5, -1, 3, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#5a3a10'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(-6, -3); g.lineTo(-9, -6); g.stroke();
    g.beginPath(); g.moveTo(-4, -4); g.lineTo(-5, -8); g.stroke();
  }
  g.restore();
}

function drawWeeds(g, x, y, seed, t) {
  const rnd = srand(seed + 77);
  g.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const wx = x + (rnd() - 0.5) * PLOT_W * 1.3, wy = y + (rnd() - 0.3) * PLOT_H;
    const sw = Math.sin(t * 2 + i * 2) * 1.5;
    g.strokeStyle = i % 2 ? '#7ab648' : '#5e9c33'; g.lineWidth = 2.2;
    for (let b = -1; b <= 1; b++) {
      g.beginPath(); g.moveTo(wx, wy);
      g.quadraticCurveTo(wx + b * 4, wy - 8, wx + b * 7 + sw, wy - 14);
      g.stroke();
    }
  }
}

function drawBug(g, x, y, seed, t) {
  const a = t * 1.5 + seed;
  const bx = x + Math.cos(a) * 22, by = y - 12 + Math.sin(a * 1.7) * 8;
  g.save(); g.translate(bx, by); g.rotate(Math.sin(a) * 0.4);
  g.fillStyle = 'rgba(200,220,255,.75)';
  const flap = 0.5 + Math.abs(Math.sin(t * 14)) * 0.6;
  g.beginPath(); g.ellipse(-3, -4, 4.5, 2.4 * flap, -0.7, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(3, -4, 4.5, 2.4 * flap, 0.7, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#6e4520';
  g.beginPath(); g.ellipse(0, 0, 5.4, 3.6, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#3f2810';
  g.beginPath(); g.arc(-4.4, -0.6, 2.4, 0, Math.PI * 2); g.fill();
  g.restore();
}

/* ============================================================
   动态装饰:云、蝴蝶
   ============================================================ */
const clouds = [];
for (let i = 0; i < 3; i++) clouds.push({ x: Math.random(), y: 0.04 + Math.random() * 0.14, s: 0.7 + Math.random() * 0.7, v: 0.006 + Math.random() * 0.008 });

function drawClouds(g, t) {
  for (const c of clouds) {
    const x = ((c.x + t * c.v) % 1.3 - 0.15) * VW;
    const y = c.y * VH;
    g.save(); g.translate(x, y); g.scale(c.s, c.s);
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.beginPath();
    g.arc(-30, 0, 18, 0, Math.PI * 2); g.arc(0, -10, 24, 0, Math.PI * 2);
    g.arc(30, 0, 19, 0, Math.PI * 2); g.arc(0, 4, 22, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
}

const butterflies = [
  { seed: 1.3, col: '#f5a3c0', col2: '#e86898' },
  { seed: 4.8, col: '#a3c8f5', col2: '#6898e8' },
];
function drawButterflies(g, t) {
  for (const b of butterflies) {
    const a = t * 0.28 + b.seed;
    const x = Math.cos(a) * 260 + Math.cos(a * 2.3) * 90 + 30;
    const y = Math.sin(a * 1.4) * 130 - 60 + Math.sin(t * 2 + b.seed) * 10;
    g.save(); g.translate(x, y);
    g.rotate(Math.cos(a) * 0.3);
    const flap = Math.abs(Math.sin(t * 9 + b.seed));
    g.fillStyle = b.col;
    g.beginPath(); g.ellipse(-5, -2, 7 * (0.4 + flap * 0.6), 5, -0.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(5, -2, 7 * (0.4 + flap * 0.6), 5, 0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = b.col2;
    g.beginPath(); g.ellipse(-4, 3, 4.5 * (0.4 + flap * 0.6), 3.4, -0.6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(4, 3, 4.5 * (0.4 + flap * 0.6), 3.4, 0.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4a3020';
    g.beginPath(); g.ellipse(0, 0, 1.6, 5, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
}

/* ============================================================
   特效:粒子、飘字
   ============================================================ */
const particles = [], floats = [];
function burst(x, y, colors, n = 14, speed = 90) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8);
    particles.push({
      x, y: y - 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: 0.7 + Math.random() * 0.5, age: 0,
      size: 2.5 + Math.random() * 3.5, color: colors[Math.random() * colors.length | 0],
      grav: 220,
    });
  }
}
function rainDrops(x, y) {
  for (let i = 0; i < 12; i++) {
    particles.push({
      x: x + (Math.random() - 0.5) * PLOT_W * 1.4,
      y: y - 55 - Math.random() * 25,
      vx: 0, vy: 100 + Math.random() * 80,
      life: 0.5 + Math.random() * 0.3, age: 0,
      size: 2 + Math.random() * 1.5, color: '#4aa8e8', grav: 160, drop: true,
    });
  }
}
function addFloat(x, y, text, color) {
  floats.push({ x, y: y - 50, text, color, age: 0, life: 1.3 });
}
function drawEffects(g, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) { particles.splice(i, 1); continue; }
    p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    const k = 1 - p.age / p.life;
    g.globalAlpha = k;
    g.fillStyle = p.color;
    if (p.drop) {
      g.beginPath(); g.ellipse(p.x, p.y, p.size * 0.55, p.size, 0, 0, Math.PI * 2); g.fill();
    } else {
      g.beginPath(); g.arc(p.x, p.y, p.size * k, 0, Math.PI * 2); g.fill();
    }
  }
  g.globalAlpha = 1;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    f.age += dt;
    if (f.age >= f.life) { floats.splice(i, 1); continue; }
    const k = f.age / f.life;
    g.globalAlpha = k < 0.15 ? k / 0.15 : (1 - Math.max(0, (k - 0.6) / 0.4));
    g.font = '900 17px "Microsoft YaHei"';
    g.strokeStyle = 'rgba(60,30,0,.7)'; g.lineWidth = 3.5;
    g.strokeText(f.text, f.x, f.y - k * 44);
    g.fillStyle = f.color;
    g.fillText(f.text, f.x, f.y - k * 44);
  }
  g.globalAlpha = 1;
}

/* ============================================================
   音效(WebAudio 合成)
   ============================================================ */
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type = 'sine', vol = 0.16, delay = 0, slide = 0) {
  if (!state.sound) return;
  const ac = audio(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const o = ac.createOscillator(), gn = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  gn.gain.setValueAtTime(0, t0);
  gn.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gn.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(gn); gn.connect(ac.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
const SFX = {
  plant()   { tone(520, 0.1, 'triangle', 0.18); tone(700, 0.12, 'triangle', 0.14, 0.07); },
  water()   { tone(900, 0.25, 'sine', 0.08, 0, -500); tone(600, 0.2, 'sine', 0.06, 0.08, -300); },
  harvest() { tone(660, 0.1, 'triangle', 0.18); tone(880, 0.12, 'triangle', 0.16, 0.08); tone(1100, 0.16, 'triangle', 0.14, 0.16); },
  coin()    { tone(1320, 0.09, 'square', 0.06); tone(1760, 0.14, 'square', 0.05, 0.06); },
  weed()    { tone(300, 0.08, 'sawtooth', 0.08, 0, 150); tone(420, 0.08, 'sawtooth', 0.06, 0.06, 120); },
  pest()    { tone(200, 0.12, 'square', 0.07, 0, -80); tone(950, 0.06, 'triangle', 0.1, 0.1); },
  shovel()  { tone(160, 0.14, 'sawtooth', 0.1, 0, -60); },
  unlock()  { tone(240, 0.16, 'triangle', 0.16, 0, 60); tone(480, 0.2, 'triangle', 0.14, 0.12); },
  error()   { tone(180, 0.14, 'sawtooth', 0.1); },
  levelup() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.16, i * 0.09)); },
};

/* ============================================================
   游戏逻辑
   ============================================================ */
function tick(dt) {
  for (const p of state.plots) {
    if (!p.unlocked || !p.crop) continue;
    p.moisture = Math.max(0, p.moisture - dt * MOIST_DECAY);
    if (isMature(p)) continue;
    const blocked = p.weed || p.pest;
    if (!blocked) {
      const speed = p.moisture < DRY_LINE ? 0.5 : 1;
      const before = isMature(p);
      p.progress = Math.min(CROPS[p.crop].grow, p.progress + dt * speed);
      if (!before && isMature(p)) SFX.coin();
    }
    if (cropStage(p) >= 1 && !isMature(p)) {
      if (!p.weed && Math.random() < WEED_CHANCE * dt) p.weed = true;
      if (!p.pest && Math.random() < PEST_CHANCE * dt) p.pest = true;
    }
  }
}

function gainXp(n) {
  state.xp += n;
  let leveled = false;
  while (state.xp >= xpNeed(state.level)) {
    state.xp -= xpNeed(state.level);
    state.level++;
    leveled = true;
  }
  if (leveled) {
    SFX.levelup();
    const news = CROP_KEYS.filter(k => CROPS[k].unlock === state.level).map(k => CROPS[k].name);
    toast(`🎉 升到 ${state.level} 级!` + (news.length ? `解锁新种子:${news.join('、')}` : ''));
    burst(VW / 2 / cam.scale - cam.ox / cam.scale, VH / 2 / cam.scale - cam.oy / cam.scale,
      ['#ffd76e', '#7cc832', '#f5a3c0', '#a3c8f5', '#e8574a'], 30, 150);
  }
  updateHud();
}

function harvest(p) {
  const def = CROPS[p.crop];
  const { x, y } = tileCenter(p.c, p.r);
  state.coins += def.sell;
  addFloat(x - 12, y, `+${def.sell}💰`, '#ffe066');
  addFloat(x + 22, y + 14, `+${def.xp}⭐`, '#b9f06a');
  burst(x, y, ['#ffd76e', '#e8574a', '#7cc832', '#fff'], 16);
  p.crop = null; p.progress = 0; p.weed = false; p.pest = false;
  SFX.harvest();
  gainXp(def.xp);
  save();
}

function plant(p, key) {
  const def = CROPS[key];
  if (state.level < def.unlock) { toast(`⛔ ${def.name}需要 ${def.unlock} 级解锁`); SFX.error(); return false; }
  if (state.coins < def.cost) { toast('💸 金币不够啦,先收获点作物吧'); SFX.error(); return false; }
  state.coins -= def.cost;
  p.crop = key; p.progress = 0; p.moisture = 1; p.weed = false; p.pest = false;
  p.seed = Math.random() * 1000 | 0;
  const { x, y } = tileCenter(p.c, p.r);
  addFloat(x, y, `-${def.cost}💰`, '#ffb3a0');
  burst(x, y + 4, ['#8a5a2e', '#a5713a', '#c29a5f'], 8, 50);
  SFX.plant();
  updateHud(); save();
  return true;
}

function waterPlot(p) {
  p.moisture = 1;
  const { x, y } = tileCenter(p.c, p.r);
  rainDrops(x, y);
  SFX.water();
  save();
}

function actOnPlot(p, tool) {
  const { x, y } = tileCenter(p.c, p.r);
  if (!p.unlocked) {
    if (!isExpandable(p)) { toast('🌿 太远啦,先开垦相邻的土地'); return; }
    const cost = plotUnlockCost();
    if (state.coins >= cost) {
      state.coins -= cost; p.unlocked = true;
      addFloat(x, y, `-${cost}💰`, '#ffb3a0');
      burst(x, y, ['#8a5a2e', '#a5713a', '#8fbf5e'], 14, 70);
      toast('🔓 开垦成功!又多了一块地~');
      SFX.unlock(); updateHud(); save();
    } else { toast(`💸 开垦需要 ${cost} 金币`); SFX.error(); }
    return;
  }

  switch (tool) {
    case 'water':
      if (!p.crop && p.moisture >= 0.99) { toast('这块地不需要浇水'); return; }
      if (p.moisture >= 0.99) { toast('土地已经很湿润啦'); return; }
      waterPlot(p); addFloat(x, y, '💧', '#9ad4ff');
      return;
    case 'weed':
      if (!p.weed) { toast('这里没有杂草'); return; }
      p.weed = false; burst(x, y, ['#7ab648', '#5e9c33'], 10, 60);
      addFloat(x, y, '+2⭐', '#b9f06a'); gainXp(2); SFX.weed(); save();
      return;
    case 'pest':
      if (!p.pest) { toast('这里没有害虫'); return; }
      p.pest = false; burst(x, y, ['#6e4520', '#c8dcff'], 10, 60);
      addFloat(x, y, '+2⭐', '#b9f06a'); gainXp(2); SFX.pest(); save();
      return;
    case 'shovel':
      if (!p.crop) { toast('这块地上没有作物'); return; }
      p.crop = null; p.progress = 0; p.weed = false; p.pest = false;
      burst(x, y, ['#8a5a2e', '#a5713a'], 10, 60);
      toast('⛏️ 已铲除作物'); SFX.shovel(); save();
      return;
    default:  // hand 智能操作
      if (isMature(p)) { harvest(p); return; }
      if (p.weed) { actOnPlot(p, 'weed'); return; }
      if (p.pest) { actOnPlot(p, 'pest'); return; }
      if (p.crop && p.moisture < DRY_LINE) { actOnPlot(p, 'water'); return; }
      if (!p.crop) {
        if (plantSeed) { plant(p, plantSeed); return; }
        openSeedPanel(p);
        return;
      }
      // 生长中:显示进度
      const def = CROPS[p.crop];
      const pct = Math.floor(p.progress / def.grow * 100);
      const remain = Math.ceil((def.grow - p.progress) / (p.moisture < DRY_LINE ? 0.5 : 1));
      toast(`🌱 ${def.name} 生长中 ${pct}%,约 ${fmtTime(remain)} 后成熟` + (p.moisture < DRY_LINE ? '(干旱减速中💧)' : ''));
  }
}

function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return sec + '秒';
  const m = Math.floor(sec / 60), s = sec % 60;
  return s ? `${m}分${s}秒` : `${m}分钟`;
}

/* ============================================================
   UI:HUD / 商店 / 提示
   ============================================================ */
const $ = id => document.getElementById(id);
let currentTool = 'hand';
let plantSeed = null;         // 连续种植模式选中的种子
let seedTarget = null;        // 从空地打开商店时的目标地块

function updateHud() {
  $('coin-text').textContent = state.coins;
  $('level-num').textContent = state.level;
  const need = xpNeed(state.level);
  $('xp-fill').style.width = Math.min(100, state.xp / need * 100) + '%';
  $('xp-text').textContent = `${state.xp} / ${need}`;
}

let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

/* ---- 商店 ---- */
function makeSeedIcon(key) {
  const cv = document.createElement('canvas');
  cv.width = 168; cv.height = 168;
  const g = cv.getContext('2d');
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.translate(42, 70);
  const sc = { corn: 0.62, grape: 0.85, tomato: 0.78, eggplant: 0.82 }[key] || 0.9;
  g.scale(sc, sc);
  MATURE[key](g, 0);
  return cv;
}

function openSeedPanel(targetPlot) {
  seedTarget = targetPlot || null;
  const list = $('seed-list');
  list.innerHTML = '';
  for (const key of CROP_KEYS) {
    const def = CROPS[key];
    const locked = state.level < def.unlock;
    const poor = state.coins < def.cost;
    const card = document.createElement('div');
    card.className = 'seed-card' + (locked ? ' locked' : poor ? ' poor' : '');
    card.appendChild(makeSeedIcon(key));
    card.insertAdjacentHTML('beforeend', `
      <div class="seed-name">${def.name}</div>
      <div class="seed-meta">⏱ ${fmtTime(def.grow)} · ⭐${def.xp}<br>卖出 💰${def.sell}</div>
      <div class="seed-cost">种子 💰${def.cost}</div>
      ${locked ? `<div class="seed-lock-tag">🔒 Lv.${def.unlock}</div>` : ''}
    `);
    card.addEventListener('click', () => {
      if (locked) { toast(`⛔ ${def.name}需要 ${def.unlock} 级解锁`); SFX.error(); return; }
      if (poor) { toast('💸 金币不够啦'); SFX.error(); return; }
      $('seed-panel').classList.add('hidden');
      plantSeed = key;
      canvas.style.cursor = 'copy';
      if (seedTarget && !seedTarget.crop && seedTarget.unlocked) plant(seedTarget, key);
      toast(`🌱 继续点击空地可连续种植「${def.name}」,切换工具取消`);
      seedTarget = null;
    });
    list.appendChild(card);
  }
  $('seed-panel').classList.remove('hidden');
}

/* ---- 事件绑定 ---- */
document.querySelectorAll('.tool').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentTool = btn.dataset.tool;
    plantSeed = null;
    canvas.style.cursor = 'default';
    audio();
  });
});
$('btn-shop').addEventListener('click', () => openSeedPanel(null));
$('btn-help').addEventListener('click', () => $('help-panel').classList.remove('hidden'));
$('btn-sound').addEventListener('click', () => {
  state.sound = !state.sound;
  $('btn-sound').textContent = state.sound ? '🔊' : '🔇';
  if (state.sound) { audio(); SFX.coin(); }
  save();
});
document.querySelectorAll('.close-x').forEach(b =>
  b.addEventListener('click', () => $(b.dataset.close).classList.add('hidden')));
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    $('seed-panel').classList.add('hidden');
    $('help-panel').classList.add('hidden');
    plantSeed = null; canvas.style.cursor = 'default';
  }
});

let hoverPlot = null;
function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  const t = e.touches ? e.touches[0] : e;
  return { x: t.clientX - r.left, y: t.clientY - r.top };
}
canvas.addEventListener('mousemove', e => {
  const { x, y } = pointerPos(e);
  hoverPlot = pickPlot(x, y);
  if (!plantSeed) canvas.style.cursor = hoverPlot ? 'pointer' : 'default';
});
canvas.addEventListener('click', e => {
  audio();
  const { x, y } = pointerPos(e);
  const p = pickPlot(x, y);
  if (!p) return;
  if (plantSeed && currentTool === 'hand' && p.unlocked && !p.crop) { plant(p, plantSeed); return; }
  actOnPlot(p, currentTool);
});

/* ============================================================
   主循环
   ============================================================ */
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  const t = now / 1000;

  tick(dt);

  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, VW, VH);
  if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, VW, VH);

  drawClouds(ctx, t);

  ctx.save();
  ctx.translate(cam.ox, cam.oy);
  ctx.scale(cam.scale, cam.scale);

  // 按深度绘制土地与作物
  const order = [...state.plots].sort((a, b) => (a.c + a.r) - (b.c + b.r));
  for (const p of order) drawPlot(ctx, p, t, p === hoverPlot);
  for (const p of order) drawCrop(ctx, p, t);

  drawButterflies(ctx, t);
  drawEffects(ctx, dt);
  ctx.restore();

  requestAnimationFrame(frame);
}

/* ============================================================
   启动
   ============================================================ */
(function init() {
  state = load();
  if (state) applyOffline(state);
  else state = newState();
  if (state.sound === undefined) state.sound = true;
  $('btn-sound').textContent = state.sound ? '🔊' : '🔇';
  layout();
  updateHud();
  setInterval(save, 5000);
  window.addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  requestAnimationFrame(frame);
})();
