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
import { Post } from '../gfx/post.js';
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
import { WEATHER, HOUSE_LEVELS, HOME_PARCEL, PARCEL, CROPS, FLOWERS, TREES } from './data.js';
import { rnd, pick, clamp, TAU } from '../core/util.js';
import { HouseMode } from './house.js';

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
    r.toneMapping = THREE.NeutralToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.save?.(); });
    canvas.addEventListener('webglcontextrestored', () => location.reload());
    this.scene = new THREE.Scene();
    this.rig = new CameraRig(window.innerWidth / window.innerHeight);
    this.audio = new AudioSys();

    this.sky = new Sky(this.scene, r);
    this.terrain = new Terrain(this.scene);
    this.water = new Water(this.scene, this.terrain);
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
    this.playerLight = new THREE.PointLight(0xffdca8, 0, 9, 1.6);
    this.scene.add(this.playerLight);
    this.actions = new Actions(this);
    this.animals = new AnimalManager(this, this.scene);
    this.fishMgr = new FishManager(this, this.scene);
    this.fishing = new Fishing(this, this.scene);
    this.fishing.fishMgr = this.fishMgr;
    this.controls = new Controls(this, canvas);
    this.houseMode = new HouseMode(this);

    this.post = new Post(r, this.scene, this.rig.camera);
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

  buildScenery() {
    const list = scatterScenery(this.terrain, 2400);
    this.sceneryLayer.begin();
    for (const s of list) this.sceneryLayer.place('scenery:' + s.kind, s.x, s.y, s.z, s.ry, s.s, s.s * (0.9 + (s.ry % 1) * 0.3), s.s);
    // 田野边缘的大石头
    this.sceneryLayer.end();
    this.sceneryLayer.setShadows(false);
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
    this.post.rt.samples = q >= 2 ? 4 : q === 1 ? 2 : 0;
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
    this.rig.distGoal = 21;
    if (!this.world.house || this.world.entities.size === 0) this.world.generateNew(7);
    this.rig.follow = false;
    this.controls.enabled = false;
    this.player.group.visible = false;
    this.animals.setVisible(false);
    this.sky.paused = false;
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
    this.beginPlay(true);
    // 赠送小狗和母鸡
    const [fi, fj] = this.world.doorFront();
    P.silent = true;
    this.animals.add('dog', cx(fi) + 2, cz(fj) + 1.5, 0, false);
    this.animals.add('chicken', cx(fi) - 2, cz(fj) + 2, 0, false);
    this.animals.recount();
    P.silent = false;
    this.sky.setTime(0.3);
    this.sky.setWeather('clear');
    this.save();
    this.ui?.startTutorial?.();
  }
  async continueGame() {
    const d = await readSave();
    if (!d) return false;
    this.applySave(d);
    return true;
  }
  applySave(d) {
    P.load(d.player);
    this.world.load(d.world);
    this.animals.load(d.animals);
    this.fishMgr.clear();
    this.houseMode.load(d.house);
    this.sky.setTime(d.time?.t ?? 0.3);
    this.sky.setWeather(d.time?.weather || 'clear');
    this.dayCount = d.time?.day || 1;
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
    this.state = 'play';
    this.mode = 'farm';
    this.controls.enabled = true;
    this.player.group.visible = true;
    this.animals.setVisible(true);
    this.rig.follow = true;
    this.rig.distGoal = this.rig.dist = 15;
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
    const ok = await writeSave(this.serialize());
    if (!silent) this.ui?.toast(ok ? t('toast.saved') : t('toast.saveFail'), ok ? 'good' : 'warn');
    return ok;
  }
  saveSync() {
    try { localStorage.setItem('happyfarm-save-v3', JSON.stringify(this.serialize())); } catch (e) {}
  }

  /* ---------------- 交互 ---------------- */
  selectTool(tool) {
    if (!TOOL_ORDER.includes(tool)) return;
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
    if (this.ui?.handleEscape?.()) return;
  }
  cycleTool(d) {
    const i = TOOL_ORDER.indexOf(this.tool);
    this.selectTool(TOOL_ORDER[(i + d + TOOL_ORDER.length) % TOOL_ORDER.length]);
  }
  /* 手柄:对角色正前方的格子使用当前工具 */
  useToolInFront() {
    if (this.mode !== 'farm' || this.tool === 'build') return;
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
  toast(msg, kind) { this.ui?.toast(msg, kind); }
  async returnToTitle() {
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
    sky.paused = this.paused && this.state === 'play';
    const focus = this.state === 'play' ? this.rig.target : _titleFocus;
    sky.update(dt, focus);
    if (prevT < 0.25 && sky.t >= 0.25) this.newDay();
    this.audio.setEnv({ night: sky.night, rain: sky.rain, wind: sky.cloudy });

    if (this.state === 'title') {
      this.titleAngle += dt * 0.06;
      this.rig.yawGoal = 0.55 + Math.sin(this.titleAngle * 1.3) * 0.5; this.rig.yaw = this.rig.yawGoal;
      this.rig.pitchGoal = 0.5; this.rig.pitch = 0.5;
      this.rig.distGoal = 21; this.rig.dist = 21;
      this.rig.follow = false; this.rig.goal.set(-2.5, 1.2, -1.5); this.rig.target.copy(this.rig.goal);
      this.rig.update(dt, null);
      // 把画面整体上移,给下方 Logo 和菜单留位置
      const H = window.innerHeight, Wd = window.innerWidth;
      this.rig.camera.setViewOffset(Wd, H, 0, H * 0.2, Wd, H);
    }
    const w = this.world;
    if (this.state === 'play' && !this.paused) {
      w.update(dt);
      w.fxTick(dt);
      const mv = this.controls.moveVector();
      this.controls.update(dt);
      this.player.update(dt, mv, this.controls.sprint);
      this.animals.update(dt);
      this.fishMgr.update(dt);
      this.fishing.update(dt);
      this.rig.update(dt, this.player);
      this.playerLight.position.set(this.player.x, 3.4, this.player.z + 0.4);
      this.playerLight.intensity = 5 * sky.night * (1 - sky.rain * 0.3);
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
      for (const e of w.entities.values()) if (e.kind === 'decor' && (e.type === 'windmill' || e.type === 'pinwheel' || e.type === 'sprinkler' || e.type === 'sprinkler2')) { this._animDecor = true; break; }
      this._animDecorChecked = true;
    }
    // 气泡
    this.bubbles.begin(dt);
    if (this.state === 'play') {
      const near = this.rig.dist < 21;
      w.showBubbles(this.bubbles, near, this.rig.dist, this.rig.target);
      this.animals.showBubbles(this.bubbles, near);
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
    // 萤火虫 / 夜间氛围
    if (sky.night > 0.6 && Math.random() < dt * 8) {
      const f = this.rig.target;
      this.fx.firefly(f.x + rnd(-12, 12), rnd(0.3, 1.6), f.z + rnd(-12, 12));
    }
    if (this.state === 'play') this.ui?.frame?.(dt);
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
    const w = pick(WEATHER);
    this.sky.setWeather(w);
    if (w === 'rain') this.ui?.toast(t('toast.rainDay'), 'info', 3500);
    events.emit('newDay', this.dayCount);
  }
}
const _titleFocus = new THREE.Vector3(0, 0, 3);
