/* ============================================================
   拍照模式:自由镜头 + 光圈虚化 + 时间 / 季节 / 天气 / 滤镜
   退出后一切恢复原样。
   ============================================================ */
import { LOOKS } from '../gfx/post.js';
import { SEASONS } from '../game/seasons.js';
import { WU } from '../gfx/shading.js';
import { t } from './i18n.js';
import { icon } from './svg.js';
import { el, clamp } from '../core/util.js';

const FILTERS = ['natural', 'film', 'dream', 'dusk', 'mono'];
export class PhotoMode {
  constructor(game) { this.game = game; this.active = false; this.look = null; }
  toggle() { this.active ? this.exit() : this.enter(); }
  enter() {
    const g = this.game;
    if (this.active || g.state !== 'play' || g.mode !== 'farm' || g.ui.modalOpen) return;
    if (g.fishing.active) g.fishing.cancel();
    if (g.build?.active) g.selectTool('hand');
    this.active = true;
    const r = g.rig, s = g.sky;
    this.old = { goal: r.goal.clone(), yaw: r.yawGoal, pitch: r.pitchGoal, dist: r.distGoal, follow: r.follow, minP: r.minPitch, maxP: r.maxPitch, minD: r.minDist, maxD: r.maxDist, b: r.bounds, fov: r.camera.fov, t: s.t, w: s.weather, season: g.seasons.i, offY: r.offsetY };
    r.follow = false; r.minPitch = -0.05; r.maxPitch = 1.5; r.minDist = 2.2; r.maxDist = 70; r.bounds = { x: 60, z: 60 };
    r.pitchGoal = Math.min(r.pitchGoal, 0.34); r.distGoal = Math.min(r.distGoal, 11);
    g.post.dof.on = true; this.focus = 1; this.aperture = 0.55; g.player.cancel();
    document.body.classList.add('photo');
    this.build();
    g.audio.sfx('open');
  }
  exit() {
    if (!this.active) return;
    const g = this.game, r = g.rig, o = this.old, s = g.sky;
    this.active = false; this.look = null;
    r.goal.copy(o.goal); r.yawGoal = o.yaw; r.pitchGoal = o.pitch; r.distGoal = o.dist; r.follow = true; r.minPitch = o.minP; r.maxPitch = o.maxP; r.minDist = o.minD; r.maxDist = o.maxD; r.bounds = o.b; r.offsetY = o.offY;
    r.camera.fov = o.fov; g.onResize();
    s.t = o.t; s.setWeather(o.w); s._bow = 0; if (g.seasons.i !== o.season) g.seasons.set(o.season, false);
    g.post.dof.on = false;
    document.body.classList.remove('photo');
    this.root?.remove(); this.root = null;
    g.audio.sfx('close');
  }
  build() {
    const g = this.game, root = (this.root = el('div', 'photo-ui'));
    const seg = (items, cur, fn) => { const s = el('div', 'seg'); items.forEach(([v, l]) => { const b = el('button', v === cur ? 'on' : '', l); b.addEventListener('click', () => { fn(v); s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); g.audio.sfx('click'); }); s.appendChild(b); }); return s; };
    const row = (label, ctl) => { const d = el('div', 'ph-row', `<label>${label}</label>`); d.appendChild(ctl); return d; };
    const slider = (min, max, step, val, fn) => { const r = el('input'); r.type = 'range'; Object.assign(r, { min, max, step, value: val }); r.addEventListener('input', () => fn(+r.value)); return r; };
    const box = el('div', 'ph-panel');
    box.append(
      row(t('photo.time'), slider(0, 1, 0.002, g.sky.t, (v) => { g.sky.t = v % 1; })),
      row(t('photo.focus'), slider(0.35, 2.2, 0.01, 1, (v) => { this.focus = v; })),
      row(t('photo.aperture'), slider(0, 1.6, 0.01, this.aperture, (v) => { this.aperture = v; })),
      row(t('photo.zoom'), slider(18, 70, 1, g.rig.camera.fov, (v) => { g.rig.camera.fov = v; g.onResize(); })),
      row(t('photo.season'), seg(SEASONS.map((s, i) => [i, t('season.' + s)]), g.seasons.i, (i) => { const f = g.rig.target; g.seasons.set(i, true, { x: f.x, z: f.z }); })),
      row(t('photo.weather'), seg([['clear', t('weather.clear')], ['cloudy', t('weather.cloudy')], ['rain', t('weather.rain')], ['snow', t('weather.snow')], ['bow', t('weather.bow')]], g.sky.weather, (w) => { g.sky.setWeather(w === 'bow' ? 'clear' : w); g.sky._bow = w === 'bow' ? 1e6 : 0; })),
      row(t('photo.filter'), seg(FILTERS.map((f) => [f, t('filter.' + f)]), null, (f) => { this.look = LOOKS[f]; })),
    );
    const bar = el('div', 'ph-bar');
    const shut = el('button', 'ph-shutter'); shut.title = t('photo.shoot'); shut.addEventListener('click', () => this.shoot());
    const back = el('button', 'btn ghost', `${icon('close')} ${t('photo.exit')}`); back.addEventListener('click', () => this.exit());
    const hide = el('button', 'btn ghost', t('photo.hide')); hide.addEventListener('click', () => box.classList.toggle('hidden'));
    bar.append(hide, shut, back);
    root.append(box, bar, el('div', 'ph-tip', t('photo.tip')), el('div', 'ph-frame'));
    document.body.appendChild(root);
  }
  async shoot() {
    const g = this.game;
    this.root.classList.add('flash');
    g.audio.sfx('shutter');
    await g.screenshot();
    setTimeout(() => this.root?.classList.remove('flash'), 380);
  }
  update(dt, mv) {
    const g = this.game, r = g.rig, k = g.controls.keys, sp = dt * (4 + r.dist * 0.5);
    r.goal.x = clamp(r.goal.x + mv.x * sp, -60, 60); r.goal.z = clamp(r.goal.z + mv.z * sp, -60, 60);
    if (k.has(' ')) r.goal.y = Math.min(30, r.goal.y + sp * 0.6);
    if (k.has('shift')) r.goal.y = Math.max(0, r.goal.y - sp * 0.6);
    g.post.dof.focus = r.dist * this.focus; g.post.dof.aperture = this.aperture;
  }
}
