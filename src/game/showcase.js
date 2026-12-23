/* ============================================================
   样板农场:标题画面的背景,也是“畅游样板农场”模式的存档内容
   ============================================================ */
import { P } from './state.js';
import { CROPS, FLOWERS } from './data.js';
import { mulberry32 } from '../core/util.js';

export function buildShowcase(game) {
  const w = game.world, rng = mulberry32(11);
  P.silent = true;
  const keep = { name: P.farmName, look: { ...P.look } };
  w.generateNew(7);
  for (let pz = 1; pz <= 3; pz++) for (let px = 1; px <= 3; px++) if (!w.parcelOwned(px, pz)) w.setParcelOwned(px, pz, true);
  const mine = (e) => e.x >= 8 && e.x < 32 && e.z >= 8 && e.z < 32;
  for (const e of [...w.entities.values()]) if (mine(e)) w.removeEntity(e);
  for (let j = 8; j < 32; j++) for (let i = 8; i < 32; i++) { const n = j * 40 + i; w.floor[n] = 0; w.soil[n] = 0; }
  // 三层小楼
  P.houseLevel = 3; P.houseStyle = { wall: 4, roof: 0 };
  w.addEntity({ kind: 'house', type: 'house', x: 17, z: 15, w: 6, d: 4, level: 3 });

  const free = (i, j) => i >= 8 && j >= 8 && i < 32 && j < 32 && !w.occ[j * 40 + i];
  const put = (id, i, j, rot = 0) => { if (w.canPlaceDecor(id, i, j, rot)) return w.placeDecor(id, i, j, rot, true); return null; };
  const floor = (id, i, j) => { if (free(i, j)) w.setFloor(i, j, id); };
  const soil = (i, j) => { const n = j * 40 + i; w.soil[n] = 1; w.wet[n] = 60 + rng() * 80; };
  const crop = (id, i, j, fr = 1) => { if (!free(i, j)) return; soil(i, j); w.addEntity({ kind: 'crop', type: id, x: i, z: j, age: CROPS[id].grow * fr, fr: 0, fert: false, variant: 0 }); };
  const flower = (id, i, j, v) => { if (!free(i, j)) return; soil(i, j); w.addEntity({ kind: 'flower', type: id, x: i, z: j, age: FLOWERS[id].grow, fr: 0, fert: false, variant: v }); };
  const tree = (id, i, j, fruit = true) => { if (free(i, j)) w.addEntity({ kind: 'tree', type: id, x: i, z: j, age: 99999, fr: fruit ? 99999 : 0, fert: false, variant: 0 }); };

  // 主路与小广场
  for (let j = 19; j < 32; j++) { floor('path_cobble', 19, j); floor('path_cobble', 20, j); }
  for (let j = 23; j < 28; j++) for (let i = 17; i < 23; i++) if (Math.hypot(i - 19.5, j - 25) < 2.9) floor('path_cobble', i, j);
  for (let i = 8; i < 17; i++) floor('path_dirt', i, 24);
  for (let i = 23; i < 32; i++) floor('path_dirt', i, 24);
  for (let j = 20; j < 24; j++) floor('path_dirt', 23, j);
  put('fountain', 18, 24);
  [[17, 22], [22, 22], [17, 28], [22, 28], [18, 31], [21, 31]].forEach(([i, j]) => put('lamp_post', i, j));
  [[16, 23], [23, 27], [16, 27]].forEach(([i, j]) => put('lights', i, j));
  put('bench', 23, 25, 1); put('mailbox', 22, 20, 3); put('planter', 17, 20); put('planter', 21, 20); put('birdbath', 16, 21);

  // 西:条带农田
  const rows = ['corn', 'tomato', 'strawberry', 'wheat', 'wheat', 'cabbage', 'pumpkin', 'eggplant'];
  rows.forEach((id, r) => { for (let i = 8; i < 15; i++) crop(id, i, 15 + r, id === 'wheat' ? 1 : [1, 1, 0.8, 1, 0.7][(i * 3 + r) % 5]); });
  for (let j = 20; j < 23; j++) for (let i = 12; i < 15; i++) { const e = w.entityAt(i, j); if (e) w.removeEntity(e); crop('pumpkin', i, j); }
  w.makeGiant('pumpkin', 12, 20);
  for (let j = 15; j < 23; j++) put('fence_picket', 15, j === 19 ? 32 : j);
  put('scarecrow', 16, 18); put('sprinkler2', 16, 16);

  // 西南:彩色花田
  const fl = [['tulip', 0], ['tulip', 1], ['lavender', 0], ['lavender', 0], ['tulip', 2], ['cosmos', 0], ['sunflower', 0]];
  fl.forEach(([id, v], r) => { for (let i = 8; i < 16; i++) flower(id, i, 25 + r, v); });
  put('beehive', 16, 29); put('beehive', 16, 31);

  // 东南:果园与樱花道
  [[17, 29], [22, 29], [17, 31], [22, 31]].forEach(([i, j]) => tree('sakura', i, j, false));
  const fr = ['apple', 'orange', 'cherry', 'pear', 'peach', 'lemon'];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) tree(fr[(r * 4 + c) % 6], 24 + c * 2 + (r % 2), 26 + r * 2);
  tree('maple', 31, 25, false); put('crates', 25, 27); put('wheelbarrow', 27, 29);

  // 东:池塘与凉亭
  const pond = w.addEntity({ kind: 'pond', type: 'pond_l', x: 25, z: 16, w: 6, d: 5, fish: [] });
  for (const s of ['koi', 'koi', 'koi', 'goldfish', 'goldfish', 'trout', 'arowana', 'sturgeon']) pond.fish.push({ uid: Math.random() * 1e9, sp: s, age: 99999 });
  put('gazebo', 28, 21); put('lantern', 24, 18); put('lantern', 27, 21); tree('birch', 24, 15, false); tree('oak', 31, 19, false); tree('maple', 31, 15, false);

  // 北:谷仓、风车、牧场
  put('barn', 8, 9); put('windmill', 13, 8); put('silo', 16, 8); put('greenhouse', 19, 9); put('coop', 24, 8); put('well', 23, 12);
  for (let i = 8; i < 16; i++) put(i === 12 ? 'gate_wood' : 'fence_wood', i, 14);
  put('haybale', 12, 12); put('haybale', 13, 13); put('stall', 23, 21);
  put('tent', 29, 9); put('campfire', 28, 12); put('picnic', 30, 12); tree('pine', 31, 8, false); tree('pine', 27, 8, false); tree('oak', 16, 12, false); tree('birch', 26, 11, false);
  put('firework', 24, 23); put('gnome', 16, 20);
  // 零星野花灌木
  for (let k = 0; k < 26; k++) { const i = 8 + Math.floor(rng() * 24), j = 8 + Math.floor(rng() * 24); if (free(i, j) && !w.floor[j * 40 + i] && !w.soil[j * 40 + i] && !(i > 14 && i < 25 && j > 18)) w.addEntity({ kind: 'wild', type: rng() < 0.7 ? 'flowers' : 'bush', x: i, z: j, variant: Math.floor(rng() * 5) }); }

  P.farmName = keep.name; P.look = keep.look; P.silent = false;
  for (const e of w.entities.values()) e._pop = 1;
  game.fx.clear();
  w.rebuildBoundary();
  game.terrain.recolor();
  w.markAll();
}

/* 样板农场的动物、载具与等级(标题画面不需要) */
export function stockShowcase(game) {
  P.level = 30; P.coins = 500000; P.parcelsBought = 8;
  P.toolTier = { hoe: 2, can: 2, seed: 2, hand: 2, fert: 2, clear: 2 };
  P.stats.giantGrown = 1;
  P.silent = true;
  game.animals.clear();
  const A = [['chicken', 25, 11], ['chicken', 26, 12], ['chicken', 24, 13], ['duck', 24, 19], ['duck', 25, 22], ['sheep', 10, 13], ['sheep', 12, 13], ['sheep', 9, 13], ['cow', 14, 12], ['cow', 11, 13], ['pig', 26, 13], ['goat', 28, 14], ['alpaca', 22, 14], ['alpaca', 24, 14], ['rabbit', 27, 14], ['dog', 21, 21], ['cat', 18, 21]];
  for (const [sp, i, j] of A) game.animals.add(sp, i - 19.5, j - 19.5, undefined, false);
  game.animals.recount();
  P.vehicles = {};
  game.vehicles.sync();
  const at = (i, j, yaw) => { const [a, b] = game.vehicles.spot(i, j); return { x: a - 19.5, z: b - 19.5, yaw }; };
  P.vehicles = { tractor: at(25, 23, -2.2), balloon: at(29, 14, 0.6) };
  game.vehicles.sync();
  P.silent = false;
}
