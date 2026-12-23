/* ============================================================
   玩家持久状态 + 经济 + 统计 + 进度事件
   ============================================================ */
import { Emitter } from '../core/util.js';
import { xpNeed, MAX_LEVEL, START_COINS, QUESTS, ACHIEVEMENTS, TOOL_UPGRADES, TOOL_TIERS, HOUSE_LEVELS } from './data.js';

export const events = new Emitter();

export class PlayerState {
  constructor() {
    this._readyNotified = new Set();
    this.reset();
  }
  reset() {
    this._readyNotified = new Set();
    this.farmName = '我的农场';
    this.look = { skin: 1, hairStyle: 0, hairColor: 4, outfit: 0, hat: 1 };
    this.coins = START_COINS;
    this.xp = 0;
    this.level = 1;
    this.toolTier = { hoe: 0, can: 0, seed: 0, hand: 0, fert: 0, clear: 0 };
    this.stats = {};                 // 计数类统计
    this.kinds = { crop: {}, flower: {}, fish: {}, animal: {}, tree: {}, product: {} };  // 图鉴
    this.questsDone = {};
    this.questProgress = {};
    this.achievements = {};
    this.houseLevel = 1;
    this.houseStyle = { wall: 0, roof: 0 };
    this.parcelsBought = 0;
    this.playSeconds = 0;
    this.vehicles = {};              // 已拥有的载具 {id:{x,z,yaw}}
    this.friends = {};               // 村民好感
    this.orders = [];                // 进行中的订单
    this.selected = { seed: { kind: 'crop', id: 'radish' }, tool: 'hand' };
  }
  get xpToNext() { return this.level >= MAX_LEVEL ? Infinity : xpNeed(this.level); }

  addCoins(n, pos) {
    n = Math.round(n);
    if (n <= 0) return;
    this.coins += n;
    this.bump('coinsEarned', n);
    events.emit('coins', n, pos);
    this.checkStat('coins', this.coins);
  }
  canAfford(n) { return this.coins >= n; }
  spend(n) {
    n = Math.round(n);
    if (this.coins < n) return false;
    this.coins -= n;
    events.emit('coins', -n);
    return true;
  }
  addXp(n, pos) {
    if (n <= 0 || this.level >= MAX_LEVEL) return;
    this.xp += Math.round(n);
    events.emit('xp', Math.round(n), pos);
    let leveled = false;
    while (this.level < MAX_LEVEL && this.xp >= xpNeed(this.level)) {
      this.xp -= xpNeed(this.level);
      this.level++;
      leveled = true;
      this.checkStat('level', this.level);
      events.emit('levelup', this.level);
    }
    if (this.level >= MAX_LEVEL) this.xp = 0;
    if (leveled) events.emit('progress');
  }

  /* 统计与图鉴 */
  bump(name, n = 1) {
    this.stats[name] = (this.stats[name] || 0) + n;
    events.emit('stat', name, this.stats[name]);
    this.checkStat(name, this.stats[name]);
  }
  discover(cat, id) {
    if (!this.kinds[cat][id]) {
      this.kinds[cat][id] = 1;
      events.emit('collect', cat, id);
      if (!this.silent) events.emit('discover', cat, id);
      const n = Object.keys(this.kinds[cat]).length;
      this.checkStat(cat + 'Kinds', n);
      return true;
    }
    this.kinds[cat][id]++;
    events.emit('collect', cat, id);
    return false;
  }
  setStat(name, v) {
    this.stats[name] = v;
    this.checkStat(name, v);
  }

  /* 成就 / 任务检查 */
  checkStat(name, value) {
    for (const a of ACHIEVEMENTS) {
      if (a.stat === name && !this.achievements[a.id] && value >= a.n) {
        this.achievements[a.id] = Date.now();
        events.emit('achievement', a);
      }
    }
    this.updateQuests(name, value);
  }
  questValue(q) {
    const st = this.stats;
    switch (q.type) {
      case 'level': return this.level;
      case 'house': return this.houseLevel;
      case 'animal': return st.animals || 0;
      case 'buyland': return this.parcelsBought;
      case 'furniture': return st.furniture || 0;
      case 'coins': return this.coins;
      default: return st[q.type] || 0;
    }
  }
  /* 当前活跃任务:按顺序前 3 个未完成 */
  activeQuests() {
    return QUESTS.filter((q) => !this.questsDone[q.id]).slice(0, 3);
  }
  updateQuests() {
    let changed = false;
    for (const q of this.activeQuests()) {
      const v = Math.min(q.n, this.questValue(q));
      if (this.questProgress[q.id] !== v) { this.questProgress[q.id] = v; changed = true; }
      if (v >= q.n && !this.questsDone[q.id]) {
        // 标记为可领取(只通知一次)
        this.questProgress[q.id] = q.n;
        if (!this._readyNotified.has(q.id)) { this._readyNotified.add(q.id); events.emit('questReady', q); }
      }
    }
    if (changed) events.emit('quests');
  }
  claimQuest(id) {
    const q = QUESTS.find((x) => x.id === id);
    if (!q || this.questsDone[id]) return false;
    if (this.questValue(q) < q.n) return false;
    this.questsDone[id] = Date.now();
    this.addCoins(q.reward.coins);
    this.addXp(q.reward.xp);
    this.bump('quests');
    events.emit('questClaimed', q);
    this.updateQuests();
    events.emit('quests');
    return true;
  }

  /* 工具升级 */
  toolSize(name) { return TOOL_TIERS[this.toolTier[name] || 0]; }
  nextToolCost(name) {
    const t = this.toolTier[name] || 0;
    const u = TOOL_UPGRADES[name];
    return t >= 2 ? null : { cost: u.costs[t + 1], level: u.levels[t + 1] };
  }
  upgradeTool(name) {
    const n = this.nextToolCost(name);
    if (!n || this.level < n.level || !this.spend(n.cost)) return false;
    this.toolTier[name]++;
    events.emit('toolUpgraded', name);
    return true;
  }

  serialize() {
    return {
      farmName: this.farmName, look: this.look, coins: this.coins, xp: this.xp, level: this.level,
      toolTier: this.toolTier, stats: this.stats, kinds: this.kinds, questsDone: this.questsDone,
      achievements: this.achievements, houseLevel: this.houseLevel, houseStyle: this.houseStyle,
      parcelsBought: this.parcelsBought, playSeconds: this.playSeconds, selected: this.selected,
      vehicles: this.vehicles, friends: this.friends, orders: this.orders,
    };
  }
  load(d) {
    this.reset();
    Object.assign(this, d);
    this.toolTier = { hoe: 0, can: 0, seed: 0, hand: 0, fert: 0, clear: 0, ...(d.toolTier || {}) };
    this.kinds = { crop: {}, flower: {}, fish: {}, animal: {}, tree: {}, product: {}, ...(d.kinds || {}) };
    this._readyNotified = new Set();
    for (const q of QUESTS) if (!this.questsDone[q.id] && this.questValue(q) >= q.n) this._readyNotified.add(q.id);
  }
}

export const P = new PlayerState();
