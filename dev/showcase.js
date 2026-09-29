/* 开发工具:一键生成“展示农场”并截取高清宣传图(仅本地开发使用,不参与游戏) */
import { P } from '../src/game/state.js';
import { CROPS, FLOWERS, TREES } from '../src/game/data.js';

export async function buildShowcase(game) {
  const w = game.world;
  P.level = 40; P.coins = 9e6;
  P.toolTier = { hoe: 2, can: 2, seed: 2, hand: 2, fert: 2, clear: 2 };
  for (const [px, pz] of [[3, 2], [1, 2], [2, 3], [3, 3], [1, 3], [2, 1]]) { if (!w.parcelOwned(px, pz)) { w.setParcelOwned(px, pz, true); P.parcelsBought++; } }
  // 清空新地块里的野物
  for (const e of [...w.entities.values()]) if (e.kind === 'wild' && w.owned[e.z * 40 + e.x]) w.removeEntity(e);
  for (const e of [...w.entities.values()]) if (e.kind === 'tree' && w.owned[e.z * 40 + e.x] && !(e.x >= 16 && e.x < 24 && e.z >= 16 && e.z < 24)) w.removeEntity(e);
  for (const e of [...w.entities.values()]) if (e.kind === 'pond' && w.owned[e.z * 40 + e.x]) w.removeEntity(e);
  w.ctx.terrain.recolor();
  const put = (id, i, j, rot = 0) => w.placeDecor(id, i, j, rot, true);
  const soil = (i, j) => { w.soil[j * 40 + i] = 1; w.wet[j * 40 + i] = 120; };
  const crop = (id, i, j, fr) => { soil(i, j); w.addEntity({ kind: 'crop', type: id, x: i, z: j, age: CROPS[id].grow * fr, fr: 0, fert: false, variant: 0 }); };
  const flower = (id, i, j, v) => { soil(i, j); w.addEntity({ kind: 'flower', type: id, x: i, z: j, age: FLOWERS[id].grow, fr: 0, fert: false, variant: v }); };
  const tree = (id, i, j, fruit = true) => w.addEntity({ kind: 'tree', type: id, x: i, z: j, age: 99999, fr: fruit ? 99999 : 0, fert: false, variant: 0 });

  // ---- 西侧田地 (8..15, 16..23):每行一种作物
  const ids = Object.keys(CROPS);
  for (let r = 0; r < 8; r++) {
    const j = 16 + r;
    for (let i = 8; i < 16; i++) {
      const id = ids[(r * 2 + (i >= 12 ? 1 : 0)) % ids.length];
      crop(id, i, j, [1, 0.72, 0.4, 0.15][(i + r) % 4]);
    }
  }
  // ---- 南侧:花圃 + 果园 + 中池塘 (16..23, 24..31)
  const fl = Object.keys(FLOWERS);
  for (let k = 0; k < 8; k++) for (let c = 0; c < 2; c++) flower(fl[k], 16 + k, 24 + c, k % 3);
  ['apple', 'orange', 'cherry', 'peach', 'pear', 'lemon', 'coconut', 'apple'].forEach((id, k) => tree(id, 16 + k, 27, k !== 3));
  ['sakura', 'maple', 'birch', 'oak'].forEach((id, k) => tree(id, 16 + k * 2, 31, false));
  const pond = w.placePond('pond_m', 20, 28);
  // ---- 东侧:庭院 (24..31, 16..23)
  const pl = w.placePond('pond_l', 24, 16);
  put('gazebo', 28, 21);
  put('lamp_post', 24, 22); put('lamp_post', 31, 22); put('bench', 25, 22, 0); put('parasol', 26, 20);
  // ---- 北侧:谷仓 / 风车 / 喷泉 (16..23, 8..15)
  put('barn', 17, 9); put('windmill', 21, 9); put('fountain', 19, 13);
  for (const [px, pz] of [[16, 13], [23, 13], [16, 15], [23, 15]]) put('lamp_post', px, pz);
  for (let i = 16; i < 24; i++) put('hedge', i, 8);
  for (let i = 8; i < 16; i++) put('fence_picket', i, 24 - 0 > 23 ? 24 : 23);
  // 家附近
  put('coop', 17, 20); put('silo', 22, 20); put('well', 23, 24); put('scarecrow', 15, 20);
  put('haybale', 21, 23); put('planter', 22, 19); put('gnome', 17, 19);
  // 鱼
  for (const [pd, sp] of [[pond, ['koi', 'goldfish', 'koi', 'bass', 'carp']], [pl, ['koi', 'koi', 'trout', 'goldfish', 'sturgeon', 'arowana']]]) {
    if (!pd) continue;
    for (const s of sp) { if (!FISH_OK(s)) continue; pd.fish.push({ uid: Math.random() * 1e9, sp: s, age: 99999 }); }
  }
  // 动物
  game.animals.clear();
  const A = [['chicken', 18, 22], ['chicken', 19, 22], ['duck', 21, 26], ['sheep', 12, 22], ['sheep', 13, 21], ['cow', 26, 20], ['cow', 27, 19], ['pig', 24, 21], ['goat', 30, 22], ['alpaca', 29, 22], ['rabbit', 14, 19], ['dog', 19, 20], ['cat', 20, 20], ['chicken', 17, 23]];
  for (const [sp, i, j] of A) game.animals.add(sp, i - 20 + 0.5, j - 20 + 0.5, undefined, false);
  w.markAll();
  w.ctx.terrain.recolor();
  game.animals.recount();
}
const FISH_KEYS = new Set(['goldfish', 'crucian', 'grasscarp', 'koi', 'bass', 'trout', 'catfish', 'sturgeon', 'arowana']);
const FISH_OK = (s) => FISH_KEYS.has(s);

/* 以指定分辨率截图并保存到 docs/screenshots */
export async function shoot(game, name, w = 1920, h = 1080) {
  const r = game.renderer;
  const cs = r.getSize({ x: 0, y: 0, set(a, b) { this.x = a; this.y = b; return this; } });
  const oldPR = r.getPixelRatio();
  r.setPixelRatio(1);
  r.setSize(w, h, false);
  game.post.setSize(w, h);
  game.rig.setAspect(w / h);
  game.fx.resize(h, game.rig.camera.fov);
  for (let i = 0; i < 4; i++) game.tick(1 / 60);
  game.post.render(0);
  const url = game.canvas.toDataURL('image/png');
  await fetch('/__save?path=docs/screenshots/' + name + '.png', { method: 'POST', body: url });
  r.setPixelRatio(oldPR);
  game.onResize();
}
