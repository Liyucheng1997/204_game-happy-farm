/* 开发工具:随机操作压力测试。在页面控制台里: const {fuzz}=await import('/dev/fuzz.js'); await fuzz(game, 20000) */
import { P } from '../src/game/state.js';
import { CROPS, FLOWERS, TREES, ANIMALS, FISH, DECOR, PONDS } from '../src/game/data.js';
import { FURN } from '../src/models/furniture.js';
import { TOOL_ORDER } from '../src/game/input.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

export async function fuzz(game, steps = 20000) {
  const errors = [];
  const oe = console.error;
  console.error = (...a) => { errors.push(a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 400)); };
  P.level = 45; P.coins = 5e7;
  const w = game.world;
  for (const [px, pz] of [[3, 2], [1, 2], [2, 3]]) if (!w.parcelOwned(px, pz)) w.setParcelOwned(px, pz, true);
  let n = 0;
  const seeds = [...Object.keys(CROPS).map((id) => ({ kind: 'crop', id })), ...Object.keys(FLOWERS).map((id) => ({ kind: 'flower', id })), ...Object.keys(TREES).map((id) => ({ kind: 'tree', id }))];
  const decor = Object.keys(DECOR);
  const tools = ['hand', 'hoe', 'seed', 'can', 'fert', 'clear', 'shovel'];
  for (let s = 0; s < steps; s++) {
    const r = Math.random();
    const i = R(8, 31), j = R(16, 23);
    try {
      if (r < 0.35) {
        const t = pick(tools);
        P.selected.seed = pick(seeds);
        game.player.queueAction({ tool: t, i, j, item: { ...P.selected.seed } });
      } else if (r < 0.42) w.placeDecor(pick(decor), i, j, R(0, 3));
      else if (r < 0.44) w.placePond(pick(Object.keys(PONDS)), i, j);
      else if (r < 0.47) game.animals.buy(pick(Object.keys(ANIMALS)));
      else if (r < 0.5) {
        const ponds = [...w.entities.values()].filter((e) => e.kind === 'pond');
        if (ponds.length) game.fishMgr.stock(pick(ponds), pick(Object.keys(FISH)));
      } else if (r < 0.52) w.shovel(i, j);
      else if (r < 0.53) game.sky.setWeather(pick(['clear', 'cloudy', 'rain', 'storm', 'snow']));
      else if (r < 0.535) game.sky.setTime(Math.random());
      else if (r < 0.54) {
        const animals = game.animals.list;
        if (animals.length) game.player.queueAction({ tool: 'animal', animal: pick(animals) });
      } else if (r < 0.545) game.selectTool(pick(TOOL_ORDER));
      else if (r < 0.55) { game.player.queueAction({ tool: 'rod', i, j }); }
      // 2.0 新系统:载具 / 村民 / 换季 / 节日 / 拍照 / 抬头
      else if (r < 0.555) { for (const id of ['tractor', 'balloon']) if (!P.vehicles[id]) game.vehicles.give(id); }
      else if (r < 0.57) { if (game.vehicles.riding) game.vehicles.exit(Math.random() < 0.7); else game.vehicles.enter(pick(['tractor', 'balloon'])); }
      else if (r < 0.62) { game.controls.keys.clear(); for (const k of ['w', 'a', 's', 'd', ' ', 'control', 'shift']) if (Math.random() < 0.3) game.controls.keys.add(k); }
      else if (r < 0.63) game.visitors.spawn();
      else if (r < 0.64) { const v = pick(game.visitors.list); if (v?.request) game.visitors.accept(v); }
      else if (r < 0.645) { P.orders.forEach((o) => { for (let q = 0; q < o.n + 1; q++) P.discover(o.cat, o.id); }); }
      else if (r < 0.65) game.nextSeason();
      else if (r < 0.655) { game.seasons.fest.start(pick(['fireworks', 'lanterns'])); game.seasons.fest.manual = 5; }
      else if (r < 0.66) game.photo.toggle();
      else if (r < 0.665) game.lookUp();
      else if (r < 0.67) { const e = pick([...w.entities.values()].filter((q) => q.kind === 'crop')); if (e) { for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { const f = w.entityAt(e.x + a, e.z + b); if (f && f.kind !== 'crop') continue; if (f) f.age = 99999; } w.tryGiant(e, 1); } }
      for (let k = 0; k < 6; k++) game.tick(1 / 30);
      // 偶尔加速成熟并存档回放
      if (s % 700 === 699) {
        for (const e of w.entities.values()) if (e.age !== undefined && Math.random() < 0.5) e.age = 99999;
        const data = JSON.parse(JSON.stringify(game.serialize()));
        if (game.photo.active) game.photo.exit();
        game.applySave(data);
      }
      if (game.fishing.active && Math.random() < 0.1) game.fishing.cancel();
    } catch (e) {
      errors.push('EXC step ' + s + ': ' + (e.stack || e).toString().slice(0, 500));
    }
    n++;
  }
  console.error = oe;
  const uniq = [...new Set(errors)];
  return { steps: n, errorCount: errors.length, unique: uniq.slice(0, 12), entities: w.entities.size, animals: game.animals.list.length };
}
