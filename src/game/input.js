/* ============================================================
   Controls —— 鼠标 / 键盘 / 拾取 / 悬停高亮 / 拖拽连续操作
   ============================================================ */
import * as THREE from 'three';
import { P } from './state.js';
import { HALF, cx, cz, idx, inB, toCell, cropStage, treeStage } from './world.js';
import { clamp, TAU } from '../core/util.js';
import { GRID, PARCEL } from './data.js';
import { LAYER_OVER } from '../gfx/sky.js';

export const TOOL_ORDER = ['hand', 'hoe', 'seed', 'can', 'fert', 'clear', 'rod', 'shovel', 'build'];

/* 每种实体的大致高度,用于射线穿透拾取 */
function heightOf(e) {
  switch (e.kind) {
    case 'crop': case 'flower': return 0.6;
    case 'tree': return 2.6;
    case 'giant': return 1.8;
    case 'wild': return e.type === 'tree' || e.type === 'pinetree' ? 3 : 0.6;
    case 'house': return 3.2 + e.level * 0.3;
    case 'pond': return 0.1;
    case 'decor': return { windmill: 3.4, barn: 3, gazebo: 3, silo: 3.4, greenhouse: 2, fountain: 2, lamp_post: 1.8, scarecrow: 1.6, swing: 1.8, parasol: 2.3, tent: 1.2, arch: 2.2, statue: 2 }[e.type] || 0.9;
    default: return 0.5;
  }
}

export class Controls {
  constructor(ctx, dom) {
    this.ctx = ctx;
    this.dom = dom;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, in: false, left: false, right: false, mid: false };
    this.hover = null;           // {i,j,point}
    this.hoverAnimal = null;
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.lastPaint = null;
    this.dragged = 0;
    this.enabled = true;
    this.cursor = new Cursor(ctx.scene);
    this.painting = false;
    this.holdRotate = false;
    this.bind();
  }

  bind() {
    const d = this.dom;
    d.addEventListener('contextmenu', (e) => e.preventDefault());
    d.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    d.addEventListener('wheel', (e) => { e.preventDefault(); if (this.enabled) this.ctx.rig.zoom(e.deltaY); }, { passive: false });
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.left = this.mouse.right = this.mouse.mid = false; });
  }
  typing(e) {
    const el = e.target;
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  }

  onKey(e, down) {
    if (this.typing(e)) return;
    const k = e.key.toLowerCase();
    if (down) {
      if (this.keys.has(k) && !['arrowup', 'arrowdown'].includes(k)) { /* 重复 */ }
      this.keys.add(k);
      if (this.ctx.photo?.active) { if (k === 'escape' || k === 'p') this.ctx.photo.exit(); else if (k === 'f12' || k === 'enter') this.ctx.photo.shoot(); if (k === ' ') e.preventDefault(); return; }
      if (!this.enabled) { if (k === 'escape') this.ctx.onEscape?.(); else if (k === 'f12') this.ctx.screenshot?.(); return; }
      if (k >= '1' && k <= '9' && !e.ctrlKey && !e.altKey) this.ctx.selectTool(TOOL_ORDER[+k - 1]);
      else if (k === 'escape') this.ctx.onEscape?.();
      else if (k === 'b') this.ctx.selectTool('build');
      else if (k === 't') this.ctx.ui?.togglePanel('shop');
      else if (k === 'j') this.ctx.ui?.togglePanel('quests');
      else if (k === 'k') this.ctx.ui?.togglePanel('album');
      else if (k === 'f') this.ctx.interactNearest?.();
      else if (k === 'p') this.ctx.photo?.toggle();
      else if (k === 'c' && !this.ctx.vehicles?.riding && this.ctx.mode === 'farm') this.ctx.lookUp?.();
      else if (k === ' ') { this.ctx.rig.recenter(); e.preventDefault(); }
      else if (k === 'h' && e.shiftKey) this.ctx.ui?.toggleHud();
      else if (k === 'f12') this.ctx.screenshot?.();
      else if (k === 'r') { this.ctx.build?.rotate?.(); if (this.ctx.mode === 'house') this.ctx.houseMode.rotate(); }
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) e.preventDefault();
    } else this.keys.delete(k);
  }
  moveVector() {
    if (!this.enabled) return { x: 0, z: 0 };
    const k = this.keys;
    let f = 0, r = 0;
    if (k.has('w') || k.has('arrowup')) f += 1;
    if (k.has('s') || k.has('arrowdown')) f -= 1;
    if (k.has('d') || k.has('arrowright')) r += 1;
    if (k.has('a') || k.has('arrowleft')) r -= 1;
    const rig = this.ctx.rig;
    if (k.has('q')) rig.rotate(-0.028, 0);
    if (k.has('e')) rig.rotate(0.028, 0);
    const gp = this.gamepad();
    if (gp) {
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
      f += -dz(gp.axes[1] || 0); r += dz(gp.axes[0] || 0);
      const rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
      if (rx || ry) rig.rotate(rx * 0.045, ry * 0.02);
      const lt = gp.buttons[6]?.value || 0, rt = gp.buttons[7]?.value || 0;
      if (lt || rt) rig.zoom((lt - rt) * 12);
    }
    if (!f && !r) return { x: 0, z: 0 };
    const fw = rig.forward(_f), rt = rig.right(_r);
    return { x: fw.x * f + rt.x * r, z: fw.z * f + rt.z * r };
  }
  get sprint() { const gp = this.gamepad(); return this.keys.has('shift') || !!(gp && gp.buttons[10]?.pressed); }
  gamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }
  /* 手柄按键(边沿触发) */
  pollGamepad() {
    const gp = this.gamepad();
    if (!gp) return;
    const prev = this._gpPrev || [];
    const down = (i) => gp.buttons[i]?.pressed && !prev[i];
    const ctx = this.ctx;
    if (down(9)) ctx.onEscape?.();
    if (this.enabled) {
      if (down(4)) ctx.cycleTool?.(-1);
      if (down(5)) ctx.cycleTool?.(1);
      if (down(3)) ctx.selectTool('build');
      if (down(2)) ctx.interactNearest?.();
      if (down(0)) ctx.useToolInFront?.();
      if (down(1)) ctx.selectTool('hand');
      if (down(8)) ctx.ui?.togglePanel('quests');
      if (down(12)) ctx.rig.zoom(-160);
      if (down(13)) ctx.rig.zoom(160);
      if (gp.buttons[0]?.pressed && this._gpHold > 0.35) ctx.useToolInFront?.();
    }
    this._gpHold = gp.buttons[0]?.pressed ? (this._gpHold || 0) + 1 / 60 : 0;
    this._gpPrev = gp.buttons.map((b) => b.pressed);
  }

  setMouse(e) {
    const r = this.dom.getBoundingClientRect();
    this.mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.mouse.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    this.mouse.px = e.clientX; this.mouse.py = e.clientY;
  }
  onDown(e) {
    if (!this.enabled) return;
    this.setMouse(e);
    this.dom.setPointerCapture?.(e.pointerId);
    this.dragged = 0;
    if (e.button === 0) {
      this.mouse.left = true;
      this.ctx.ui?.closeMenus?.();
      this.updateHover();
      this.pressLeft(e);
    } else if (e.button === 2) this.mouse.right = true;
    else if (e.button === 1) { this.mouse.mid = true; e.preventDefault(); }
  }
  onMove(e) {
    const dx = e.movementX || 0, dy = e.movementY || 0;
    this.setMouse(e);
    this.mouse.overUI = e.target !== this.dom && !this.mouse.left && !this.mouse.right && !this.mouse.mid;
    if (this.mouse.right && this.enabled) {
      this.ctx.rig.rotate(-dx * 0.006, dy * 0.005);
      this.dragged += Math.abs(dx) + Math.abs(dy);
    } else if (this.mouse.mid && this.enabled) {
      const rig = this.ctx.rig;
      const s = rig.dist * 0.0022;
      const fw = rig.forward(_f), rt = rig.right(_r);
      rig.pan(-(rt.x * dx - fw.x * dy) * s, -(rt.z * dx - fw.z * dy) * s);
    }
  }
  onUp(e) {
    if (e.button === 0) { this.mouse.left = false; this.painting = false; this.lastPaint = null; this.ctx.build?.release?.(); }
    else if (e.button === 2) { this.mouse.right = false; if (this.dragged < 6) this.ctx.build?.rightClick?.(); }
    else if (e.button === 1) this.mouse.mid = false;
  }

  /* 射线拾取:先动物,再沿射线找第一个“比实体矮”的点 */
  pick() {
    const ctx = this.ctx;
    this.ray.setFromCamera(_v2.set(this.mouse.x, this.mouse.y), ctx.rig.camera);
    const ro = this.ray.ray.origin, rd = this.ray.ray.direction;
    // 地面交点
    const gp = new THREE.Vector3();
    const hit = this.ray.ray.intersectPlane(this.plane, gp);
    let out = null;
    if (hit) {
      // 沿射线步进,提前命中较高实体
      const world = ctx.world;
      const total = ro.distanceTo(gp);
      let best = null;
      const step = 0.2;
      for (let s = Math.max(0, total - 9); s <= total; s += step) {
        const x = ro.x + rd.x * s, y = ro.y + rd.y * s, z = ro.z + rd.z * s;
        if (y < 0) break;
        const i = toCell(x), j = toCell(z);
        if (!inB(i, j)) continue;
        const id = world.occ[idx(i, j)];
        if (!id) continue;
        const e = world.entities.get(id);
        if (e && y <= heightOf(e) && e.kind !== 'pond') { best = { i, j, point: new THREE.Vector3(x, y, z) }; break; }
      }
      if (best) out = best;
      else out = { i: toCell(gp.x), j: toCell(gp.z), point: gp };
      out.dist = total;
    }
    // 动物
    let animal = null, ad = Infinity;
    if (ctx.animals) {
      const a = ctx.animals.pickRay(this.ray.ray);
      if (a && (!out || a.dist < out.dist + 2)) { animal = a.animal; ad = a.dist; }
    }
    return { cell: out, animal };
  }
  updateHover() {
    const p = this.pick();
    this.hover = p.cell;
    this.hoverAnimal = p.animal;
  }

  pressLeft(e) {
    const ctx = this.ctx;
    if (ctx.photo?.active || ctx.vehicles?.riding || ctx.rig.lookUp) return;
    if (ctx.mode === 'farm' && !ctx.build?.active && ctx.clickSpecial?.(this.hover)) return;
    if (ctx.fishing?.active && ['bite', 'reel'].includes(ctx.fishing.phase)) return;
    if (ctx.build?.active) { ctx.build.click(this.hover, e); return; }
    if (ctx.mode === 'house') { ctx.houseMode.pressLeft(this); return; }
    const h = this.hover;
    if (this.hoverAnimal && ctx.tool !== 'rod') {
      ctx.player.queueAction({ tool: 'animal', animal: this.hoverAnimal });
      return;
    }
    if (!h || !inB(h.i, h.j)) return;
    const w = ctx.world;
    // 未开垦地块
    if (!w.owned[idx(h.i, h.j)]) {
      const [px, pz] = w.parcelOf(h.i, h.j);
      ctx.ui?.openParcel(px, pz);
      return;
    }
    const tool = ctx.tool;
    const ent = w.entityAt(h.i, h.j);
    if (ent && ent.kind === 'house' && (tool === 'hand' || tool === 'build')) {
      ctx.player.cancel();
      ctx.player.queueAction({ tool: 'house' });
      return;
    }
    if (tool === 'build') return;
    ctx.player.cancelAuto?.call(ctx.player);
    // 用“手”点空地 = 走过去
    if (tool === 'hand' && !ctx.actions.cells('hand', h.i, h.j).length && !w.isBlocked(h.i, h.j)) {
      ctx.player.queueAction({ tool: 'walk', i: h.i, j: h.j });
      ctx.fx.ring(cx(h.i), 0.06, cz(h.j), 0xffffff, 10, 1.3);
      return;
    }
    this.painting = true;
    this.lastPaint = `${h.i},${h.j}`;
    ctx.player.queueAction({ tool, i: h.i, j: h.j, item: { ...P.selected.seed } });
  }

  update(dt) {
    this.pollGamepad();
    if (!this.enabled || this.ctx.photo?.active || this.ctx.vehicles?.riding || this.ctx.rig.lookUp) { this.cursor.hide(); this.ctx.ui?.setInfo(null); return; }
    // UI 上方时不拾取
    if (this.mouse.overUI) { this.cursor.hide(); this.ctx.ui?.setInfo(null); return; }
    const ctx = this.ctx;
    if (ctx.mode === 'house') { this.cursor.hide(); ctx.houseMode.pointerUpdate(this, dt); return; }
    this.updateHover();
    const h = this.hover;
    if (ctx.build?.active) { ctx.ui?.setInfo(null); ctx.build.hover(h); return; }
    // 拖拽连续操作
    if (this.mouse.left && this.painting && h && inB(h.i, h.j)) {
      const key = `${h.i},${h.j}`;
      if (key !== this.lastPaint && ctx.world.owned[idx(h.i, h.j)] && ctx.tool !== 'build' && !this.hoverAnimal) {
        this.lastPaint = key;
        ctx.player.queueAction({ tool: ctx.tool, i: h.i, j: h.j, item: { ...P.selected.seed } });
      }
    }
    // 悬停高亮
    if (h && inB(h.i, h.j) && !ctx.ui?.modalOpen) {
      const w = ctx.world;
      let list;
      if (this.hoverAnimal) list = [{ i: -1 }];
      else if (!w.owned[idx(h.i, h.j)]) {
        const [px, pz] = w.parcelOf(h.i, h.j);
        list = [];
        for (let j = pz * PARCEL; j < (pz + 1) * PARCEL; j++) for (let i = px * PARCEL; i < (px + 1) * PARCEL; i++) {
          const edge = i === px * PARCEL || j === pz * PARCEL || i === (px + 1) * PARCEL - 1 || j === (pz + 1) * PARCEL - 1;
          if (edge) list.push({ i, j, ok: w.parcelBuyable(px, pz), buy: true });
        }
      } else list = ctx.actions.preview(ctx.tool === 'build' ? 'hand' : ctx.tool, h.i, h.j);
      this.cursor.show(list, this.hoverAnimal);
      // 悬停信息
      if (!this.mouse.left && !this.mouse.right) {
        if (this.hoverAnimal) ctx.ui?.setInfo({ kind: 'animal', a: this.hoverAnimal }, this.mouse.px, this.mouse.py);
        else ctx.ui?.setInfo(ctx.world.owned[idx(h.i, h.j)] ? { kind: 'entity', e: ctx.world.entityAt(h.i, h.j), i: h.i, j: h.j } : null, this.mouse.px, this.mouse.py);
      } else ctx.ui?.setInfo(null);
    } else { this.cursor.hide(); ctx.ui?.setInfo(null); }
    this.cursor.update(dt);
  }
}
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _v2 = new THREE.Vector2();

/* ---------------- 悬停光标:一组圆角方框 ---------------- */
function outlineTexture() {
  const s = 128, cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath(); g.roundRect(8, 8, 112, 112, 20); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 5;
  g.beginPath(); g.roundRect(8, 8, 112, 112, 20); g.stroke();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export class Cursor {
  constructor(scene) {
    const tex = outlineTexture();
    this.max = 64;
    const geo = new THREE.PlaneGeometry(0.94, 0.94);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9, toneMapped: false }), this.max);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.layers.set(LAYER_OVER);
    scene.add(this.mesh);
    this.t = 0;
    this._m = new THREE.Matrix4();
    this.list = [];
    this.animalRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
    this.animalRing.visible = false;
    this.animalRing.renderOrder = 6;
    this.animalRing.layers.set(LAYER_OVER);
    scene.add(this.animalRing);
    this.animal = null;
  }
  hide() { this.mesh.count = 0; this.animalRing.visible = false; this.list = []; }
  show(list, animal) {
    this.list = list;
    this.animal = animal;
  }
  update(dt) {
    this.t += dt;
    const list = this.list;
    let n = 0;
    const pulse = 1 + Math.sin(this.t * 6) * 0.03;
    for (const c of list) {
      if (c.i < 0 || n >= this.max) continue;
      this._m.makeScale(pulse, 1, pulse).setPosition(cx(c.i), 0.06, cz(c.j));
      this.mesh.setMatrixAt(n, this._m);
      if (c.buy) _c.setRGB(...(c.ok ? [1, 0.85, 0.3] : [0.7, 0.7, 0.7]));
      else if (c.inb === false) _c.setRGB(0.5, 0.5, 0.5);
      else if (c.ok) _c.setRGB(0.5, 1, 0.55);
      else _c.setRGB(0.42, 0.44, 0.40);
      this.mesh.setColorAt(n, _c);
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    if (this.animal) {
      this.animalRing.visible = true;
      this.animalRing.position.set(this.animal.x, 0.06, this.animal.z);
      this.animalRing.scale.setScalar(pulse * (this.animal.size || 1));
    } else this.animalRing.visible = false;
  }
}
const _c = new THREE.Color();
