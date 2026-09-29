/* ============================================================
   鱼:池塘里的鱼群模拟 + 钓鱼小游戏
   ============================================================ */
import * as THREE from 'three';
import { FishRig } from '../models/fish.js';
import { FISH, PONDS } from './data.js';
import { P, events } from './state.js';
import { rnd, chance, dampAngle, damp, clamp, lerp, TAU, pick } from '../core/util.js';
import { cx, cz } from './world.js';

let _fid = 1;

export class FishManager {
  constructor(ctx, scene) {
    this.ctx = ctx;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.rigs = new Map();       // fish uid -> {rig, pond, x,z,yaw,tx,tz,speed}
  }
  capacity(pond) { return pond.natural ? 24 : PONDS[pond.type].cap; }
  stock(pond, sp) {
    const def = FISH[sp];
    if (P.level < def.level) return { ok: false, reason: 'locked', need: def.level };
    if (pond.fish.length >= this.capacity(pond)) return { ok: false, reason: 'pondFull' };
    if (!P.spend(def.cost)) return { ok: false, reason: 'coins', need: def.cost };
    pond.fish.push({ uid: Date.now() * 100 + (_fid++ % 100), sp, age: 0 });
    P.bump('stock');
    P.discover('fish', sp);
    this.ctx.fx.splash(pond._cx + rnd(-0.6, 0.6), 0, pond._cz + rnd(-0.6, 0.6), 8);
    this.ctx.audio?.sfx('splash');
    return { ok: true };
  }
  isMature(f) { return f.age >= FISH[f.sp].grow; }

  update(dt) {
    const world = this.ctx.world;
    const alive = new Set();
    for (const e of world.entities.values()) {
      if (e.kind !== 'pond') continue;
      for (const f of e.fish || []) {
        f.age += dt;
        alive.add(f.uid);
        let s = this.rigs.get(f.uid);
        if (!s) {
          const rig = new FishRig(f.sp, 1);
          rig.group.rotation.order = 'YXZ';
          this.group.add(rig.group);
          const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 0.8;
          s = { rig, pond: e, x: e._cx + Math.cos(a) * e._rx * r, z: e._cz + Math.sin(a) * e._rz * r, yaw: Math.random() * TAU, tx: 0, tz: 0, t: 0, y: -rnd(0.12, 0.3), speed: 0.4, dive: Math.random() * 6 };
          this.pickTarget(s);
          this.rigs.set(f.uid, s);
        }
        s.f = f;
        this.step(s, dt);
      }
    }
    for (const [uid, s] of this.rigs) {
      if (!alive.has(uid)) { this.group.remove(s.rig.group); s.rig.dispose(); this.rigs.delete(uid); }
    }
  }
  pickTarget(s) {
    const e = s.pond;
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 0.78;
    s.tx = e._cx + Math.cos(a) * e._rx * r;
    s.tz = e._cz + Math.sin(a) * e._rz * r;
    s.t = rnd(2, 6);
    s.speed = rnd(0.35, 0.9);
  }
  step(s, dt) {
    s.t -= dt;
    let dx = s.tx - s.x, dz = s.tz - s.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.25 || s.t <= 0) this.pickTarget(s);
    const want = Math.atan2(dx, dz);
    s.yaw = dampAngle(s.yaw, want, 2.2, dt);
    const sp = s.speed * (d < 0.6 ? 0.6 : 1);
    s.x += Math.sin(s.yaw) * sp * dt;
    s.z += Math.cos(s.yaw) * sp * dt;
    // 限制在椭圆内
    const e = s.pond;
    const nx = (s.x - e._cx) / (e._rx * 0.85), nz = (s.z - e._cz) / (e._rz * 0.85);
    const rr = Math.hypot(nx, nz);
    if (rr > 1) { s.x = e._cx + (nx / rr) * e._rx * 0.85; s.z = e._cz + (nz / rr) * e._rz * 0.85; s.t = 0; }
    s.dive += dt * 0.6;
    const size = lerp(0.32, 1, clamp(s.f.age / FISH[s.f.sp].grow, 0, 1));
    const g = s.rig.group;
    s.rig.group.scale.setScalar(size * 0.55);
    g.position.set(s.x, -0.2 + Math.sin(s.dive) * 0.06, s.z);
    g.rotation.y = s.yaw;
    s.rig.update(dt, sp * 1.6);
  }
  clear() {
    for (const s of this.rigs.values()) { this.group.remove(s.rig.group); s.rig.dispose(); }
    this.rigs.clear();
  }
  setVisible(v) { this.group.visible = v; }
  /* 离线追赶 */
  catchUp(sec) {
    for (const e of this.ctx.world.entities.values()) if (e.kind === 'pond') for (const f of e.fish || []) f.age += sec;
  }
}

/* ============================================================
   钓鱼:抛竿 → 等待 → 上钩! → 拉扯小游戏
   ============================================================ */
export class Fishing {
  constructor(ctx, scene) {
    this.ctx = ctx;
    this.scene = scene;
    this.active = false;
    this.phase = 'idle';
    this.bobber = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 4, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8402a, roughness: 0.5 }));
    b.castShadow = top.castShadow = false;
    this.bobber.add(b, top);
    this.bobber.visible = false;
    scene.add(this.bobber);
    const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xf4f4f4, transparent: true, opacity: 0.85 }));
    this.line.frustumCulled = false;
    this.line.visible = false;
    scene.add(this.line);
    this.t = 0;
    this.buildUI();
  }

  buildUI() {
    const d = document.createElement('div');
    d.id = 'fishing-ui';
    d.className = 'hidden';
    d.innerHTML = `
      <div class="fg-bar"><div class="fg-zone"></div><div class="fg-fish"></div></div>
      <div class="fg-prog"><div class="fg-prog-fill"></div></div>
      <div class="fg-hint"></div>`;
    document.body.appendChild(d);
    this.ui = d;
    this.elZone = d.querySelector('.fg-zone');
    this.elFish = d.querySelector('.fg-fish');
    this.elProg = d.querySelector('.fg-prog-fill');
    this.elHint = d.querySelector('.fg-hint');
    this.hold = false;
    const down = (e) => { if (this.active) this.hold = true; };
    const up = () => { this.hold = false; };
    window.addEventListener('pointerdown', (e) => { if (e.button === 0) { down(); this.onClick(); } });
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', (e) => { if (e.key === ' ' && this.active) { this.hold = true; this.onClick(); e.preventDefault(); } });
    window.addEventListener('keyup', (e) => { if (e.key === ' ') this.hold = false; });
  }

  start(pond, i, j) {
    const ctx = this.ctx;
    this.pond = pond;
    this.active = true;
    this.phase = 'cast';
    this.t = 0;
    this.target = new THREE.Vector3(cx(i), -0.1, cz(j));
    // 目标点收缩进水面椭圆
    const nx = (this.target.x - pond._cx) / (pond._rx * 0.8), nz = (this.target.z - pond._cz) / (pond._rz * 0.8);
    const rr = Math.hypot(nx, nz);
    if (rr > 1) { this.target.x = pond._cx + (nx / rr) * pond._rx * 0.8; this.target.z = pond._cz + (nz / rr) * pond._rz * 0.8; }
    this.bobber.position.copy(this.target);
    this.bobber.visible = true;
    this.line.visible = true;
    this.waitT = rnd(2.2, 5.5);
    ctx.fx.splash(this.target.x, -0.1, this.target.z, 8);
    ctx.audio?.sfx('cast');
    ctx.player.farmer.hold('fishing');
    ctx.ui?.toast(ctx.t('fish.waiting'), 'info', 1600);
    // 池中是否有成熟鱼
    this.pool = this.eligible(pond);
  }
  eligible(pond) {
    const stocked = (pond.fish || []).filter((f) => f.age >= FISH[f.sp].grow);
    if (stocked.length) return { kind: 'stock', list: stocked };
    if (pond.natural) {
      const ids = Object.keys(FISH).filter((k) => FISH[k].level <= Math.max(3, P.level));
      return { kind: 'wild', list: ids };
    }
    return { kind: 'none', list: [] };
  }
  cancel() {
    if (!this.active) return;
    this.active = false;
    this.phase = 'idle';
    this.bobber.visible = false;
    this.line.visible = false;
    this.ui.classList.add('hidden');
    this.ctx.player.farmer.stop();
    this.ctx.ui?.setModal?.(false);
  }
  onClick() {
    if (!this.active) return;
    if (this.phase === 'bite') this.beginReel();
    else if (this.phase === 'wait' && this.t > 0.4) { this.cancelSoft(this.ctx.t('fish.tooEarly')); }
  }
  cancelSoft(msg) {
    if (msg) this.ctx.ui?.toast(msg, 'warn');
    this.cancel();
  }

  beginReel() {
    const ctx = this.ctx;
    this.phase = 'reel';
    // 选鱼
    const pool = this.pool;
    let sp;
    if (pool.kind === 'stock') { this.hooked = pick(pool.list); sp = this.hooked.sp; }
    else {
      // 野生:按稀有度加权
      const ids = pool.list;
      const wts = ids.map((k) => 1 / Math.pow(FISH[k].rarity, 1.6));
      let r = Math.random() * wts.reduce((a, b) => a + b, 0);
      sp = ids[0];
      for (let k = 0; k < ids.length; k++) { r -= wts[k]; if (r <= 0) { sp = ids[k]; break; } }
      this.hooked = null;
    }
    this.sp = sp;
    const diff = FISH[sp].difficulty;
    this.zoneH = 0.36 - diff * 0.16;       // 占条高比例
    this.zone = 0.3; this.zoneV = 0;
    this.fpos = 0.5; this.fv = 0; this.ftarget = 0.5; this.ftimer = 0;
    this.prog = 0.3;
    this.fspeed = 0.35 + diff * 0.9;
    this.ui.classList.remove('hidden');
    this.elHint.textContent = ctx.t('fish.reelHint');
    this.elZone.style.height = `${this.zoneH * 100}%`;
    ctx.player.farmer.hold('reel');
    ctx.audio?.sfx('bite');
    ctx.ui?.setModal?.(false);
  }

  update(dt) {
    if (!this.active) return;
    const ctx = this.ctx;
    this.t += dt;
    const player = ctx.player;
    // 鱼线
    const tip = _tip;
    const tm = player.farmer.toolMesh;
    if (tm) tm.localToWorld(tip.set(0, 1.15, 0.72)); else player.handWorld(tip);
    const pos = this.line.geometry.attributes.position;
    const bp = this.bobber.position;
    pos.setXYZ(0, tip.x, tip.y, tip.z);
    pos.setXYZ(1, bp.x, bp.y + 0.05, bp.z);
    pos.needsUpdate = true;

    if (this.phase === 'cast') {
      if (this.t > 0.5) { this.phase = 'wait'; this.t = 0; }
    } else if (this.phase === 'wait') {
      this.bobber.position.y = -0.1 + Math.sin(this.t * 2.5) * 0.015;
      if (this.pool.kind === 'none') {
        if (this.t > 3) { this.cancelSoft(ctx.t('fish.nothing')); }
      } else if (this.t >= this.waitT) {
        this.phase = 'bite'; this.t = 0;
        ctx.audio?.sfx('bite');
        ctx.fx.splash(bp.x, -0.1, bp.z, 6);
        player.farmer.hold('bite');
        ctx.ui?.toast(ctx.t('fish.bite'), 'good', 1200);
      }
    } else if (this.phase === 'bite') {
      this.bobber.position.y = -0.14 + Math.sin(this.t * 40) * 0.03;
      ctx.bubbles.show('fishbite', 'exclaim', bp.x, 0.6, bp.z, 0.7);
      if (this.t > 1.5) this.cancelSoft(ctx.t('fish.missed'));
    } else if (this.phase === 'reel') {
      this.updateReel(dt);
    }
  }
  updateReel(dt) {
    // 鱼的运动:随机目标,平滑追踪
    this.ftimer -= dt;
    if (this.ftimer <= 0) { this.ftarget = Math.random(); this.ftimer = rnd(0.6, 1.8) / (0.6 + this.fspeed); }
    this.fv += (this.ftarget - this.fpos) * this.fspeed * 8 * dt;
    this.fv *= Math.pow(0.02, dt);
    this.fpos = clamp(this.fpos + this.fv * dt * 2.2, 0.03, 0.97);
    // 玩家条
    this.zoneV += (this.hold ? 2.0 : -1.6) * dt;
    this.zoneV = clamp(this.zoneV, -1.2, 1.2) * Math.pow(0.15, dt);
    this.zone += this.zoneV * dt * 1.6;
    if (this.zone < 0) { this.zone = 0; this.zoneV = 0; }
    if (this.zone > 1 - this.zoneH) { this.zone = 1 - this.zoneH; this.zoneV = 0; }
    const inZone = this.fpos > this.zone && this.fpos < this.zone + this.zoneH;
    this.prog += (inZone ? 0.24 : -0.17) * dt;
    this.elZone.style.bottom = `${this.zone * 100}%`;
    this.elFish.style.bottom = `${this.fpos * 100}%`;
    this.elFish.classList.toggle('in', inZone);
    this.elProg.style.width = `${clamp(this.prog, 0, 1) * 100}%`;
    if (this.prog >= 1) this.catchIt();
    else if (this.prog <= 0) { this.ctx.ui?.toast(this.ctx.t('fish.escaped'), 'warn'); this.ctx.audio?.sfx('error'); this.cancel(); }
  }
  catchIt() {
    const ctx = this.ctx;
    const sp = this.sp, def = FISH[sp];
    const pond = this.pond;
    if (this.hooked) {
      const k = pond.fish.indexOf(this.hooked);
      if (k >= 0) pond.fish.splice(k, 1);
    }
    const bp = this.bobber.position;
    // 大鱼奖励:随机 0.8~1.5 倍
    const sizeK = 0.85 + Math.random() * 0.6;
    const coins = Math.round(def.sell * sizeK);
    P.addCoins(coins, [bp.x, 1.0, bp.z]);
    P.addXp(def.xp, [bp.x, 1.3, bp.z]);
    P.bump('catch');
    const first = P.discover('fish', sp);
    ctx.fx.splash(bp.x, -0.1, bp.z, 14);
    ctx.fx.coins(bp.x, 0.4, bp.z, 4);
    ctx.audio?.sfx('harvest');
    ctx.ui?.showCatch?.(sp, sizeK, coins, first);
    this.ui.classList.add('hidden');
    this.active = false;
    this.phase = 'idle';
    this.bobber.visible = false;
    this.line.visible = false;
    ctx.player.farmer.play('cheer', 0.9);
  }
}
const _tip = new THREE.Vector3();
