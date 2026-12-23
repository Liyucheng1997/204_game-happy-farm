/* ============================================================
   HouseMode —— 房屋内部:可走动、可睡觉、可自由装修的室内小世界
   房间坐标:x∈[0,W], z∈[0,D];背墙在 z=0,左墙在 x=0;相机在 (+x,+z) 方向看向房间。
   ============================================================ */
import * as THREE from 'three';
import { FURN, FURN_CATS, FURN_CAT_NAMES, FABRICS, isRug } from '../models/furniture.js';
import { getDef } from '../gfx/instances.js';
import { MAT, glowMat, U } from '../gfx/materials.js';
import { floorTexture, wallTexture, floorCanvas, wallCanvas, FLOOR_STYLES, WALL_STYLES, FLOOR_NAMES, WALL_NAMES } from '../gfx/roomtex.js';
import { FX } from '../gfx/fx.js';
import { FishRig } from '../models/fish.js';
import { CameraRig } from './camera.js';
import { P, events } from './state.js';
import { HOUSE_LEVELS, FISH } from './data.js';
import { t, nm } from '../ui/i18n.js';
import { icon } from '../ui/svg.js';
import { Icons } from '../ui/icons.js';
import { fmtNum, el, clamp, lerp, TAU, rnd, pick } from '../core/util.js';

const H = 3.2;            // 墙高
const TRIM = 0xe8dcc0;

export class HouseMode {
  constructor(game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.rig = new CameraRig(window.innerWidth / window.innerHeight);
    this.rig.camera.fov = 32;
    this.rig.camera.updateProjectionMatrix();
    this.rig.follow = false;
    this.rig.minDist = 5; this.rig.maxDist = 34; this.rig.minPitch = 0.35; this.rig.maxPitch = 1.2;
    this.rig.bounds = { x: 30, z: 30 };
    this.data = { floor: 0, wall: 0, items: [] };
    this.uid = 1;
    this.W = 6; this.D = 6;
    this.roomGroup = new THREE.Group();
    this.itemGroup = new THREE.Group();
    this.scene.add(this.roomGroup, this.itemGroup);
    this.meshes = new Map();
    this.decorate = false;
    this.mode = 'place';      // place | move | sell
    this.cat = 'bed';
    this.item = null;         // {id, c, free?, from?}
    this.rot = 0;
    this.colorIdx = 0;
    this.marks = [];
    this.ghost = null;
    this.ghostKey = null;
    this.valid = false;
    this.cell = null;
    this.arrive = null;
    this.active = false;
    this.lights = [];
    this.t = 0;
    this.floorMat = null;
    this.setupLights();
    this.fx = new FX(this.scene, this.rig.camera);
    this.ray = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.buildBar();
  }

  /* ---------------- 灯光 ---------------- */
  setupLights() {
    this.hemi = new THREE.HemisphereLight(0xfff2dc, 0x8a6a50, 1.1);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    for (let i = 0; i < 5; i++) {
      const l = new THREE.PointLight(0xffc27a, 0, 8, 1.6);
      l.visible = false;
      this.scene.add(l);
      this.lights.push(l);
    }
    this.scene.background = new THREE.Color(0xbfe0f8);
  }

  /* ---------------- 存档 ---------------- */
  serialize() { return { floor: this.data.floor, wall: this.data.wall, items: this.data.items.map((i) => ({ ...i })), uid: this.uid }; }
  load(d) {
    this.data = d && d.items ? { floor: d.floor || 0, wall: d.wall || 0, items: d.items.map((i) => ({ ...i })) } : { floor: 0, wall: 0, items: [] };
    this.uid = d?.uid || this.data.items.reduce((m, i) => Math.max(m, i.uid || 0), 0) + 1;
    if (this.data.items.length === 0 && !d?.items) this.defaultFurnish();
    else for (const it of this.data.items) it.uid = it.uid || this.uid++;
  }
  defaultFurnish() {
    // 新家的初始家具:一张床、一张桌子
    const add = (id, i, j, rot = 0, c = 0) => this.data.items.push({ uid: this.uid++, id, i, j, rot, c, on: true });
    add('bed_single', 4, 0, 0, 0);
    add('table_dining', 0, 3, 1, 0);
    add('chest', 0, 1, 1, 0);
    add('rug_round', 2, 2, 0, 1);
    add('plant_small', 5, 3, 0, 0);
    this.data.items.push({ uid: this.uid++, id: 'window_a', side: 'back', idx: 1, on: true, rot: 0, c: 0 });
    this.data.items.push({ uid: this.uid++, id: 'painting_a', side: 'left', idx: 3, on: true, rot: 0, c: 0 });
  }

  get dims() {
    const r = HOUSE_LEVELS[Math.min(2, P.houseLevel - 1)].room;
    return { W: r[0], D: r[1] };
  }
  get doorI() { return Math.floor(this.W / 2) - 1; }

  /* ---------------- 房间搭建 ---------------- */
  buildRoom() {
    const { W, D } = this.dims;
    this.W = W; this.D = D;
    const g = this.roomGroup;
    for (const c of [...g.children]) { g.remove(c); c.traverse?.((o) => { if (o.isMesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { m.map?.dispose(); m.dispose(); }); } }); }
    const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
    const mesh = (geo, mat, x, y, z, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; g.add(m); return m; };
    // 地板
    const ft = floorTexture(this.data.floor, W, D);
    this.floorMat = new THREE.MeshStandardMaterial({ map: ft, roughness: 0.75 });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), this.floorMat);
    fl.position.set(W / 2, 0, D / 2); fl.receiveShadow = true; fl.name = 'floor'; g.add(fl);
    // 底座
    mesh(new THREE.BoxGeometry(W + 1.0, 0.9, D + 1.0), std(0x8a5e34), W / 2 + 0.25, -0.52, D / 2 + 0.25, false);
    mesh(new THREE.BoxGeometry(W + 1.1, 0.12, D + 1.1), std(0xc99a5e), W / 2 + 0.25, -0.075, D / 2 + 0.25, false);
    // 墙(仅室内一面贴墙纸)
    const wt1 = wallTexture(this.data.wall, W), wt2 = wallTexture(this.data.wall, D);
    const trim = std(TRIM), outer = std(0xd8c8a0);
    const wallMats = (map) => [trim, trim, trim, trim, new THREE.MeshStandardMaterial({ map, roughness: 0.9 }), outer];
    const back = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, H, 0.3), wallMats(wt1));
    back.position.set(W / 2 - 0.15 + 0.15, H / 2, -0.15); back.castShadow = true; back.receiveShadow = true; g.add(back);
    const leftMats = [new THREE.MeshStandardMaterial({ map: wt2, roughness: 0.9 }), outer, trim, trim, trim, trim];
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.3, H, D), leftMats);
    left.position.set(-0.15, H / 2, D / 2); left.castShadow = true; left.receiveShadow = true; g.add(left);
    // 修正背墙贴图 uv:BoxGeometry 的 +z 面 uv 覆盖整面,因此 repeat 已按长度设置
    // 踢脚线 / 顶线
    mesh(new THREE.BoxGeometry(W, 0.18, 0.06), std(TRIM), W / 2, 0.09, 0.03);
    mesh(new THREE.BoxGeometry(0.06, 0.18, D), std(TRIM), 0.03, 0.09, D / 2);
    mesh(new THREE.BoxGeometry(W, 0.1, 0.08), std(TRIM), W / 2, H - 0.05, 0.04);
    mesh(new THREE.BoxGeometry(0.08, 0.1, D), std(TRIM), 0.04, H - 0.05, D / 2);
    // 门
    const di = this.doorI;
    const dx = di + 0.5;
    const door = new THREE.Group();
    const dm = std(0xc98a4a), dfm = std(0xf6f0e0);
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; door.add(o); return o; };
    add(new THREE.BoxGeometry(1.25, 2.35, 0.12), dfm, 0, 1.175, 0.06);
    add(new THREE.BoxGeometry(0.98, 2.15, 0.1), dm, 0, 1.075, 0.11);
    add(new THREE.BoxGeometry(0.66, 0.78, 0.04), std(0xd9a860), 0, 1.6, 0.17);
    add(new THREE.BoxGeometry(0.66, 0.78, 0.04), std(0xd9a860), 0, 0.62, 0.17);
    add(new THREE.SphereGeometry(0.055, 8, 6), std(0xd8b030, { metalness: 0.4, roughness: 0.4 }), 0.34, 1.05, 0.2);
    add(new THREE.BoxGeometry(1.0, 0.03, 0.6), std(0x6a8a4a), 0, 0.02, 0.6);
    door.position.set(dx, 0, 0);
    door.name = 'door';
    g.add(door);
    this.doorObj = door;
    // 阴影相机范围
    const R = Math.max(W, D) * 0.95 + 1;
    const sc = this.sun.shadow.camera;
    sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = 60; sc.updateProjectionMatrix();
    this.sun.position.set(W / 2 + 9, 14, D / 2 + 8);
    this.sun.target.position.set(W / 2, 0, D / 2);
    // 相机
    const dist = Math.max(W, D) * 1.55 + 4;
    this.rig.target.set(W / 2, 0.9, D / 2); this.rig.goal.copy(this.rig.target);
    this.rig.distGoal = dist; this.rig.dist = dist;
    this.rig.yaw = this.rig.yawGoal = 0.785; this.rig.pitch = this.rig.pitchGoal = 0.72;
    this.rig.maxDist = dist * 1.6;
  }
  setFloor(i) {
    this.data.floor = i;
    const tx = floorTexture(i, this.W, this.D);
    this.floorMat.map?.dispose(); this.floorMat.map = tx; this.floorMat.needsUpdate = true;
  }
  setWall(i) { this.data.wall = i; this.buildRoom(); this.rebuildItems(); }

  /* ---------------- 家具网格 ---------------- */
  footprint(it) {
    const def = FURN[it.id];
    const odd = it.rot & 1;
    return [odd ? def.d : def.w, odd ? def.w : def.d];
  }
  blockedGrid() {
    const g = Array.from({ length: this.D }, () => new Array(this.W).fill(false));
    for (const it of this.data.items) {
      const def = FURN[it.id];
      if (def.layer !== 'floor') continue;
      const [w, d] = this.footprint(it);
      for (let j = it.j; j < it.j + d; j++) for (let i = it.i; i < it.i + w; i++) if (g[j]?.[i] !== undefined) g[j][i] = true;
    }
    return g;
  }
  occupiedBy(layer, exclude) {
    const g = Array.from({ length: this.D }, () => new Array(this.W).fill(false));
    for (const it of this.data.items) {
      if (it === exclude) continue;
      const def = FURN[it.id];
      if (def.layer !== layer) continue;
      const [w, d] = this.footprint(it);
      for (let j = it.j; j < it.j + d; j++) for (let i = it.i; i < it.i + w; i++) if (g[j]?.[i] !== undefined) g[j][i] = true;
    }
    return g;
  }
  canPlace(id, i, j, rot, side, idx, exclude = null) {
    const def = FURN[id];
    if (def.layer === 'wall') {
      const max = side === 'back' ? this.W : this.D;
      if (!side || idx < 0 || idx + def.w > max) return false;
      if (side === 'back' && idx < this.doorI + 1 && idx + def.w > this.doorI) return false;   // 门口
      for (const o of this.data.items) {
        if (o === exclude || FURN[o.id].layer !== 'wall' || o.side !== side) continue;
        if (idx < o.idx + FURN[o.id].w && idx + def.w > o.idx) return false;
      }
      return true;
    }
    const odd = rot & 1;
    const w = odd ? def.d : def.w, d = odd ? def.w : def.d;
    if (i < 0 || j < 0 || i + w > this.W || j + d > this.D) return false;
    if (def.layer === 'ceiling') {
      return !this.data.items.some((o) => o !== exclude && FURN[o.id].layer === 'ceiling' && o.i === i && o.j === j);
    }
    if (def.wallOnly && !((j === 0 && rot === 0) || (i === 0 && rot === 1))) return false;
    // 门口保护
    if (def.layer === 'floor' && i <= this.doorI && this.doorI < i + w && j < 2) return false;
    const occ = this.occupiedBy(def.layer, exclude);
    for (let b = j; b < j + d; b++) for (let a = i; a < i + w; a++) if (occ[b][a]) return false;
    return true;
  }

  /* ---------------- 家具实体 ---------------- */
  spawnMesh(it) {
    const def = FURN[it.id];
    const key = `furn:${it.id}:${def.colors ? it.c || 0 : 0}`;
    const d = getDef(key);
    const root = new THREE.Group();
    const solid = new THREE.Mesh(d.geo, MAT.solid());
    solid.castShadow = def.layer !== 'rug' && def.layer !== 'wall'; solid.receiveShadow = true;
    root.add(solid);
    let glow = null;
    if (d.glow) { glow = new THREE.Mesh(d.glow, glowMat()); root.add(glow); }
    root.userData.item = it;
    const [w, dd] = this.footprint(it);
    if (def.layer === 'wall') {
      const y = def.y;
      if (it.side === 'back') { root.position.set(it.idx + def.w / 2, y, 0); root.rotation.y = 0; }
      else { root.position.set(0, y, it.idx + def.w / 2); root.rotation.y = Math.PI / 2; }
    } else if (def.layer === 'ceiling') {
      root.position.set(it.i + 0.5, H - 0.6, it.j + 0.5);
    } else {
      root.position.set(it.i + w / 2, def.layer === 'rug' ? 0.012 : 0, it.j + dd / 2);
      root.rotation.y = it.rot * (Math.PI / 2);
    }
    this.itemGroup.add(root);
    const rec = { root, solid, glow, it, fish: [] };
    if (def.tank) this.fillTank(rec);
    this.meshes.set(it.uid, rec);
    if (glow && def.light) glow.visible = it.on !== false;
    return rec;
  }
  fillTank(rec) {
    const known = Object.keys(P.kinds.fish);
    const list = known.length ? known : ['goldfish'];
    for (let k = 0; k < 4; k++) {
      const rig = new FishRig(list[k % list.length], 0.3);
      rig.group.scale.setScalar(0.24);
      rig.s = { x: rnd(-0.6, 0.6), y: rnd(0.9, 1.25), z: rnd(-0.12, 0.12), dir: k % 2 ? 1 : -1, sp: rnd(0.2, 0.5) };
      rec.root.add(rig.group);
      rec.fish.push(rig);
    }
  }
  removeMesh(uid) {
    const r = this.meshes.get(uid);
    if (!r) return;
    this.itemGroup.remove(r.root);
    r.fish.forEach((f) => f.dispose());
    this.meshes.delete(uid);
  }
  rebuildItems() {
    for (const uid of [...this.meshes.keys()]) this.removeMesh(uid);
    for (const it of this.data.items) this.spawnMesh(it);
  }
  addItem(it) {
    it.uid = this.uid++;
    this.data.items.push(it);
    const rec = this.spawnMesh(it);
    rec.root.scale.setScalar(0.01);
    rec.pop = 0;
    return it;
  }
  removeItem(it) {
    const k = this.data.items.indexOf(it);
    if (k >= 0) this.data.items.splice(k, 1);
    this.removeMesh(it.uid);
  }

  /* ---------------- 进出 ---------------- */
  async enter() {
    const game = this.game, ui = game.ui;
    if (game.mode === 'house') return;
    await ui.fade(true);
    game.player.cancel();
    game.mode = 'house';
    game.inHouse = true;
    this.active = true;
    document.body.classList.add('in-house');
    game.selectTool('hand');
    game.farmRig = game.rig;
    game.rig = this.rig;
    this.buildRoom();
    this.rebuildItems();
    game.vehicles.setVisible(false); game.visitors.setVisible(false);
    game.post.farm = false;
    game.post.setScene(this.scene, this.rig.camera);
    game.fx.setCamera(this.rig.camera);
    // 玩家进屋
    const p = game.player;
    this.scene.add(p.group);
    p.blockedFn = (x, z, r) => this.playerBlocked(x, z, r);
    p.unstickFn = () => {};
    p.inHouse = true;
    p.groundY = 0;
    p.showTool('hand');
    p.teleport(this.doorI + 0.5, 1.5);
    p.yaw = p.yawGoal = 0;
    game.animals.setVisible(false);
    game.controls.enabled = true;
    this.decorate = false; this.item = null; this.showBar();
    this.applyLighting(0);
    this.onResize(window.innerWidth / window.innerHeight);
    game.audio.sfx('open');
    await ui.fade(false);
    ui.hint(t('house.hint'));
    setTimeout(() => ui.hint(null), 5000);
    events.emit('houseEnter');
  }
  async exit() {
    const game = this.game, ui = game.ui;
    if (game.mode !== 'house') return;
    this.setDecorate(false);
    await ui.fade(true);
    const p = game.player;
    p.cancel();
    this.scene.remove(p.group);
    game.scene.add(p.group);
    p.blockedFn = null; p.unstickFn = null; p.inHouse = false;
    game.mode = 'farm';
    game.inHouse = false;
    this.active = false;
    document.body.classList.remove('in-house');
    game.rig = game.farmRig;
    this.showBar();
    game.vehicles.setVisible(true); game.visitors.setVisible(true);
    game.post.farm = true;
    game.post.setScene(game.scene, game.rig.camera);
    game.fx.setCamera(game.rig.camera);
    const [fi, fj] = game.world.doorFront();
    p.teleport(fi + 0.5 - 20, fj + 1.3 - 20 + 0.2);
    p.showTool(p.visualFor(game.tool));
    game.animals.setVisible(true);
    game.rig.target.set(p.x, 0.6, p.z); game.rig.goal.copy(game.rig.target);
    game.controls.enabled = true;
    await ui.fade(false);
    game.world.markAll();
  }
  escape() {
    if (this.decorate) { if (this.item) { this.restoreMoved(); this.item = null; this.refreshDrawer(); } else this.setDecorate(false); return true; }
    return false;
  }
  onResize(aspect) {
    this.rig.setAspect(aspect);
    this.fx?.resize(window.innerHeight * this.game.renderer.getPixelRatio(), this.rig.camera.fov);
  }
  onHouseUpgraded() {
    // 房子升级后重新计算房间尺寸(家具保持原位)
    if (this.active) { this.buildRoom(); this.rebuildItems(); }
  }

  /* ---------------- 碰撞 / 寻路 ---------------- */
  playerBlocked(x, z, r) {
    if (x < r + 0.05 || z < r + 0.05 || x > this.W - r || z > this.D - r) return true;
    const g = this._bg || (this._bg = this.blockedGrid());
    const i0 = Math.floor(x - r), i1 = Math.floor(x + r), j0 = Math.floor(z - r), j1 = Math.floor(z + r);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (g[j]?.[i]) return true;
    return false;
  }
  invalidateGrid() { this._bg = null; }
  pathTo(sx, sz, gx, gz, reach = 0.4) {
    const g = this.blockedGrid();
    const W = this.W, D = this.D;
    const si = clamp(Math.floor(sx), 0, W - 1), sj = clamp(Math.floor(sz), 0, D - 1);
    const key = (i, j) => j * W + i;
    const open = [[0, si, sj]], came = new Map(), cost = new Map([[key(si, sj), 0]]);
    const goalOk = (i, j) => Math.hypot(i + 0.5 - gx, j + 0.5 - gz) <= reach + 0.5 && !g[j][i];
    let guard = 0, found = null;
    const closed = new Set();
    while (open.length && guard++ < 800) {
      let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [, ci, cj] = open.splice(bi, 1)[0];
      const ck = key(ci, cj);
      if (closed.has(ck)) continue; closed.add(ck);
      if (goalOk(ci, cj)) { found = ck; break; }
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= D || g[nj][ni]) continue;
        if (di && dj && (g[cj][ci + di] || g[cj + dj][ci])) continue;
        const nk = key(ni, nj), nc = cost.get(ck) + (di && dj ? 1.414 : 1);
        if (nc < (cost.get(nk) ?? 1e9)) { cost.set(nk, nc); came.set(nk, ck); open.push([nc + Math.hypot(ni + 0.5 - gx, nj + 0.5 - gz), ni, nj]); }
      }
    }
    if (found === null) return null;
    const pts = [];
    let k = found;
    while (k !== undefined && k !== key(si, sj)) { pts.push({ x: (k % W) + 0.5, z: Math.floor(k / W) + 0.5 }); k = came.get(k); }
    return pts.reverse();
  }

  /* ---------------- 光照 / 时间 ---------------- */
  applyLighting(dt) {
    const sky = this.game.sky;
    const night = sky.night;
    const day = 1 - night;
    this.hemi.intensity = lerp(1.0, 1.25, day) * (1 - sky.cloudy * 0.2);
    this.hemi.color.set(0xfff2dc).lerp(new THREE.Color(0x6a78b0), night * 0.7);
    this.sun.intensity = 2.6 * day * (1 - sky.cloudy * 0.4) + 0.55 * night + 0.25;
    this.sun.color.copy(sky.sunLight.color);
    if (night > 0.5) this.sun.color.set(0x8aa0e8);
    const bg = this.scene.background;
    bg.copy(sky.skyU.uHor.value).lerp(sky.skyU.uTop.value, 0.4).multiplyScalar(0.8);
    let n = 0;
    for (const rec of this.meshes.values()) {
      const def = FURN[rec.it.id];
      if (def.light || def.fire) {
        const on = rec.it.on !== false;
        const l = this.lights[n++];
        if (!l) continue;
        l.visible = on;
        if (on) {
          const wp = rec.root.getWorldPosition(_v);
          l.position.set(wp.x, def.layer === 'ceiling' ? wp.y - 0.2 : wp.y + 1.15, wp.z + 0.1);
          l.intensity = (def.fire ? 7 : 5.5) * (0.35 + night * 1.15) * (def.fire ? 0.85 + Math.sin(this.t * 13 + n) * 0.15 + Math.sin(this.t * 7) * 0.08 : 1);
          l.color.set(def.fire ? 0xff9a4a : 0xffc880);
        }
      }
    }
    for (; n < this.lights.length; n++) this.lights[n].visible = false;
  }

  /* ---------------- 每帧 ---------------- */
  update(dt) {
    const game = this.game;
    this.t += dt;
    U.uGlow.value = lerp(0.9, 1.8, game.sky.night);
    // 世界继续运转
    const focus = game.player.group.position;
    game.sky.update(dt, this.rig.target);
    game.world.update(dt);
    game.animals.update(dt);
    game.fishMgr.update(dt);
    game.autosaveT += dt; if (game.autosaveT > 45) { game.autosaveT = 0; game.save(); }
    game.audio.setEnv({ night: game.sky.night, rain: game.sky.rain * 0.6, wind: game.sky.cloudy * 0.3 });
    if (game.sky.t >= 0.25 && game._lastT < 0.25) game.newDay();
    game._lastT = game.sky.t;
    // 玩家
    const controls = game.controls;
    const mv = controls.moveVector();
    if (Math.hypot(mv.x, mv.z) > 0.05) this.arrive = null;
    game.player.update(dt, mv, controls.sprint);
    if (this.arrive && !game.player.path) {
      const a = this.arrive; this.arrive = null;
      const p = game.player;
      if (Math.hypot(p.x - a.x, p.z - a.z) < 2.1) { p.faceTo(a.x, a.z); a.cb(); }
    }
    // 相机
    this.rig.yawGoal = clamp(this.rig.yawGoal, 0.2, 1.37);
    this.rig.update(dt, null);
    this.applyLighting(dt);
    // 动画
    for (const rec of this.meshes.values()) {
      if (rec.pop !== undefined && rec.pop < 1) {
        rec.pop = Math.min(1, rec.pop + dt * 4);
        const k = 1 + Math.sin(rec.pop * Math.PI) * 0.15;
        rec.root.scale.setScalar(Math.max(0.01, rec.pop * k));
      }
      for (const f of rec.fish) {
        const s = f.s;
        s.x += s.dir * s.sp * dt;
        if (Math.abs(s.x) > 0.7) s.dir *= -1;
        f.group.position.set(s.x, s.y + Math.sin(this.t + s.z * 9) * 0.05, s.z);
        f.group.rotation.y = s.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        f.update(dt, 0.7);
      }
      const def = FURN[rec.it.id];
      if (def.fire && rec.it.on !== false && Math.random() < dt * 30) {
        const wp = rec.root.getWorldPosition(_v);
        const dirx = Math.sin(rec.root.rotation.y), dirz = Math.cos(rec.root.rotation.y);
        this.fx.fire(wp.x + dirx * 0.3, 0.3, wp.z + dirz * 0.3);
        if (Math.random() < 0.15) this.fx.smoke(wp.x + dirx * 0.1, 1.45, wp.z + dirz * 0.1, 0x8a8a90, 0.3);
      }
    }
    this.fx.update(dt);
    // 门口悬停提示
    if (this.hoverDoor) game.bubbles && 0;
    game.bubbles.begin(0); game.bubbles.end();
    for (const m of this.marks) m.visible = false;
    if (game.ui) game.ui.frame(dt);
  }

  /* ---------------- 指针 ---------------- */
  raycast(controls) {
    const m = controls.mouse;
    this.pointer.set(m.x, m.y);
    this.ray.setFromCamera(this.pointer, this.rig.camera);
    return this.ray;
  }
  floorHit(ray) {
    const plane = _plane;
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, p)) return null;
    if (p.x < -0.5 || p.z < -0.5 || p.x > this.W + 0.5 || p.z > this.D + 0.5) return null;
    return p;
  }
  wallHit(ray, w) {
    // 与背墙(z=0)与左墙(x=0)求交,取更近者
    const o = ray.ray.origin, d = ray.ray.direction;
    let best = null;
    if (Math.abs(d.z) > 1e-4) {
      const s = -o.z / d.z;
      if (s > 0) { const x = o.x + d.x * s, y = o.y + d.y * s; if (x >= 0 && x <= this.W && y >= 0.2 && y <= H) best = { side: 'back', t: s, u: x, y }; }
    }
    if (Math.abs(d.x) > 1e-4) {
      const s = -o.x / d.x;
      if (s > 0) { const z = o.z + d.z * s, y = o.y + d.y * s; if (z >= 0 && z <= this.D && y >= 0.2 && y <= H && (!best || s < best.t)) best = { side: 'left', t: s, u: z, y }; }
    }
    if (best) best.idx = Math.round(best.u - w / 2);
    return best;
  }
  pickItem(ray, allowRug = false) {
    const objs = [];
    for (const r of this.meshes.values()) objs.push(r.root);
    const hits = ray.intersectObjects(objs, true);
    let rugHit = null;
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.item) o = o.parent;
      if (!o) continue;
      if (isRugObj(o)) { if (allowRug && !rugHit) rugHit = { rec: this.meshes.get(o.userData.item.uid), point: h.point }; continue; }
      return { rec: this.meshes.get(o.userData.item.uid), point: h.point };
    }
    return rugHit;
  }
  pressLeft(controls) {
    const ray = this.raycast(controls);
    if (this.decorate) { this.decorClick(ray); return; }
    const game = this.game, p = game.player;
    // 门
    const dh = ray.intersectObject(this.doorObj, true);
    if (dh.length) {
      this.walkTo(this.doorI + 0.5, 0.5, () => this.exit(), 0.9);
      return;
    }
    const hit = this.pickItem(ray);
    if (hit) {
      const def = FURN[hit.rec.it.id];
      const interactive = def.sleep || def.play || def.light || def.fire;
      if (interactive) { const c = hit.rec.root.position; this.pendingWalk(hit.rec, c.x, c.z); return; }
    }
    const fp = this.floorHit(ray);
    if (fp) {
      const path = this.pathTo(p.x, p.z, fp.x, fp.z, 0.2);
      if (path && path.length) { p.path = path; p.pi = 0; this.arrive = null; game.audio.sfx('rotate'); this.fx.ring(fp.x, 0.05, fp.z, 0xffffff, 8, 1); }
    }
  }
  /* 走到 (x,z) 附近然后执行回调 */
  walkTo(x, z, cb, reach = 0.85) {
    const p = this.game.player;
    if (Math.hypot(p.x - x, p.z - z) < reach + 0.8) { p.faceTo(x, z); cb(); return; }
    const path = this.pathTo(p.x, p.z, x, z, reach);
    if (path === null || !path.length) { this.game.audio.sfx('error'); return; }
    p.path = path; p.pi = 0;
    this.arrive = { x, z, cb };
  }
  pendingWalk(rec, x, z) { this.walkTo(x, z, () => this.interact(rec)); }
  interact(rec) {
    const game = this.game, def = FURN[rec.it.id];
    const wp = rec.root.getWorldPosition(new THREE.Vector3());
    if (def.sleep) { this.trySleep(); return; }
    if (def.light || def.fire) {
      rec.it.on = rec.it.on === false;
      if (rec.glow && def.light) rec.glow.visible = rec.it.on;
      game.audio.sfx('click');
      this.fx.sparkle(wp.x, 1.0, wp.z, 0xffe680, 6, 0.3);
      return;
    }
    if (def.play === 'piano') {
      const scale = [60, 62, 64, 67, 69, 72, 74, 76];
      let tt = 0;
      const melody = [0, 2, 4, 2, 5, 4, 2, 0, 1, 3, 4, 3];
      const start = Math.floor(Math.random() * 3);
      melody.slice(start, start + 8).forEach((m, k) => {
        game.audio.tone(440 * Math.pow(2, (scale[m % 8] - 69) / 12), 0.7, 'triangle', 0.16, { delay: k * 0.22, attack: 0.004 });
        game.audio.tone(440 * Math.pow(2, (scale[m % 8] - 69) / 12) * 2, 0.4, 'sine', 0.05, { delay: k * 0.22 });
        setTimeout(() => this.fx.sparkle(wp.x + (k - 4) * 0.12, 1.4, wp.z, 0xffffff, 1, 0.1), k * 220);
      });
      game.player.farmer.play('cheer', 1.2);
      return;
    }
    if (def.play === 'music') {
      game.audio.musicOn = !game.audio.musicOn;
      game.ui.toast(game.audio.musicOn ? '♪ On' : '♪ Off', 'info', 1200);
      this.fx.sparkle(wp.x, 1.1, wp.z, 0xffd23a, 8, 0.3);
      return;
    }
    if (def.play === 'tv') { rec.it.on = rec.it.on === false; rec.glow.visible = rec.it.on !== false; game.audio.sfx('click'); }
  }
  async trySleep() {
    const game = this.game, sky = game.sky;
    const h = sky.t * 24;
    if (!(h >= 18 || h < 5)) { game.ui.toast(t('house.tooEarly'), 'warn'); game.audio.sfx('error'); return; }
    const ui = game.ui;
    game.player.cancel();
    game.controls.enabled = false;
    await ui.fade(true, 'Zzz…');
    game.audio.sfx('sleep');
    // 快进到清晨
    sky.t = 0.26;
    const w = game.world;
    for (let n = 0; n < w.wet.length; n++) if (w.soil[n]) w.wet[n] = 150;
    for (let k = 0; k < 30; k++) w.update(8);
    game.animals.catchUp(150);
    game.fishMgr.catchUp(200);
    game.newDay();
    P.bump('sleep');
    game.save();
    await new Promise((r) => setTimeout(r, 1300));
    game.audio.sfx('wake');
    await ui.fade(false);
    game.controls.enabled = true;
    ui.toast(t('house.morning'), 'good', 3000);
  }

  /* ---------------- 装修 ---------------- */
  buildBar() {
    const bar = el('div');
    bar.id = 'house-bar';
    bar.className = 'hidden';
    bar.innerHTML = `<button class="btn gold" data-a="deco">${icon('hammer')} <span class="lbl">${t('house.decorate')}</span></button>
      <button class="btn ghost" data-a="exit">${icon('door')} <span class="lbl">${t('house.exit')}</span></button>`;
    document.getElementById('ui-root').appendChild(bar);
    this.bar = bar;
    bar.querySelector('[data-a=deco]').addEventListener('click', () => { this.game.audio.sfx('click'); this.setDecorate(!this.decorate); });
    bar.querySelector('[data-a=exit]').addEventListener('click', () => { this.game.audio.sfx('click'); const p = this.game.player; this.walkTo(this.doorI + 0.5, 0.5, () => this.exit(), 0.9); });
  }
  showBar() {
    this.bar.classList.toggle('hidden', !this.active);
    this.bar.querySelector('[data-a=deco] .lbl').textContent = this.decorate ? t('house.done') : t('house.decorate');
  }
  setDecorate(v) {
    if (v === this.decorate && this.drawer === undefined) return;
    if (!v && this.decorate) this.restoreMoved();
    this.decorate = v;
    this.item = null;
    if (v) { this.buildDrawer(); this.game.controls.enabled = true; }
    else if (this.drawer) { this.drawer.remove(); this.drawer = null; this.clearGhost(); }
    this.showBar();
  }
  buildDrawer() {
    if (this.drawer) this.drawer.remove();
    const d = el('div', 'drawer house-drawer');
    d.innerHTML = `<div class="panel-head"><h2>${icon('home')}<span>${t('house.decorate')}</span></h2><div class="right"><span class="pill">${icon('coin')}<b id="hd-coins"></b></span></div></div>
      <div class="modes"></div><div class="panel-tabs"></div><div class="panel-body"></div><div class="panel-foot" id="hd-foot" style="justify-content:flex-start;font-size:13px;gap:8px;flex-wrap:wrap"></div>`;
    document.getElementById('ui-root').appendChild(d);
    this.drawer = d;
    d.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.refreshDrawer();
  }
  refreshDrawer() {
    const d = this.drawer;
    if (!d) return;
    d.querySelector('#hd-coins').textContent = fmtNum(P.coins);
    const modes = d.querySelector('.modes');
    modes.innerHTML = '';
    for (const [id, label, ic] of [['place', t('build.place'), 'hammer'], ['move', t('build.move'), 'rotate'], ['sell', t('build.remove'), 'trash']]) {
      const b = el('button', 'btn sm ' + (this.mode === id ? '' : 'ghost'), `${icon(ic)} ${label}`);
      b.addEventListener('click', () => { this.restoreMoved(); this.mode = id; this.item = null; this.clearGhost(); this.game.audio.sfx('click'); this.refreshDrawer(); });
      modes.appendChild(b);
    }
    const tabs = d.querySelector('.panel-tabs'), body = d.querySelector('.panel-body'), foot = d.querySelector('#hd-foot');
    tabs.innerHTML = ''; body.innerHTML = ''; foot.innerHTML = '';
    if (this.mode !== 'place') {
      tabs.style.display = 'none';
      body.innerHTML = `<div class="info-box">${this.mode === 'move' ? t('house.moveDesc') : t('house.sellDesc')}</div>`;
      return;
    }
    tabs.style.display = '';
    for (const c of [...FURN_CATS, 'style']) {
      const label = c === 'style' ? t('house.style') : nm(FURN_CAT_NAMES[c]);
      const tb = el('div', 'tab' + (c === this.cat ? ' on' : ''), label);
      tb.addEventListener('click', () => { this.cat = c; this.game.audio.sfx('click'); this.refreshDrawer(); });
      tabs.appendChild(tb);
    }
    if (this.cat === 'style') { this.styleTab(body); return; }
    const grid = el('div', 'cards');
    const list = Object.values(FURN).filter((f) => f.cat === this.cat).sort((a, b) => a.level - b.level);
    for (const def of list) {
      const locked = P.level < def.level;
      const sel = this.item && this.item.id === def.id;
      const c = el('div', 'card' + (locked ? ' locked' : '') + (sel ? ' sel' : ''));
      const ci = sel ? this.item.c : 0;
      const thumb = Icons.model(`furn:${def.id}:${def.colors ? ci : 0}`, def.layer === 'rug' ? { yaw: 0.4, pitch: 1.0, pad: 1.0 } : def.layer === 'wall' ? { yaw: 0.35, pitch: 0.12, pad: 1.0 } : { yaw: 0.72, pitch: 0.42, pad: 1.0 });
      c.innerHTML = `${locked ? `<div class="lockbadge">${icon('lock')}${t('lv', def.level)}</div>` : ''}<img class="thumb" src="${thumb}" alt=""><div class="nm">${nm(def.name)}</div>
        <div class="price" style="${P.coins < def.cost && !locked ? 'color:#d24a3a' : ''}">${icon('coin')}${fmtNum(def.cost)}</div>`;
      c.addEventListener('click', () => {
        if (locked) { this.game.ui.toast(t('toast.needLevel', def.level), 'warn'); this.game.audio.sfx('error'); return; }
        this.item = { id: def.id, c: 0 };
        this.rot = def.wallOnly ? 0 : 0;
        this.game.audio.sfx('click');
        this.refreshDrawer();
      });
      grid.appendChild(c);
    }
    body.appendChild(grid);
    if (this.item) {
      const def = FURN[this.item.id];
      if (def.colors) {
        const row = el('div', 'swatches');
        row.style.margin = '10px 0 4px';
        for (let k = 0; k < def.colors; k++) {
          const s = el('div', 'sw' + (this.item.c === k ? ' on' : ''));
          s.style.background = '#' + FABRICS[k][0].toString(16).padStart(6, '0');
          s.addEventListener('click', () => { this.item.c = k; this.ghostKey = null; this.game.audio.sfx('click'); this.refreshDrawer(); });
          row.appendChild(s);
        }
        foot.appendChild(row);
      }
      foot.innerHTML += `<b>${nm(def.name)}</b> <span class="chip">${icon('coin')}${fmtNum(def.cost)}</span> <span class="muted">${t('house.keys')}</span>`;
    } else foot.innerHTML = `<span class="muted">${t('build.pick')}</span>`;
  }
  styleTab(body) {
    const mk = (title, n, names, cur, canvasFn, apply) => {
      body.appendChild(el('div', 'sub-title', title));
      const grid = el('div', 'cards');
      grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(90px,1fr))';
      for (let i = 0; i < n; i++) {
        const c = el('div', 'card' + (cur === i ? ' sel' : ''));
        const cv = canvasFn(i);
        const tmp = document.createElement('canvas'); tmp.width = tmp.height = 72;
        tmp.getContext('2d').drawImage(cv, 0, 0, cv.width, Math.min(cv.height, cv.width), 0, 0, 72, 72);
        c.innerHTML = `<img class="thumb" style="width:72px;height:72px;border-radius:10px" src="${tmp.toDataURL()}"><div class="nm" style="font-size:13px">${nm({ zh: names[i][0], en: names[i][1] })}</div>`;
        c.addEventListener('click', () => { apply(i); this.game.audio.sfx('click'); this.refreshDrawer(); });
        grid.appendChild(c);
      }
      body.appendChild(grid);
    };
    mk(t('house.floor'), FLOOR_STYLES, FLOOR_NAMES, this.data.floor, floorCanvas, (i) => this.setFloor(i));
    body.appendChild(el('hr', 'sep'));
    mk(t('house.wallpaper'), WALL_STYLES, WALL_NAMES, this.data.wall, wallCanvas, (i) => this.setWall(i));
  }

  clearGhost() {
    if (this.ghost) { this.itemGroup.remove(this.ghost); this.ghost = null; this.ghostKey = null; }
  }
  decorHover(controls) {
    const ray = this.raycast(controls);
    for (const m of this.marks) m.visible = false;
    if (!this.decorate) return;
    if (this.mode !== 'place' || !this.item) {
      this.clearGhost();
      const hit = this.pickItem(ray, true);
      this.hoverRec = hit?.rec || null;
      if (this.hoverRec && (this.mode === 'move' || this.mode === 'sell')) this.markRec(this.hoverRec, true);
      return;
    }
    const def = FURN[this.item.id];
    let ok = false;
    const info = { i: 0, j: 0, side: null, idx: 0 };
    if (def.layer === 'wall') {
      const wh = this.wallHit(ray, def.w);
      if (!wh) { this.clearGhost(); return; }
      info.side = wh.side; info.idx = clamp(wh.idx, 0, (wh.side === 'back' ? this.W : this.D) - def.w);
      ok = this.canPlace(this.item.id, 0, 0, 0, info.side, info.idx);
    } else {
      const fp = this.floorHit(ray);
      if (!fp) { this.clearGhost(); return; }
      const odd = this.rot & 1;
      const w = odd ? def.d : def.w, d = odd ? def.w : def.d;
      info.i = clamp(Math.floor(fp.x - (w - 1) / 2 + 0.0), 0, this.W - w);
      info.j = clamp(Math.floor(fp.z - (d - 1) / 2 + 0.0), 0, this.D - d);
      ok = this.canPlace(this.item.id, info.i, info.j, this.rot);
    }
    const afford = this.item.free || P.coins >= def.cost;
    this.valid = ok && afford;
    this.affordFail = ok && !afford;
    this.cell = info;
    // 幽灵
    const key = `furn:${this.item.id}:${def.colors ? this.item.c : 0}`;
    if (this.ghostKey !== key) {
      this.clearGhost();
      const d = getDef(key);
      const g = new THREE.Group();
      const m = new THREE.Mesh(d.geo, ok ? this.ghostMat(true) : this.ghostMat(false));
      g.add(m);
      if (d.glow) g.add(new THREE.Mesh(d.glow, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6 })));
      this.ghost = g; this.ghostKey = key; this.itemGroup.add(g);
    }
    this.ghost.children[0].material = this.ghostMat(this.valid);
    const tmp = { id: this.item.id, i: info.i, j: info.j, rot: this.rot, side: info.side, idx: info.idx };
    const [w, dd] = def.layer === 'wall' ? [def.w, 0] : this.footprint(tmp);
    if (def.layer === 'wall') {
      if (info.side === 'back') { this.ghost.position.set(info.idx + def.w / 2, def.y, 0.02); this.ghost.rotation.y = 0; }
      else { this.ghost.position.set(0.02, def.y, info.idx + def.w / 2); this.ghost.rotation.y = Math.PI / 2; }
    } else if (def.layer === 'ceiling') this.ghost.position.set(info.i + 0.5, H - 0.6, info.j + 0.5);
    else {
      this.ghost.position.set(info.i + w / 2, (def.layer === 'rug' ? 0.02 : 0.01) + Math.sin(this.t * 6) * 0.02, info.j + dd / 2);
      this.ghost.rotation.y = this.rot * (Math.PI / 2);
      // 地面格子高亮
      let n = 0;
      for (let b = 0; b < dd; b++) for (let a = 0; a < w; a++) this.mark(n++, info.i + a + 0.5, info.j + b + 0.5, this.valid);
    }
    this.ghost.visible = true;
    // 连续摆放地毯等不需要
  }
  ghostMat(ok) {
    return (this._gm ||= {
      true: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.75, color: 0xc0ffc8, emissive: 0x1a8a30, emissiveIntensity: 0.5, depthWrite: false }),
      false: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.75, color: 0xffb0a0, emissive: 0x8a1a10, emissiveIntensity: 0.6, depthWrite: false }),
    })[!!ok];
  }
  mark(n, x, z, ok) {
    let m = this.marks[n];
    if (!m) {
      m = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
      m.renderOrder = 5;
      this.scene.add(m);
      this.marks[n] = m;
    }
    m.material.color.set(ok ? 0x6aff7a : 0xff6a5a);
    m.position.set(x, 0.03, z);
    m.visible = true;
  }
  markRec(rec, ok) {
    const def = FURN[rec.it.id];
    if (def.layer === 'wall' || def.layer === 'ceiling') return;
    const [w, d] = this.footprint(rec.it);
    let n = 0;
    for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) this.mark(n++, rec.it.i + a + 0.5, rec.it.j + b + 0.5, ok);
  }
  decorClick(ray) {
    const game = this.game;
    if (this.mode === 'place') {
      if (!this.item) return;
      const def = FURN[this.item.id];
      if (!this.cell || !this.ghost || !this.ghost.visible) return;
      if (!this.valid) {
        game.audio.sfx('error');
        if (this.affordFail) game.ui.toast(t('toast.needCoins', def.cost), 'warn');
        else game.ui.toast(t('build.blocked'), 'warn');
        return;
      }
      const c = this.cell;
      if (!this.item.free) { if (!P.spend(def.cost)) return; P.bump('furniture'); }
      const it = { id: this.item.id, i: c.i, j: c.j, rot: def.layer === 'wall' ? 0 : this.rot, c: this.item.c || 0, side: c.side, idx: c.idx, on: true };
      this.addItem(it);
      this.invalidateGrid();
      this.pushAwayPlayer();
      game.audio.sfx('place');
      const wpos = this.meshes.get(it.uid).root.position;
      this.fx.dust(wpos.x, wpos.z, 6, 0xd8c8a8);
      this.fx.ring(wpos.x, 0.05, wpos.z, 0xffffff, 12, 1.6);
      if (this.item.free) { this.item = null; this.mode = 'move'; this.clearGhost(); }
      this.refreshDrawer();
      return;
    }
    const hit = this.pickItem(ray, true);
    if (!hit) { game.audio.sfx('error'); return; }
    const it = hit.rec.it;
    if (this.mode === 'move') {
      this.item = { id: it.id, c: it.c || 0, free: true, from: { ...it } };
      this.rot = it.rot || 0;
      this.removeItem(it);
      this.invalidateGrid();
      this.mode = 'place';
      game.audio.sfx('click');
      this.refreshDrawer();
    } else if (this.mode === 'sell') {
      const def = FURN[it.id];
      P.addCoins(Math.floor(def.cost * 0.6));
      const wpos = hit.rec.root.position;
      this.fx.dust(wpos.x, wpos.z, 6, 0xd8c8a8);
      this.removeItem(it);
      this.invalidateGrid();
      game.audio.sfx('dig');
      this.refreshDrawer();
    }
  }
  pushAwayPlayer() {
    const p = this.game.player;
    if (this.playerBlocked(p.x, p.z, p.radius)) {
      const g = this.blockedGrid();
      for (let r = 0; r < 6; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        const i = Math.floor(p.x) + di, j = Math.floor(p.z) + dj;
        if (i >= 0 && j >= 0 && i < this.W && j < this.D && !g[j][i]) { p.x = i + 0.5; p.z = j + 0.5; return; }
      }
    }
  }
  restoreMoved() {
    const it = this.item;
    if (it && it.free && it.from) {
      const f = it.from;
      if (this.canPlace(f.id, f.i, f.j, f.rot, f.side, f.idx)) { this.addItem({ ...f }); this.invalidateGrid(); }
      else P.addCoins(Math.floor(FURN[f.id].cost * 0.6));
      this.item = null;
    }
  }
  rotate() {
    if (!this.decorate || !this.item) return;
    this.rot = (this.rot + 1) & 3;
    this.game.audio.sfx('rotate');
  }
  /* 由 Controls 每帧调用 */
  pointerUpdate(controls, dt) {
    this.game.ui?.setInfo(null);
    if (this.decorate) this.decorHover(controls);
    if (this.drawer) {
      const c = this.drawer.querySelector('#hd-coins');
      const s = fmtNum(P.coins);
      if (c && c.textContent !== s) c.textContent = s;
    }
  }
}
const _v = new THREE.Vector3();
const _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function isRugObj(o) { return FURN[o.userData.item.id].layer === 'rug'; }
