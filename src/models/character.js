/* ============================================================
   农夫角色:低多边形 Q 版小人,带程序化动画
   ============================================================ */
import * as THREE from 'three';
import { Model, shade } from '../gfx/builder.js';
import { MAT } from '../gfx/materials.js';
import { getDef } from '../gfx/instances.js';
import { TAU, damp, lerp, clamp, easeOutCubic } from '../core/util.js';

export const SKINS = [0xffe0c8, 0xf6cba6, 0xe2a97c, 0xc68a58, 0x8d5a36, 0x5b3a26];
export const HAIR_COLORS = [0x3a2a1c, 0x16161c, 0xd09a44, 0xb2412c, 0x7a5a3a, 0xece4d4, 0x4a7ad0, 0xe57ab4];
export const OUTFITS = [0x4a90d9, 0xe05a4a, 0x6ab04a, 0xf0b93a, 0x9a6ae0, 0xf2f2f2, 0x33333d, 0xf08aa8];
export const HAIR_STYLES = ['短发', '波波头', '马尾', '刺猬头'];
export const HAT_STYLES = ['无', '草帽', '鸭舌帽', '毛线帽', '花环'];
export const DEFAULT_LOOK = { skin: 1, hairStyle: 0, hairColor: 4, outfit: 0, hat: 1 };

function mesh(model, mat = MAT.solid()) {
  const me = new THREE.Mesh(model.build(), mat);
  me.castShadow = true;
  me.receiveShadow = true;
  return me;
}
function cap(r, thetaLen = 1.75, seg = 12) {
  return new THREE.SphereGeometry(r, seg, 8, 0, TAU, 0, thetaLen);
}

function headModel(look) {
  const skin = SKINS[look.skin % SKINS.length];
  const hair = HAIR_COLORS[look.hairColor % HAIR_COLORS.length];
  const hc = 0.21; // 头心高度
  const m = new Model();
  m.sphere(0.21, { p: [0, hc, 0], c: skin, c2: shade(skin, 1.06), seg: 16, hseg: 12 });
  // 耳朵
  [-1, 1].forEach((s) => m.sphere(0.04, { p: [s * 0.2, hc - 0.01, 0.0], c: skin, s: [0.6, 1, 0.9], seg: 6 }));
  // 眼睛
  [-1, 1].forEach((s) => {
    m.sphere(0.033, { p: [s * 0.078, hc + 0.015, 0.183], s: [0.9, 1.25, 0.55], c: 0x2a1c14, seg: 8 });
    m.sphere(0.011, { p: [s * 0.078 + 0.01, hc + 0.035, 0.2], c: 0xffffff, seg: 5 });
    m.box(0.06, 0.012, 0.012, { p: [s * 0.078, hc + 0.07, 0.19], r: [0, 0, s * -0.12], c: shade(hair, 0.8), mid: true });
    m.sphere(0.036, { p: [s * 0.125, hc - 0.05, 0.16], s: [1.2, 0.7, 0.4], r: [0, s * 0.5, 0], c: 0xff9a9a, seg: 6 });
  });
  m.sphere(0.022, { p: [0, hc - 0.02, 0.206], c: shade(skin, 0.93), seg: 6 });
  m.sphere(0.03, { p: [0, hc - 0.07, 0.196], s: [1.4, 0.35, 0.4], c: 0xa8403a, seg: 6 });

  // 发型
  const hp = [0, hc + 0.02, -0.005];
  switch (look.hairStyle % 4) {
    case 0: // 短发
      m.add(cap(0.228, 1.72), { p: hp, r: [-0.28, 0, 0], c: hair, c2: shade(hair, 1.2), ao: 0.15 });
      m.ico(0.06, { p: [0.07, hc + 0.155, 0.16], s: [1.6, 0.8, 0.9], c: hair, detail: 0, jit: 0.005 });
      m.ico(0.06, { p: [-0.05, hc + 0.16, 0.165], s: [1.6, 0.8, 0.9], c: hair, detail: 0 });
      break;
    case 1: // 波波头
      m.add(cap(0.232, 1.78), { p: hp, r: [-0.28, 0, 0], c: hair, c2: shade(hair, 1.2), ao: 0.15 });
      [-1, 1].forEach((s) => m.rbox(0.055, 0.28, 0.36, 0.025, { p: [s * 0.205, hc - 0.12, -0.03], c: hair, ao: 0.1 }));
      m.rbox(0.4, 0.28, 0.07, 0.03, { p: [0, hc - 0.12, -0.19], c: hair });
      m.ico(0.065, { p: [0.06, hc + 0.15, 0.165], s: [1.7, 0.7, 0.8], c: hair, detail: 0 });
      break;
    case 2: // 马尾
      m.add(cap(0.228, 1.72), { p: hp, r: [-0.28, 0, 0], c: hair, c2: shade(hair, 1.2), ao: 0.15 });
      m.ico(0.06, { p: [0.05, hc + 0.155, 0.16], s: [1.6, 0.8, 0.9], c: hair, detail: 0 });
      m.tube([[0, hc + 0.1, -0.2], [0, hc + 0.02, -0.34], [0, hc - 0.16, -0.36], [0, hc - 0.27, -0.3]], 0.05, { c: hair, seg: 6, tseg: 8 });
      m.sphere(0.03, { p: [0, hc + 0.08, -0.21], c: 0xe05a6a, seg: 6 });
      break;
    default: // 刺猬头
      m.add(cap(0.226, 1.72), { p: hp, r: [-0.28, 0, 0], c: hair, c2: shade(hair, 1.2), ao: 0.15 });
      m.around(7, (a, i) => m.cone(0.05, 0.12, { p: [Math.sin(a) * 0.14, hc + 0.16, Math.cos(a) * 0.14 - 0.03], r: [Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7], c: hair, seg: 4 }));
      m.cone(0.055, 0.14, { p: [0, hc + 0.2, 0.0], c: hair, seg: 4 });
  }

  // 帽子
  switch (look.hat % 5) {
    case 1: { // 草帽
      const weave = (x, y, z) => (Math.floor(Math.atan2(x, z) * 9) % 2 ? 0xe8cb7a : 0xf2dc94);
      m.cyl(0.36, 0.36, 0.022, { p: [0, hc + 0.16, 0], seg: 18, cf: weave });
      m.cyl(0.34, 0.36, 0.03, { p: [0, hc + 0.146, 0], seg: 18, cf: weave });
      m.add(cap(0.205, Math.PI / 2, 14), { p: [0, hc + 0.16, 0], s: [1, 0.85, 1], cf: weave });
      m.cyl(0.212, 0.216, 0.05, { p: [0, hc + 0.165, 0], seg: 14, c: 0xd8483a });
      m.box(0.05, 0.05, 0.02, { p: [0.12, hc + 0.165, 0.17], r: [0, 0.7, 0], c: 0xc03a2e });
      break;
    }
    case 2: // 鸭舌帽
      m.add(cap(0.228, 1.55, 14), { p: [0, hc + 0.07, 0], r: [-0.1, 0, 0], c: 0xd8483a, c2: 0xf0705a });
      m.cyl(0.13, 0.15, 0.025, { p: [0, hc + 0.13, 0.2], r: [0.25, 0, 0], s: [1.15, 1, 1.15], seg: 12, c: 0xb8382e });
      m.sphere(0.03, { p: [0, hc + 0.3, 0.0], c: 0xf0e0d0, seg: 6 });
      break;
    case 3: // 毛线帽
      m.add(cap(0.235, 1.65, 14), { p: [0, hc + 0.045, 0], r: [-0.18, 0, 0], cf: (x, y, z) => (Math.floor(y * 26) % 2 ? 0xf2f2f2 : 0x5a8ad8) });
      m.torus(0.21, 0.035, { p: [0, hc + 0.1, -0.01], r: [-0.18, 0, 0], c: 0xf2f2f2, seg: 14, hseg: 5 });
      m.sphere(0.065, { p: [0, hc + 0.3, -0.05], c: 0xf2f2f2, seg: 8 });
      break;
    case 4: { // 花环
      m.torus(0.215, 0.018, { p: [0, hc + 0.13, 0], r: [-0.12, 0, 0], c: 0x4a9a3e, seg: 16, hseg: 4 });
      const fc = [0xff7aa8, 0xfff06a, 0xffffff, 0xa88aff, 0xff9a4a];
      m.around(9, (a, i) => {
        const x = Math.sin(a) * 0.215, z = Math.cos(a) * 0.215, y = hc + 0.13 - z * 0.12;
        m.sphere(0.04, { p: [x, y + 0.01, z], c: fc[i % 5], seg: 6, s: [1, 0.7, 1] });
        m.sphere(0.014, { p: [x, y + 0.03, z], c: 0xffd23a, seg: 4 });
      });
      break;
    }
    default:
  }
  return m;
}

function torsoModel(look) {
  const sh = OUTFITS[look.outfit % OUTFITS.length];
  const denim = 0x4a6aa8;
  const m = new Model();
  m.rbox(0.33, 0.24, 0.23, 0.06, { p: [0, 0.5, 0], c: sh, c2: shade(sh, 1.12) });
  m.rbox(0.31, 0.19, 0.22, 0.05, { p: [0, 0.36, 0], c: denim, c2: shade(denim, 1.15), ao: 0.2 });
  m.box(0.2, 0.15, 0.02, { p: [0, 0.5, 0.115], c: denim, c2: shade(denim, 1.15) });
  m.box(0.09, 0.055, 0.01, { p: [0, 0.53, 0.126], c: shade(denim, 0.85) });
  [-1, 1].forEach((s) => {
    m.box(0.035, 0.2, 0.03, { p: [s * 0.075, 0.55, 0.1], c: denim });
    m.box(0.035, 0.03, 0.22, { p: [s * 0.075, 0.74, 0.0], c: denim, mid: true });
    m.sphere(0.018, { p: [s * 0.075, 0.55, 0.13], c: 0xffd23a, seg: 6 });
  });
  m.cyl(0.07, 0.08, 0.05, { p: [0, 0.71, 0], c: sh, seg: 8 });
  return m;
}
function armModel(look) {
  const sh = OUTFITS[look.outfit % OUTFITS.length];
  const skin = SKINS[look.skin % SKINS.length];
  const m = new Model();
  m.capsule(0.05, 0.14, { p: [0, -0.1, 0], c: sh, c2: shade(sh, 1.1), seg: 8 });
  m.cyl(0.052, 0.052, 0.03, { p: [0, -0.2, 0], c: shade(sh, 0.85), seg: 8 });
  m.sphere(0.055, { p: [0, -0.26, 0], c: skin, seg: 8 });
  return m;
}
function legModel() {
  const m = new Model();
  m.cyl(0.062, 0.07, 0.3, { p: [0, -0.3, 0], c: 0x4a6aa8, c2: 0x5a7ab8, seg: 8 });
  m.cyl(0.07, 0.078, 0.12, { p: [0, -0.4, 0], c: 0x7a4e2c, c2: 0x8f6038, seg: 8 });
  m.rbox(0.105, 0.075, 0.17, 0.03, { p: [0, -0.4, 0.035], c: 0x6a4224 });
  return m;
}

export class Farmer {
  constructor(look = DEFAULT_LOOK) {
    this.group = new THREE.Group();
    this.look = { ...look };
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.head = new THREE.Group();
    this.head.position.set(0, 0.7, 0);
    this.armL = new THREE.Group(); this.armL.position.set(-0.2, 0.69, 0);
    this.armR = new THREE.Group(); this.armR.position.set(0.2, 0.69, 0);
    this.legL = new THREE.Group(); this.legL.position.set(-0.085, 0.4, 0);
    this.legR = new THREE.Group(); this.legR.position.set(0.085, 0.4, 0);
    this.hand = new THREE.Group(); this.hand.position.set(0, -0.26, 0);
    this.armR.add(this.hand);
    this.toolMount = new THREE.Group();
    this.hand.add(this.toolMount);
    this.body.add(this.head, this.armL, this.armR);
    this.group.add(this.legL, this.legR);
    this.torsoMesh = null;
    this.phase = 0;
    this.speed = 0;
    this.anim = null;
    this.animT = 0;
    this.animDur = 0.5;
    this.toolName = 'hand';
    this.toolMesh = null;
    this.t = Math.random() * 10;
    this.hop = 0;
    this.rebuild();
    this.setTool('hand');
  }

  rebuild() {
    for (const g of [this.head, this.armL, this.armR, this.legL, this.legR]) {
      for (let i = g.children.length - 1; i >= 0; i--) {
        const c = g.children[i];
        if (c.isMesh && c.userData.own) { g.remove(c); c.geometry.dispose(); }
      }
    }
    if (this.torsoMesh) { this.body.remove(this.torsoMesh); this.torsoMesh.geometry.dispose(); }
    const add = (parent, model) => { const me = mesh(model); me.userData.own = true; parent.add(me); return me; };
    this.torsoMesh = mesh(torsoModel(this.look));
    this.body.add(this.torsoMesh);
    add(this.head, headModel(this.look));
    const am = armModel(this.look);
    add(this.armL, am);
    add(this.armR, armModel(this.look));
    const lm = legModel();
    add(this.legL, lm);
    add(this.legR, legModel());
  }
  setLook(look) {
    this.look = { ...this.look, ...look };
    this.rebuild();
  }

  setTool(name) {
    if (this.toolMesh) { this.toolMount.remove(this.toolMesh); this.toolMesh = null; }
    this.toolName = name;
    if (name === 'hand' || !name) return;
    const def = getDef('tool:' + name);
    const me = new THREE.Mesh(def.geo, MAT.solid());
    me.castShadow = true;
    this.toolMesh = me;
    this.toolMount.add(me);
    this.toolMount.rotation.set(0, 0, 0);
    this.toolMount.position.set(0, 0, 0);
    const cfg = TOOL_POSE[name] || TOOL_POSE.default;
    this.toolMount.rotation.set(cfg.rx, cfg.ry || 0, cfg.rz || 0);
    this.toolMount.position.set(0, cfg.py || 0, cfg.pz || 0);
  }

  /* 触发一次动作动画 */
  play(anim, dur = 0.5) {
    this.anim = anim;
    this.animT = 0;
    this.animDur = dur;
  }
  get playing() { return !!this.anim && this.anim !== 'hold'; }
  hold(anim) { this.anim = anim; this.animT = 0; this.animDur = 1e9; }
  stop() { this.anim = null; }

  /* speed: 当前水平速度(格/秒) */
  update(dt, speed) {
    this.t += dt;
    this.speed = damp(this.speed, speed, 14, dt);
    const s = clamp(this.speed / 3.2, 0, 1.3);
    if (this.speed > 0.05) this.phase += dt * (5 + this.speed * 2.4);
    const sw = Math.sin(this.phase);
    let bodyY = Math.abs(Math.cos(this.phase)) * 0.035 * s;
    let bodyPitch = 0.12 * s;
    let legLx = sw * 0.85 * s, legRx = -sw * 0.85 * s;
    let armLx = -sw * 0.7 * s, armRx = sw * 0.7 * s;
    let armLz = 0.05, armRz = -0.05;
    let armRy = 0, headX = 0, headY = Math.sin(this.t * 0.7) * 0.15 * (1 - s), bodyRotZ = 0;
    const breath = Math.sin(this.t * 2.2) * 0.012 * (1 - s);
    let toolRz = 0;

    if (this.anim) {
      this.animT += dt;
      const t = clamp(this.animT / this.animDur, 0, 1);
      switch (this.anim) {
        case 'swing': { // 举起(0-0.4) → 猛挥(0.4-0.55) → 收回
          const wind = easeOutCubic(clamp(t / 0.4, 0, 1));
          const hit = clamp((t - 0.4) / 0.15, 0, 1);
          const back = clamp((t - 0.6) / 0.4, 0, 1);
          armRx = lerp(-0.4, -2.55, wind);
          armRx = lerp(armRx, -0.75, hit);
          armRx = lerp(armRx, -0.4, back);
          armLx = armRx * 0.55;
          bodyPitch = lerp(0.1, -0.08, wind);
          bodyPitch = lerp(bodyPitch, 0.5, hit);
          bodyPitch = lerp(bodyPitch, 0.1, back);
          legLx = 0.25; legRx = -0.25;
          break;
        }
        case 'water': {
          const k = Math.sin(clamp(t, 0, 1) * Math.PI);
          armRx = -1.25 * Math.min(1, k * 3);
          armLx = -0.6 * Math.min(1, k * 3);
          toolRz = 0.6 * Math.min(1, Math.max(0, (k - 0.3) * 2.5));
          bodyPitch = 0.22 * Math.min(1, k * 2);
          legLx = legRx = 0;
          break;
        }
        case 'pick': { // 弯腰采摘
          const k = Math.sin(t * Math.PI);
          bodyPitch = 0.75 * k;
          armLx = -0.9 * k; armRx = -0.9 * k;
          headX = 0.2 * k;
          legLx = -0.3 * k; legRx = 0.3 * k;
          bodyY = -0.05 * k;
          break;
        }
        case 'plant': { // 蹲下种植
          const k = Math.sin(t * Math.PI);
          bodyPitch = 0.6 * k; bodyY = -0.1 * k;
          armRx = -0.5 - 0.9 * k; armLx = -0.3;
          legLx = -0.5 * k; legRx = -0.5 * k;
          break;
        }
        case 'pet': {
          const k = Math.sin(t * Math.PI);
          bodyPitch = 0.4 * k; bodyY = -0.06 * k;
          armRx = -1.0 * k + Math.sin(this.t * 14) * 0.12 * k;
          armLx = -0.7 * k;
          legLx = -0.2 * k; legRx = -0.2 * k;
          break;
        }
        case 'cast': {
          armRx = t < 0.35 ? lerp(-0.5, -2.7, easeOutCubic(t / 0.35)) : lerp(-2.7, -0.8, easeOutCubic((t - 0.35) / 0.4));
          armLx = -0.5;
          bodyPitch = t < 0.35 ? -0.1 : 0.15;
          legLx = 0.2; legRx = -0.2;
          break;
        }
        case 'fishing': { // 持竿等待
          armRx = -0.85 + Math.sin(this.t * 1.7) * 0.04;
          armLx = -0.55;
          bodyPitch = 0.1;
          legLx = legRx = 0;
          break;
        }
        case 'bite': {
          armRx = -1.25 + Math.sin(this.t * 40) * 0.08;
          armLx = -0.7;
          bodyPitch = 0.05;
          bodyY = Math.abs(Math.sin(this.t * 22)) * 0.03;
          break;
        }
        case 'reel': {
          armRx = -0.95 + Math.sin(this.t * 12) * 0.14;
          armLx = -0.95 + Math.sin(this.t * 12 + 2) * 0.14;
          bodyPitch = -0.12;
          break;
        }
        case 'cheer': {
          const k = Math.sin(clamp(t, 0, 1) * Math.PI);
          armRx = -3.05 * Math.min(1, k * 2.5); armLx = armRx;
          armLz = 0.35; armRz = -0.35;
          bodyY = Math.abs(Math.sin(clamp(t, 0, 1) * Math.PI * 2)) * 0.28;
          legLx = legRx = 0;
          break;
        }
        case 'sleep':
          bodyPitch = 0; break;
        default: break;
      }
      if (t >= 1 && this.animDur < 1e8) this.anim = null;
    }

    this.body.position.y = bodyY + breath;
    this.body.rotation.x = bodyPitch;
    this.body.rotation.z = bodyRotZ;
    this.head.rotation.x = headX - bodyPitch * 0.5;
    this.head.rotation.y = headY;
    this.armL.rotation.set(armLx, 0, armLz);
    this.armR.rotation.set(armRx, armRy, armRz);
    this.legL.rotation.x = legLx;
    this.legR.rotation.x = legRx;
    if (this.toolMesh) {
      const cfg = TOOL_POSE[this.toolName] || TOOL_POSE.default;
      this.toolMount.rotation.z = (cfg.rz || 0) + toolRz;
    }
  }

  dispose() {
    this.group.traverse((o) => { if (o.isMesh && o.userData.own) o.geometry.dispose(); });
    this.torsoMesh?.geometry.dispose();
  }
}

/* 手持工具姿态(相对手部) */
const TOOL_POSE = {
  default: { rx: 1.25, py: 0.0, pz: 0.0 },
  hoe: { rx: 1.35, ry: 0, py: 0.02 },
  shovel: { rx: 1.35 },
  axe: { rx: 1.3 },
  pickaxe: { rx: 1.3 },
  scythe: { rx: 1.2 },
  hammer: { rx: 1.3 },
  can: { rx: 1.5, py: 0.0, pz: 0.05 },
  seed: { rx: 1.5, py: 0.05, pz: 0.03 },
  fert: { rx: 1.5, py: 0.05, pz: 0.03 },
  rod: { rx: 1.0 },
};
