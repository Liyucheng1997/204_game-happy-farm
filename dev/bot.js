/* 开发工具:自动玩家,用来检查经济与升级节奏。 const {runBot}=await import('/dev/bot.js'); await runBot(game, 1800) */
import { P } from '../src/game/state.js';
import { CROPS, FLOWERS, parcelCost, parcelLevel } from '../src/game/data.js';
import { cropStage } from '../src/game/world.js';

export async function runBot(game, seconds = 1800, dt = 1 / 20) {
  const w = game.world, p = game.player;
  const log = [];
  let t = 0, nextLog = 120;
  const bestCrop = () => {
    let best = null, bv = -1;
    for (const [id, d] of Object.entries(CROPS)) {
      if (d.level > P.level || d.cost > P.coins * 0.5) continue;
      const cyc = d.regrow ? d.grow + d.regrow * 2 : d.grow;
      const profit = ((d.regrow ? d.sell * 3 : d.sell) - d.cost) / (d.regrow ? d.grow + d.regrow * 2 : d.grow);
      if (profit > bv) { bv = profit; best = id; }
    }
    return best || 'radish';
  };
  const ownedCells = () => { const out = []; for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) if (w.owned[j * 40 + i]) out.push([i, j]); return out; };
  game.sky.dayLen = 1e9;
  while (t < seconds) {
    // 每 4 秒做一次决策
    if (p.queue.length === 0 && !p.cur) {
      const cells = ownedCells();
      // 1) 收获
      const ripe = cells.filter(([i, j]) => { const e = w.entityAt(i, j); return e && (e.kind === 'crop' || e.kind === 'flower') && cropStage(e) >= 3; });
      if (ripe.length) { game.selectTool('hand'); ripe.slice(0, 12).forEach(([i, j]) => p.queueAction({ tool: 'hand', i, j })); }
      else {
        // 2) 浇水
        const dry = cells.filter(([i, j]) => { const e = w.entityAt(i, j); return e && (e.kind === 'crop' || e.kind === 'flower') && w.wet[j * 40 + i] <= 0; });
        if (dry.length) { game.selectTool('can'); dry.slice(0, 12).forEach(([i, j]) => p.queueAction({ tool: 'can', i, j })); }
        else {
          // 3) 种植空耕地
          const empty = cells.filter(([i, j]) => w.soil[j * 40 + i] && !w.entityAt(i, j));
          if (empty.length && P.coins > 20) {
            const id = bestCrop();
            game.selectTool('seed'); P.selected.seed = { kind: 'crop', id };
            empty.slice(0, 12).forEach(([i, j]) => p.queueAction({ tool: 'seed', i, j, item: { kind: 'crop', id } }));
          } else {
            // 4) 翻土
            const free = cells.filter(([i, j]) => w.cellFree(i, j));
            if (free.length) { game.selectTool('hoe'); free.slice(0, 12).forEach(([i, j]) => p.queueAction({ tool: 'hoe', i, j })); }
            else {
              // 5) 清障
              const wild = cells.filter(([i, j]) => w.entityAt(i, j)?.kind === 'wild');
              if (wild.length) { game.selectTool('clear'); wild.slice(0, 6).forEach(([i, j]) => p.queueAction({ tool: 'clear', i, j })); }
            }
          }
        }
      }
      // 购买地块
      for (let pz = 0; pz < 5; pz++) for (let px = 0; px < 5; px++) {
        if (w.parcelBuyable(px, pz) && P.level >= parcelLevel(P.parcelsBought) && P.coins >= parcelCost(P.parcelsBought) + 100) { w.buyParcel(px, pz); }
      }
      // 工具升级
      for (const k of ['hoe', 'can', 'seed', 'hand']) { const n = P.nextToolCost(k); if (n && P.level >= n.level && P.coins >= n.cost + 300) P.upgradeTool(k); }
    }
    game.tick(dt);
    t += dt;
    // 自动领任务
    if (Math.floor(t) % 10 === 0) for (const q of P.activeQuests()) if (P.questValue(q) >= q.n) P.claimQuest(q.id);
    if (t >= nextLog) { nextLog += 120; log.push({ min: Math.round(t / 60), lv: P.level, coins: Math.round(P.coins), parcels: P.parcelsBought, harvest: P.stats.harvest || 0, soil: w.soil.reduce((a, b) => a + b, 0) }); }
  }
  return log;
}
