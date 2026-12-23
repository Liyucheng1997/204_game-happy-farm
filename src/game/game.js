/* ============================================================
   Game —— 总控:渲染器 / 场景 / 各系统装配 / 主循环 / 存读档
   ============================================================ */
import * as THREE from 'three';
import '../models/crops.js';
import '../models/plants.js';
import '../models/tools.js';
import '../models/decor.js';
import '../models/buildings.js';
import '../models/ground.js';
import '../models/furniture.js';
import { InstanceLayer } from '../gfx/instances.js';
import { U } from '../gfx/materials.js';
import { Sky } from '../gfx/sky.js';
import { Terrain, scatterScenery, HALF } from '../gfx/terrain.js';
import { Water } from '../gfx/water.js';
import { Post, LOOKS } from '../gfx/post.js';
import { Grass } from '../gfx/grass.js';
import { LightPool } from '../gfx/lights.js';
import { FarWorld } from '../gfx/farworld.js';
import { FX, Bubbles, Butterflies } from '../gfx/fx.js';
import { World, cx, cz, toCell, idx, inB } from './world.js';
import { Player } from './player.js';
import { CameraRig } from './camera.js';
import { Controls, TOOL_ORDER } from './input.js';
import { Actions } from './actions.js';
import { AnimalManager } from './animals.js';
import { FishManager, Fishing } from './fish.js';
import { P, events } from './state.js';
import { AudioSys } from '../audio/audio.js';
import { t, nm } from '../ui/i18n.js';
import { writeSave, readSave } from './save.js';
import { HOUSE_LEVELS, HOME_PARCEL, PARCEL, CROPS, FLOWERS, TREES } from './data.js';
import { rnd, pick, clamp, TAU } from '../core/util.js';
import { HouseMode } from './house.js';
import { Seasons, SEASON_DAYS, seasonOfDay } from './seasons.js';
import { Vehicles } from './vehicles.js';
import { Visitors } from './visitors.js';
import { PhotoMode } from '../ui/photo.js';
import { buildShowcase, stockShowcase } from './showcase.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.t = t;
    this.state = 'boot';       // boot | title | play
    this.mode = 'farm';        // farm | house
    this.tool = 'hand';
    this.paused = false;
    this.quality = +(localStorage.getItem('hf-quality') ?? 2);
    this.dayCount = 1;
    this._lastT = 0.3;
    this._fpsAcc = 0; this._fpsN = 0; this._autoDone = false;
    this.qualityLocked = localStorage.getItem('hf-quality') !== null;
    this.autosaveT = 0;
    this.lastWeatherDay = -1;
    this.titleAngle = 0;
    this.inHouse = false;
    try { this.autoReplant = localStorage.getItem('hf-replant') === 'true' || localStorage.getItem('hf-replant') === '1'; } catch (e) { this.autoReplant = false; }
  }

  async init() {
    const canvas = this.canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, [1, 1.25, 1.5, 2][this.quality]));
    r.setSize(window.innerWidth, window.innerHeight, false);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;      // 色调映射在 post.js 的合成阶段做
    r.outputColorSpace = THREE.SRGBColorSpace;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.save?.(); });
    canvas.addEventListener('webglcontextrestored', () => location.reload());
    this.scene = new THREE.Scene();
    this.rig = new CameraRig(window.innerWidth / window.innerHeight);
    this.audio = new AudioSys();

    this.sky = new Sky(this.scene, r);
    this.terrain = new Terrain(this.scene);
    this.water = new Water(this.scene, this.terrain, this.sky);
    this.grass = new Grass(this.scene, this.terrain);
    this.fx = new FX(this.scene, this.rig.camera);
    this.bubbles = new Bubbles(this.scene);
    this.butterflies = new Butterflies(this.scene, 14);
    this.groundLayer = new InstanceLayer(this.scene);
    this.entityLayer = new InstanceLayer(this.scene);
    this.sceneryLayer = new InstanceLayer(this.scene);
    this.buildScenery();

    this.world = new World(this);
    this.player = new Player(this);
    this.scene.add(this.player.group);
    this.lights = new LightPool(this.scene, this.quality >= 2 ? 8 : 4);
    this.actions = new Actions(this);
    this.animals = new AnimalManager(this, this.scene);
    this.fishMgr = new FishManager(this, this.scene);
    this.fishing = new Fishing(this, this.scene);
    this.fishing.fishMgr = this.fishMgr;
    this.controls = new Controls(this, canvas);
    this.houseMode = new HouseMode(this);
    this.seasons = new Seasons(this);
    this.vehicles = new Vehicles(this);
    this.visitors = new Visitors(this);
    this.photo = new PhotoMode(this);
    this.rig.groundFn = (x, z) => this.terrain.heightAt(clamp(x, -188, 188), clamp(z, -188, 188));
    this.sky.onThunder = (d) => setTimeout(() => this.audio.sfx('thunder', 0.8), d * 1000);

    this.post = new Post(r, this.scene, this.rig.camera);
    this.post.ctx = { sky: this.sky, water: this.water };
    this.applyQuality(this.quality);
    this.onResize();
    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.save(); });
    window.addEventListener('beforeunload', () => { if (this.state === 'play') this.saveSync(); });
    window.addEventListener('pointerdown', () => this.audio.resume(), { once: false });
    window.addEventListener('keydown', () => this.audio.resume());

    this.bindEvents();
    this.sky.setTime(0.32);
    this.startTitleScene();
    this.last = performance.now();
    r.setAnimationLoop((now) => this.frame(now));
  }

  /* 远景植被:分成 6×6 个扇区,各自做视锥剔除;只有田野附近的扇区投影。低画质下树更少 */
  buildScenery() {
    const list = scatterScenery(this.terrain, 2400), N = 6, W = 380 / N, cell = new Map();
    list.forEach((s, i) => { const k = Math.floor((s.x + 190) / W) + ',' + Math.floor((s.z + 190) / W); if (!cell.has(k)) cell.set(k, []); s.rank = (i * 0.618) % 1; cell.get(k).push(s); });
    this.sectors = [...cell].map(([k, items]) => {
      const [a, b] = k.split(',').map(Number), L = new InstanceLayer(this.scene);
      return { L, items, near: Math.hypot(-190 + (a + 0.5) * W, -190 + (b + 0.5) * W) < 62 };
    });
    this.far = new FarWorld(this);
    this.sceneryLayer.end();
    this.sceneryLayer.setShadows(false);
  }
  fillScenery(q) {
    const keep = [0.42, 0.7, 1, 1][q];
    for (const { L, items, near } of this.sectors) {
      L.shadowsOn = near && q > 0;
      L.begin();
      for (const s of items) if (near || s.rank < keep) L.place('scenery:' + s.kind, s.x, s.y, s.z, s.ry, s.s, s.s * (0.9 + (s.ry % 1) * 0.3), s.s);
      L.end();
      L.setShadows(near && q > 0);
      for (const g of L.groups.values()) for (const m of g.meshes) { m.frustumCulled = true; m.computeBoundingSphere(); m.boundingSphere.radius += 5; }
    }
  }

  applyQuality(q) {
    this.quality = q;
    try { localStorage.setItem('hf-quality', q); } catch (e) {}
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, [1, 1.25, 1.5, 2][q]));
    r.shadowMap.enabled = q > 0;
    const ms = [512, 1024, 2048, 4096][q];
    const sh = this.sky.sunLight.shadow;
    if (sh.mapSize.x !== ms) { sh.mapSize.set(ms, ms); sh.map?.dispose(); sh.map = null; }
    this.sky.shadowsEnabled = q > 0;
    this.post.setQuality(q);
    this.entityLayer.setShadows(q > 0);
    this.groundLayer.setShadows(q > 1);
    this.grass.setQuality(q);
    this.fillScenery(q);
    this.onResize();
  }
  onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    if (w < 8 || h < 8) return;
    this.renderer.setSize(w, h, false);
    this.post?.setSize(w, h);
    this.rig.setAspect(w / h);
    this.houseMode?.onResize?.(w / h);
    this.fx?.resize(h * this.renderer.getPixelRatio(), this.rig.camera.fov);
    this.sky?.setPointScale(h * this.renderer.getPixelRatio() / (2 * Math.tan(this.rig.camera.fov * Math.PI / 360)));
  }

  bindEvents() {
    events.on('levelup', (lv) => {
      this.audio.sfx('levelup');
      this.fx.confetti(this.player.x, 1.5, this.player.z, 50);
      this.player.farmer.play('cheer', 1.0);
    });
    events.on('coins', (n, pos) => { if (n > 0 && pos) this.audio.sfx('coin', 0.7); });
  }

  /* ---------------- 状态切换 ---------------- */
  startTitleScene() {
    this.state = 'title';
    this.sandbox = false;
    this.fishMgr.clear();
    buildShowcase(this);
    this.dayCount = 1;
    this.seasons.set(0, false);
    this.titleT = 0; this.titleShot = 0;
    this.rig.follow = false;
    this.controls.enabled = false;
    this.player.group.visible = false;
    this.animals.setVisible(false);
    this.visitors.clear();
    P.vehicles = {}; this.vehicles.sync();
    this.sky.paused = true;
    this.sky.setTime(0.31); this.sky.setWeather('clear');
  }
  async newGame({ name, look }) {
    P.reset();
    P.farmName = name || t('default.farmName');
    P.look = { ...look };
    this.world.generateNew(Math.floor(Math.random() * 9999));
    P.farmName = name || t('default.farmName');
    P.look = { ...look };
    this.animals.clear();
    this.fishMgr.clear();
    this.houseMode.load(null);
    this.sandbox = false;
    this.dayCount = 1;
    this.beginPlay(true);
    // 赠送小狗和母鸡
    const [fi, fj] = this.world.doorFront();
    P.silent = true;
    this.animals.add('dog', cx(fi) + 2, cz(fj) + 1.5, 0, false);
    this.animals.add('chicken', cx(fi) - 2, cz(fj) + 2, 0, false);
    this.animals.recount();
    P.silent = false;
    this.sky.setTime(0.335);
    this.sky.setWeather('clear');
    this.ui?.updateClock?.(true);
    this.save();
    this.ui?.startTutorial?.();
  }
  /* 样板农场:全解锁的沙盒,不写存档 */
  async startTour() {
    this.sandbox = true;
    P.reset();
    P.farmName = t('title.tour');
    this.fishMgr.clear();
    buildShowcase(this); stockShowcase(this);
    this.houseMode.load(null);
    this.dayCount = 1;
    this.beginPlay(false);
    this.sky.setTime(0.34); this.sky.setWeather('clear');
    this.visitors.t = 6;
    this.ui?.toast(t('toast.tour'), 'good', 5000);
  }
  async continueGame() {
    const d = await readSave();
    if (!d) return false;
    this.applySave(d);
    return true;
  }
  applySave(d) {
    this.sandbox = false;
    P.load(d.player);
    this.world.load(d.world);
    this.animals.load(d.animals);
    this.fishMgr.clear();
    this.houseMode.load(d.house);
    this.sky.setTime(d.time?.t ?? 0.3);
    this.sky.setWeather(d.time?.weather || 'clear');
    this.dayCount = d.time?.day || 1;
    this.seasons.set(seasonOfDay(this.dayCount), false);
    // 离线追赶
    const elapsed = clamp((Date.now() - (d.savedAt || Date.now())) / 1000, 0, 6 * 3600);
    this.beginPlay(false);
    if (elapsed > 30) this.catchUp(elapsed);
    this.sky.t = (this.sky.t + elapsed / this.sky.dayLen * 0.15) % 1;
  }
  catchUp(sec) {
    // 离线期间按 35% 的有效时间生长
    const eff = sec * 0.35;
    let grew = 0;
    for (const e of this.world.entities.values()) {
      if (e.kind === 'crop' || e.kind === 'flower') {
        const def = e.kind === 'crop' ? CROPS[e.type] : FLOWERS[e.type];
        if (e.age < def.grow) { e.age = Math.min(def.grow, e.age + eff); grew++; }
      } else if (e.kind === 'tree') {
        const def = TREES[e.type];
        if (e.age < def.grow) { e.age = Math.min(def.grow, e.age + sec * 0.7); grew++; }
        else if (!def.ornamental) e.fr = Math.min(def.fruit, e.fr + sec * 0.7);
      } else if (e.kind === 'decor' && e.type === 'beehive') e.timer = (e.timer || 0) + sec * 0.6;
    }
    this.world.markAll();
    this.animals.catchUp(sec * 0.6);
    this.fishMgr.catchUp(sec * 0.8);
    if (grew) this.ui?.toast(t('toast.welcomeBack'), 'good', 4500);
  }
  beginPlay(fresh) {
    this.fx.clear();
    this.rig.minPitch = 0.12; this.rig.maxPitch = 1.3; this.rig.maxDist = 36; this.rig.bounds = { x: 21, z: 21 };
    this.state = 'play';
    this.mode = 'farm';
    this.controls.enabled = true;
    this.player.group.visible = true;
    this.animals.setVisible(true);
    this.sky.paused = false;
    this.seasons.set(seasonOfDay(this.dayCount), false);
    this.visitors.clear();
    this.vehicles.reset();
    this.rig.follow = true; this.rig.offsetY = 0.6; this.rig.lookUp = false;
    this.rig.pitchGoal = this.rig.pitch = 0.74;
    this.rig.distGoal = this.rig.dist = 14;
    this.rig.camera.clearViewOffset();
    const [fi, fj] = this.world.doorFront();
    this.player.teleport(cx(fi) + 0.5, cz(fj) + 1.2);
    this.player.farmer.setLook(P.look);
    this.rig.target.set(this.player.x, 0.6, this.player.z);
    this.rig.goal.copy(this.rig.target);
    this.selectTool(P.selected.tool || 'hand');
    events.emit('progress');
    this.ui?.onGameStart?.(fresh);
    this.audio.sfx('open');
    this.autosaveT = 0;
    this.world.markAll();
  }

  /* ---------------- 存档 ---------------- */
  serialize() {
    return {
      v: 3, savedAt: Date.now(),
      time: { t: this.sky.t, weather: this.sky.weather, day: this.dayCount },
      player: P.serialize(),
      world: this.world.serialize(),
      animals: this.animals.serialize(),
      house: this.houseMode.serialize(),
    };
  }
  async save(silent = true) {
    if (this.state !== 'play') return false;
    if (this.photo.active) return true;            // 拍照时的时间 / 天气是临时的,不写进存档
    if (this.sandbox) { if (!silent) this.ui?.toast(t('toast.tour'), 'info'); return true; }
    this.vehicles.store();
    const ok = await writeSave(this.serialize());
    if (!silent) this.ui?.toast(ok ? t('toast.saved') : t('toast.saveFail'), ok ? 'good' : 'warn');
    return ok;
  }
  saveSync() {
    if (this.sandbox) return;
    if (this.photo.active) this.photo.exit();
    try { localStorage.setItem('happyfarm-save-v3', JSON.stringify(this.serialize())); } catch (e) {}
  }

  /* ---------------- 交互 ---------------- */
  selectTool(tool) {
    if (!TOOL_ORDER.includes(tool) || this.photo?.active) return;
    if (this.vehicles?.riding && ['build', 'rod', 'shovel'].includes(tool)) return;
    if (this.fishing?.active) this.fishing.cancel();
    this.tool = tool;
    P.selected.tool = tool;
    this.player.showTool(this.player.visualFor(tool));
    events.emit('toolChanged', tool);
    this.audio.sfx('click');
    if (tool === 'build') this.ui?.openBuild?.(); else this.ui?.closeBuild?.();
  }
  enterHouse() {
    if (this.mode === 'house') return;
    this.houseMode.enter();
  }
  onEscape() {
    if (this.photo.active) { this.photo.exit(); return; }
    if (this.ui?.handleEscape?.()) return;
  }
  cycleTool(d) {
    const i = TOOL_ORDER.indexOf(this.tool);
    this.selectTool(TOOL_ORDER[(i + d + TOOL_ORDER.length) % TOOL_ORDER.length]);
  }
  /* 手柄:对角色正前方的格子使用当前工具 */
  useToolInFront() {
    if (this.mode !== 'farm' || this.tool === 'build' || this.vehicles.riding || this.photo.active) return;
    const p = this.player;
    const x = p.x + Math.sin(p.yawGoal) * 1.05, z = p.z + Math.cos(p.yawGoal) * 1.05;
    const i = toCell(x), j = toCell(z);
    if (p.queue.length < 2) p.queueAction({ tool: this.tool, i, j, item: { ...P.selected.seed } });
  }
  async screenshot() {
    this.post.render(0);
    const url = this.canvas.toDataURL('image/png');
    try {
      if (window.electronAPI?.saveScreenshot) {
        const f = await window.electronAPI.saveScreenshot(url);
        this.ui?.toast(f ? t('toast.shot', f) : t('toast.saveFail'), f ? 'good' : 'warn', 3500);
      } else {
        const a = document.createElement('a');
        a.href = url; a.download = `happy-farm-${Date.now()}.png`; a.click();
        this.ui?.toast(t('toast.shot2'), 'good');
      }
    } catch (e) { console.error(e); }
    this.audio.sfx('open');
  }
  interactNearest() {
    const vn = this.visitors.near, vh = this.vehicles.list[this.vehicles.near], pl = this.player;
    const talkFirst = vn && !this.vehicles.riding && (!vh || Math.hypot(vn.x - pl.x, vn.z - pl.z) < Math.hypot(vh.x - pl.x, vh.z - pl.z));
    if (!talkFirst && this.vehicles.toggle()) return;
    if (vn) { this.visitors.talk(this.visitors.near); return; }
    // 最近的动物或房门
    const p = this.player;
    let best = null, bd = 2.6;
    for (const a of this.animals.list) {
      const d = Math.hypot(a.x - p.x, a.z - p.z);
      if (d < bd) { bd = d; best = a; }
    }
    if (best) p.queueAction({ tool: 'animal', animal: best });
    else p.queueAction({ tool: 'house' });
  }
  /* 点击载具或村民 = 走过去并互动 */
  clickSpecial(h) {
    if (!h) return false;
    const p = h.point, v = this.visitors.list.find((q) => !q.gone && Math.hypot(q.x - p.x, q.z - p.z) < 0.9);
    if (v) { if (this.visitors.near === v) this.visitors.talk(v); else this.player.queueAction({ tool: 'walk', i: toCell(v.x), j: toCell(v.z) }); return true; }
    const c = Object.values(this.vehicles.list).find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.3);
    if (c && this.tool === 'hand') { if (this.vehicles.near === c.id) this.vehicles.enter(c.id); else this.player.queueAction({ tool: 'walk', i: toCell(c.x), j: toCell(c.z) }); return true; }
    return false;
  }
  toast(msg, kind) { this.ui?.toast(msg, kind); }
  async returnToTitle() {
    if (this.photo.active) this.photo.exit();
    if (this.vehicles.riding) this.vehicles.exit(true);
    if (this.mode === 'house') await this.houseMode.exit();
    this.ui?.closeAll();
    this.build?.close();
    this.player.cancel();
    this.fishing.cancel();
    this.startTitleScene();
    this.ui?.onTitle();
  }

  /* ---------------- 主循环 ---------------- */
  frame(now) {
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.05);
    const time = now / 1000;
    U.uTime.value = time;
    this.time = time;
    try { this.tick(dt); } catch (e) { console.error(e); }
    this.post.render(dt);
  }
  tick(dt) {
    const sky = this.sky;
    if (this.mode === 'house') {
      this.houseMode.update(dt);
      return;
    }
    const playing = this.state === 'play' && !this.paused;
    // 天气与昼夜
    const prevT = sky.t;
    sky.paused = this.state === 'title' || this.paused || this.photo.active;
    const focus = this.state === 'play' ? this.rig.target : _titleFocus;
    sky.shadowExt = this.rig.dist < 15 ? 19 : this.rig.dist < 24 ? 27 : 42;
    sky.update(dt, focus);
    if (prevT < 0.25 && sky.t >= 0.25) this.newDay();
    this.audio.setEnv({ night: sky.night, rain: sky.rain, wind: sky.cloudy });

    this.seasons.update(dt);
    if (this.state === 'title') this.titleTick(dt);
    const w = this.world;
    if (this.state === 'play' && !this.paused) {
      w.update(dt);
      w.fxTick(dt);
      const mv = this.controls.moveVector(), ph = this.photo.active, ride = this.vehicles.riding;
      this.controls.update(dt);
      if (ph) this.photo.update(dt, mv);
      else if (this.rig.lookUp && (mv.x || mv.z)) this.lookUp(false);
      if (!ride) this.player.update(dt, ph ? NO_MOVE : mv, !ph && this.controls.sprint);
      this.vehicles.update(dt, ph ? NO_MOVE : mv, this.controls.sprint);
      this.visitors.update(dt);
      this.animals.update(dt);
      this.fishMgr.update(dt);
      this.fishing.update(dt);
      this.rig.update(dt, this.player);
      P.playSeconds += dt;
      this.autoQuality(dt);
      this.autosaveT += dt;
      if (this.autosaveT > 45) { this.autosaveT = 0; this.save(); }
    } else if (this.state === 'title') {
      w.update(dt);
      w.fxTick(dt);
      this.fishMgr.update(dt);
    } else if (this.state === 'play' && this.paused) {
      this.rig.update(0.0001, this.player);
    }
    if (w.dirtyGround) w.renderGround(this.groundLayer);
    if (w.dirtyEntities || this.state === 'title' || this._animDecor) w.renderEntities(this.entityLayer, dt);
    // 有动画部件的装饰(风车等)需要每帧刷新
    if (!this._animDecorChecked || w.dirtyEntities) {
      this._animDecor = false;
      for (const e of w.entities.values()) if (e.kind === 'decor' && (e.type === 'windmill' || e.type === 'pinwheel' || e.type === 'sprinkler' || e.type === 'sprinkler2') || e.kind === 'giant') { this._animDecor = true; break; }
      this._animDecorChecked = true;
    }
    // 气泡
    this.bubbles.camera = this.rig.camera;
    this.bubbles.begin(dt, 1.05 + sky.dayK * 0.75);
    this.post.dof.tilt = this.rig.lookUp || this.vehicles.riding?.id === 'balloon' || this.state === 'title' ? 0 : 0.22;
    if (this.state === 'play' && !this.photo.active && !this.rig.lookUp) {
      const near = this.rig.dist < 21;
      w.showBubbles(this.bubbles, near, this.rig.dist, this.rig.target);
      this.animals.showBubbles(this.bubbles, near);
      this.visitors.showBubbles(this.bubbles);
    }
    this.bubbles.end();
    // 蝴蝶:花丛附近
    this._bfT = (this._bfT || 0) - dt;
    if (this._bfT <= 0) {
      this._bfT = 2;
      const spots = [];
      const f = this.rig.target;
      for (const e of w.entities.values()) {
        if ((e.kind === 'flower' && e.age > 0) || (e.kind === 'wild' && e.type === 'flowers')) {
          const [ex, ez] = w.center(e);
          if (Math.abs(ex - f.x) < 16 && Math.abs(ez - f.z) < 16) spots.push([ex, ez]);
          if (spots.length > 60) break;
        }
      }
      this._spots = spots;
    }
    this.butterflies.update(dt, this.rig.target, this._spots || [], sky.night < 0.3 && sky.rain < 0.2);
    this.fx.update(dt);
    this.water.sync(sky);
    this.far.update(dt);
    this.lights.update(dt, w, this.rig.target, sky.night, this.extraLights);
    this.updateBend();
    this.grass.update(this.rig.target, this.rig.camera);
    // 萤火虫 / 夜间氛围
    if (sky.night > 0.6 && Math.random() < dt * 8) {
      const f = this.rig.target;
      this.fx.firefly(f.x + rnd(-12, 12), rnd(0.3, 1.6), f.z + rnd(-12, 12));
    }
    if (this.state === 'play') this.ui?.frame?.(dt);
  }
  /* 踩弯草地的人和动物 */
  updateBend() {
    const B = U.uBend.value, f = this.rig.target;
    let n = 0;
    const put = (x, z, r, k) => { if (n < B.length) B[n++].set(x, z, r, k); };
    if (this.state === 'play') {
      if (this.player.group.visible) put(this.player.x, this.player.z, 0.62, 1);
      const near = this.animals.list.map((a) => [Math.hypot(a.x - f.x, a.z - f.z), a]).sort((a, b) => a[0] - b[0]);
      for (const [d, a] of near) if (d < 24) put(a.x, a.z, 0.30 + 0.30 * (a.size || 1), 0.8);
    }
    for (; n < B.length; n++) B[n].set(0, 0, 0.01, 0);
  }
  /* 自动画质:首次游玩 8 秒内如果平均帧率过低,自动降一档 */
  autoQuality(dt) {
    if (this._autoDone || this.qualityLocked) return;
    this._fpsAcc += dt; this._fpsN++;
    if (this._fpsAcc < 8) return;
    const fps = this._fpsN / this._fpsAcc;
    this._fpsAcc = 0; this._fpsN = 0;
    if (fps < 38 && this.quality > 0) {
      this.applyQuality(this.quality - 1);
      try { localStorage.removeItem('hf-quality'); } catch (e) {}
      this.ui?.toast(t('toast.autoQuality'), 'info', 4000);
    } else this._autoDone = true;
    this._autoTries = (this._autoTries || 0) + 1;
    if (this._autoTries >= 3) this._autoDone = true;
  }
  newDay() {
    this.dayCount++;
    if ((this.dayCount - 1) % (SEASON_DAYS * 4) === 0) P.bump('years');
    const w = this.seasons.newDay(this.dayCount);
    this.sky.setWeather(w);
    const msg = { rain: 'toast.rainDay', snow: 'toast.snowDay', storm: 'toast.stormDay' }[w];
    if (msg) this.ui?.toast(t(msg), 'info', 3500);
    events.emit('newDay', this.dayCount);
  }
  /* 沙盒里随手换季 */
  nextSeason() {
    this.dayCount = (Math.floor((this.dayCount - 1) / SEASON_DAYS) + 1) * SEASON_DAYS + 1;
    this.sky.setWeather(this.seasons.newDay(this.dayCount));
    this.ui?.updateClock?.(true);
  }
  /* 抬头看天 / 回到农场 */
  lookUp(on = !this.rig.lookUp) {
    const r = this.rig;
    if (on === r.lookUp) return;
    const p = this.player;
    if (on) { this._lu = [r.pitchGoal, r.distGoal, r.minPitch, r.yawGoal]; r.minPitch = -0.2; r.pitchGoal = -0.03; r.distGoal = 13; r.yawGoal = Math.PI + 0.10; r.offsetY = 5.6; r.follow = false; r.goal.set(clamp(p.x * 0.6, -8, 8), 5.6, clamp(p.z, 6, 13) + 3); }
    else { [r.pitchGoal, r.distGoal, r.minPitch, r.yawGoal] = this._lu; r.offsetY = 0.6; r.follow = true; }
    r.lookUp = on;
  }
  /* 标题画面:几段缓慢的运镜,四季轮番扫过 */
  titleTick(dt) {
    const r = this.rig, S = TITLE_SHOTS;
    this.titleT += dt;
    if (this.titleT > 11) { this.titleT = 0; this.titleShot = (this.titleShot + 1) % S.length; const [i, , t0] = [S[this.titleShot].s, 0, S[this.titleShot].t]; this.sky.setTime(t0); this.seasons.set(i, true, { x: S[this.titleShot].x, z: S[this.titleShot].z }); }
    const c = S[this.titleShot], k = this.titleT / 11;
    this.post.fade = clamp(Math.min(this.titleT * 1.6, (11 - this.titleT) * 1.6), 0, 1) * 0.999 || 0.001;
    r.minPitch = 0.02; r.yaw = r.yawGoal = c.yaw + (k - 0.5) * c.dy; r.pitch = r.pitchGoal = c.p; r.dist = r.distGoal = c.d * (1.06 - k * 0.12);
    r.goal.set(c.x, c.h, c.z); r.target.copy(r.goal);
    r.update(0.0001, null);
    // 画面主体移到右侧,左边留给标题和菜单
    const H = window.innerHeight, W = window.innerWidth;
    r.camera.setViewOffset(W, H, -W * 0.14, 0, W, H);
  }
}
const NO_MOVE = { x: 0, z: 0 };
/* s 季节 t 时间 yaw/p/d 机位 dy 横移角度 */
const TITLE_SHOTS = [
  { s: 0, t: 0.305, x: 0, z: 2, h: 1.6, yaw: 0.45, p: 0.30, d: 25, dy: 0.34 },
  { s: 1, t: 0.60, x: -4, z: 5, h: 1.2, yaw: -0.62, p: 0.40, d: 20, dy: 0.26 },
  { s: 2, t: 0.69, x: 1, z: 2, h: 1.6, yaw: 0.72, p: 0.33, d: 23, dy: -0.28 },
  { s: 3, t: 0.90, x: 0, z: -1, h: 2.4, yaw: 0.25, p: 0.17, d: 22, dy: 0.26 },
];
const _titleFocus = new THREE.Vector3(0, 0, 3);
