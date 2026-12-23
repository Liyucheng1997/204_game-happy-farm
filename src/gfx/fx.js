/* ============================================================
   特效:粒子系统(Points + 图集) & 头顶气泡图标(Sprite)
   ============================================================ */
import * as THREE from 'three';
import { rnd, clamp, lerp, TAU } from '../core/util.js';
import { LAYER_OVER } from './sky.js';

/* ---------- 图集:8 格,每格 64px ---------- */
function makeAtlas() {
  const S = 64, cv = document.createElement('canvas');
  cv.width = S * 4; cv.height = S * 2;
  const g = cv.getContext('2d');
  const cell = (i, fn) => { g.save(); g.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2); fn(); g.restore(); };
  // 0 柔光圆
  cell(0, () => { const r = g.createRadialGradient(0, 0, 0, 0, 0, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill(); });
  // 1 四角星
  cell(1, () => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI / 2, r = i % 2 ? 6 : 28; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); const r = g.createRadialGradient(0, 0, 0, 0, 0, 14); r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.fill(); });
  // 2 金币
  cell(2, () => { g.fillStyle = '#c98a10'; g.beginPath(); g.arc(0, 0, 25, 0, TAU); g.fill(); g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(0, 0, 22, 0, TAU); g.fill(); g.strokeStyle = '#e8a812'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.stroke(); g.fillStyle = '#fff2a8'; g.beginPath(); g.ellipse(-7, -8, 6, 3, -0.6, 0, TAU); g.fill(); });
  // 3 叶子
  cell(3, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -26); g.quadraticCurveTo(24, -6, 0, 26); g.quadraticCurveTo(-24, -6, 0, -26); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -22); g.lineTo(0, 22); g.stroke(); });
  // 4 水滴
  cell(4, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -26); g.quadraticCurveTo(24, 2, 0, 24); g.quadraticCurveTo(-24, 2, 0, -26); g.fill(); });
  // 5 爱心
  cell(5, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 22); g.bezierCurveTo(-34, -2, -22, -28, 0, -10); g.bezierCurveTo(22, -28, 34, -2, 0, 22); g.fill(); });
  // 6 方片(碎屑)
  cell(6, () => { g.fillStyle = '#fff'; g.fillRect(-14, -14, 28, 28); });
  // 7 烟雾
  cell(7, () => { const r = g.createRadialGradient(0, 0, 4, 0, 0, 30); r.addColorStop(0, 'rgba(255,255,255,0.85)'); r.addColorStop(0.6, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill(); });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
export const SPR = { soft: 0, star: 1, coin: 2, leaf: 3, drop: 4, heart: 5, chip: 6, smoke: 7 };

class ParticleSystem {
  constructor(scene, atlas, additive, max = 4000) {
    this.max = max;
    this.n = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.col0 = new Float32Array(max * 4);
    this.col1 = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.s0 = new Float32Array(max);
    this.s1 = new Float32Array(max);
    this.spr = new Float32Array(max);
    this.rot = new Float32Array(max);
    this.spin = new Float32Array(max);
    this.life = new Float32Array(max);
    this.age = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.bounce = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSpr', new THREE.BufferAttribute(this.spr, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aRot', new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.uScale = { value: 800 };
    const mat = new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: atlas }, uScale: this.uScale },
      vertexShader: `
        attribute vec4 aColor; attribute float aSize; attribute float aSpr; attribute float aRot;
        uniform float uScale; varying vec4 vC; varying float vSpr; varying float vRot;
        void main(){
          vC = aColor; vSpr = aSpr; vRot = aRot;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float ps = aSize * uScale / max(-mv.z, 0.1); vC.a *= 1.0 - smoothstep(110.0, 300.0, ps);      // 贴着镜头的烟雾淡出
          gl_PointSize = clamp(ps, 1.0, 300.0);
        }`,
      fragmentShader: `
        uniform sampler2D uAtlas; varying vec4 vC; varying float vSpr; varying float vRot;
        void main(){
          vec2 p = gl_PointCoord - 0.5;
          float c = cos(vRot), s = sin(vRot);
          p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;
          if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) discard;
          float col = mod(vSpr, 4.0), row = floor(vSpr / 4.0);
          vec2 uv = vec2((col + p.x) * 0.25, 1.0 - (row + p.y) * 0.5);
          vec4 t = texture2D(uAtlas, uv);
          gl_FragColor = vec4(t.rgb * vC.rgb, t.a * vC.a);
          if (gl_FragColor.a < 0.01) discard;
        }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.layers.set(LAYER_OVER);
    this.points.renderOrder = additive ? 8 : 7;
    scene.add(this.points);
    this.geo = g;
  }
  add(o) {
    if (this.n >= this.max) return;
    const i = this.n++;
    const p = o.p, v = o.v || [0, 0, 0];
    this.pos[i * 3] = p[0]; this.pos[i * 3 + 1] = p[1]; this.pos[i * 3 + 2] = p[2];
    this.vel[i * 3] = v[0]; this.vel[i * 3 + 1] = v[1]; this.vel[i * 3 + 2] = v[2];
    const c0 = o.c0, c1 = o.c1 || o.c0;
    for (let k = 0; k < 4; k++) { this.col0[i * 4 + k] = c0[k]; this.col1[i * 4 + k] = c1[k]; this.col[i * 4 + k] = c0[k]; }
    this.s0[i] = o.s0; this.s1[i] = o.s1 ?? o.s0; this.size[i] = o.s0;
    this.spr[i] = o.spr ?? 0;
    this.rot[i] = o.rot ?? 0;
    this.spin[i] = o.spin ?? 0;
    this.life[i] = o.life; this.age[i] = 0;
    this.grav[i] = o.grav ?? 0; this.drag[i] = o.drag ?? 0; this.bounce[i] = o.bounce ?? 0;
  }
  remove(i) {
    const j = --this.n;
    if (i === j) return;
    const cp = (a, k) => { for (let q = 0; q < k; q++) a[i * k + q] = a[j * k + q]; };
    cp(this.pos, 3); cp(this.vel, 3); cp(this.col, 4); cp(this.col0, 4); cp(this.col1, 4);
    for (const a of [this.size, this.s0, this.s1, this.spr, this.rot, this.spin, this.life, this.age, this.grav, this.drag, this.bounce]) a[i] = a[j];
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) { this.remove(i); i--; continue; }
      const t = this.age[i] / this.life[i];
      const i3 = i * 3;
      this.vel[i3 + 1] -= this.grav[i] * dt;
      const dr = Math.exp(-this.drag[i] * dt);
      this.vel[i3] *= dr; this.vel[i3 + 2] *= dr;
      if (this.drag[i]) this.vel[i3 + 1] *= dr;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.bounce[i] && this.pos[i3 + 1] < 0.03) {
        this.pos[i3 + 1] = 0.03;
        this.vel[i3 + 1] *= -this.bounce[i];
        this.vel[i3] *= 0.7; this.vel[i3 + 2] *= 0.7;
        if (Math.abs(this.vel[i3 + 1]) < 0.4) this.vel[i3 + 1] = 0;
      }
      this.rot[i] += this.spin[i] * dt;
      this.size[i] = lerp(this.s0[i], this.s1[i], t);
      for (let k = 0; k < 4; k++) this.col[i * 4 + k] = lerp(this.col0[i * 4 + k], this.col1[i * 4 + k], t);
    }
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'aColor', 'aSize', 'aRot']) this.geo.attributes[k].needsUpdate = true;
    this.geo.attributes.aSpr.needsUpdate = true;
  }
}

const rgba = (hex, a = 1) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b, a]; };

export class FX {
  constructor(scene, camera) {
    this.atlas = makeAtlas();
    this.norm = new ParticleSystem(scene, this.atlas, false, 5000);
    this.add = new ParticleSystem(scene, this.atlas, true, 12000);
    this.camera = camera;
    this.scene = scene;
  }
  setCamera(c) { this.camera = c; }
  clear() { this.norm.n = 0; this.add.n = 0; }
  resize(h, fov) {
    const s = h / (2 * Math.tan((fov * Math.PI) / 360));
    this.norm.uScale.value = s; this.add.uScale.value = s;
  }
  update(dt) { this.norm.update(dt); this.add.update(dt); }

  /* -------- 预设 -------- */
  dust(x, z, n = 8, color = 0xb89a70) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = rnd(0.4, 1.4);
      this.norm.add({ p: [x + rnd(-0.3, 0.3), 0.08, z + rnd(-0.3, 0.3)], v: [Math.cos(a) * sp, rnd(0.6, 1.6), Math.sin(a) * sp], life: rnd(0.45, 0.8), s0: rnd(0.18, 0.3), s1: 0.55, c0: rgba(color, 0.75), c1: rgba(color, 0), spr: SPR.smoke, drag: 3, grav: -0.3, rot: rnd(0, 6), spin: rnd(-2, 2) });
    }
  }
  chips(x, y, z, color, n = 8, size = 0.09) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = rnd(1.2, 3);
      this.norm.add({ p: [x, y, z], v: [Math.cos(a) * sp, rnd(2, 4.5), Math.sin(a) * sp], life: rnd(0.6, 1.0), s0: size * rnd(0.7, 1.4), s1: size * 0.6, c0: rgba(color), c1: rgba(color, 0.2), spr: SPR.chip, grav: 14, bounce: 0.35, rot: rnd(0, 6), spin: rnd(-8, 8) });
    }
  }
  leaves(x, y, z, color = 0x6cbc4c, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = rnd(0.5, 1.8);
      this.norm.add({ p: [x, y, z], v: [Math.cos(a) * sp, rnd(1.2, 3), Math.sin(a) * sp], life: rnd(0.9, 1.5), s0: rnd(0.12, 0.2), s1: 0.1, c0: rgba(color), c1: rgba(color, 0), spr: SPR.leaf, grav: 4, drag: 1.2, rot: rnd(0, 6), spin: rnd(-4, 4) });
    }
  }
  sparkle(x, y, z, color = 0xffe680, n = 8, r = 0.4) {
    for (let i = 0; i < n; i++) {
      this.add.add({ p: [x + rnd(-r, r), y + rnd(-r * 0.3, r), z + rnd(-r, r)], v: [rnd(-0.3, 0.3), rnd(0.6, 1.5), rnd(-0.3, 0.3)], life: rnd(0.6, 1.1), s0: rnd(0.1, 0.22), s1: 0.02, c0: rgba(color, 1), c1: rgba(color, 0), spr: SPR.star, rot: rnd(0, 3), spin: rnd(-3, 3) });
    }
  }
  ring(x, y, z, color = 0xffffff, n = 16, speed = 2.2) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      this.add.add({ p: [x, y, z], v: [Math.cos(a) * speed, 0.4, Math.sin(a) * speed], life: 0.6, s0: 0.16, s1: 0.03, c0: rgba(color, 0.9), c1: rgba(color, 0), spr: SPR.soft, drag: 3 });
    }
  }
  drops(x, y, z, n = 6, color = 0x7ac8ff, spread = 0.3) {
    for (let i = 0; i < n; i++) {
      this.norm.add({ p: [x + rnd(-spread, spread), y, z + rnd(-spread, spread)], v: [rnd(-0.6, 0.6), rnd(0.5, 2.2), rnd(-0.6, 0.6)], life: rnd(0.4, 0.7), s0: rnd(0.08, 0.14), s1: 0.05, c0: rgba(color, 0.9), c1: rgba(color, 0.2), spr: SPR.drop, grav: 10, bounce: 0.15 });
    }
  }
  /* 浇水水流:从壶嘴到目标 */
  pour(from, to, n = 3) {
    for (let i = 0; i < n; i++) {
      const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
      const T = 0.35;
      this.norm.add({ p: [from[0] + rnd(-0.03, 0.03), from[1], from[2] + rnd(-0.03, 0.03)], v: [dx / T + rnd(-0.2, 0.2), dy / T + 0.5 * 10 * T + 0.4, dz / T + rnd(-0.2, 0.2)], life: T + 0.05, s0: 0.11, s1: 0.06, c0: rgba(0x8ed4ff, 0.95), c1: rgba(0xb8e8ff, 0.4), spr: SPR.drop, grav: 10 });
    }
  }
  splash(x, y, z, n = 12) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = rnd(0.6, 1.8);
      this.norm.add({ p: [x, y, z], v: [Math.cos(a) * sp, rnd(2, 4), Math.sin(a) * sp], life: rnd(0.5, 0.9), s0: rnd(0.1, 0.18), s1: 0.05, c0: rgba(0xcdeeff, 0.95), c1: rgba(0xffffff, 0), spr: SPR.drop, grav: 11 });
    }
    this.ring(x, y + 0.02, z, 0xdff4ff, 10, 1.2);
  }
  coins(x, y, z, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = rnd(0.6, 1.8);
      this.norm.add({ p: [x, y, z], v: [Math.cos(a) * sp, rnd(3, 5.5), Math.sin(a) * sp], life: rnd(0.9, 1.3), s0: 0.24, s1: 0.2, c0: rgba(0xffffff), c1: rgba(0xffffff, 0.3), spr: SPR.coin, grav: 12, bounce: 0.4, rot: rnd(0, 6), spin: rnd(-8, 8) });
    }
    this.sparkle(x, y + 0.2, z, 0xffe680, 5, 0.3);
  }
  hearts(x, y, z, n = 4) {
    for (let i = 0; i < n; i++) {
      this.norm.add({ p: [x + rnd(-0.25, 0.25), y, z + rnd(-0.25, 0.25)], v: [rnd(-0.2, 0.2), rnd(0.8, 1.4), rnd(-0.2, 0.2)], life: rnd(1.0, 1.5), s0: 0.05, s1: 0.28, c0: rgba(0xff6a8a, 1), c1: rgba(0xff6a8a, 0), spr: SPR.heart, rot: rnd(-0.4, 0.4) });
    }
  }
  smoke(x, y, z, color = 0xd8d8e0, a = 0.5) {
    this.norm.add({ p: [x + rnd(-0.05, 0.05), y, z + rnd(-0.05, 0.05)], v: [rnd(0.05, 0.25), rnd(0.5, 0.8), rnd(-0.1, 0.1)], life: rnd(2, 3.2), s0: 0.2, s1: 1.1, c0: rgba(color, a), c1: rgba(color, 0), spr: SPR.smoke, rot: rnd(0, 6), spin: rnd(-0.4, 0.4), drag: 0.3 });
  }
  fire(x, y, z) {
    this.add.add({ p: [x + rnd(-0.08, 0.08), y, z + rnd(-0.08, 0.08)], v: [rnd(-0.1, 0.1), rnd(0.8, 1.6), rnd(-0.1, 0.1)], life: rnd(0.4, 0.8), s0: 0.32, s1: 0.04, c0: rgba(0xffb030, 0.9), c1: rgba(0xff3010, 0), spr: SPR.soft, drag: 0.5 });
    if (Math.random() < 0.3) this.add.add({ p: [x + rnd(-0.1, 0.1), y + 0.2, z + rnd(-0.1, 0.1)], v: [rnd(-0.3, 0.3), rnd(1.2, 2.2), rnd(-0.3, 0.3)], life: rnd(0.6, 1.2), s0: 0.07, s1: 0.02, c0: rgba(0xffe080, 1), c1: rgba(0xff6020, 0), spr: SPR.star });
  }
  confetti(x, y, z, n = 40) {
    const cols = [0xff5c8a, 0xffd23a, 0x5ac8ff, 0x7ad84a, 0xb07aff, 0xff9a3a];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = rnd(1, 4);
      this.norm.add({ p: [x, y, z], v: [Math.cos(a) * sp, rnd(4, 8), Math.sin(a) * sp], life: rnd(1.4, 2.4), s0: rnd(0.1, 0.17), s1: 0.1, c0: rgba(cols[i % cols.length]), c1: rgba(cols[i % cols.length], 0.4), spr: SPR.chip, grav: 7, drag: 0.9, rot: rnd(0, 6), spin: rnd(-10, 10) });
    }
  }
  petals(x, y, z, color = 0xffb0c8) {
    this.norm.add({ p: [x + rnd(-0.6, 0.6), y, z + rnd(-0.6, 0.6)], v: [rnd(-0.3, 0.5), rnd(-0.4, 0), rnd(-0.3, 0.3)], life: rnd(2, 3.5), s0: 0.09, s1: 0.08, c0: rgba(color, 0.95), c1: rgba(color, 0), spr: SPR.leaf, grav: 0.3, drag: 0.6, rot: rnd(0, 6), spin: rnd(-3, 3), bounce: 0 });
  }
  firefly(x, y, z) {
    this.add.add({ p: [x, y, z], v: [rnd(-0.15, 0.15), rnd(-0.05, 0.12), rnd(-0.15, 0.15)], life: rnd(3, 5), s0: 0.05, s1: 0.06, c0: rgba(0xd8ff70, 0.95), c1: rgba(0xd8ff70, 0), spr: SPR.soft });
  }
}

/* ============================================================
   头顶气泡图标
   ============================================================ */
function drawIcon(kind) {
  const S = 128, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  // 气泡
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.beginPath(); g.arc(64, 62, 50, 0, TAU); g.fill();
  const bg = g.createLinearGradient(0, 10, 0, 110);
  bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#eef2f6');
  g.fillStyle = bg;
  g.beginPath(); g.arc(64, 58, 48, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(50, 98); g.lineTo(64, 122); g.lineTo(78, 98); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(80,90,110,0.35)'; g.lineWidth = 3;
  g.beginPath(); g.arc(64, 58, 48, 0, TAU); g.stroke();
  g.save(); g.translate(64, 58);
  const star = (r, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); };
  switch (kind) {
    case 'water': g.fillStyle = '#3d9be0'; g.beginPath(); g.moveTo(0, -30); g.quadraticCurveTo(28, 6, 0, 28); g.quadraticCurveTo(-28, 6, 0, -30); g.fill(); g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.ellipse(-9, 6, 4, 9, 0.3, 0, TAU); g.fill(); break;
    case 'ready': star(32, '#ffc21a'); g.fillStyle = '#fff3a8'; g.beginPath(); g.arc(-6, -6, 5, 0, TAU); g.fill(); break;
    case 'heart': g.fillStyle = '#ff5c80'; g.beginPath(); g.moveTo(0, 26); g.bezierCurveTo(-42, -2, -26, -34, 0, -12); g.bezierCurveTo(26, -34, 42, -2, 0, 26); g.fill(); break;
    case 'food': g.fillStyle = '#e04a3a'; g.beginPath(); g.arc(0, 4, 24, 0, TAU); g.fill(); g.fillStyle = '#4a9a3a'; g.beginPath(); g.ellipse(6, -22, 12, 6, -0.5, 0, TAU); g.fill(); g.strokeStyle = '#6a4a2a'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -18); g.lineTo(2, -28); g.stroke(); break;
    case 'egg': g.fillStyle = '#fff6e0'; g.strokeStyle = '#c9a86a'; g.lineWidth = 4; g.beginPath(); g.ellipse(0, 2, 20, 26, 0, 0, TAU); g.fill(); g.stroke(); break;
    case 'milk': g.fillStyle = '#ffffff'; g.strokeStyle = '#5a7ab0'; g.lineWidth = 4; g.beginPath(); g.moveTo(-16, -16); g.lineTo(16, -16); g.lineTo(20, 28); g.lineTo(-20, 28); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#5a9ae0'; g.fillRect(-14, -2, 28, 12); break;
    case 'wool': g.fillStyle = '#f6f0e2'; g.strokeStyle = '#b8a888'; g.lineWidth = 3; [[-14, 6], [14, 6], [0, -8], [-8, 16], [10, 16]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 14, 0, TAU); g.fill(); g.stroke(); }); [[-14, 6], [14, 6], [0, -8], [-8, 16], [10, 16]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 12, 0, TAU); g.fill(); }); break;
    case 'truffle': g.fillStyle = '#5a4030'; g.beginPath(); g.arc(0, 4, 24, 0, TAU); g.fill(); g.fillStyle = '#7a5a44'; [[-8, -2], [8, 8], [0, 16], [-10, 12]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); }); break;
    case 'honey': g.fillStyle = '#f6b320'; g.strokeStyle = '#a86a10'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.lineTo(Math.cos(a) * 26, Math.sin(a) * 26); } g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff2a8'; g.beginPath(); g.ellipse(-8, -8, 7, 3, -0.6, 0, TAU); g.fill(); break;
    case 'fish': g.fillStyle = '#4a9ae0'; g.beginPath(); g.ellipse(-4, 0, 26, 15, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(18, 0); g.lineTo(34, -16); g.lineTo(34, 16); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-16, -3, 4, 0, TAU); g.fill(); break;
    case 'exclaim': g.fillStyle = '#e8402a'; g.beginPath(); g.roundRect(-8, -32, 16, 40, 8); g.fill(); g.beginPath(); g.arc(0, 24, 9, 0, TAU); g.fill(); break;
    case 'coin': g.fillStyle = '#c98a10'; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill(); g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(0, 0, 26, 0, TAU); g.fill(); g.strokeStyle = '#e0a010'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 17, 0, TAU); g.stroke(); break;
    case 'lock': g.fillStyle = '#6a7a8a'; g.fillRect(-22, -4, 44, 32); g.strokeStyle = '#6a7a8a'; g.lineWidth = 8; g.beginPath(); g.arc(0, -6, 14, Math.PI, 0); g.stroke(); break;
    case 'sleep': g.fillStyle = '#6a7ad0'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.fillText('Zz', 0, 14); break;
    case 'hand': g.fillStyle = '#ffd6a8'; g.strokeStyle = '#c9905a'; g.lineWidth = 3; g.beginPath(); g.roundRect(-18, -8, 36, 34, 10); g.fill(); g.stroke(); [-13, -4, 5, 14].forEach((x, i) => { g.beginPath(); g.roundRect(x - 4, -28 + (i === 0 || i === 3 ? 6 : 0), 9, 26, 4); g.fill(); g.stroke(); }); break;
    default: star(28, '#ffc21a');
  }
  g.restore();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Bubbles {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.tex = {};
    this.pool = new Map();
    this.used = new Set();
    this.t = 0;
  }
  _tex(kind) { return (this.tex[kind] ||= drawIcon(kind)); }
  begin(dt, lum = 1.8) { this.used.clear(); this.t += dt; this.lum = lum; }
  show(key, kind, x, y, z, scale = 0.62) {
    let s = this.pool.get(key);
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._tex(kind), transparent: true, depthTest: false, depthWrite: false, fog: false, color: new THREE.Color(1.9, 1.9, 1.9) }));
      s.renderOrder = 20;
      s.layers.set(LAYER_OVER);
      s.userData.kind = kind;
      this.group.add(s);
      this.pool.set(key, s);
    }
    if (s.userData.kind !== kind) { s.material.map = this._tex(kind); s.material.needsUpdate = true; s.userData.kind = kind; }
    s.visible = true;
    s.material.color.setScalar(this.lum);
    s.position.set(x, y + Math.sin(this.t * 3 + x * 1.7 + z) * 0.05, z);
    if (this.camera) scale *= clamp(this.camera.position.distanceTo(s.position) / 15, 0.32, 1.15);      // 贴近镜头时不至于糊满屏
    s.scale.set(scale, scale, 1);
    s.center.set(0.5, 0.05);
    this.used.add(key);
  }
  end() {
    for (const [k, s] of this.pool) {
      if (!this.used.has(k)) {
        if (s.visible) s.visible = false;
        // 长期不用的销毁
        s.userData.idle = (s.userData.idle || 0) + 1;
        if (s.userData.idle > 600) { this.group.remove(s); s.material.dispose(); this.pool.delete(k); }
      } else s.userData.idle = 0;
    }
  }
}

/* ============================================================
   蝴蝶:白天在花丛附近翩翩起舞(实例化的双翅片)
   ============================================================ */
export class Butterflies {
  constructor(scene, count = 14) {
    this.n = count;
    const wing = new THREE.BufferGeometry();
    // 单侧翅膀(朝 +x),原点在翅根
    wing.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0, 0.16, 0.12, 0, 0.2, -0.02, 0,
      0, 0, 0, 0.2, -0.02, 0, 0.12, -0.14, 0,
    ], 3));
    wing.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), count * 2);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 6), 3);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    const cols = [0xffb0d0, 0xffe066, 0x9ad0ff, 0xffffff, 0xffa060, 0xc0a0ff];
    this.items = [];
    for (let i = 0; i < count; i++) {
      const c = new THREE.Color(cols[i % cols.length]);
      this.items.push({ x: 0, y: 1, z: 0, hx: 0, hz: 0, a: Math.random() * TAU, ph: Math.random() * 10, col: c, ready: false, t: 0 });
      this.mesh.setColorAt(i * 2, c); this.mesh.setColorAt(i * 2 + 1, c);
    }
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
  }
  /* spots: 花丛坐标数组 [[x,z],...];focus: 镜头焦点;active: 是否白天且不下雨 */
  update(dt, focus, spots, active) {
    if (!active) { this.mesh.count = 0; return; }
    let k = 0;
    for (const b of this.items) {
      b.t -= dt;
      if (!b.ready || b.t <= 0) {
        // 选新的停留点:附近的花,或者随机点
        let sx, sz;
        if (spots.length && Math.random() < 0.8) { const s = spots[Math.floor(Math.random() * spots.length)]; sx = s[0]; sz = s[1]; }
        else { sx = focus.x + rnd(-12, 12); sz = focus.z + rnd(-12, 12); }
        if (!b.ready) { b.x = sx + rnd(-1, 1); b.z = sz + rnd(-1, 1); b.y = 0.6; b.ready = true; }
        b.hx = sx; b.hz = sz; b.t = rnd(4, 9);
      }
      // 绕停留点做螺旋飘动
      b.a += dt * (0.8 + Math.sin(b.ph) * 0.3);
      const tx = b.hx + Math.cos(b.a) * 0.9, tz = b.hz + Math.sin(b.a * 1.3) * 0.9;
      const dx = tx - b.x, dz = tz - b.z;
      const d = Math.hypot(dx, dz) || 1;
      const sp = Math.min(2.6, 0.6 + d * 1.2);
      b.x += (dx / d) * sp * dt; b.z += (dz / d) * sp * dt;
      b.y = 0.55 + Math.sin(b.a * 2.1 + b.ph) * 0.22 + 0.25;
      const yaw = Math.atan2(dx, dz);
      const flap = Math.sin((performance.now() / 1000 + b.ph) * 22) * 0.9 + 0.35;
      for (const side of [1, -1]) {
        this._e.set(0, yaw + Math.PI / 2 * 0, 0, 'YXZ');
        // 翅片绕身体前进方向(局部 z 轴)拍动
        this._q.setFromEuler(_e2.set(0, yaw, 0, 'YXZ'));
        const qf = _q2.setFromAxisAngle(_z, side * (flap + 0.15));
        this._q.multiply(qf);
        this._s.set(side, 1, 1);
        this._p.set(b.x, b.y, b.z);
        this._m.compose(this._p, this._q, this._s);
        this.mesh.setMatrixAt(k++, this._m);
      }
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}
const _e2 = new THREE.Euler(), _q2 = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1);
