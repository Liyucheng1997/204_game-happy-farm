/* ============================================================
   窗口面板:商店 / 任务成就 / 图鉴 / 暂停 / 设置 / 操作说明 / 地块购买
   ============================================================ */
import { P, events } from '../game/state.js';
import {
  CROPS, FLOWERS, TREES, ANIMALS, FISH, PONDS, DECOR, QUESTS, ACHIEVEMENTS, TOOL_UPGRADES, TOOL_TIERS, HOUSE_LEVELS,
  WALL_COLORS, ROOF_COLORS, PARCEL_TYPES, parcelCost, parcelLevel, ANIMAL_CAP, GRID, PARCEL, PARCELS_N,
} from '../game/data.js';
import { t, nm, getLang, setLang } from './i18n.js';
import { ICON, icon } from './svg.js';
import { Icons } from './icons.js';
import { fmtNum, fmtTime, el, $ } from '../core/util.js';
import { deleteSave, hasElectron } from '../game/save.js';
import { VEHICLES } from '../game/vehicles.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const growTxt = (s) => (s >= 90 ? `${Math.round(s / 6) / 10} ${t('min')}` : `${s} ${t('sec')}`);

export class Panels {
  constructor(ui) { this.ui = ui; this.game = ui.game; this.pondSel = null; }

  open(name) {
    switch (name) {
      case 'shop': return this.shop();
      case 'quests': return this.quests();
      case 'album': return this.album();
      case 'pause': return this.pause();
      case 'settings': return this.settings();
      case 'help': return this.help();
      case 'credits': return this.credits();
      default:
    }
  }

  /* 通用卡片 */
  card(o) {
    const c = el('div', 'card' + (o.locked ? ' locked' : '') + (o.unknown ? ' unknown' : '') + (o.cls ? ' ' + o.cls : ''));
    c.innerHTML = `${o.own ? `<div class="own">×${o.own}</div>` : ''}${o.locked ? `<div class="lockbadge">${icon('lock')}${t('lv', o.locked)}</div>` : ''}
      <img class="thumb" src="${o.thumb}" alt=""><div class="nm">${o.name}</div>${o.meta ? `<div class="meta">${o.meta}</div>` : ''}
      ${o.price != null ? `<div class="price">${icon('coin')}${fmtNum(o.price)}</div>` : ''}`;
    if (o.btn) {
      const b = el('button', 'btn sm ' + (o.btnCls || ''), o.btn);
      if (o.disabled) b.classList.add('gray');
      b.addEventListener('click', (e) => { e.stopPropagation(); if (!o.disabled || o.forceClick) o.onClick?.(); else this.game.audio.sfx('error'); });
      c.appendChild(b);
    }
    return c;
  }

  /* ---------------- 商店 ---------------- */
  shop() {
    const ui = this.ui, game = this.game;
    ui.modal({
      id: 'shop', title: t('ui.shop'), icon: 'shop',
      tabs: [{ id: 'animals', label: t('shop.animals') }, { id: 'fish', label: t('shop.fish') }, { id: 'tools', label: t('shop.tools') }, { id: 'vehicles', label: t('shop.vehicles') }, { id: 'house', label: t('shop.house') }],
      render: (body, tab, api, right) => {
        right.innerHTML = `${icon('coin')} ${fmtNum(P.coins)}`;
        if (tab === 'animals') this.shopAnimals(body, api);
        else if (tab === 'fish') this.shopFish(body, api);
        else if (tab === 'tools') this.shopTools(body, api);
        else if (tab === 'vehicles') this.shopVehicles(body, api);
        else this.shopHouse(body, api);
      },
    });
  }
  shopAnimals(body, api) {
    const game = this.game;
    body.innerHTML = `<div class="sub-title">${icon('paw')} ${t('shop.animalsDesc', game.animals.list.length, ANIMAL_CAP)}</div>`;
    const grid = el('div', 'cards');
    for (const [sp, d] of Object.entries(ANIMALS)) {
      const own = game.animals.list.filter((a) => a.species === sp).length;
      const locked = P.level < d.level;
      const meta = d.pet ? t('shop.petDesc') : `${t('shop.product')}: <b>${nm(d.product.name)}</b> ${icon('coin')}${d.product.sell}<br>${t('shop.every', d.product.time)} · ${t('shop.feed')} ${d.feedCost}`;
      grid.appendChild(this.card({
        thumb: Icons.animal(sp, 0), name: nm(d.name), meta, price: d.cost, own, locked: locked ? d.level : 0,
        btn: t('shop.buy'), btnCls: 'gold', disabled: locked || P.coins < d.cost,
        onClick: () => {
          const r = game.animals.buy(sp);
          if (!r.ok) this.fail(r); else { ui.toast(t('toast.bought', nm(d.name)), 'good'); game.audio.sfx('coin'); }
          api.refresh();
        },
      }));
    }
    body.appendChild(grid);
  }
  ponds() { return [...this.game.world.entities.values()].filter((e) => e.kind === 'pond'); }
  shopFish(body, api) {
    const game = this.game;
    const ponds = this.ponds();
    if (!ponds.length) {
      body.innerHTML = `<div class="info-box">${t('shop.noPond')}</div><div style="margin-top:14px"><button class="btn gold" id="go-build">${icon('hammer')} ${t('shop.goBuild')}</button></div>`;
      body.querySelector('#go-build').addEventListener('click', () => { ui_close(this.ui); game.selectTool('build'); });
      return;
    }
    if (!this.pondSel || !ponds.find((p) => p.id === this.pondSel)) this.pondSel = ponds[0].id;
    const pond = ponds.find((p) => p.id === this.pondSel);
    const cap = game.fishMgr.capacity(pond);
    const sel = el('div', 'row');
    sel.innerHTML = `<b>${t('shop.pond')}:</b><select id="pond-sel">${ponds.map((p, i) => `<option value="${p.id}" ${p.id === this.pondSel ? 'selected' : ''}>${p.natural ? t('shop.lake') : nm(PONDS[p.type].name)} #${i + 1} (${p.fish.length}/${game.fishMgr.capacity(p)})</option>`).join('')}</select>
      <span class="pill">${icon('fish')} ${pond.fish.length}/${cap}</span>`;
    body.appendChild(sel);
    sel.querySelector('select').addEventListener('change', (e) => { this.pondSel = +e.target.value; api.refresh(); });
    // 池中鱼
    if (pond.fish.length) {
      const chips = el('div', 'row');
      chips.style.cssText = 'flex-wrap:wrap;gap:6px;margin:10px 0';
      const counts = {};
      pond.fish.forEach((f) => { const k = f.sp; counts[k] = counts[k] || { n: 0, ready: 0 }; counts[k].n++; if (game.fishMgr.isMature(f)) counts[k].ready++; });
      for (const [k, c] of Object.entries(counts)) chips.innerHTML += `<span class="chip">${nm(FISH[k].name)} ×${c.n} <span class="muted">(${t('shop.mature', c.ready)})</span></span>`;
      body.appendChild(chips);
    }
    body.appendChild(el('hr', 'sep'));
    body.appendChild(el('div', 'sub-title', `${icon('fish')} ${t('shop.fishDesc')}`));
    const grid = el('div', 'cards');
    for (const [sp, d] of Object.entries(FISH)) {
      const locked = P.level < d.level;
      const inPond = pond.fish.filter((f) => f.sp === sp).length;
      grid.appendChild(this.card({
        thumb: Icons.fish(sp), name: nm(d.name),
        meta: `${t('tip.sell')}: ${icon('coin')}${fmtNum(d.sell)}<br>${t('tip.growTime')}: ${growTxt(d.grow)}`,
        price: d.cost, own: inPond, locked: locked ? d.level : 0,
        btn: t('shop.stock'), btnCls: 'blue', disabled: locked || P.coins < d.cost || pond.fish.length >= cap,
        onClick: () => { const r = game.fishMgr.stock(pond, sp); if (!r.ok) this.fail(r); else game.audio.sfx('coin'); api.refresh(); },
      }));
    }
    body.appendChild(grid);
  }
  shopVehicles(body, api) {
    const g = this.game;
    body.innerHTML = `<div class="sub-title">${t('shop.vehiclesDesc')}</div>`;
    const grid = el('div', 'cards wide');
    for (const [id, d] of Object.entries(VEHICLES)) {
      const own = g.vehicles.owned(id), locked = !own && P.level < d.level;
      grid.appendChild(this.card({
        thumb: Icons.lazy('veh:' + id, () => g.vehicles.preview(id), { yaw: 0.75, pitch: 0.28, pad: 0.92 }), name: nm(d.name), meta: nm(d.desc), price: own ? null : d.cost, locked: locked ? d.level : 0,
        btn: own ? t('shop.locate') : t('shop.buy'), btnCls: own ? 'ghost' : 'gold', disabled: !own && (locked || P.coins < d.cost),
        onClick: () => {
          if (!own) { const r = g.vehicles.buy(id); if (!r.ok) { this.fail(r); return; } g.audio.sfx('levelup'); g.save(); }
          const v = g.vehicles.list[id]; this.ui.closeAll(); if (g.mode === 'farm') g.rig.flyTo(v.x, v.z, 0.9, 1.6);
        },
      }));
    }
    body.appendChild(grid);
  }
  shopTools(body, api) {
    body.innerHTML = `<div class="sub-title">${t('shop.toolsDesc')}</div>`;
    const grid = el('div', 'cards');
    const iconOf = { hoe: 'hoe', can: 'can', seed: 'seed', hand: null, fert: 'fert', clear: 'axe' };
    for (const [k, u] of Object.entries(TOOL_UPGRADES)) {
      const tier = P.toolTier[k] || 0;
      const nxt = P.nextToolCost(k);
      const cur = TOOL_TIERS[tier];
      const thumb = k === 'hand' ? 'data:image/svg+xml;utf8,' + encodeURIComponent(ICON.hand.replace('<svg ', '<svg width="128" height="128" ')) : Icons.tool(iconOf[k]);
      const pips = [0, 1, 2].map((i) => `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;margin:0 2px;background:${i <= tier ? '#ffc21a' : '#d8c48e'};border:2px solid ${i <= tier ? '#d98d08' : '#a08a5a'}"></span>`).join('');
      grid.appendChild(this.card({
        thumb, name: nm(u.name), meta: `${pips}<br>${t('shop.area')}: <b>${cur}×${cur}</b>${nxt ? ` → <b>${TOOL_TIERS[tier + 1]}×${TOOL_TIERS[tier + 1]}</b>` : ` (${t('shop.max')})`}`,
        price: nxt ? nxt.cost : null, locked: nxt && P.level < nxt.level ? nxt.level : 0,
        btn: nxt ? t('shop.upgrade') : t('shop.max'), btnCls: 'gold', disabled: !nxt || P.level < nxt.level || P.coins < nxt.cost,
        onClick: () => { if (P.upgradeTool(k)) { this.game.audio.sfx('levelup'); } api.refresh(); },
      }));
    }
    body.appendChild(grid);
  }
  shopHouse(body, api) {
    const game = this.game;
    const lv = P.houseLevel;
    const next = HOUSE_LEVELS[lv];
    const w = P.houseStyle.wall, r = P.houseStyle.roof;
    body.innerHTML = `<div class="row" style="align-items:flex-start;gap:24px;flex-wrap:wrap">
      <div style="text-align:center"><img src="${Icons.house(lv, w, r)}" style="width:260px;height:200px;object-fit:contain;filter:drop-shadow(0 6px 4px rgba(0,0,0,.25))"><div class="sub-title" style="justify-content:center">${t('house.level', lv)}</div></div>
      <div class="grow" style="min-width:280px">
        <div class="sub-title">${t('house.upgrade')}</div>
        <div id="hu"></div>
        <hr class="sep">
        <div class="sub-title">${t('house.wall')}</div><div class="swatches" id="sw-wall"></div>
        <div class="sub-title" style="margin-top:12px">${t('house.roof')}</div><div class="swatches" id="sw-roof"></div>
        <hr class="sep">
        <div class="field"><label>${t('creator.farmName')}</label><input type="text" id="farm-name" maxlength="14" value="${P.farmName.replace(/"/g, '&quot;')}"></div>
      </div></div>`;
    const hu = body.querySelector('#hu');
    if (next) {
      hu.innerHTML = `<div class="info-box">${t('house.nextDesc', next.w, next.d, next.room[0], next.room[1])}</div>
        <div class="row" style="margin-top:10px"><span class="pill">${t('lv', next.needLevel)}</span><span class="pill">${icon('coin')} ${fmtNum(next.cost)}</span>
        <button class="btn gold ${P.level < next.needLevel || P.coins < next.cost ? 'gray' : ''}" id="up">${t('shop.upgrade')}</button></div>`;
      hu.querySelector('#up').addEventListener('click', () => {
        const res = game.world.upgradeHouse();
        if (!res.ok) this.fail(res);
        else { this.ui.toast(t('house.upgraded'), 'good'); game.houseMode.onHouseUpgraded?.(); }
        api.refresh();
      });
    } else hu.innerHTML = `<div class="info-box">${t('house.maxed')}</div>`;
    const sw = (id, list, key) => {
      const box = body.querySelector(id);
      list.forEach((c, i) => {
        const s = el('div', 'sw' + (P.houseStyle[key] === i ? ' on' : ''));
        s.style.background = hex(c);
        s.addEventListener('click', () => { P.houseStyle[key] = i; game.world.markAll(); game.audio.sfx('click'); api.refresh(); });
        box.appendChild(s);
      });
    };
    sw('#sw-wall', WALL_COLORS, 'wall'); sw('#sw-roof', ROOF_COLORS, 'roof');
    body.querySelector('#farm-name').addEventListener('change', (e) => { P.farmName = e.target.value.trim() || P.farmName; this.ui.refreshAll(); });
    body.querySelector('#farm-name').addEventListener('keydown', (e) => e.stopPropagation());
  }
  fail(r) {
    const ui = this.ui;
    this.game.audio.sfx('error');
    if (r.reason === 'coins') ui.toast(t('toast.needCoins', r.need), 'warn');
    else if (r.reason === 'locked' || r.reason === 'level') ui.toast(t('toast.needLevel', r.need), 'warn');
    else if (r.reason === 'cap') ui.toast(t('toast.animalCap'), 'warn');
    else if (r.reason === 'pondFull') ui.toast(t('toast.pondFull'), 'warn');
    else if (r.reason === 'notAdjacent') ui.toast(t('toast.notAdjacent'), 'warn');
    else if (r.reason === 'pondHasFish') ui.toast(t('toast.pondHasFish'), 'warn');
  }

  /* ---------------- 任务 & 成就 ---------------- */
  quests() {
    this.ui.modal({
      id: 'quests', title: t('ui.quests'), icon: 'scroll', cls: 'mid',
      tabs: [{ id: 'q', label: t('quest.tab') }, { id: 'a', label: t('ach.tab') }],
      render: (body, tab, api, right) => {
        if (tab === 'q') this.questList(body, api, right);
        else this.achList(body, right);
      },
    });
  }
  questList(body, api, right) {
    const active = P.activeQuests();
    const done = Object.keys(P.questsDone).length;
    right.innerHTML = `${icon('check')} ${done}/${QUESTS.length}`;
    if (!active.length) { body.innerHTML = `<div class="info-box">${t('quest.allDone')}</div>`; return; }
    for (const q of active) {
      const v = Math.min(q.n, P.questValue(q));
      const ready = v >= q.n;
      const d = el('div', 'qitem' + (ready ? ' ready' : ''));
      d.innerHTML = `<div class="qi">${icon(ready ? 'check' : 'scroll')}</div>
        <div class="qm"><b>${nm(q.name)}</b><div class="d">${nm(q.desc)}</div><div class="qbar"><i style="width:${(v / q.n) * 100}%"></i></div></div>
        <div class="rw"><span>${icon('coin')} ${fmtNum(q.reward.coins)}</span>${q.reward.xp ? `<span>${icon('star')} ${q.reward.xp}</span>` : ''}</div>`;
      const b = el('button', 'btn gold sm' + (ready ? '' : ' gray'), ready ? t('quest.claim') : `${fmtNum(v)}/${fmtNum(q.n)}`);
      b.addEventListener('click', () => { if (ready) { P.claimQuest(q.id); this.game.audio.sfx('quest'); api.refresh(); } });
      d.appendChild(b);
      body.appendChild(d);
    }
    const upcoming = QUESTS.filter((q) => !P.questsDone[q.id]).slice(3, 6);
    if (upcoming.length) {
      body.appendChild(el('div', 'sub-title', t('quest.upcoming')));
      for (const q of upcoming) {
        const d = el('div', 'qitem');
        d.style.opacity = 0.6;
        d.innerHTML = `<div class="qi" style="background:#cfc7ad;border-color:#a89f80">${icon('lock')}</div><div class="qm"><b>${nm(q.name)}</b><div class="d">${nm(q.desc)}</div></div><div class="rw"><span>${icon('coin')} ${fmtNum(q.reward.coins)}</span></div>`;
        body.appendChild(d);
      }
    }
  }
  achList(body, right) {
    const got = Object.keys(P.achievements).length;
    right.innerHTML = `${icon('trophy')} ${got}/${ACHIEVEMENTS.length}`;
    const grid = el('div', 'ach-grid');
    for (const a of ACHIEVEMENTS) {
      const has = !!P.achievements[a.id];
      const cur = a.stat === 'coins' ? P.coins : a.stat === 'level' ? P.level : a.stat === 'parcels' ? P.parcelsBought : (P.stats[a.stat] ?? (a.stat === 'house' ? P.houseLevel : 0));
      const d = el('div', 'ach' + (has ? '' : ' locked'));
      d.innerHTML = `<div class="tr">${icon('trophy')}</div><div class="grow"><b>${nm(a.name)}</b><div class="d">${nm(a.desc)}</div>${has ? '' : `<div class="d">${fmtNum(Math.min(cur, a.n))} / ${fmtNum(a.n)}</div>`}</div>`;
      grid.appendChild(d);
    }
    body.appendChild(grid);
  }

  /* ---------------- 图鉴 ---------------- */
  album() {
    const tabs = [['crop', t('seed.crops')], ['flower', t('seed.flowers')], ['tree', t('seed.trees')], ['animal', t('album.animals')], ['fish', t('album.fish')]];
    this.ui.modal({
      id: 'album', title: t('ui.album'), icon: 'book',
      tabs: tabs.map(([id, label]) => ({ id, label })),
      render: (body, tab, api, right) => {
        const src = { crop: CROPS, flower: FLOWERS, tree: TREES, animal: ANIMALS, fish: FISH }[tab];
        const ids = Object.keys(src);
        const known = ids.filter((id) => P.kinds[tab][id]).length;
        right.innerHTML = `${icon('star')} ${known}/${ids.length}`;
        const grid = el('div', 'cards');
        for (const id of ids) {
          const d = src[id];
          const seen = !!P.kinds[tab][id];
          const thumb = tab === 'crop' ? Icons.crop(id) : tab === 'flower' ? Icons.flower(id) : tab === 'tree' ? Icons.tree(id, true) : tab === 'animal' ? Icons.animal(id, 0) : Icons.fish(id);
          let meta = seen ? `${t('album.count', P.kinds[tab][id])}` : t('album.unknown');
          if (seen && d.sell) meta += `<br>${t('tip.sell')}: ${icon('coin')}${fmtNum(d.sell)}`;
          grid.appendChild(this.card({ thumb, name: seen ? nm(d.name) : '???', meta, unknown: !seen }));
        }
        body.appendChild(grid);
      },
    });
  }

  /* ---------------- 暂停菜单 ---------------- */
  pause() {
    const game = this.game;
    const api = this.ui.modal({
      id: 'pause', title: t('pause.title'), icon: 'gear', cls: 'narrow',
      render: (body) => {
        body.innerHTML = `<div class="menu" style="gap:12px"></div>
          <hr class="sep"><div class="stat-row"><span>${t('pause.farm')}</span><b>${P.farmName}</b></div>
          <div class="stat-row"><span>${t('pause.playtime')}</span><b>${fmtTime(P.playSeconds)}</b></div>
          <div class="stat-row"><span>${t('pause.harvest')}</span><b>${fmtNum(P.stats.harvest || 0)}</b></div>
          <div class="stat-row"><span>${t('pause.earned')}</span><b>${fmtNum(P.stats.coinsEarned || 0)}</b></div>`;
        const menu = body.querySelector('.menu');
        const add = (label, ic, cls, fn) => { const b = el('button', 'btn ' + cls, `${icon(ic)} ${label}`); b.style.minWidth = '280px'; b.addEventListener('click', fn); menu.appendChild(b); };
        add(t('pause.resume'), 'left', '', () => api.close());
        if (game.mode === 'farm') add(t('pause.photo'), 'camera', 'ghost', () => { api.close(); game.photo.enter(); });
        if (!game.sandbox) add(t('pause.save'), 'save', 'blue', async () => { await game.save(false); });
        add(t('creator.edit'), 'home', 'ghost', () => { api.close(); this.ui.title.creator(true); });
        add(t('pause.settings'), 'gear', 'ghost', () => { api.close(); this.settings(); });
        add(t('pause.help'), 'book', 'ghost', () => { api.close(); this.help(); });
        add(t('pause.title2'), 'home', 'gold', async () => { await game.save(); api.close(); game.returnToTitle(); });
        if (hasElectron()) add(t('pause.quit'), 'close', 'red', async () => { await game.save(); window.electronAPI.quit(); });
      },
    });
  }
  settings() {
    const game = this.game, audio = game.audio;
    this.ui.modal({
      id: 'settings', title: t('pause.settings'), icon: 'gear', cls: 'mid',
      render: (body, tab, api) => {
        const opt = (label, ctl) => { const d = el('div', 'opt'); d.innerHTML = `<label>${label}</label>`; d.appendChild(ctl); body.appendChild(d); return d; };
        const slider = (label, key) => {
          const r = el('input'); r.type = 'range'; r.min = 0; r.max = 100; r.value = Math.round(audio.vol[key] * 100);
          const val = el('span', 'val', r.value + '%');
          r.addEventListener('input', () => { audio.setVolume(key, r.value / 100); val.textContent = r.value + '%'; });
          r.addEventListener('change', () => audio.sfx('click'));
          const d = opt(label, r); d.appendChild(val);
        };
        slider(t('set.master'), 'master'); slider(t('set.music'), 'music'); slider(t('set.sfx'), 'sfx'); slider(t('set.amb'), 'amb');
        const seg = (items, cur, fn) => {
          const s = el('div', 'seg');
          items.forEach(([v, l]) => { const b = el('button', v === cur ? 'on' : '', l); b.addEventListener('click', () => { fn(v); s.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); audio.sfx('click'); }); s.appendChild(b); });
          return s;
        };
        opt(t('set.quality'), seg([[0, t('set.q0')], [1, t('set.q1')], [2, t('set.q2')], [3, t('set.q3')]], game.quality, (v) => game.applyQuality(v)));
        opt(t('set.language'), seg([['zh', '简体中文'], ['en', 'English']], getLang(), async (v) => { setLang(v); if (game.state === 'play') await game.save(); location.reload(); }));
        opt(t('set.fps'), seg([[0, t('off')], [1, t('on')]], this.ui.fpsOn ? 1 : 0, (v) => this.ui.setFps(!!v)));
        opt(t('set.autorepeat'), seg([[0, t('off')], [1, t('on')]], game.autoReplant ? 1 : 0, (v) => { game.autoReplant = !!v; try { localStorage.setItem('hf-replant', v); } catch (e) {} }));
        const fsb = el('button', 'btn ghost sm', t('set.fullscreen'));
        fsb.addEventListener('click', () => {
          if (window.electronAPI?.toggleFullscreen) window.electronAPI.toggleFullscreen();
          else if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.();
        });
        opt(t('set.window'), fsb);
        const del = el('button', 'btn red sm', t('set.delete'));
        del.addEventListener('click', async () => { if (confirm(t('set.deleteConfirm'))) { await deleteSave(); location.reload(); } });
        opt(t('set.data'), del);
      },
    });
  }
  credits() {
    this.ui.modal({
      id: 'credits', title: t('credits.title'), icon: 'star', cls: 'narrow',
      render: (body) => {
        body.innerHTML = `<div style="text-align:center;line-height:1.9">
          <div style="font-size:26px;font-weight:900;color:var(--wood-d)">${t('default.gameName')}</div>
          <div class="muted" style="margin-bottom:14px">v2.0</div>
          <div><b>${t('credits.made')}</b><br>Liyucheng1997</div><hr class="sep">
          <div>${t('credits.procedural')}</div><hr class="sep">
          <div class="muted" style="font-size:13px">Three.js (MIT) · Electron (MIT) · steamworks.js (MIT)</div></div>`;
      },
    });
  }
  help() {
    this.ui.modal({
      id: 'help', title: t('pause.help'), icon: 'book', cls: 'mid',
      render: (body) => {
        const K = (k) => k.split('+').map((x) => `<kbd>${x}</kbd>`).join('+');
        const rows = [
          ['WASD / ↑↓←→', t('help.move')], ['Shift', t('help.sprint')], [t('help.click'), t('help.clickd')], [t('help.drag'), t('help.dragd')],
          ['1-9', t('help.tools')], ['Q / E', t('help.rotate')], [t('help.rmb'), t('help.rmbd')], [t('help.wheel'), t('help.zoom')],
          ['Space', t('help.recenter')], ['F', t('help.interact') + ' / ' + t('help.vehicle')], ['B', t('help.build')], ['R', t('help.rot')],
          ['T', t('ui.shop')], ['J', t('ui.quests')], ['K', t('ui.album')], ['P', t('help.photo')], ['C', t('help.sky')], ['Shift+H', t('help.hideui')], ['Esc', t('ui.menu')],
        ];
        body.innerHTML = `<div class="keys">${rows.map(([k, d]) => `<div>${k.includes('/') || k.length > 4 ? `<kbd>${k}</kbd>` : K(k)}<span>${d}</span></div>`).join('')}</div>
          <hr class="sep"><div class="info-box">${t('help.tips')}</div>`;
      },
    });
  }

  /* ---------------- 购买地块 ---------------- */
  openParcel(px, pz) {
    const game = this.game, w = game.world;
    if (w.parcelOwned(px, pz)) return;
    const ty = w.parcelType(px, pz);
    const buyable = w.parcelBuyable(px, pz);
    const cost = parcelCost(P.parcelsBought), lv = parcelLevel(P.parcelsBought);
    game.rig.flyTo(-20 + px * PARCEL + PARCEL / 2, -20 + pz * PARCEL + PARCEL / 2, 0.7, 0.5);
    this.ui.modal({
      id: 'parcel', title: `${nm(PARCEL_TYPES[ty])}`, icon: 'pin', cls: 'narrow',
      render: (body, tab, api) => {
        const ok = buyable && P.level >= lv && P.coins >= cost;
        body.innerHTML = `<div class="info-box">${t('parcel.desc.' + ty)}</div>
          ${buyable ? `<div class="row" style="margin:14px 0;justify-content:center;gap:14px"><span class="pill">${t('lv', lv)} ${P.level >= lv ? '✓' : ''}</span><span class="pill">${icon('coin')} ${fmtNum(cost)}</span></div>` : `<div class="info-box" style="margin-top:12px">${t('parcel.locked')}</div>`}`;
        const foot = el('div', 'row'); foot.style.cssText = 'justify-content:center;margin-top:8px';
        if (buyable) {
          const b = el('button', 'btn gold lg' + (ok ? '' : ' gray'), `${icon('pin')} ${t('parcel.buy')}`);
          b.addEventListener('click', () => {
            const r = w.buyParcel(px, pz);
            if (!r.ok) { this.fail(r); return; }
            api.close();
            this.ui.toast(t('parcel.bought'), 'good', 3000);
            game.rig.flyTo(-20 + px * PARCEL + PARCEL / 2, -20 + pz * PARCEL + PARCEL / 2, 1.0, 1.4);
            game.save();
          });
          foot.appendChild(b);
        }
        const c = el('button', 'btn ghost', t('cancel')); c.addEventListener('click', () => api.close());
        foot.appendChild(c);
        body.appendChild(foot);
      },
    });
  }
}
function ui_close(ui) { ui.closeAll(); }
