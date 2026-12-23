/* ============================================================
   来访村民:白天从村子走来,在农场里闲逛、聊天、下订单。
   接下订单后照常收获,数量够了自动发货;好感度越高报酬越多。
   ============================================================ */
import * as THREE from 'three';
import { Farmer } from '../models/character.js';
import { P, events } from './state.js';
import { CROPS, FLOWERS, TREES, ANIMALS } from './data.js';
import { cx, cz, toCell, inB, idx } from './world.js';
import { rnd, pick, damp, dampAngle, clamp, angleDiff } from '../core/util.js';
import { Icons } from '../ui/icons.js';

const T = (zh, en) => ({ zh, en });
export const VILLAGERS = {
  mei:   { name: T('面包师阿梅', 'Mei the Baker'), look: { skin: 1, hairStyle: 1, hairColor: 3, outfit: 1, hat: 0 }, like: ['wheat', 'strawberry', 'chicken'],
    hi: [T('烤箱还热着呢,就想着来你这儿转转。', 'The oven is still warm, but I had to come see your farm.'), T('你家的麦香,我在村口就闻到了!', 'I could smell your fields from the village gate!')],
    ask: T('店里缺点好料,能帮我备 {0} 份{1}吗?', 'The bakery is short on ingredients. Could you prepare {0} {1}?') },
  chen:  { name: T('老陈爷爷', 'Grandpa Chen'), look: { skin: 2, hairStyle: 0, hairColor: 5, outfit: 6, hat: 1 }, like: ['potato', 'cabbage', 'radish'],
    hi: [T('年轻真好啊,我当年也有这么一片地。', 'Ah, youth. I once had a field like this.'), T('这天气,最适合坐在田埂上发呆。', 'Perfect weather for sitting by the field doing nothing.')],
    ask: T('老伴念叨着想吃{1},给我留 {0} 份吧。', 'My wife keeps asking for {1}. Save me {0}, will you?') },
  lan:   { name: T('花店小兰', 'Lan the Florist'), look: { skin: 0, hairStyle: 2, hairColor: 7, outfit: 7, hat: 4 }, like: ['tulip', 'rose', 'lavender', 'sunflower'],
    hi: [T('蝴蝶都往你这儿飞,难怪我也跟来了。', 'All the butterflies fly here, so I followed them.'), T('换季的时候,你这里最好看。', 'Your farm is prettiest when the seasons change.')],
    ask: T('周末有场婚礼,想要 {0} 份{1}做花束!', 'There is a wedding this weekend. I need {0} {1} for bouquets!') },
  bo:    { name: T('铁匠大波', 'Bo the Smith'), look: { skin: 3, hairStyle: 3, hairColor: 1, outfit: 3, hat: 0 }, like: ['corn', 'pumpkin', 'cow'],
    hi: [T('拖拉机要是有异响,随时叫我!', 'If your tractor makes a funny noise, call me!'), T('打了一上午铁,来透透气。', 'Hammered all morning. Came out for fresh air.')],
    ask: T('干力气活饿得快,来 {0} 份{1}!', 'Hard work makes me hungry. {0} {1}, please!') },
  yoyo:  { name: T('小学生悠悠', 'Little Yoyo'), look: { skin: 1, hairStyle: 2, hairColor: 0, outfit: 4, hat: 3 }, like: ['strawberry', 'watermelon', 'apple', 'rabbit'], small: 0.78,
    hi: [T('我可以摸摸小鸡吗?就一下!', 'Can I pet the chickens? Just once!'), T('老师让写作文《我最喜欢的地方》,我写的是这里。', 'My essay is called "My Favorite Place". It is here!')],
    ask: T('我攒了零花钱,想买 {0} 份{1}!', 'I saved my pocket money. Can I buy {0} {1}?') },
  luo:   { name: T('旅行画家罗罗', 'Luo the Painter'), look: { skin: 4, hairStyle: 1, hairColor: 6, outfit: 5, hat: 2 }, like: ['grape', 'cosmos', 'hydrangea', 'orange'],
    hi: [T('光线刚刚好……别动,我画一下。', 'The light is just right... hold still while I sketch.'), T('坐热气球看过这里吗?颜色像打翻的调色盘。', 'Ever seen this place from a balloon? Like a spilled palette.')],
    ask: T('我想画一组静物,需要 {0} 份{1}。', 'I am painting a still life and need {0} {1}.') },
};
const src = (cat) => ({ crop: CROPS, flower: FLOWERS, tree: TREES }[cat]);
export function orderInfo(o) {
  if (o.cat === 'product') { const p = ANIMALS[o.id].product; return { name: p.name, icon: Icons.animal(o.id, 0), sell: p.sell }; }
  const d = src(o.cat)[o.id];
  return { name: d.fruitName || d.name, icon: o.cat === 'crop' ? Icons.crop(o.id) : o.cat === 'flower' ? Icons.flower(o.id) : Icons.tree(o.id, true), sell: d.sell };
}
export const orderProgress = (o) => Math.max(0, Math.min(o.n, (P.kinds[o.cat][o.id] || 0) - o.start));
export const heartsOf = (id) => Math.min(10, Math.floor((P.friends[id] || 0) / 2));

class Visitor {
  constructor(id, x, z) {
    const v = VILLAGERS[id];
    this.id = id; this.def = v; this.x = x; this.z = z; this.yaw = 0; this.speed = 0; this.state = 'come'; this.path = null; this.stay = rnd(110, 170); this.wait = 0;
    this.farmer = new Farmer(v.look);
    this.group = new THREE.Group(); this.group.add(this.farmer.group);
    this.scale = v.small || 1.0; this.group.scale.setScalar(this.scale);
    this.talked = false; this.talking = false; this.request = null; this.k = 0;
  }
}
export class Visitors {
  constructor(game) { this.game = game; this.list = []; this.t = 12; this.near = null; events.on('collect', () => this.check()); }
  clear() { for (const v of this.list) { this.game.scene.remove(v.group); v.farmer.dispose(); } this.list = []; this.near = null; this.t = 14; }
  setVisible(on) { for (const v of this.list) v.group.visible = on; }
  /* 入口:离村子最近的一侧,已开垦且走得到房门的边缘格 */
  entry() {
    const w = this.game.world, [fi, fj] = w.doorFront();
    let best = null, bd = 1e9;
    for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) {
      if (w.isBlocked(i, j)) continue;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !inB(i + a, j + b) || !w.owned[idx(i + a, j + b)])) continue;
      const d = Math.hypot(i + 8, j - 8) + rnd(0, 6);
      if (d < bd) { bd = d; best = [i, j]; }
    }
    return best && w.pathTo(best[0], best[1], fi, fj) ? best : [fi, Math.min(39, fj + 3)];
  }
  spawn(id) {
    const free = Object.keys(VILLAGERS).filter((k) => !this.list.some((v) => v.id === k) && !P.orders.some((o) => o.who === k));
    id = id || (free.length ? pick(free) : null);
    if (!id) return null;
    const [i, j] = this.entry(), v = new Visitor(id, cx(i), cz(j));
    v.gate = [i, j];
    v.request = this.makeRequest(id);
    this.game.scene.add(v.group);
    this.list.push(v);
    this.wander(v, true);
    return v;
  }
  makeRequest(id) {
    const like = VILLAGERS[id].like, S = this.game.seasons.name, pool = [];
    const add = (cat, k, d) => { if (d.level <= P.level && !(d.ornamental) && d.sell) pool.push({ cat, id: k, w: (like.includes(k) ? 5 : 1) * (d.season?.includes(S) ? 2 : 1) * (d.level > P.level - 8 ? 2 : 1), sell: d.sell }); };
    for (const [k, d] of Object.entries(CROPS)) add('crop', k, d);
    for (const [k, d] of Object.entries(FLOWERS)) add('flower', k, d);
    for (const sp of new Set(this.game.animals.list.filter((a) => a.def.product && a.adult).map((a) => a.species))) pool.push({ cat: 'product', id: sp, w: like.includes(sp) ? 5 : 1.5, sell: ANIMALS[sp].product.sell });
    for (const e of this.game.world.entities.values()) if (e.kind === 'tree' && !TREES[e.type].ornamental && e.age >= TREES[e.type].grow && this.game.world.owned[idx(e.x, e.z)] && !pool.some((p) => p.id === e.type)) pool.push({ cat: 'tree', id: e.type, w: 2, sell: TREES[e.type].sell });
    let s = pool.reduce((a, p) => a + p.w, 0) * Math.random(), c = pool[0];
    for (const p of pool) { s -= p.w; if (s <= 0) { c = p; break; } }
    const n = c.cat === 'crop' ? Math.round(rnd(5, 9 + Math.min(8, P.level * 0.5))) : c.cat === 'flower' ? Math.round(rnd(4, 9)) : Math.round(rnd(2, 5));
    return { who: id, cat: c.cat, id: c.id, n, reward: Math.round(c.sell * n * (0.9 + heartsOf(id) * 0.06) / 5) * 5 + 20, xp: Math.round(6 + n * Math.sqrt(c.sell) * 0.35) };
  }
  accept(v) {
    const o = { ...v.request, start: P.kinds[v.request.cat][v.request.id] || 0 };
    P.orders.push(o); v.request = null;
    v.farmer.play('cheer', 1.0);
    this.game.audio.sfx('quest');
    events.emit('orders');
  }
  /* 检查订单是否已凑齐 */
  check() {
    for (const o of [...P.orders]) if (orderProgress(o) >= o.n) {
      P.orders.splice(P.orders.indexOf(o), 1);
      const h0 = heartsOf(o.who);
      P.friends[o.who] = (P.friends[o.who] || 0) + 2;
      P.addCoins(o.reward, [this.game.player.x, 1.8, this.game.player.z]); P.addXp(o.xp);
      P.bump('orders');
      this.game.fx.hearts(this.game.player.x, 1.3, this.game.player.z, 6);
      this.game.fx.confetti(this.game.player.x, 1.4, this.game.player.z, 26);
      const v = this.list.find((q) => q.id === o.who); if (v) v.farmer.play('cheer', 1.2);
      events.emit('orderDone', o, heartsOf(o.who) > h0);
    }
    events.emit('orders');
  }
  wander(v, first = false) {
    const w = this.game.world, si = toCell(v.x), sj = toCell(v.z);
    for (let k = 0; k < 8; k++) {
      const [fi, fj] = w.doorFront();
      const i = Math.round((first ? fi : si) + rnd(-5, 5)), j = Math.round((first ? fj + 1 : sj) + rnd(-4, 5));
      if (!inB(i, j) || w.isBlocked(i, j) || w.soil[idx(i, j)]) continue;
      const p = w.pathTo(si, sj, i, j);
      if (p) { v.path = p.map(([a, b]) => [cx(a) + rnd(-0.2, 0.2), cz(b) + rnd(-0.2, 0.2)]); v.pi = 0; return; }
    }
    v.wait = 2;
  }
  leave(v) {
    v.state = 'leave';
    const p = this.game.world.pathTo(toCell(v.x), toCell(v.z), v.gate[0], v.gate[1]);
    v.path = p ? p.map(([a, b]) => [cx(a), cz(b)]) : null; v.pi = 0;
    if (!v.path) v.gone = true;
  }
  update(dt) {
    const g = this.game, sky = g.sky, p = g.player;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = rnd(70, 130);
      if (sky.t > 0.27 && sky.t < 0.68 && sky.rain < 0.3 && this.list.length < 2 && P.orders.length < 4) this.spawn();
    }
    this.near = null;
    for (let n = this.list.length - 1; n >= 0; n--) {
      const v = this.list[n];
      v.k = damp(v.k, v.gone ? 0 : 1, 4, dt);
      v.group.scale.setScalar(Math.max(0.001, v.k * v.scale));
      if (v.gone && v.k < 0.03) { g.scene.remove(v.group); v.farmer.dispose(); this.list.splice(n, 1); continue; }
      const dp = Math.hypot(v.x - p.x, v.z - p.z);
      let sp = 0;
      if (v.talking) { v.yaw = dampAngle(v.yaw, Math.atan2(p.x - v.x, p.z - v.z), 8, dt); }
      else if (v.state !== 'leave' && dp < 1.9 && !g.vehicles.riding) { v.yaw = dampAngle(v.yaw, Math.atan2(p.x - v.x, p.z - v.z), 6, dt); if (!v.waved) { v.waved = true; v.farmer.play('cheer', 0.8); } }
      else if (v.path) {
        const wp = v.path[v.pi], dx = wp[0] - v.x, dz = wp[1] - v.z, d = Math.hypot(dx, dz);
        if (d < 0.12) { if (++v.pi >= v.path.length) { v.path = null; v.wait = rnd(3, 9); if (v.state === 'leave') v.gone = true; } }
        else { sp = 1.55 * v.scale; v.x += (dx / d) * sp * dt; v.z += (dz / d) * sp * dt; v.yaw = dampAngle(v.yaw, Math.atan2(dx, dz), 8, dt); }
      } else { v.wait -= dt; if (v.wait <= 0) this.wander(v); }
      v.stay -= dt;
      if (v.state !== 'leave' && !v.talking && (v.stay <= 0 || sky.t > 0.80 || sky.t < 0.22 || sky.rain > 0.6)) this.leave(v);
      v.speed = damp(v.speed, sp, 10, dt);
      v.farmer.update(dt, v.speed);
      v.group.position.set(v.x, 0, v.z); v.farmer.group.rotation.y = v.yaw;
      if (dp < 2.1 && v.state !== 'leave' && !v.gone) this.near = v;
    }
  }
  talk(v) {
    if (!v) return false;
    v.talking = true;
    const d = v.def, u = this.game.ui;
    this.game.audio.sfx('talk');
    u.dialog({ v, name: d.name, hearts: heartsOf(v.id), hi: pick(d.hi), ask: v.request ? d.ask : null, req: v.request, onAccept: () => this.accept(v), onClose: () => { v.talking = false; v.stay = Math.max(v.stay, 14); } });
    P.friends[v.id] = (P.friends[v.id] || 0) + (v.talked ? 0 : 0.5); v.talked = true;
    return true;
  }
  showBubbles(b) { for (const v of this.list) if (v.request && !v.talking && !v.gone) b.show('v' + v.id, 'exclaim', v.x, 1.45 * v.scale, v.z, 0.55); }
}
