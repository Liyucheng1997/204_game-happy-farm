/* ============================================================
   玩家:移动 / 碰撞 / 点击寻路 / 动作队列(走到目标 → 播放动画 → 命中时生效)
   ============================================================ */
import * as THREE from 'three';
import { Farmer } from '../models/character.js';
import { P } from './state.js';
import { clamp, damp, dampAngle, TAU } from '../core/util.js';
import { cx, cz, toCell, inB, HALF } from './world.js';

export const REACH = { hand: 1.7, hoe: 1.7, seed: 1.9, can: 2.1, fert: 1.9, clear: 1.8, shovel: 1.7, rod: 3.4, animal: 1.6, house: 0.6, build: 99 };
const SPEED = 4.3;

export class Player {
  constructor(ctx) {
    this.ctx = ctx;
    this.farmer = new Farmer(P.look);
    this.group = new THREE.Group();
    this.group.add(this.farmer.group);
    this.x = 0; this.z = 4; this.vx = 0; this.vz = 0;
    this.yaw = 0; this.yawGoal = 0;
    this.radius = 0.25;
    this.queue = [];
    this.cur = null;
    this.path = null; this.pi = 0;
    this.toolShown = 'hand';
    this.blockedFn = null;         // (x,z)=>bool ,场景相关的碰撞
    this.frozen = false;           // UI 弹窗/小游戏时禁止移动
    this.speed = 0;
    this.chase = 0;
    this.sleeping = false;
    this.applyPos();
  }
  applyPos() {
    if (this.ctx.vehicles?.riding) return;
    this.group.position.set(this.x, this.groundY || 0, this.z);
    this.farmer.group.rotation.y = this.yaw;
  }
  teleport(x, z) { this.x = x; this.z = z; this.vx = this.vz = 0; this.cancel(); this.applyPos(); }
  cancel() { this.queue.length = 0; this.cur = null; this.path = null; this.farmer.stop(); if (this.ctx.fishing?.active) this.ctx.fishing.cancel(); }
  get busy() { return !!this.cur || this.queue.length > 0; }

  showTool(name) {
    if (this.toolShown === name) return;
    this.toolShown = name;
    this.farmer.setTool(name);
  }

  queueAction(a) {
    if (this.queue.length > 80) this.queue.shift();
    this.queue.push(a);
  }

  /* 碰撞检测:位置 (x,z) 与阻挡格 */
  collides(x, z) {
    if (this.blockedFn) return this.blockedFn(x, z, this.radius);
    const r = this.radius;
    const i0 = toCell(x - r), i1 = toCell(x + r), j0 = toCell(z - r), j1 = toCell(z + r);
    const w = this.ctx.world;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (w.isBlocked(i, j)) return true;
    return false;
  }

  /* -------- 每帧 -------- */
  update(dt, move, sprint) {
    const ctx = this.ctx;
    const keyMove = Math.hypot(move.x, move.z) > 0.05 && !this.frozen;
    if (keyMove && (this.cur || this.queue.length || this.path)) {
      // 玩家主动移动 → 取消自动行为
      if (!(this.cur && this.cur.phase === 'anim' && this.cur.a.lockMove)) this.cancelAuto();
    }
    let dx = 0, dz = 0;
    const lockedByAnim = this.cur && this.cur.phase === 'anim';
    if (this.frozen || lockedByAnim || this.sleeping) {
      // 不移动
    } else if (keyMove) {
      const len = Math.hypot(move.x, move.z);
      const sp = SPEED * (sprint ? 1.55 : 1) * Math.min(1, len);
      dx = (move.x / len) * sp; dz = (move.z / len) * sp;
    } else if (this.path) {
      const wp = this.path[this.pi];
      const tx = wp.x, tz = wp.z;
      const ddx = tx - this.x, ddz = tz - this.z;
      const d = Math.hypot(ddx, ddz);
      if (d < 0.14) {
        this.pi++;
        if (this.pi >= this.path.length) this.path = null;
      } else {
        const sp = SPEED * (sprint || this.queue.length > 6 ? 1.35 : 1.08);
        dx = (ddx / d) * sp; dz = (ddz / d) * sp;
      }
    }
    this.vx = damp(this.vx, dx, 16, dt);
    this.vz = damp(this.vz, dz, 16, dt);
    // 分轴碰撞
    let nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    if (this.collides(nx, this.z)) { nx = this.x; this.vx = 0; }
    if (this.collides(nx, nz)) { nz = this.z; this.vz = 0; }
    // 若已卡在阻挡格内(例如刚放置了物件),推出去
    if (this.collides(nx, nz)) this.unstick();
    else { this.x = nx; this.z = nz; }
    this.speed = Math.hypot(this.vx, this.vz);
    if (this.speed > 0.4 && !lockedByAnim) this.yawGoal = Math.atan2(this.vx, this.vz);
    this.yaw = dampAngle(this.yaw, this.yawGoal, 14, dt);

    this.updateActions(dt);
    this.farmer.update(dt, this.speed);
    this.applyPos();
    this._footT = (this._footT || 0) - dt;
    if (this.speed > 1.5 && this._footT <= 0) {
      this._footT = 0.28;
      ctx.audio?.sfx('step', 0.4);
      if (Math.random() < 0.4) ctx.fx.dust(this.x, this.z, 1, 0xb8a888);
    }
  }
  unstick() {
    if (this.unstickFn) { this.unstickFn(); return; }
    const w = this.ctx.world;
    const [i, j] = w.nearestFree(toCell(this.x), toCell(this.z));
    this.x += (cx(i) - this.x) * 0.2; this.z += (cz(j) - this.z) * 0.2;
  }
  cancelAuto() {
    this.queue.length = 0;
    this.cur = null;
    this.path = null;
    if (this.farmer.anim && this.farmer.anim !== 'fishing') this.farmer.stop();
    if (this.ctx.fishing?.active) this.ctx.fishing.cancel();
    this.showTool(P.selected.tool === 'hand' ? 'hand' : this.visualFor(P.selected.tool));
  }
  visualFor(tool) {
    if (this.inHouse) return 'hand';
    return { hand: 'hand', hoe: 'hoe', seed: 'seed', can: 'can', fert: 'fert', clear: 'axe', shovel: 'shovel', rod: 'rod', build: 'hammer' }[tool] || 'hand';
  }

  /* -------- 动作状态机 -------- */
  updateActions(dt) {
    const ctx = this.ctx;
    const w = ctx.world;
    if (!this.cur) {
      const a = this.queue.shift();
      if (!a) {
        if (!this.frozen && !this.farmer.playing && this.farmer.anim !== 'fishing') this.showTool(this.visualFor(P.selected.tool));
        return;
      }
      this.cur = { a, phase: 'prep', t: 0 };
    }
    const c = this.cur;
    const a = c.a;
    if (c.phase === 'prep') {
      // 询问 Actions 该动作是否有效、需要怎样的动画
      const plan = ctx.actions.prepare(a);
      if (!plan) { this.cur = null; return; }
      c.plan = plan;
      c.phase = 'go';
      c.repath = 0;
    }
    if (c.phase === 'go') {
      const plan = c.plan;
      const [tx, tz] = plan.targetPos();
      const dist = Math.hypot(tx - this.x, tz - this.z);
      if (dist <= plan.reach) {
        this.path = null;
        c.phase = 'anim';
        c.t = 0;
        this.faceTo(tx, tz);
        this.showTool(plan.toolModel || this.visualFor(a.tool));
        this.farmer.play(plan.anim, plan.dur);
        if (plan.begin) plan.begin();
        return;
      }
      c.repath -= dt;
      if (!this.path || c.repath <= 0) {
        c.repath = plan.chase ? 0.35 : 1.0;
        const si = toCell(this.x), sj = toCell(this.z);
        const ti = toCell(tx), tj = toCell(tz);
        const p = w.pathNear(si, sj, ti, tj, Math.max(0.9, plan.reach - 0.45));
        if (!p) {
          if (dist > plan.reach + 0.6) { ctx.ui?.toast(ctx.t('toast.cantReach'), 'warn'); this.cur = null; this.path = null; this.queue.length = 0; return; }
          // 离得已经很近,只是被挡:直接开始
          this.path = null;
          c.phase = 'anim'; c.t = 0;
          this.faceTo(tx, tz);
          this.showTool(plan.toolModel || this.visualFor(a.tool));
          this.farmer.play(plan.anim, plan.dur);
          return;
        }
        this.path = p.slice(1).map(([i, j]) => ({ x: cx(i), z: cz(j) }));
        this.pi = 0;
        if (!this.path.length) this.path = null;
      }
      return;
    }
    if (c.phase === 'anim') {
      c.t += dt;
      const plan = c.plan;
      if (plan.tick) plan.tick(c.t / plan.dur);
      if (!c.applied && c.t >= plan.dur * plan.impact) {
        c.applied = true;
        const [tx, tz] = plan.targetPos();
        this.faceTo(tx, tz);
        const res = plan.apply();
        c.result = res;
        if (res && res.reason) ctx.actions.reportFail(res);
      }
      if (c.t >= plan.dur) {
        const res = c.result;
        this.cur = null;
        if (res && res.reason && res.reason !== 'pondHasFish') this.queue.length = 0;   // 钱不够等:清空队列
        if (plan.after) plan.after(res);
      }
    }
  }
  faceTo(x, z) {
    const a = Math.atan2(x - this.x, z - this.z);
    this.yawGoal = a; this.yaw = a;
  }
  /* 右手位置(世界坐标),用于喷水粒子 */
  handWorld(out = new THREE.Vector3()) {
    this.farmer.hand.getWorldPosition(out);
    return out;
  }
}
