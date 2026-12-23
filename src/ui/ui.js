/* ============================================================
   UI 总管:HUD / 工具栏 / 种子面板 / 任务追踪 / 小地图 / 提示 / 飘字 / 模态窗
   ============================================================ */
import * as THREE from 'three';
import { P, events } from '../game/state.js';
import { CROPS, FLOWERS, TREES, ANIMALS, FISH, DECOR, PONDS, QUESTS, ACHIEVEMENTS, PARCELS_N, PARCEL, PARCEL_TYPES, parcelCost, parcelLevel, TOOL_TIERS, xpNeed, MAX_LEVEL } from '../game/data.js';
import { TOOL_ORDER } from '../game/input.js';
import { t, nm } from './i18n.js';
import { ICON, icon } from './svg.js';
import { Icons } from './icons.js';
import { fmtNum, clamp, lerp, $, el } from '../core/util.js';
import { Panels } from './panels.js';
import { TitleUI } from './title.js';
import { BuildMode } from './build.js';
import './strings.js';
import './strings2.js';
import { Farmer } from '../models/character.js';
import { VILLAGERS, orderInfo, orderProgress } from '../game/visitors.js';
import { SEASONS } from '../game/seasons.js';

const TOOL_ICON = { hand: null, hoe: 'hoe', seed: 'seed', can: 'can', fert: 'fert', clear: 'axe', rod: 'rod', shovel: 'shovel', build: 'hammer' };

export class UI {
  constructor(game) {
    this.game = game;
    game.ui = this;
    this.root = document.getElementById('ui-root');
    this.modalStack = [];
    this.modalOpen = false;
    this.floaters = [];
    this.coinShown = P.coins;
    this.seedTab = 'crop';
    this.buildHud();
    this.layer = el('div'); this.layer.id = 'modal-layer'; this.root.appendChild(this.layer);
    this.toasts = el('div'); this.toasts.id = 'toasts'; document.body.appendChild(this.toasts);
    this.floatLayer = el('div'); this.floatLayer.id = 'floaters'; document.body.appendChild(this.floatLayer);
    this.fader = el('div'); this.fader.id = 'fader'; document.body.appendChild(this.fader);
    this.tipEl = el('div', 'tip hidden'); document.body.appendChild(this.tipEl);
    this.panels = new Panels(this);
    this.title = new TitleUI(this);
    this.build = new BuildMode(game, this);
    game.build = this.build;
    this.bindEvents();
    this.hud.classList.add('hidden');
    this.fpsEl = null;
    this.clockT = 0;
    this.mapT = 0;
    this.title.show();
  }

  /* ---------------- HUD ---------------- */
  buildHud() {
    const hud = el('div'); hud.id = 'hud';
    hud.innerHTML = `
      <div class="hud-tl">
        <div class="card-player">
          <div class="lv-badge"><small>LV</small><b id="lv-num">1</b></div>
          <div class="pc-body">
            <div class="pc-name" id="pc-name"></div>
            <div class="xpbar"><div class="xpfill" id="xp-fill"></div><div class="xptext" id="xp-text"></div></div>
            <div class="coins">${icon('coin')}<b id="coin-num">0</b></div>
          </div>
        </div>
        <div class="orders" id="orders"></div>
      </div>
      <div class="hud-tc"><div class="time-pill" id="time-pill"></div></div>
      <div class="hud-tr" id="hud-tr"></div>
      <div class="hud-bc">
        <div class="seedbar hidden" id="seedbar"></div>
        <div class="hotbar" id="hotbar"></div>
      </div>
      <div class="hud-bl" id="hud-bl"></div>
      <div class="hud-br"><div class="minimap" id="minimap"></div></div>
      <div class="prompt hidden" id="prompt"></div>
      <div class="hint hidden" id="hint"></div>
      <div class="fps hidden" id="fps"></div>`;
    this.root.appendChild(hud);
    this.hud = hud;
    this.elLv = $('#lv-num', hud); this.elName = $('#pc-name', hud); this.elXp = $('#xp-fill', hud); this.elXpText = $('#xp-text', hud);
    this.elCoin = $('#coin-num', hud); this.elTime = $('#time-pill', hud);
    this.elHint = $('#hint', hud); this.fpsEl = $('#fps', hud);

    // 顶部右侧按钮
    const tr = $('#hud-tr', hud);
    const mk = (id, ic, key, label, fn) => {
      const b = el('button', 'round-btn', `${icon(ic)}<span class="key">${key}</span>`);
      b.id = 'btn-' + id;
      b.addEventListener('click', () => { this.game.audio.sfx('click'); fn(); });
      this.bindTip(b, () => `<b>${label}</b>`);
      tr.appendChild(b);
      return b;
    };
    this.btnShop = mk('shop', 'shop', 'T', t('ui.shop'), () => this.togglePanel('shop'));
    this.btnQuest = mk('quests', 'scroll', 'J', t('ui.quests'), () => this.togglePanel('quests'));
    this.btnAlbum = mk('album', 'book', 'K', t('ui.album'), () => this.togglePanel('album'));
    this.btnPhoto = mk('photo', 'camera', 'P', t('photo.open'), () => this.game.photo.enter());
    this.btnMenu = mk('menu', 'gear', 'Esc', t('ui.menu'), () => this.togglePanel('pause'));
    this.questBadge = el('span', 'badge-dot hidden'); this.btnQuest.appendChild(this.questBadge);

    // 工具栏
    const hb = $('#hotbar', hud);
    this.slots = {};
    TOOL_ORDER.forEach((id, i) => {
      const b = el('button', 'slot');
      b.dataset.tool = id;
      b.innerHTML = `<img alt="" src="${this.toolIcon(id)}"><span class="k">${i + 1}</span><span class="pips"></span>`;
      b.addEventListener('click', () => this.game.selectTool(id));
      this.bindTip(b, () => this.toolTip(id));
      hb.appendChild(b);
      this.slots[id] = b;
    });
    this.updateToolPips();

    // 任务追踪
    this.qTrack = el('div', 'qtrack');
    $('#hud-bl', hud).appendChild(this.qTrack);
    this.qTrack.addEventListener('click', () => this.togglePanel('quests'));
    this.buildMinimap();
  }
  toolIcon(id) {
    if (id === 'hand') return 'data:image/svg+xml;utf8,' + encodeURIComponent(ICON.hand.replace('<svg ', '<svg width="128" height="128" '));
    return Icons.tool(TOOL_ICON[id]);
  }
  toolTip(id) {
    const key = { clear: 'clear', seed: 'seed', hand: 'hand', hoe: 'hoe', can: 'can', fert: 'fert', rod: 'rod', shovel: 'shovel', build: 'build' }[id];
    const names = { hoe: 'hoe', seed: 'seed', can: 'can', hand: 'hand', fert: 'fert', clear: 'clear' };
    let extra = '';
    if (names[id]) {
      const sz = P.toolSize(names[id]);
      if (sz > 1 || id !== 'shovel') extra = `<div class="dim">${t('tip.area', `${sz}×${sz}`)}</div>`;
    }
    return `<b>${t('tool.' + key)}  <span class="dim">[${TOOL_ORDER.indexOf(id) + 1}]</span></b>${t('tool.' + key + '.d')}${extra}`;
  }
  /* 新手引导:高亮当前任务需要的工具 */
  updateGuide() {
    for (const id of TOOL_ORDER) this.slots[id]?.classList.toggle('pulse', !!this.guideTool && id === this.guideTool && this.game.tool !== id && P.level <= 6);
  }
  updateToolPips() {
    for (const id of TOOL_ORDER) {
      const pips = this.slots[id].querySelector('.pips');
      const m = { hoe: 'hoe', seed: 'seed', can: 'can', hand: 'hand', fert: 'fert', clear: 'clear' }[id];
      if (!m) { pips.innerHTML = ''; continue; }
      const tier = P.toolTier[m] || 0;
      pips.innerHTML = [0, 1, 2].map((k) => `<i class="${k <= tier ? 'on' : ''}"></i>`).join('');
    }
  }
  updateSeedSlotSub() {
    const s = this.slots.seed;
    let sub = s.querySelector('.sub');
    if (!sub) { sub = el('div', 'sub'); s.appendChild(sub); }
    const it = P.selected.seed;
    sub.innerHTML = `<img alt="" src="${this.seedIcon(it.kind, it.id)}">`;
  }
  seedIcon(kind, id) {
    return kind === 'crop' ? Icons.crop(id) : kind === 'flower' ? Icons.flower(id) : Icons.tree(id, true);
  }

  /* 种子面板 */
  renderSeedbar() {
    const bar = $('#seedbar', this.hud);
    if (this.game.tool !== 'seed') { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    const tabs = [['crop', t('seed.crops')], ['flower', t('seed.flowers')], ['tree', t('seed.trees')]];
    const src = { crop: CROPS, flower: FLOWERS, tree: TREES }[this.seedTab];
    let html = `<div class="tabs">${tabs.map(([k, n]) => `<div class="tab ${k === this.seedTab ? 'on' : ''}" data-tab="${k}">${n}</div>`).join('')}</div><div class="grid">`;
    const ids = Object.keys(src).sort((a, b) => src[a].level - src[b].level);
    for (const id of ids) {
      const d = src[id];
      const locked = P.level < d.level, poor = !locked && P.coins < d.cost;
      const sel = P.selected.seed.kind === this.seedTab && P.selected.seed.id === id;
      html += `<div class="seed ${locked ? 'locked' : ''} ${poor ? 'poor' : ''} ${sel ? 'sel' : ''}" data-id="${id}" data-lv="${t('lv', d.level)}">
        ${!locked && d.season?.includes(this.game.seasons.name) ? `<span class="sea">${icon(this.game.seasons.name)}</span>` : ''}<img alt="" src="${this.seedIcon(this.seedTab, id)}"><div class="n">${nm(d.name)}</div>
        <div class="c">${icon('coin')}${fmtNum(d.cost)}</div></div>`;
    }
    bar.innerHTML = html + '</div>';
    bar.querySelectorAll('.tab').forEach((tb) => tb.addEventListener('click', () => { this.seedTab = tb.dataset.tab; this.game.audio.sfx('click'); this.renderSeedbar(); }));
    bar.querySelectorAll('.seed').forEach((sd) => {
      const id = sd.dataset.id, d = src[id];
      sd.addEventListener('click', () => {
        if (P.level < d.level) { this.toast(t('toast.needLevel', d.level), 'warn'); this.game.audio.sfx('error'); return; }
        P.selected.seed = { kind: this.seedTab, id };
        this.game.audio.sfx('click');
        this.updateSeedSlotSub();
        this.renderSeedbar();
      });
      this.bindTip(sd, () => this.seedTip(this.seedTab, id));
    });
  }
  seedTip(kind, id) {
    const d = { crop: CROPS, flower: FLOWERS, tree: TREES }[kind][id];
    const grow = d.grow >= 60 ? `${Math.round(d.grow / 6) / 10} ${t('min')}` : `${d.grow} ${t('sec')}`;
    let s = `<b>${nm(d.name)}</b>`;
    if (d.ornamental) return s + `${t('tip.ornamental')}<div class="dim">${t('tip.growTime')}: ${grow}</div>`;
    if (d.season) s += `<div class="${d.season.includes(this.game.seasons.name) ? 'sea-in' : 'dim'}">${d.season.includes(this.game.seasons.name) ? t('season.in') : t('season.off', d.season.map((x) => t('season.' + x)).join(' / '))}</div>`;
    s += `${t('tip.sell')}: ${fmtNum(d.sell)} · XP ${d.xp}<div class="dim">${t('tip.growTime')}: ${grow}${d.regrow ? ` · ${t('tip.regrow')}` : ''}${kind === 'tree' ? ` · ${t('tip.fruitEvery', Math.round(d.fruit / 60 * 10) / 10)}` : ''}</div>`;
    return s;
  }

  /* 任务追踪 */
  renderQuestTrack() {
    this.qTrack.classList.toggle('hidden', !!this.game.sandbox);
    const q = P.activeQuests()[0];
    if (!q) { this.qTrack.innerHTML = `<h4>${icon('scroll')} ${t('ui.quests')}</h4><div class="qn">${t('quest.allDone')}</div>`; this.qTrack.classList.remove('ready'); return; }
    const v = Math.min(q.n, P.questValue(q));
    const ready = v >= q.n;
    this.guideTool = ready ? null : { till: 'hoe', plant: 'seed', plantFlower: 'seed', plantTree: 'seed', water: 'can', harvest: 'hand', clear: 'clear', place: 'build', pond: 'build', catch: 'rod' }[q.type] || null;
    this.updateGuide();
    this.qTrack.classList.toggle('ready', ready);
    this.qTrack.innerHTML = `<h4>${icon('scroll')} ${t('quest.current')}</h4><div class="qn">${nm(q.name)}</div>
      <div class="qd">${nm(q.desc)}</div><div class="qbar"><i style="width:${(v / q.n) * 100}%"></i></div>
      <div class="qd" style="margin:3px 0 0;text-align:right">${fmtNum(v)} / ${fmtNum(q.n)}</div>
      ${ready ? `<button class="btn gold sm claim">${t('quest.claim')} +${q.reward.coins}</button>` : ''}`;
    const cb = this.qTrack.querySelector('.claim');
    if (cb) cb.addEventListener('click', (e) => { e.stopPropagation(); P.claimQuest(q.id); this.game.audio.sfx('quest'); });
    const readyCount = P.activeQuests().filter((x) => P.questValue(x) >= x.n).length;
    this.questBadge.classList.toggle('hidden', !readyCount);
    this.questBadge.textContent = readyCount;
  }

  /* ---------------- 村民对话 ---------------- */
  portrait(id) {
    return Icons.lazy('vil:' + id, () => {
      const f = new Farmer(VILLAGERS[id].look), h = f.head;
      f.body.remove(h); h.position.set(0, 0, 0); h.rotation.set(0.04, 0, 0);
      return h;
    }, { yaw: 0.32, pitch: 0.06, pad: 0.66 });
  }
  hearts(n) { return `<span class="hearts">${[0, 1, 2, 3, 4].map((i) => `<i class="${n >= (i + 1) * 2 ? 'on' : n > i * 2 ? 'half' : ''}">${ICON.heart}</i>`).join('')}</span>`; }
  dialog(o) {
    this.dialogEl?.remove();
    const g = this.game, d = (this.dialogEl = el('div', 'dialog'));
    const info = o.req ? orderInfo(o.req) : null;
    d.innerHTML = `<div class="dg-face"><img alt="" src="${this.portrait(o.v.id)}"></div><div class="dg-body">
      <div class="dg-name">${nm(o.name)}${this.hearts(o.hearts)}</div><div class="dg-text"></div>
      ${o.req ? `<div class="dg-req"><img alt="" src="${info.icon}"><b>${nm(info.name)} ×${o.req.n}</b><span class="sp"></span><span class="dg-rw">${t('dialog.reward')} ${icon('coin')}${fmtNum(o.req.reward)} ${icon('star')}${o.req.xp}</span></div>` : ''}
      <div class="dg-btns"></div></div>`;
    const text = nm(o.hi) + ' ' + (o.ask ? nm(o.ask).replace('{0}', o.req.n).replace('{1}', nm(info.name)) : t('dialog.noreq'));
    const tx = d.querySelector('.dg-text'); let i = 0;
    const type = setInterval(() => { i += 1; tx.textContent = text.slice(0, i); if (i >= text.length) clearInterval(type); }, getLangSpeed());
    tx.addEventListener('click', () => { i = text.length; });
    document.body.classList.add('talking');
    const close = () => { document.body.classList.remove('talking'); clearInterval(type); d.classList.add('out'); setTimeout(() => d.remove(), 220); if (this.dialogEl === d) this.dialogEl = null; g.player.frozen = false; g.controls.enabled = g.state === 'play'; o.onClose?.(); };
    this.dialogClose = close;
    const bs = d.querySelector('.dg-btns'), add = (l, c, fn) => { const b = el('button', 'btn ' + c, l); b.addEventListener('click', () => { g.audio.sfx('click'); fn(); }); bs.appendChild(b); };
    if (o.req) { add(t('dialog.accept'), '', () => { o.onAccept(); close(); this.toast(t('order.new', nm(o.name)), 'good'); }); add(t('dialog.later'), 'ghost', close); } else add(t('dialog.bye'), 'ghost', close);
    g.controls.enabled = false; g.controls.keys.clear(); g.player.frozen = true;
    document.body.appendChild(d);
  }
  renderOrders() {
    const box = $('#orders', this.hud);
    box.innerHTML = P.orders.map((o) => { const f = orderInfo(o), v = orderProgress(o); return `<div class="order"><img class="who" alt="" src="${this.portrait(o.who)}"><img class="what" alt="" src="${f.icon}"><div class="om"><b>${nm(f.name)}</b><div class="qbar"><i style="width:${(v / o.n) * 100}%"></i></div></div><span>${v}/${o.n}</span></div>`; }).join('');
  }
  /* 靠近载具 / 村民时的按键提示 */
  updatePrompt() {
    const g = this.game, p = $('#prompt', this.hud); let html = '';
    const K = (k, l) => `<span><kbd>${k}</kbd>${l}</span>`;
    if (g.mode === 'farm' && !this.modalOpen && !this.dialogEl) {
      const r = g.vehicles.riding;
      if (r) html = K('F', t(r.id === 'balloon' && r.y > 0.3 ? 'prompt.land' : 'prompt.exit'));
      else if (g.vehicles.near && !(g.visitors.near && dist(g.visitors.near, g.player) < dist(g.vehicles.list[g.vehicles.near], g.player))) html = K('F', t('prompt.' + g.vehicles.near));
      else if (g.visitors.near) html = K('F', t('prompt.talk', nm(VILLAGERS[g.visitors.near.id].name)));
      if (!r && (g.rig.lookUp || g.seasons.fest.kind || (g.sky.night > 0.7 && g.sky.aurora > 0.5 && g.sky.cloudy < 0.5) || g.sky.rainbow > 0.35)) html += K('C', t(g.rig.lookUp ? 'prompt.back' : 'prompt.sky'));
    }
    if (html !== this._ph) { this._ph = html; p.innerHTML = html; p.classList.toggle('hidden', !html); }
  }
  /* 大横幅:换季 / 节日 / 巨型作物 */
  bigBanner(title, sub, ic, cls = '') {
    document.querySelectorAll('.season-banner').forEach((x) => x.remove());
    const b = el('div', 'season-banner ' + cls, `<div class="sb-ic">${icon(ic)}</div><div class="sb-t">${title}</div><div class="sb-s">${sub}</div>`);
    document.body.appendChild(b);
    setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 900); }, 4600);
  }

  /* 小地图 */
  buildMinimap() {
    const mm = $('#minimap', this.hud);
    const S = 26;
    const cv = el('canvas');
    cv.width = cv.height = S * PARCELS_N;
    mm.appendChild(cv);
    mm.appendChild(el('div', 'cap', t('ui.farmMap')));
    this.mapCv = cv; this.mapS = S;
    cv.addEventListener('click', (e) => {
      const r = cv.getBoundingClientRect();
      const px = Math.floor(((e.clientX - r.left) / r.width) * PARCELS_N), pz = Math.floor(((e.clientY - r.top) / r.height) * PARCELS_N);
      const w = this.game.world;
      if (w.parcelBuyable(px, pz)) this.openParcel(px, pz);
      else if (w.parcelOwned(px, pz)) this.game.rig.flyTo(-20 + px * PARCEL + PARCEL / 2, -20 + pz * PARCEL + PARCEL / 2, 0.8, 1.5);
      this.game.audio.sfx('click');
    });
    this.bindTip(cv, (e) => {
      const r = cv.getBoundingClientRect();
      const px = Math.floor(((e.clientX - r.left) / r.width) * PARCELS_N), pz = Math.floor(((e.clientY - r.top) / r.height) * PARCELS_N);
      if (px < 0 || pz < 0 || px >= PARCELS_N || pz >= PARCELS_N) return null;
      const w = this.game.world;
      const ty = nm(PARCEL_TYPES[w.parcelType(px, pz)]);
      if (w.parcelOwned(px, pz)) return `<b>${ty}</b>${t('map.owned')}`;
      if (w.parcelBuyable(px, pz)) return `<b>${ty}</b>${t('map.buy')}: ${fmtNum(parcelCost(P.parcelsBought))} · ${t('lv', parcelLevel(P.parcelsBought))}`;
      return `<b>${ty}</b>${t('map.locked')}`;
    }, true);
  }
  drawMinimap() {
    const cv = this.mapCv, g = cv.getContext('2d'), S = this.mapS, w = this.game.world;
    g.clearRect(0, 0, cv.width, cv.height);
    for (let z = 0; z < PARCELS_N; z++) for (let x = 0; x < PARCELS_N; x++) {
      const owned = w.parcelOwned(x, z), buy = w.parcelBuyable(x, z), ty = w.parcelType(x, z);
      g.fillStyle = owned ? '#7ccb50' : buy ? '#f3e2a0' : '#b9b19a';
      if (!owned && ty === 'lake') g.fillStyle = buy ? '#a8dcf0' : '#8fb4c4';
      if (!owned && ty === 'forest') g.fillStyle = buy ? '#8cc070' : '#7c9a70';
      g.beginPath(); g.roundRect(x * S + 1.5, z * S + 1.5, S - 3, S - 3, 5); g.fill();
      g.lineWidth = 2; g.strokeStyle = owned ? '#3f8f24' : buy ? '#e59a0a' : '#8a8470'; g.stroke();
      if (ty === 'home') { g.fillStyle = '#c8482e'; g.beginPath(); g.moveTo(x * S + 5, z * S + 12); g.lineTo(x * S + S / 2, z * S + 5); g.lineTo(x * S + S - 5, z * S + 12); g.fill(); g.fillStyle = '#fff3d0'; g.fillRect(x * S + 8, z * S + 12, S - 16, 8); }
      if (buy) { g.fillStyle = '#c98a10'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.fillText('$', x * S + S / 2, z * S + S / 2 + 5); }
      else if (!owned) { g.fillStyle = 'rgba(70,60,40,.55)'; g.beginPath(); g.arc(x * S + S / 2, z * S + S / 2, 3, 0, 6.3); g.fill(); }
    }
    const p = this.game.player;
    const mx = ((p.x + 20) / 40) * PARCELS_N * S, mz = ((p.z + 20) / 40) * PARCELS_N * S;
    g.fillStyle = '#fff'; g.strokeStyle = '#e5533f'; g.lineWidth = 3;
    g.beginPath(); g.arc(mx, mz, 4.5, 0, 6.3); g.fill(); g.stroke();
  }

  /* ---------------- 提示 / Toast / 飘字 ---------------- */
  bindTip(node, fn, follow = false) {
    const show = (e) => {
      const html = fn(e);
      if (!html) { this.tipEl.classList.add('hidden'); return; }
      this.tipEl.innerHTML = html;
      this.tipEl.classList.remove('hidden');
      const r = this.tipEl.getBoundingClientRect();
      const nr = node.getBoundingClientRect();
      let x = follow ? e.clientX + 14 : nr.left + nr.width / 2 - r.width / 2;
      let y = follow ? e.clientY - r.height - 12 : nr.top - r.height - 12;
      if (y < 4) y = (follow ? e.clientY : nr.bottom) + 14;
      this.tipEl.style.left = clamp(x, 6, window.innerWidth - r.width - 6) + 'px';
      this.tipEl.style.top = clamp(y, 6, window.innerHeight - r.height - 6) + 'px';
    };
    node.addEventListener('mouseenter', show);
    if (follow) node.addEventListener('mousemove', show);
    node.addEventListener('mouseleave', () => this.tipEl.classList.add('hidden'));
    node.addEventListener('click', () => this.tipEl.classList.add('hidden'));
  }
  toast(msg, kind = 'info', ms = 2200) {
    const d = el('div', 'toast ' + kind, msg);
    this.toasts.appendChild(d);
    while (this.toasts.children.length > 4) this.toasts.firstChild.remove();
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 450); }, ms);
  }
  hint(html) {
    if (!html) { this.elHint.classList.add('hidden'); return; }
    this.elHint.innerHTML = html;
    this.elHint.classList.remove('hidden');
  }
  floatText(pos, text, cls = 'coin', iconName = null) {
    const d = el('div', 'floater ' + cls, (iconName ? icon(iconName) : '') + text);
    this.floatLayer.appendChild(d);
    this.floaters.push({ d, pos: new THREE.Vector3(pos[0], pos[1], pos[2]), t: 0, life: 1.5, dx: (Math.random() - 0.5) * 30 });
    if (this.floaters.length > 40) { this.floaters.shift().d.remove(); }
  }
  showCatch(sp, k, coins, first) {
    const d = FISH[sp];
    const c = el('div', 'catch-card');
    c.innerHTML = `${first ? `<div class="new">NEW!</div>` : ''}<img src="${Icons.fish(sp)}" alt=""><h3>${nm(d.name)}</h3>
      <div class="muted">${t('fish.size', Math.round(k * 40 + 20))} cm</div><div class="cc">${icon('coin')}+${fmtNum(coins)}</div>`;
    document.body.appendChild(c);
    setTimeout(() => { c.classList.add('out'); setTimeout(() => c.remove(), 500); }, 2100);
  }
  levelBanner(lv) {
    const unlocks = [];
    const add = (img, name) => unlocks.push(`<div style="animation-delay:${unlocks.length * 0.08}s"><img src="${img}" alt="">${name}</div>`);
    for (const [id, d] of Object.entries(CROPS)) if (d.level === lv) add(Icons.crop(id), nm(d.name));
    for (const [id, d] of Object.entries(FLOWERS)) if (d.level === lv) add(Icons.flower(id), nm(d.name));
    for (const [id, d] of Object.entries(TREES)) if (d.level === lv) add(Icons.tree(id, true), nm(d.name));
    for (const [id, d] of Object.entries(ANIMALS)) if (d.level === lv) add(Icons.animal(id, 0), nm(d.name));
    for (const [id, d] of Object.entries(FISH)) if (d.level === lv) add(Icons.fish(id), nm(d.name));
    for (const [id, d] of Object.entries(DECOR)) if (d.level === lv) add(Icons.decor(d), nm(d.name));
    for (const [id, d] of Object.entries(PONDS)) if (d.level === lv) add(Icons.pond(id), nm(d.name));
    const b = el('div', 'banner');
    b.innerHTML = `<div class="big">${t('levelup', lv)}</div><div class="sub">${unlocks.length ? t('levelup.unlock') : t('levelup.nice')}</div><div class="unlocks">${unlocks.slice(0, 12).join('')}</div>`;
    document.body.appendChild(b);
    setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 600); }, 3600);
  }
  achToast(a) {
    if (this.game.sandbox) return;      // 样板农场不算成就
    const d = el('div', 'ach-toast');
    d.innerHTML = `<div class="tr">${icon('trophy')}</div><div><small>${t('ach.unlocked')}</small><b>${nm(a.name)}</b><div class="d">${nm(a.desc)}</div></div>`;
    document.body.appendChild(d);
    this.game.audio.sfx('quest');
    setTimeout(() => { d.style.transition = '.5s'; d.style.opacity = 0; d.style.transform = 'translateX(120%)'; setTimeout(() => d.remove(), 600); }, 4200);
    try { window.steam?.unlock(a.id); } catch (e) {}
  }
  fade(on, text = '') {
    this.fader.textContent = text;
    this.fader.classList.toggle('on', on);
    return new Promise((r) => setTimeout(r, on ? 650 : 400));
  }

  /* ---------------- 悬停信息卡 ---------------- */
  setInfo(info, x, y) {
    if (!this.infoEl) { this.infoEl = el('div', 'info-tip hidden'); document.body.appendChild(this.infoEl); }
    const d = this.infoEl;
    if (!info || this.modalOpen || (!info.a && !info.e)) { d.classList.add('hidden'); return; }
    const now = performance.now();
    if (!this._infoT || now - this._infoT > 200) {
      this._infoT = now;
      const html = this.infoHtml(info);
      if (!html) { d.classList.add('hidden'); return; }
      d.innerHTML = html;
    }
    d.classList.remove('hidden');
    const r = d.getBoundingClientRect();
    d.style.left = clamp(x + 18, 6, window.innerWidth - r.width - 6) + 'px';
    d.style.top = clamp(y + 22, 6, window.innerHeight - r.height - 6) + 'px';
  }
  infoHtml(info) {
    const w = this.game.world;
    const bar = (v, cls = '') => `<div class="ibar ${cls}"><i style="width:${Math.round(clamp(v, 0, 1) * 100)}%"></i></div>`;
    if (info.a) {
      const a = info.a, d = a.def;
      let s = `<b>${nm(d.name)}${a.adult ? '' : ' · ' + t('info.baby')}</b>`;
      if (!a.adult) s += `<div>${t('info.growing')}</div>${bar(a.age01)}`;
      else if (!d.pet) {
        s += `<div>${a.hungry ? t('info.hungry') : t('info.fed')}</div>${bar(a.fed / d.feedDur, a.hungry ? 'bad' : '')}`;
        s += `<div>${nm(d.product.name)}: ${a.productReady ? t('info.ready') : Math.round((a.prodT / d.product.time) * 100) + '%'}</div>${bar(a.prodT / d.product.time, 'gold')}`;
        if (a.love > 0) s += `<div class="ilove">${icon('heart')} ${t('info.happy')}</div>`;
      } else s += `<div class="ilove">${icon('heart')} ${t('info.pet')}</div>`;
      return s;
    }
    const e = info.e;
    if (!e) return null;
    if (e.kind === 'crop' || e.kind === 'flower') {
      const d = (e.kind === 'crop' ? CROPS : FLOWERS)[e.type];
      const fr = e.age / d.grow, wet = w.wet[e.z * 40 + e.x] > 0;
      let s = `<b>${nm(d.name)}</b>`;
      if (fr >= 1) s += `<div class="good">${t('info.ripe')}</div>`;
      else {
        const rate = (wet ? 1 : 0) * (e.fert ? 1.7 : 1);
        s += `${bar(fr)}<div>${wet ? `${t('info.timeLeft')}: ${fmtTimeShort(rate ? (d.grow - e.age) / rate : 0)}` : `<span class="bad">${icon('rain')} ${t('info.needWater')}</span>`}</div>`;
        if (e.fert) s += `<div class="good">${t('info.fert')}</div>`;
      }
      return s;
    }
    if (e.kind === 'tree') {
      const d = TREES[e.type];
      let s = `<b>${nm(d.name)}</b>`;
      if (e.age < d.grow) s += `${bar(e.age / d.grow)}<div>${t('info.growing')}</div>`;
      else if (d.ornamental) s += `<div>${t('tip.ornamental')}</div>`;
      else if (e.fr >= d.fruit) s += `<div class="good">${t('info.ripe')}</div>`;
      else s += `${bar(e.fr / d.fruit, 'gold')}<div>${nm(d.fruitName)}: ${fmtTimeShort(d.fruit - e.fr)}</div>`;
      return s;
    }
    if (e.kind === 'pond') {
      const fm = this.game.fishMgr;
      const n = e.fish.length, ready = e.fish.filter((f) => fm.isMature(f)).length;
      return `<b>${e.natural ? t('shop.lake') : nm(PONDS[e.type].name)}</b><div>${icon('fish')} ${n}/${fm.capacity(e)} · ${t('shop.mature', ready)}</div>`;
    }
    if (e.kind === 'decor' && e.type === 'beehive') {
      const p = DECOR.beehive.product;
      return `<b>${nm(DECOR.beehive.name)}</b>${bar((e.timer || 0) / p.time, 'gold')}<div>${(e.timer || 0) >= p.time ? t('info.ready') : Math.round(((e.timer || 0) / p.time) * 100) + '%'}</div>`;
    }
    if (e.kind === 'decor') return `<b>${nm(DECOR[e.type].name)}</b>`;
    if (e.kind === 'wild') {
      const nmz = { bush: 'wild.bush', rock: 'wild.rock', boulder: 'wild.boulder', stump: 'wild.stump', log: 'wild.log', mushroom: 'wild.mushroom', fern: 'wild.fern', flowers: 'wild.flowers', tree: 'wild.tree', pinetree: 'wild.tree' }[e.type];
      return `<b>${t(nmz || 'wild.bush')}</b><div class="dim">${t('info.clearHint')}</div>`;
    }
    if (e.kind === 'giant') return `<b>${t('giant.t', nm(CROPS[e.type].name))}</b><div class="good">${t('info.ripe')}</div>`;
    if (e.kind === 'house') return `<b>${t('house.level', e.level)}</b><div class="dim">${t('info.enterHint')}</div>`;
    return null;
  }

  /* ---------------- 模态窗 ---------------- */
  /* opts: {id,title,icon,cls,tabs,render(body,tab,api),foot,onClose,right} */
  modal(opts) {
    if (this.modalStack.length && this.modalStack[this.modalStack.length - 1].id === opts.id) return;
    const wrap = el('div');
    const scrim = el('div', 'scrim');
    const panel = el('div', 'panel ' + (opts.cls || ''));
    panel.innerHTML = `<div class="panel-head"><h2>${opts.icon ? icon(opts.icon) : ''}<span>${opts.title}</span></h2>
      <div class="right"></div><button class="x">${ICON.close}</button></div>
      ${opts.tabs ? `<div class="panel-tabs"></div>` : ''}<div class="panel-body"></div>${opts.foot ? '<div class="panel-foot"></div>' : ''}`;
    wrap.append(scrim, panel);
    this.layer.appendChild(wrap);
    const api = { id: opts.id, wrap, panel, body: panel.querySelector('.panel-body'), tab: opts.tabs?.[0]?.id, close: null, opts };
    api.refresh = () => {
      const top = api.body.scrollTop;
      api.body.innerHTML = '';
      if (opts.tabs) panel.querySelectorAll('.panel-tabs .tab').forEach((tb) => tb.classList.toggle('on', tb.dataset.id === api.tab));
      const rr = panel.querySelector('.right'); rr.innerHTML = '';
      opts.render(api.body, api.tab, api, rr);
      api.body.scrollTop = top;
    };
    if (opts.tabs) {
      const tb = panel.querySelector('.panel-tabs');
      for (const tab of opts.tabs) {
        const d = el('div', 'tab', tab.label);
        d.dataset.id = tab.id;
        d.addEventListener('click', () => { api.tab = tab.id; this.game.audio.sfx('click'); api.refresh(); api.body.scrollTop = 0; });
        tb.appendChild(d);
      }
    }
    if (opts.foot) opts.foot(panel.querySelector('.panel-foot'), api);
    api.close = () => {
      const i = this.modalStack.indexOf(api);
      if (i >= 0) this.modalStack.splice(i, 1);
      wrap.remove();
      this.setModal(this.modalStack.length > 0);
      this.game.audio.sfx('close');
      opts.onClose?.();
    };
    scrim.addEventListener('click', () => { if (!opts.modalLock) api.close(); });
    panel.querySelector('.x').addEventListener('click', api.close);
    if (opts.modalLock) panel.querySelector('.x').classList.add('hidden');
    this.modalStack.push(api);
    this.setModal(true);
    api.refresh();
    this.game.audio.sfx('open');
    this.tipEl.classList.add('hidden');
    return api;
  }
  setModal(v) {
    this.modalOpen = v;
    this.game.controls.enabled = !v && this.game.state === 'play';
    if (v) { this.game.player.frozen = true; this.game.controls.keys.clear(); }
    else this.game.player.frozen = false;
  }
  closeMenus() { /* 点击场景时收起悬浮提示 */ this.tipEl.classList.add('hidden'); }
  closeTop() { const m = this.modalStack[this.modalStack.length - 1]; if (m) m.close(); return !!m; }
  closeAll() { while (this.modalStack.length) this.modalStack[this.modalStack.length - 1].close(); }
  togglePanel(name) {
    if (this.dialogEl) this.dialogClose();
    const top = this.modalStack[this.modalStack.length - 1];
    if (top && top.id === name) { top.close(); return; }
    if (this.game.state !== 'play' || this.game.mode === 'title') return;
    if (this.modalStack.length) this.closeAll();
    this.panels.open(name);
  }
  openParcel(px, pz) { this.panels.openParcel(px, pz); }
  handleEscape() {
    if (this.dialogEl) { this.dialogClose(); return true; }
    if (this.game.fishing?.active) { this.game.fishing.cancel(); return true; }
    if (this.closeTop()) return true;
    if (this.build.active) { this.build.cancel(); return true; }
    if (this.game.mode === 'house' && this.game.houseMode.escape?.()) return true;
    if (this.game.state === 'play') { this.panels.open('pause'); return true; }
    return false;
  }
  openBuild() { this.build.open(); }
  closeBuild() { this.build.close(); }
  toggleHud() { document.body.classList.toggle('ui-hidden'); }

  /* ---------------- 事件 ---------------- */
  bindEvents() {
    events.on('coins', (n, pos) => {
      if (n > 0 && pos) this.floatText(pos, `+${fmtNum(n)}`, 'coin', 'coin');
      this.elCoin.classList.remove('bump'); void this.elCoin.offsetWidth; this.elCoin.classList.add('bump');
      if (this.game.tool === 'seed') this.renderSeedbar();
    });
    events.on('xp', (n, pos) => { if (pos) this.floatText(pos, `+${n} XP`, 'xp'); });
    events.on('levelup', (lv) => { this.levelBanner(lv); this.toast(t('levelup', lv), 'good', 3000); if (this.game.tool === 'seed') this.renderSeedbar(); });
    events.on('achievement', (a) => this.achToast(a));
    events.on('questReady', (q) => { this.toast(`${t('quest.ready')}: ${nm(q.name)}`, 'good', 3200); this.game.audio.sfx('quest'); this.renderQuestTrack(); });
    events.on('quests', () => this.renderQuestTrack());
    events.on('progress', () => this.refreshAll());
    events.on('toolChanged', (tool) => {
      for (const id of TOOL_ORDER) this.slots[id].classList.toggle('sel', id === tool);
      this.updateGuide();
      this.renderSeedbar();
      this.updateHintForTool(tool);
    });
    events.on('toolUpgraded', () => { this.updateToolPips(); this.toast(t('toast.upgraded'), 'good'); });
    events.on('discover', (cat, id) => {
      const src = { crop: CROPS, flower: FLOWERS, tree: TREES, animal: ANIMALS, fish: FISH }[cat];
      if (src && src[id]) this.toast(`${t('album.new')}: ${nm(src[id].name)}`, 'good', 2600);
    });
    events.on('golden', () => this.toast(t('toast.golden'), 'good', 2500));
    events.on('newDay', (d) => this.updateClock(true));
    events.on('season', (s, quiet) => { if (this.game.state === 'play' && !quiet && !this.game.photo.active) this.bigBanner(t(`season.${s}.t`), t(`season.${s}.d`), s, s); this.updateClock(true); if (this.game.tool === 'seed') this.renderSeedbar(); });
    events.on('festival', (k) => this.bigBanner(t('fest.' + k), t('fest.d'), 'sparkle', 'fest'));
    events.on('giant', (id) => this.bigBanner(t('giant.t', nm(CROPS[id].name)), t('giant.d'), 'star', 'fest'));
    events.on('orders', () => this.renderOrders());
    events.on('orderDone', (o, up) => { const n = nm(VILLAGERS[o.who].name); this.toast(t('order.done', n) + ` +${fmtNum(o.reward)}`, 'good', 3600); if (up) this.toast(t('order.heart', n), 'good', 3600); });
    events.on('parcelBought', () => this.drawMinimap());
  }
  updateHintForTool(tool) {
    const key = { hoe: 'hint.hoe', seed: 'hint.seed', can: 'hint.can', fert: 'hint.fert', clear: 'hint.clear', rod: 'hint.rod', shovel: 'hint.shovel', hand: 'hint.hand' }[tool];
    if (this._hintTimer) clearTimeout(this._hintTimer);
    if (key && !this.game.build.active) {
      this.hint(t(key));
      this._hintTimer = setTimeout(() => this.hint(null), 4200);
    } else this.hint(null);
  }
  refreshAll() {
    this.elLv.textContent = P.level;
    this.elName.textContent = P.farmName;
    const need = P.xpToNext;
    this.elXp.style.width = (need === Infinity ? 100 : (P.xp / need) * 100) + '%';
    this.elXpText.textContent = need === Infinity ? 'MAX' : `${P.xp} / ${need}`;
    this.updateToolPips();
    this.updateSeedSlotSub();
    this.renderQuestTrack();
    this.renderSeedbar();
    for (const id of TOOL_ORDER) this.slots[id].classList.toggle('sel', id === this.game.tool);
    this.renderOrders();
    $('#tour-season')?.remove();
    if (this.game.sandbox) { const b = el('button', 'btn ghost sm', `${icon('sparkle')} ${t('tour.season')}`); b.id = 'tour-season'; b.addEventListener('click', () => { this.game.audio.sfx('click'); this.game.nextSeason(); }); $('.hud-tc', this.hud).appendChild(b); }
  }
  onGameStart(fresh) {
    this.title.hide();
    this.hud.classList.remove('hidden');
    this.coinShown = P.coins;
    this.refreshAll();
    this.drawMinimap();
    this.updateClock(true);
    if (fresh) setTimeout(() => this.hint(t('hint.welcome')), 600);
  }
  startTutorial() {
    this.hint(t('hint.welcome'));
    setTimeout(() => this.hint(null), 9000);
  }
  onTitle() {
    this.hud.classList.add('hidden');
    this.title.show();
  }

  /* ---------------- 每帧 ---------------- */
  frame(dt) {
    // 金币滚动
    if (this.coinShown !== P.coins) {
      const d = P.coins - this.coinShown;
      this.coinShown += Math.abs(d) < 2 ? d : d * Math.min(1, dt * 8);
      if (Math.abs(P.coins - this.coinShown) < 0.6) this.coinShown = P.coins;
      this.elCoin.textContent = fmtNum(Math.round(this.coinShown));
    } else if (this.elCoin.textContent === '0' || !this.elCoin.textContent) this.elCoin.textContent = fmtNum(P.coins);
    // XP
    const need = P.xpToNext;
    this.elXp.style.width = (need === Infinity ? 100 : (P.xp / need) * 100) + '%';
    this.elXpText.textContent = need === Infinity ? 'MAX' : `${P.xp} / ${need}`;
    this.elLv.textContent = P.level;
    // 飘字
    const cam = this.game.rig.camera;
    const W = window.innerWidth, H = window.innerHeight;
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t += dt;
      if (f.t > f.life) { f.d.remove(); this.floaters.splice(i, 1); continue; }
      const p = _v.copy(f.pos).project(cam);
      const k = f.t / f.life;
      const rise = 46 * (1 - Math.pow(1 - k, 2));
      const sx = (p.x * 0.5 + 0.5) * W + f.dx * k, sy = (-p.y * 0.5 + 0.5) * H - rise;
      const sc = k < 0.15 ? 0.6 + k / 0.15 * 0.6 : 1.2 - k * 0.2;
      f.d.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%) scale(${sc})`;
      f.d.style.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
    }
    this.updatePrompt();
    this.clockT -= dt;
    if (this.clockT <= 0) { this.clockT = 0.4; this.updateClock(); }
    this.mapT -= dt;
    if (this.mapT <= 0) { this.mapT = 0.25; this.drawMinimap(); }
    if (this.fpsOn) {
      this._fc = (this._fc || 0) + 1; this._ft = (this._ft || 0) + dt;
      if (this._ft > 0.5) { this.fpsEl.textContent = Math.round(this._fc / this._ft) + ' FPS'; this._fc = 0; this._ft = 0; }
    }
    this.build.update(dt);
  }
  setFps(on) { this.fpsOn = on; this.fpsEl.classList.toggle('hidden', !on); }
  updateClock(force) {
    const sky = this.game.sky;
    const h = sky.t * 24;
    const hh = Math.floor(h), mm = Math.floor((h - hh) * 60 / 10) * 10;
    const w = sky.weather;
    const ic = w === 'rain' ? 'rain' : w === 'storm' ? 'storm' : w === 'snow' ? 'snow' : sky.night > 0.5 ? 'moon' : w === 'cloudy' ? 'cloud' : 'sun', S = this.game.seasons;
    this.elTime.innerHTML = `${icon(ic)}<span>${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</span><span class="day s-${S.name}">${icon(S.name)}${t('season.dayof', t('season.' + S.name), S.dayOf)}</span>`;
  }
}
const _v = new THREE.Vector3();
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const getLangSpeed = () => (document.documentElement.lang === 'en' ? 14 : 34);
function fmtTimeShort(sec) { sec = Math.max(0, Math.ceil(sec)); return sec >= 60 ? `${Math.floor(sec / 60)}m ${sec % 60}s` : `${sec}s`; }
