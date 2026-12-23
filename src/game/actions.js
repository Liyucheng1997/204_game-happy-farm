/* ============================================================
   Actions —— 把“工具 + 目标格”翻译成 玩家动画计划(prepare)
   以及悬停高亮预览(preview)
   ============================================================ */
import { P } from './state.js';
import { WILD, DECOR, WET_TIME, CROPS, FLOWERS, TREES, PONDS } from './data.js';
import { cx, cz, idx, inB, cropStage, treeStage } from './world.js';

const TOOL_KEY = { hoe: 'hoe', seed: 'seed', can: 'can', hand: 'hand', fert: 'fert', clear: 'clear' };

export class Actions {
  constructor(ctx) { this.ctx = ctx; }

  size(tool) { return TOOL_KEY[tool] ? P.toolSize(TOOL_KEY[tool]) : 1; }
  tier(tool) { return TOOL_KEY[tool] ? P.toolTier[TOOL_KEY[tool]] || 0 : 0; }

  area(tool, i, j) {
    const n = this.size(tool), r = (n - 1) >> 1;
    const out = [];
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) out.push([i + a, j + b]);
    return out;
  }

  /* 某格对某工具是否有效 */
  valid(tool, i, j) {
    const w = this.ctx.world;
    if (!inB(i, j) || !w.owned[idx(i, j)]) return false;
    const n = idx(i, j);
    const e = w.entityAt(i, j);
    switch (tool) {
      case 'hoe': return !e && !w.soil[n] && !w.floor[n];
      case 'seed': return w.plantableFor(this._seed || P.selected.seed, i, j);
      case 'can': return (w.soil[n] || (e && ['crop', 'flower', 'tree'].includes(e.kind))) && w.wet[n] < WET_TIME * 0.6;
      case 'fert': return !!e && ['crop', 'flower', 'tree'].includes(e.kind) && !e.fert && !(e.kind !== 'tree' && cropStage(e) >= 3);
      case 'clear': return !!e && e.kind === 'wild';
      case 'shovel': return !!(e && e.kind !== 'house' && e.kind !== 'wild' && !(e.kind === 'pond' && e.natural)) || (!e && (w.floor[n] || w.soil[n]));
      case 'hand': {
        if (!e) return false;
        if (e.kind === 'crop' || e.kind === 'flower') return cropStage(e) >= 3;
        if (e.kind === 'tree') return treeStage(e) >= 3;
        if (e.kind === 'giant') return true;
        if (e.kind === 'decor' && e.type === 'firework') return !(e._cd > 0);
        if (e.kind === 'decor' && e.type === 'beehive') return (e.timer || 0) >= DECOR.beehive.product.time;
        if (e.kind === 'decor' && e.type === 'mailbox') return e.day !== this.ctx.dayCount;
        return e.kind === 'wild' && e.type === 'mushroom';
      }
      default: return false;
    }
  }
  cells(tool, i, j) {
    if (tool === 'shovel') return this.valid('shovel', i, j) ? [[i, j]] : [];
    return this.area(tool, i, j).filter(([a, b]) => this.valid(tool, a, b));
  }

  /* 悬停预览:返回所有涉及格及其有效性 */
  preview(tool, i, j) {
    const w = this.ctx.world;
    this._seed = P.selected.seed;
    if (tool === 'rod') {
      const e = w.entityAt(i, j);
      return [{ i, j, ok: !!e && e.kind === 'pond' }];
    }
    if (tool === 'hand') {
      const e = w.entityAt(i, j);
      if (e && e.kind === 'house') return [{ i, j, ok: true, enter: true }];
    }
    const area = tool === 'shovel' ? [[i, j]] : this.area(tool, i, j);
    const list = area.map(([a, b]) => ({ i: a, j: b, ok: this.valid(tool, a, b), inb: inB(a, b) && !!w.owned[idx(a, b)] }));
    // “手”只标出能收的格子,避免大范围手套时满屏方框
    return tool === 'hand' ? list.filter((c) => c.ok || (c.i === i && c.j === j)) : list;
  }

  reportFail(res) {
    const ui = this.ctx.ui, t = this.ctx.t;
    if (!ui) return;
    if (res.reason === 'coins') ui.toast(t('toast.needCoins', res.need), 'warn');
    else if (res.reason === 'locked') ui.toast(t('toast.needLevel', res.need), 'warn');
    else if (res.reason === 'pondHasFish') ui.toast(t('toast.pondHasFish'), 'warn');
    this.ctx.audio?.sfx('error');
  }

  /* 构造动作计划;无事可做返回 null */
  prepare(a) {
    const ctx = this.ctx, w = ctx.world;
    const tool = a.tool;
    const cellPos = (i, j) => () => [cx(i), cz(j)];
    const tierDur = (d) => d / (1 + 0.22 * this.tier(tool));

    if (tool === 'animal') {
      const an = a.animal;
      if (!an || an.removed) return null;
      const kind = ctx.animals.interactKind(an);
      return {
        anim: kind === 'pet' ? 'pet' : 'pick', dur: 0.55, impact: 0.45, reach: 1.45, chase: true,
        targetPos: () => [an.x, an.z], toolModel: 'hand',
        apply: () => ctx.animals.interact(an),
      };
    }
    if (tool === 'walk') {
      return { anim: 'none', dur: 0.05, impact: 0.5, reach: 0.4, targetPos: cellPos(a.i, a.j), toolModel: 'hand', apply: () => ({ ok: true }) };
    }
    if (tool === 'house') {
      const [fi, fj] = w.doorFront();
      return { anim: 'pick', dur: 0.05, impact: 0.5, reach: 0.9, targetPos: () => [(w.house.x + w.house.w / 2) - 20, cz(fj) - 0.1], toolModel: 'hand', apply: () => { ctx.enterHouse(); return { ok: true }; } };
    }
    if (tool === 'rod') {
      const e = w.entityAt(a.i, a.j);
      if (!e || e.kind !== 'pond') return null;
      if (ctx.fishing.active) return null;
      return {
        anim: 'cast', dur: 0.85, impact: 0.5, reach: 3.3, targetPos: cellPos(a.i, a.j), toolModel: 'rod',
        apply: () => { ctx.fishing.start(e, a.i, a.j); return { ok: true }; },
      };
    }
    const seedItem = a.item || P.selected.seed;
    this._seed = seedItem;
    const cells = this.cells(tool, a.i, a.j);
    if (!cells.length) {
      if (tool === 'seed' && inB(a.i, a.j) && w.owned[idx(a.i, a.j)] && !w.entityAt(a.i, a.j)) {
        const it = seedItem;
        const need = it.kind === 'crop' ? 'toast.needSoil' : it.kind === 'tree' ? 'toast.needGrass' : null;
        if (need && ((it.kind === 'crop' && !w.soil[idx(a.i, a.j)]) || (it.kind === 'tree' && w.soil[idx(a.i, a.j)]))) ctx.ui?.toast(ctx.t(need), 'warn');
      }
      return null;
    }
    const target = cellPos(a.i, a.j);
    switch (tool) {
      case 'hoe':
        return { anim: 'swing', dur: tierDur(0.62), impact: 0.5, reach: 1.7, targetPos: target, apply: () => this.each(cells, (i, j) => w.till(i, j)) };
      case 'shovel':
        return { anim: 'swing', dur: 0.6, impact: 0.5, reach: 1.7, targetPos: target, apply: () => this.each(cells, (i, j) => w.shovel(i, j)) };
      case 'seed':
        return { anim: 'plant', dur: tierDur(0.5), impact: 0.45, reach: 1.9, targetPos: target, apply: () => this.each(cells, (i, j) => w.plant(seedItem, i, j)) };
      case 'fert':
        return { anim: 'plant', dur: tierDur(0.5), impact: 0.45, reach: 1.9, targetPos: target, apply: () => this.each(cells, (i, j) => w.fertilize(i, j)) };
      case 'can':
        return {
          anim: 'water', dur: tierDur(0.75), impact: 0.4, reach: 2.1, targetPos: target,
          tick: (p) => {
            if (p > 0.12 && p < 0.85 && Math.random() < 0.7) {
              const h = ctx.player.handWorld(_v);
              ctx.fx.pour([h.x, h.y + 0.05, h.z], [cx(a.i), 0.15, cz(a.j)], 2);
            }
          },
          begin: () => ctx.audio?.sfx('water'),
          apply: () => this.each(cells, (i, j) => w.water(i, j)),
        };
      case 'clear': {
        const first = w.entityAt(cells[0][0], cells[0][1]);
        const def = WILD[first.type] || { tool: 'scythe' };
        const model = def.tool === 'hand' ? 'hand' : def.tool;
        return {
          anim: def.tool === 'hand' ? 'pick' : 'swing', dur: tierDur(def.tool === 'scythe' ? 0.5 : 0.62), impact: 0.52, reach: def.hits > 3 ? 2.0 : 1.75,
          targetPos: () => { const e = w.entityAt(cells[0][0], cells[0][1]) || first; const [x, z] = w.center(e); return [x, z]; },
          toolModel: model,
          apply: () => this.each(cells, (i, j) => w.clearWild(i, j)),
          // 大件障碍(树、巨石)需要连续挥多次:只要还有剩余就自动补一次
          after: (res) => {
            a._swings = (a._swings || 0) + 1;
            if (res && res.ok && a._swings < 12 && cells.some(([ci, cj]) => w.entityAt(ci, cj)?.kind === 'wild')) ctx.player.queue.unshift(a);
          },
        };
      }
      case 'hand':
        return { anim: 'pick', dur: tierDur(0.5), impact: 0.5, reach: 1.7, targetPos: target, apply: () => this.each(cells, (i, j) => w.harvest(i, j)) };
      default: return null;
    }
  }

  /* 逐格执行,汇总失败原因 */
  each(cells, fn) {
    let okCount = 0, fail = null;
    for (const [i, j] of cells) {
      const r = fn(i, j);
      if (r && r.ok) okCount++;
      else if (r && r.reason && !fail) fail = r;
    }
    if (okCount > 0) return { ok: true, n: okCount };
    return fail || { ok: false };
  }
}
import * as THREE from 'three';
const _v = new THREE.Vector3();
