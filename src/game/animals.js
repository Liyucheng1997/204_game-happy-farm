/* ============================================================
   动物系统:漫游 AI / 饥饿 / 产出 / 互动 / 存档
   ============================================================ */
import * as THREE from 'three';
import { AnimalRig, animalHeight } from '../models/animals.js';
import { ANIMALS, ANIMAL_CAP } from './data.js';
import { P, events } from './state.js';
import { mulberry32, rnd, chance, dampAngle, damp, clamp, TAU, pick } from '../core/util.js';
import { cx, cz, idx, inB, toCell, HALF } from './world.js';

const RADIUS = { chicken: 0.32, duck: 0.32, rabbit: 0.3, sheep: 0.5, pig: 0.5, cow: 0.85, goat: 0.5, alpaca: 0.7, dog: 0.42, cat: 0.32 };
const SPEED = { chicken: 0.9, duck: 0.8, rabbit: 1.4, sheep: 0.8, pig: 0.85, cow: 0.7, goat: 1.0, alpaca: 0.9, dog: 2.2, cat: 1.5 };
let _aid = 1;

export class Animal {
  constructor(species, x, z, variant = 0, baby = true) {
    this.id = _aid++;
    this.species = species;
    this.variant = variant;
    this.def = ANIMALS[species];
    this.x = x; this.z = z; this.yaw = Math.random() * TAU;
    this.homeX = x; this.homeZ = z;
    this.age = baby ? 0 : this.def.grow;
    this.fed = baby ? 60 : 0;      // 幼崽出生自带一点饱食
    this.love = 0;
    this.prodT = 0;
    this.state = 'idle'; this.stateT = rnd(0.5, 3);
    this.tx = x; this.tz = z;
    this.speed = 0;
    this.removed = false;
    this.petCd = 0;
    this.rig = null;
    this.size = RADIUS[species] * 1.8;
  }
  get adult() { return this.age >= this.def.grow; }
  get age01() { return clamp(this.age / this.def.grow, 0, 1); }
  get productReady() { return !!this.def.product && this.adult && this.prodT >= this.def.product.time; }
  get hungry() { return !this.def.pet && this.fed <= 0; }
}

export class AnimalManager {
  constructor(ctx, scene) {
    this.ctx = ctx;
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.list = [];
    this.active = true;
  }
  clear() {
    for (const a of this.list) this.disposeRig(a);
    this.list = [];
  }
  count(nonPets = false) { return this.list.filter((a) => !nonPets || !a.def.pet).length; }
  build(a) {
    this.disposeRig(a);
    const baby = !a.adult;
    a.rig = new AnimalRig(a.species, { variant: a.variant, baby });
    a.rig.setAge(a.def.pet ? 0.6 + 0.4 * a.age01 : 0.4 + 0.6 * a.age01);
    a.rig.baby = baby;
    a.rig.setSheared(a.species === 'sheep' && a.prodT < a.def.product.time * 0.5 && a.adult);
    this.group.add(a.rig.group);
    a.rig.group.position.set(a.x, 0, a.z);
  }
  disposeRig(a) {
    if (!a.rig) return;
    this.group.remove(a.rig.group);
    a.rig.dispose();
    a.rig = null;
  }
  add(species, x, z, variant, baby = true) {
    const def = ANIMALS[species];
    const a = new Animal(species, x, z, variant ?? Math.floor(Math.random() * (def.variants || 1)), baby);
    this.list.push(a);
    this.build(a);
    return a;
  }
  remove(a) {
    a.removed = true;
    this.disposeRig(a);
    this.list = this.list.filter((x) => x !== a);
  }

  /* 购买:在玩家附近的空地生成 */
  buy(species) {
    const def = ANIMALS[species];
    if (P.level < def.level) return { ok: false, reason: 'locked', need: def.level };
    if (this.list.length >= ANIMAL_CAP) return { ok: false, reason: 'cap' };
    if (!P.spend(def.cost)) return { ok: false, reason: 'coins', need: def.cost };
    const p = this.ctx.player;
    const w = this.ctx.world;
    let pos = null;
    for (let tries = 0; tries < 40 && !pos; tries++) {
      const a = Math.random() * TAU, r = 1.6 + Math.random() * 2.4;
      const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (this.walkable(x, z)) pos = [x, z];
    }
    if (!pos) pos = [p.x, p.z + 1];
    const an = this.add(species, pos[0], pos[1]);
    P.bump('animalsBought');
    P.discover('animal', species);
    this.recount();
    this.ctx.fx.sparkle(pos[0], 0.4, pos[1], 0xffe680, 10, 0.4);
    this.ctx.fx.hearts(pos[0], 0.7, pos[1], 3);
    this.ctx.audio?.animal(species);
    return { ok: true, animal: an };
  }
  recount() {
    P.setStat('animals', this.list.length);
    const kinds = new Set(this.list.map((a) => a.species));
    for (const k of kinds) P.discover('animal', k);
    P.setStat('animalKinds', Object.keys(P.kinds.animal).length);
  }

  walkable(x, z) {
    const w = this.ctx.world;
    const i = toCell(x), j = toCell(z);
    if (!inB(i, j) || w.isBlocked(i, j)) return false;
    const n = idx(i, j);
    if (w.soil[n]) return false;
    const e = w.entityAt(i, j);
    if (e && (e.kind === 'crop' || e.kind === 'flower')) return false;
    return true;
  }

  update(dt) {
    const p = this.ctx.player;
    for (const a of this.list) {
      // 年龄 / 饥饿 / 产出
      const wasAdult = a.adult;
      a.age += dt;
      if (!wasAdult && a.adult) { this.build(a); this.ctx.fx.sparkle(a.x, 0.5, a.z, 0xffe680, 8, 0.4); }
      if (a.fed > 0) a.fed -= dt;
      if (a.love > 0) a.love -= dt;
      if (a.petCd > 0) a.petCd -= dt;
      if (a.def.product && a.adult && a.fed > 0 && a.prodT < a.def.product.time) {
        const before = a.prodT;
        a.prodT = Math.min(a.def.product.time, a.prodT + dt * (a.love > 0 ? 1.3 : 1));
        if (a.species === 'sheep' && before < a.def.product.time * 0.5 && a.prodT >= a.def.product.time * 0.5 && a.rig) a.rig.setSheared(false);
        if (before < a.def.product.time && a.prodT >= a.def.product.time) this.ctx.audio?.sfx('ripe', 0.4);
      }
      // 行为
      this.ai(a, dt, p);
      if (a.rig) {
        a.rig.group.position.set(a.x, 0, a.z);
        a.rig.group.rotation.y = a.yaw;
        a.rig.update(dt, a.speed, { happy: a.love > 0, sleep: this.ctx.sky?.isNight && !a.def.pet && a.state === 'idle' && Math.hypot(a.x - p.x, a.z - p.z) > 6 });
      }
    }
  }

  ai(a, dt, p) {
    const sp = SPEED[a.species] * (a.adult ? 1 : 1.1);
    let moving = false;
    a.stateT -= dt;
    // 宠物跟随
    if (a.def.pet) {
      const d = Math.hypot(p.x - a.x, p.z - a.z);
      if (d > 3.2 && !this.ctx.inHouse) { a.state = 'follow'; a.tx = p.x + (Math.random() - 0.5) * 1.5; a.tz = p.z + (Math.random() - 0.5) * 1.5; }
      else if (a.state === 'follow' && d < 1.6) { a.state = 'idle'; a.stateT = rnd(1, 3); }
    }
    if (a.state === 'idle') {
      if (a.stateT <= 0) {
        // 选一个新目标
        for (let t = 0; t < 8; t++) {
          const ang = Math.random() * TAU, r = rnd(0.8, a.def.pet ? 3 : 4.5);
          const bx = a.def.pet ? (p.x + a.x) / 2 : a.homeX, bz = a.def.pet ? (p.z + a.z) / 2 : a.homeZ;
          const x = bx + Math.cos(ang) * r, z = bz + Math.sin(ang) * r;
          if (this.walkable(x, z) && this.lineClear(a.x, a.z, x, z)) { a.tx = x; a.tz = z; a.state = 'walk'; break; }
        }
        if (a.state !== 'walk') a.stateT = rnd(1, 3);
      }
    }
    if (a.state === 'walk' || a.state === 'follow') {
      const dx = a.tx - a.x, dz = a.tz - a.z;
      const d = Math.hypot(dx, dz);
      const s = a.state === 'follow' ? sp * 1.8 : sp;
      if (d < 0.12) { a.state = 'idle'; a.stateT = rnd(1.5, 5); }
      else {
        const nx = a.x + (dx / d) * s * dt, nz = a.z + (dz / d) * s * dt;
        if (this.walkable(nx, nz)) { a.x = nx; a.z = nz; moving = true; a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), 8, dt); }
        else { a.state = 'idle'; a.stateT = rnd(0.5, 2); }
      }
    }
    a.speed = moving ? (a.state === 'follow' ? sp * 1.8 : sp) : 0;
    // 若被放置物压住,推出
    if (!this.walkable(a.x, a.z)) {
      const w = this.ctx.world;
      const [i, j] = w.nearestFree(toCell(a.x), toCell(a.z));
      a.x += (cx(i) - a.x) * 0.1; a.z += (cz(j) - a.z) * 0.1;
    }
  }
  lineClear(x0, z0, x1, z1) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4);
    for (let k = 1; k <= n; k++) if (!this.walkable(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n)) return false;
    return true;
  }

  /* ---- 拾取 ---- */
  pickRay(ray) {
    let best = null;
    const s = new THREE.Sphere();
    const out = new THREE.Vector3();
    for (const a of this.list) {
      const h = animalHeight(a.species) * (0.55 + 0.45 * a.age01);
      s.center.set(a.x, h / 2, a.z);
      s.radius = Math.max(0.35, RADIUS[a.species] * 1.15 * (0.6 + 0.4 * a.age01));
      if (ray.intersectSphere(s, out)) {
        const d = ray.origin.distanceTo(out);
        if (!best || d < best.dist) best = { animal: a, dist: d };
      }
    }
    return best;
  }

  /* ---- 互动 ---- */
  interactKind(a) {
    if (a.productReady) return 'collect';
    if (a.hungry && a.adult) return 'feed';
    if (a.hungry && !a.def.pet) return 'feed';
    return 'pet';
  }
  interact(a) {
    const fx = this.ctx.fx, audio = this.ctx.audio;
    const kind = this.interactKind(a);
    const y = animalHeight(a.species);
    if (kind === 'collect') {
      const pr = a.def.product;
      const n = 1;
      P.addCoins(pr.sell, [a.x, y + 0.5, a.z]);
      P.addXp(pr.xp, [a.x, y + 0.8, a.z]);
      fx.coins(a.x, y, a.z, 4);
      audio?.sfx('harvest');
      a.prodT = 0;
      if (a.species === 'sheep' && a.rig) a.rig.setSheared(true);
      P.bump('product');
      P.discover('product', a.species);
      a.rig?.jump();
      return { ok: true };
    }
    if (kind === 'feed') {
      if (!P.spend(a.def.feedCost)) return { ok: false, reason: 'coins', need: a.def.feedCost };
      a.fed = a.def.feedDur;
      a.rig?.eat(1.6);
      fx.leaves(a.x, y * 0.5, a.z, 0xe6c860, 4);
      audio?.sfx('eat');
      P.bump('feed');
      return { ok: true };
    }
    // 抚摸
    if (a.petCd > 0) return { ok: true };
    a.petCd = 2;
    a.love = Math.min(a.love + 120, 240);
    fx.hearts(a.x, y + 0.3, a.z, 4);
    audio?.animal(a.species);
    a.rig?.jump();
    P.bump('pet');
    if (a.def.pet && Math.random() < 0.15) P.addXp(2, [a.x, y + 0.6, a.z]);
    return { ok: true };
  }

  /* 气泡 */
  showBubbles(bubbles, near) {
    for (const a of this.list) {
      const y = animalHeight(a.species) * (0.55 + 0.45 * a.age01) + 0.35;
      if (a.productReady) bubbles.show('a' + a.id, a.def.product.icon, a.x, y, a.z, 0.6);
      else if (near && a.hungry && a.adult && !a.def.pet) bubbles.show('a' + a.id, 'food', a.x, y, a.z, 0.5);
    }
  }

  serialize() {
    return this.list.map((a) => ({ sp: a.species, v: a.variant, x: +a.x.toFixed(2), z: +a.z.toFixed(2), age: Math.round(a.age), fed: Math.round(a.fed), love: Math.round(a.love), prodT: Math.round(a.prodT) }));
  }
  load(data) {
    this.clear();
    for (const d of data || []) {
      if (!ANIMALS[d.sp]) continue;
      const a = new Animal(d.sp, d.x, d.z, d.v, false);
      a.age = d.age; a.fed = d.fed; a.love = d.love; a.prodT = d.prodT;
      this.list.push(a);
      this.build(a);
    }
    this.recount();
  }
  /* 离线追赶 */
  catchUp(sec) {
    for (const a of this.list) {
      a.age += sec;
      a.fed = Math.max(0, a.fed - sec);
      if (a.def.product && a.adult) a.prodT = Math.min(a.def.product.time, a.prodT + Math.min(sec, a.fed + 60));
      if (a.rig) this.build(a);
    }
  }
  setVisible(v) { this.group.visible = v; }
}
