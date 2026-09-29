/* 室内地板 / 墙纸 —— 用 Canvas 程序化绘制的可平铺纹理 */
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';

export const FLOOR_STYLES = 8;
export const WALL_STYLES = 8;
export const FLOOR_NAMES = [['浅橡木', 'Light Oak'], ['深胡桃木', 'Walnut'], ['人字拼', 'Herringbone'], ['棋盘砖', 'Checker Tile'], ['石板', 'Slate'], ['米色地毯', 'Beige Carpet'], ['蓝色地毯', 'Blue Carpet'], ['大理石', 'Marble']];
export const WALL_NAMES = [['奶油墙', 'Cream'], ['蓝点点', 'Blue Dots'], ['粉条纹', 'Pink Stripes'], ['绿花朵', 'Green Floral'], ['木板墙', 'Wood Panel'], ['红砖', 'Brick'], ['菱格纹', 'Diamond'], ['护墙板', 'Wainscot']];

const cache = new Map();
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function noiseFill(g, w, h, amt, seed = 1) {
  const rng = mulberry32(seed);
  const img = g.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const k = (rng() - 0.5) * amt;
    img.data[i] += k; img.data[i + 1] += k; img.data[i + 2] += k;
  }
  g.putImageData(img, 0, 0);
}

/* ---------- 地板:一块 256×256 = 2×2 格 ---------- */
function drawFloor(style) {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  const rng = mulberry32(style * 77 + 3);
  const planks = (cols, dark) => {
    const rows = 8, h = S / rows;
    for (let r = 0; r < rows; r++) {
      let x = -((r * 53) % 100);
      while (x < S) {
        const w = 90 + rng() * 80;
        const k = (rng() - 0.5) * 34;
        g.fillStyle = `rgb(${cols[0] + k},${cols[1] + k},${cols[2] + k})`;
        g.fillRect(x, r * h, w, h);
        g.strokeStyle = `rgba(${dark},0.85)`; g.lineWidth = 3; g.strokeRect(x, r * h, w, h);
        g.strokeStyle = `rgba(${dark},0.14)`; g.lineWidth = 1;
        for (let l = 0; l < 3; l++) { const yy = r * h + 4 + rng() * (h - 8); g.beginPath(); g.moveTo(x + 4, yy); g.bezierCurveTo(x + w * 0.3, yy + 3, x + w * 0.6, yy - 3, x + w - 4, yy); g.stroke(); }
        x += w;
      }
    }
  };
  switch (style) {
    case 0: planks([214, 170, 112], '110,72,30'); break;
    case 1: planks([124, 82, 52], '40,22,10'); break;
    case 2: { // 人字拼
      g.fillStyle = '#c99a5e'; g.fillRect(0, 0, S, S);
      const bw = 64, bh = 16;
      for (let r = -2; r < S / bh + 2; r++) for (let q = -2; q < S / bw + 2; q++) {
        const k = (rng() - 0.5) * 30;
        g.fillStyle = `rgb(${190 + k},${140 + k},${88 + k})`;
        const x = q * bw + (r % 2 ? bw / 2 : 0), y = r * bh;
        g.fillRect(x, y, bw - 2, bh - 2);
      }
      break;
    }
    case 3: { // 棋盘砖
      const n = 4, s = S / n;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { g.fillStyle = (i + j) % 2 ? '#f2e6c8' : '#c8683c'; g.fillRect(i * s, j * s, s, s); g.strokeStyle = 'rgba(80,50,20,.25)'; g.lineWidth = 2; g.strokeRect(i * s, j * s, s, s); }
      break;
    }
    case 4: { // 石板
      g.fillStyle = '#6c727c'; g.fillRect(0, 0, S, S);
      const n = 4, s = S / n;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (rng() - 0.5) * 24; g.fillStyle = `rgb(${132 + k},${138 + k},${148 + k})`; g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6); }
      break;
    }
    case 5: g.fillStyle = '#e6d8b8'; g.fillRect(0, 0, S, S); break;
    case 6: {
      g.fillStyle = '#4a72b0'; g.fillRect(0, 0, S, S);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(i * 64 + 32, j * 64 + 32, 14, 0, 7); g.stroke(); }
      break;
    }
    default: { // 大理石
      g.fillStyle = '#f0f0f2'; g.fillRect(0, 0, S, S);
      g.strokeStyle = 'rgba(120,130,150,.35)'; g.lineWidth = 2;
      for (let i = 0; i < 9; i++) { g.beginPath(); let x = rng() * S, y = 0; g.moveTo(x, y); while (y < S) { x += (rng() - 0.5) * 40; y += 24; g.lineTo(x, y); } g.stroke(); }
      g.strokeStyle = 'rgba(0,0,0,.14)'; g.lineWidth = 2; g.strokeRect(0, 0, S / 2, S / 2); g.strokeRect(S / 2, S / 2, S / 2, S / 2); g.strokeRect(S / 2, 0, S / 2, S / 2); g.strokeRect(0, S / 2, S / 2, S / 2);
    }
  }
  if (style === 5 || style === 6) noiseFill(g, S, S, 22, style);
  else noiseFill(g, S, S, 8, style);
  return c;
}
/* ---------- 墙纸:256×410 = 2 格宽 × 3.2 高 ---------- */
function drawWall(style) {
  const W = 256, H = 410, c = canvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(style * 91 + 5);
  const base = ['#f6ead0', '#cfe6f6', '#f8d8d8', '#d8ecc8', '#c9a06a', '#b4553c', '#ece0c0', '#3f9a94'][style];
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  switch (style) {
    case 1: g.fillStyle = 'rgba(255,255,255,.85)'; for (let j = 0; j < 12; j++) for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(i * 44 + (j % 2 ? 22 : 0), j * 36 + 14, 6, 0, 7); g.fill(); } break;
    case 2: for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#f0b4b8' : '#fbe6e6'; g.fillRect(i * 16, 0, 16, H); } break;
    case 3: for (let j = 0; j < 8; j++) for (let i = 0; i < 5; i++) { const x = i * 56 + (j % 2 ? 28 : 8), y = j * 54 + 18; g.fillStyle = '#7ab060'; g.beginPath(); g.ellipse(x, y + 6, 7, 3, 0.6, 0, 7); g.fill(); g.fillStyle = ['#ff8ab0', '#ffd23a', '#ffffff'][(i + j) % 3]; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.256) * 6, y + Math.sin(k * 1.256) * 6, 4, 0, 7); g.fill(); } g.fillStyle = '#d88a2a'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); } break;
    case 4: for (let i = 0; i < 12; i++) { const k = (rng() - 0.5) * 24; g.fillStyle = `rgb(${200 + k},${158 + k},${104 + k})`; g.fillRect(i * 21.4, 0, 20, H); g.fillStyle = 'rgba(80,50,20,.25)'; g.fillRect(i * 21.4 + 20, 0, 1.6, H); } break;
    case 5: { const bh = 20, bw = 60; for (let r = 0; r < H / bh; r++) for (let q = -1; q < W / bw + 1; q++) { const k = (rng() - 0.5) * 30; g.fillStyle = `rgb(${176 + k},${82 + k},${58 + k})`; g.fillRect(q * bw + (r % 2 ? bw / 2 : 0), r * bh, bw - 3, bh - 3); } break; }
    case 6: g.strokeStyle = 'rgba(190,160,90,.5)'; g.lineWidth = 2; for (let j = -1; j < 10; j++) for (let i = -1; i < 5; i++) { const x = i * 64 + (j % 2 ? 32 : 0), y = j * 44; g.beginPath(); g.moveTo(x, y + 22); g.lineTo(x + 32, y); g.lineTo(x + 64, y + 22); g.lineTo(x + 32, y + 44); g.closePath(); g.stroke(); g.fillStyle = 'rgba(200,170,100,.35)'; g.beginPath(); g.arc(x + 32, y + 22, 4, 0, 7); g.fill(); } break;
    case 7: { // 护墙板:下部木板 + 腰线
      const wh = 150;
      g.fillStyle = '#b4834a'; g.fillRect(0, H - wh, W, wh);
      for (let i = 0; i < 2; i++) { g.fillStyle = '#c99a5e'; g.fillRect(12 + i * 128, H - wh + 26, 104, wh - 44); g.strokeStyle = 'rgba(60,30,10,.45)'; g.lineWidth = 3; g.strokeRect(12 + i * 128, H - wh + 26, 104, wh - 44); }
      g.fillStyle = '#e8d8b0'; g.fillRect(0, H - wh - 8, W, 12);
      break;
    }
    default:
  }
  noiseFill(g, W, H, style === 5 ? 6 : 10, style + 30);
  // 踢脚线(所有墙纸共有的底部暗边)
  const grd = g.createLinearGradient(0, H - 24, 0, H); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.14)'); g.fillStyle = grd; g.fillRect(0, H - 24, W, 24);
  return c;
}

function tex(canvasEl, rx, ry) {
  const t = new THREE.CanvasTexture(canvasEl);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.repeat.set(rx, ry);
  return t;
}
export function floorCanvas(style) {
  const k = 'f' + style;
  if (!cache.has(k)) cache.set(k, drawFloor(style));
  return cache.get(k);
}
export function wallCanvas(style) {
  const k = 'w' + style;
  if (!cache.has(k)) cache.set(k, drawWall(style));
  return cache.get(k);
}
export const floorTexture = (style, w, d) => tex(floorCanvas(style), w / 2, d / 2);
export const wallTexture = (style, len) => tex(wallCanvas(style), len / 2, 1);
