/* ============================================================
   建造模式:目录抽屉 + 半透明预览(ghost)+ 放置/移动/出售
   ============================================================ */
import * as THREE from 'three';
import { DECOR, DECOR_CATS, CAT_NAMES, PONDS } from '../game/data.js';
import { P, events } from '../game/state.js';
import { getDef } from '../gfx/instances.js';
import { leafMat } from '../gfx/foliage.js';
import { DECOR_PARTS } from '../models/decor.js';
import { t, nm } from './i18n.js';
import { icon } from './svg.js';
import { Icons } from './icons.js';
import { fmtNum, el } from '../core/util.js';
import { cx, cz, idx, inB } from '../game/world.js';

export class BuildMode {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.active = false;
    this.mode = 'place';      // place | move | remove
    this.cat = 'fence';
    this.item = null;         // {kind:'decor'|'pond', id, free?, from?}
    this.rot = 0;
    this.drawer = null;
    this.ghost = new THREE.Group();
    this.ghost.visible = false;
    game.scene.add(this.ghost);
    this.ghostKey = null;
    this.valid = false;
    this.cell = null;
    this.t = 0;
    this.lastPlaced = null;
    this.mats = {
      ok: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.72, color: 0xbfffc0, emissive: 0x1a8a30, emissiveIntensity: 0.5, depthWrite: false }),
      bad: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.72, color: 0xffb0a0, emissive: 0x8a1a10, emissiveIntensity: 0.6, depthWrite: false }),
    };
    this.waterDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4fb8e8, transparent: true, opacity: 0.6, depthWrite: false }));
    this.waterDisc.visible = false;
    this.ghost.add(this.waterDisc);
  }

  open() {
    if (this.active) return;
    this.active = true;
    this.buildDrawer();
    this.game.ui.hint(null);
  }
  close() {
    if (!this.active) return;
    this.restoreMoved();
    this.active = false;
    this.item = null;
    this.ghost.visible = false;
    this.game.controls.cursor.hide();
    if (this.drawer) { this.drawer.remove(); this.drawer = null; }
    this.ui.hint(null);
  }
  cancel() {
    if (this.item) { this.restoreMoved(); this.item = null; this.ghost.visible = false; this.refreshDrawer(); return; }
    this.game.selectTool('hand');
  }
  rightClick() {
    if (!this.active) return;
    if (this.item) { this.restoreMoved(); this.item = null; this.ghost.visible = false; this.refreshDrawer(); }
  }
  rotate() {
    if (!this.active || !this.item) return;
    this.rot = (this.rot + 1) & 3;
    this.game.audio.sfx('rotate');
  }
  release() { this.lastPlaced = null; }

  /* ---------------- 抽屉 ---------------- */
  buildDrawer() {
    const d = el('div', 'drawer');
    d.innerHTML = `<div class="panel-head"><h2>${icon('hammer')}<span>${t('build.title')}</span></h2><div class="right"><span class="pill">${icon('coin')}<b id="bd-coins"></b></span></div></div>
      <div class="modes"></div><div class="panel-tabs"></div><div class="panel-body"></div>
      <div class="panel-foot" style="justify-content:flex-start;font-size:13px;gap:8px;flex-wrap:wrap" id="bd-foot"></div>`;
    document.getElementById('ui-root').appendChild(d);
    this.drawer = d;
    const modes = d.querySelector('.modes');
    for (const [id, label, ic] of [['place', t('build.place'), 'hammer'], ['move', t('build.move'), 'rotate'], ['remove', t('build.remove'), 'trash']]) {
      const b = el('button', 'btn sm ' + (this.mode === id ? '' : 'ghost'), `${icon(ic)} ${label}`);
      b.addEventListener('click', () => { this.restoreMoved(); this.mode = id; this.item = null; this.ghost.visible = false; this.game.audio.sfx('click'); this.refreshDrawer(); });
      modes.appendChild(b);
    }
    d.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.refreshDrawer();
  }
  refreshDrawer() {
    const d = this.drawer;
    if (!d) return;
    d.querySelector('#bd-coins').textContent = fmtNum(P.coins);
    d.querySelectorAll('.modes .btn').forEach((b, i) => b.classList.toggle('ghost', ['place', 'move', 'remove'][i] !== this.mode));
    const tabs = d.querySelector('.panel-tabs');
    const body = d.querySelector('.panel-body');
    tabs.innerHTML = '';
    body.innerHTML = '';
    const foot = d.querySelector('#bd-foot');
    if (this.mode !== 'place') {
      tabs.style.display = 'none';
      body.innerHTML = `<div class="info-box">${this.mode === 'move' ? t('build.moveDesc') : t('build.removeDesc')}</div>`;
      foot.innerHTML = '';
      return;
    }
    tabs.style.display = '';
    const cats = [...DECOR_CATS, 'pond'];
    for (const c of cats) {
      const tb = el('div', 'tab' + (c === this.cat ? ' on' : ''), nm(CAT_NAMES[c]));
      tb.addEventListener('click', () => { this.cat = c; this.game.audio.sfx('click'); this.refreshDrawer(); });
      tabs.appendChild(tb);
    }
    const grid = el('div', 'cards');
    const list = this.cat === 'pond' ? Object.entries(PONDS).map(([id, p]) => ({ kind: 'pond', id, def: { ...p, cat: 'pond' } })) :
      Object.values(DECOR).filter((x) => x.cat === this.cat).sort((a, b) => a.level - b.level).map((x) => ({ kind: 'decor', id: x.id, def: x }));
    for (const it of list) {
      const def = it.def;
      const locked = P.level < def.level;
      const sel = this.item && this.item.id === it.id && this.item.kind === it.kind;
      const c = el('div', 'card' + (locked ? ' locked' : '') + (sel ? ' sel' : ''));
      const thumb = it.kind === 'pond' ? Icons.pond(it.id) : Icons.decor(def);
      c.innerHTML = `${locked ? `<div class="lockbadge">${icon('lock')}${t('lv', def.level)}</div>` : ''}<img class="thumb" src="${thumb}" alt=""><div class="nm">${nm(def.name)}</div>
        <div class="price" style="${P.coins < def.cost && !locked ? 'color:#d24a3a' : ''}">${icon('coin')}${fmtNum(def.cost)}</div>`;
      c.addEventListener('click', () => {
        if (locked) { this.ui.toast(t('toast.needLevel', def.level), 'warn'); this.game.audio.sfx('error'); return; }
        this.item = { kind: it.kind, id: it.id };
        this.rot = 0;
        this.game.audio.sfx('click');
        this.refreshDrawer();
      });
      grid.appendChild(c);
    }
    body.appendChild(grid);
    if (this.item) {
      const def = this.item.kind === 'pond' ? PONDS[this.item.id] : DECOR[this.item.id];
      foot.innerHTML = `<b>${nm(def.name)}</b> <span class="chip">${def.w}×${def.d}</span> <span class="chip">${icon('coin')}${fmtNum(def.cost)}</span>
        <span class="muted">${t('build.keys')}</span>`;
    } else foot.innerHTML = `<span class="muted">${t('build.pick')}</span>`;
  }

  /* ---------------- 预览 ---------------- */
  itemDims() {
    const it = this.item;
    const def = it.kind === 'pond' ? PONDS[it.id] : DECOR[it.id];
    const odd = this.rot & 1;
    return [odd ? def.d : def.w, odd ? def.w : def.d, def];
  }
  setGhost(key, extra = null) {
    if (this.ghostKey === key) return;
    this.ghostKey = key;
    for (const c of [...this.ghost.children]) if (c !== this.waterDisc) { this.ghost.remove(c); }
    const def = getDef(key);
    const m = new THREE.Mesh(def.geo, this.mats.ok);
    m.userData.main = true;
    this.ghost.add(m);
    if (def.leaf) this.ghost.add(new THREE.Mesh(def.leaf, leafMat()));
    if (def.glow) this.ghost.add(new THREE.Mesh(def.glow, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6 })));
  }
  hover(h) {
    const game = this.game, world = game.world, cursor = game.controls.cursor;
    this.ghost.visible = false;
    if (!h || !inB(h.i, h.j)) { cursor.hide(); return; }
    if (this.mode === 'place' && this.item) this.hoverPlace(h);
    else if (this.mode === 'move' || this.mode === 'remove') {
      const e = world.entityAt(h.i, h.j);
      const fl = world.floorAt(h.i, h.j);
      const ok = !!((e && (e.kind === 'decor' || (this.mode === 'remove' && e.kind === 'pond' && !e.natural))) || (fl && this.mode === 'remove') ) && world.owned[idx(h.i, h.j)];
      if (e && ok) cursor.show(this.footprintCells(e).map(([i, j]) => ({ i, j, ok: true })));
      else cursor.show([{ i: h.i, j: h.j, ok: false }]);
      this.cell = h;
    }
    cursor.update(1 / 60);
  }
  footprintCells(e) {
    const [w, d] = this.game.world.footprint(e);
    const out = [];
    for (let j = e.z; j < e.z + d; j++) for (let i = e.x; i < e.x + w; i++) out.push([i, j]);
    return out;
  }
  hoverPlace(h) {
    const game = this.game, world = game.world, cursor = game.controls.cursor;
    const [w, d, def] = this.itemDims();
    const i0 = h.i - Math.floor((w - 1) / 2), j0 = h.j - Math.floor((d - 1) / 2);
    this.cell = { i: i0, j: j0 };
    let ok;
    if (this.item.kind === 'pond') ok = world.canPlacePond(this.item.id, i0, j0);
    else ok = world.canPlaceDecor(this.item.id, i0, j0, this.rot);
    const afford = this.item.free || P.coins >= def.cost;
    this.valid = ok && afford;
    this.affordFail = ok && !afford;
    // 模型
    let key;
    if (this.item.kind === 'pond') key = `pondrim:${def.w}:${def.d}`;
    else if (def.cat === 'fence') {
      if (def.auto === 'gate') { const m = world.fenceMask(i0, j0); key = `fence:${def.id}:${m & 5 && !(m & 10) ? 4 : 2}`; }
      else key = `fence:${def.id}:${world.fenceMask(i0, j0)}`;
    } else if (def.cat === 'floor') key = 'floor:' + def.id;
    else key = 'decor:' + def.id;
    this.setGhost(key);
    const main = this.ghost.children.find((c) => c.userData.main);
    if (main) main.material = this.valid ? this.mats.ok : this.mats.bad;
    const ex = i0 + w / 2 - 20, ez = j0 + d / 2 - 20;
    this.ghost.position.set(ex, 0.02, ez);
    this.ghost.rotation.y = this.rot * (Math.PI / 2);
    this.ghost.visible = true;
    if (this.item.kind === 'pond') {
      this.waterDisc.visible = true;
      this.waterDisc.scale.set(def.w / 2 * 0.9, 1, def.d / 2 * 0.9);
      this.waterDisc.rotation.y = -this.rot * (Math.PI / 2);
    } else this.waterDisc.visible = false;
    const cells = [];
    const isFloor = def.cat === 'floor';
    for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) cells.push({ i: i0 + a, j: j0 + b, ok: isFloor ? ok : world.cellFree(i0 + a, j0 + b, { allowSoil: true, allowFloor: true }) });
    if (!ok) cells.forEach((c) => (c.ok = c.ok && false));
    if (this.valid) cells.forEach((c) => (c.ok = true));
    cursor.show(cells);
    // 连续绘制地面
    if (game.controls.mouse.left && isFloor && this.valid) {
      const k = `${i0},${j0}`;
      if (this.lastPlaced !== k) { this.lastPlaced = k; this.place(); }
    }
  }

  /* ---------------- 点击 ---------------- */
  click(h, e) {
    const game = this.game, world = game.world;
    if (!h || !inB(h.i, h.j)) return;
    if (this.mode === 'place') {
      if (!this.item) return;
      this.hoverPlace(h);
      if (!this.valid) {
        game.audio.sfx('error');
        if (this.affordFail) this.ui.toast(t('toast.needCoins', this.itemDims()[2].cost), 'warn');
        else if (!world.owned[idx(h.i, h.j)]) this.ui.toast(t('build.notOwned'), 'warn');
        else this.ui.toast(t('build.blocked'), 'warn');
        return;
      }
      this.lastPlaced = `${this.cell.i},${this.cell.j}`;
      this.place();
    } else if (this.mode === 'move') {
      const en = world.entityAt(h.i, h.j);
      if (en && en.kind === 'decor' && world.owned[idx(h.i, h.j)]) {
        this.item = { kind: 'decor', id: en.type, free: true, from: { i: en.x, j: en.z, rot: en.rot } };
        this.rot = en.rot;
        world.removeEntity(en);
        this.mode = 'place';
        game.audio.sfx('click');
        this.refreshDrawer();
      } else game.audio.sfx('error');
    } else if (this.mode === 'remove') {
      const en = world.entityAt(h.i, h.j);
      const ok = ((en && (en.kind === 'decor' || (en.kind === 'pond' && !en.natural))) || (!en && world.floorAt(h.i, h.j))) && world.owned[idx(h.i, h.j)];
      if (!ok) { game.audio.sfx('error'); return; }
      const r = world.shovel(h.i, h.j);
      if (r.reason) game.ui.panels.fail(r);
      this.refreshDrawer();
    }
  }
  place() {
    const game = this.game, world = game.world;
    const it = this.item;
    const { i, j } = this.cell;
    let res;
    if (it.kind === 'pond') res = world.placePond(it.id, i, j);
    else res = world.placeDecor(it.id, i, j, this.rot, !!it.free);
    if (!res) { game.audio.sfx('error'); return; }
    if (it.free) {
      // 移动完成
      this.item = null;
      this.ghost.visible = false;
      this.mode = 'move';
      this.refreshDrawer();
      return;
    }
    if (this.drawer) this.drawer.querySelector('#bd-coins').textContent = fmtNum(P.coins);
    game.player.faceTo?.(cx(i), cz(j));
    // 钱不够继续放时刷新可负担状态
    if (P.coins < (it.kind === 'pond' ? PONDS[it.id] : DECOR[it.id]).cost) this.refreshDrawer();
  }
  restoreMoved() {
    const it = this.item;
    if (it && it.free && it.from) {
      const w = this.game.world;
      if (!w.placeDecor(it.id, it.from.i, it.from.j, it.from.rot, true)) {
        // 原位被占:退款
        P.addCoins(Math.floor(DECOR[it.id].cost * 0.6));
      }
    }
  }
  update(dt) {
    if (!this.active) return;
    this.t += dt;
    if (this.ghost.visible) this.ghost.position.y = 0.05 + Math.sin(this.t * 5) * 0.03;
    if (this.drawer) {
      const c = this.drawer.querySelector('#bd-coins');
      const s = fmtNum(P.coins);
      if (c.textContent !== s) c.textContent = s;
    }
  }
}
