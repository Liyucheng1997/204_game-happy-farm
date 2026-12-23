/* ============================================================
   游戏数据定义:作物 / 花 / 树 / 动物 / 鱼 / 装饰 / 地块 / 升级
   时间单位:秒。   name: {zh, en}
   ============================================================ */
const N = (zh, en) => ({ zh, en });

/* 等级经验曲线:升到 lv+1 所需经验 */
export const xpNeed = (lv) => Math.round(30 * Math.pow(lv, 1.55) + 10);
export const MAX_LEVEL = 50;

export const WET_TIME = 150;   // 浇水后保湿秒数
export const START_COINS = 150;

/* ---------- 作物 (id 需与 models/crops.js 一致) ---------- */
export const CROPS = {
  radish:     { name: N('萝卜', 'Radish'),        level: 1,  cost: 4,   sell: 11,   xp: 2,   grow: 30,  color: '#e0344d' },
  carrot:     { name: N('胡萝卜', 'Carrot'),      level: 1,  cost: 7,   sell: 19,   xp: 3,   grow: 45,  color: '#f08a24' },
  lettuce:    { name: N('生菜', 'Lettuce'),       level: 2,  cost: 10,  sell: 28,   xp: 4,   grow: 60,  color: '#8cd05a' },
  wheat:      { name: N('小麦', 'Wheat'),         level: 3,  cost: 14,  sell: 38,   xp: 5,   grow: 75,  color: '#e6b83a' },
  potato:     { name: N('土豆', 'Potato'),        level: 4,  cost: 22,  sell: 62,   xp: 8,   grow: 100, color: '#c99a55' },
  cabbage:    { name: N('卷心菜', 'Cabbage'),     level: 5,  cost: 30,  sell: 85,   xp: 11,  grow: 130, color: '#9fd6a0' },
  strawberry: { name: N('草莓', 'Strawberry'),    level: 6,  cost: 45,  sell: 75,   xp: 9,   grow: 120, regrow: 80,  color: '#e0243a' },
  tomato:     { name: N('番茄', 'Tomato'),        level: 7,  cost: 60,  sell: 105,  xp: 13,  grow: 150, regrow: 100, color: '#e63a2e' },
  corn:       { name: N('玉米', 'Corn'),          level: 8,  cost: 75,  sell: 215,  xp: 26,  grow: 200, color: '#f6d640' },
  eggplant:   { name: N('茄子', 'Eggplant'),      level: 9,  cost: 95,  sell: 275,  xp: 34,  grow: 240, color: '#7a3aa8' },
  chili:      { name: N('辣椒', 'Chili'),         level: 10, cost: 120, sell: 185,  xp: 22,  grow: 240, regrow: 150, color: '#d8221f' },
  pumpkin:    { name: N('南瓜', 'Pumpkin'),       level: 11, cost: 150, sell: 470,  xp: 56,  grow: 320, color: '#f08a1e' },
  watermelon: { name: N('西瓜', 'Watermelon'),    level: 13, cost: 210, sell: 690,  xp: 82,  grow: 420, color: '#3f9a4a' },
  grape:      { name: N('葡萄', 'Grapes'),        level: 15, cost: 270, sell: 380,  xp: 45,  grow: 480, regrow: 240, color: '#8a3fb0' },
  pineapple:  { name: N('菠萝', 'Pineapple'),     level: 17, cost: 400, sell: 1300, xp: 150, grow: 600, color: '#f2b530' },
  blueberry:  { name: N('蓝莓', 'Blueberry'),     level: 19, cost: 480, sell: 640,  xp: 76,  grow: 540, regrow: 300, color: '#4a5cb8' },
};

/* ---------- 花 ---------- */
export const FLOWERS = {
  tulip:     { name: N('郁金香', 'Tulip'),     level: 2,  cost: 12,  sell: 34,  xp: 4,  grow: 60,  regrow: 50,  color: '#e8323c' },
  daisy:     { name: N('雏菊', 'Daisy'),       level: 3,  cost: 16,  sell: 46,  xp: 5,  grow: 70,  regrow: 55,  color: '#ffffff' },
  sunflower: { name: N('向日葵', 'Sunflower'), level: 5,  cost: 35,  sell: 100, xp: 12, grow: 130, regrow: 90,  color: '#ffc81e' },
  rose:      { name: N('玫瑰', 'Rose'),        level: 7,  cost: 55,  sell: 150, xp: 18, grow: 170, regrow: 110, color: '#d81e3c' },
  lavender:  { name: N('薰衣草', 'Lavender'),  level: 9,  cost: 80,  sell: 220, xp: 26, grow: 210, regrow: 130, color: '#8a5cd0' },
  lily:      { name: N('百合', 'Lily'),        level: 12, cost: 120, sell: 340, xp: 40, grow: 260, regrow: 160, color: '#ff8fb8' },
  cosmos:    { name: N('波斯菊', 'Cosmos'),    level: 14, cost: 160, sell: 440, xp: 52, grow: 300, regrow: 180, color: '#ff5c9a' },
  hydrangea: { name: N('绣球花', 'Hydrangea'), level: 16, cost: 220, sell: 620, xp: 74, grow: 380, regrow: 220, color: '#5a86e8' },
};

/* 当季作物:长得快 20%,售价高 15%。温室附近全年算当季 */
const IN_SEASON = {
  spring: ['radish', 'lettuce', 'potato', 'cabbage', 'strawberry', 'tulip', 'daisy', 'lily'],
  summer: ['tomato', 'corn', 'chili', 'watermelon', 'blueberry', 'pineapple', 'sunflower', 'lavender', 'hydrangea'],
  autumn: ['pumpkin', 'eggplant', 'grape', 'wheat', 'carrot', 'rose', 'cosmos'],
  winter: ['cabbage', 'carrot', 'radish', 'wheat', 'potato'],
};
for (const [s, ids] of Object.entries(IN_SEASON)) for (const id of ids) { const d = CROPS[id] || FLOWERS[id]; (d.season ||= []).push(s); }
export const SEASON_GROW = 1.2, SEASON_SELL = 1.15;
/* 能长成巨型的作物(3×3 全部成熟时有几率合体):模型放大倍数 */
export const GIANT = { pumpkin: 3.5, watermelon: 3.4, cabbage: 4.2, radish: 5.2, lettuce: 4.6, pineapple: 3.0, strawberry: 5.0, carrot: 4.2 };

/* ---------- 树:grow=长成树需要的秒数;fruit=结果间隔;ornamental=观赏树(不结果) ---------- */
export const TREES = {
  apple:   { name: N('苹果树', 'Apple Tree'),   level: 4,  cost: 90,   sell: 70,  xp: 9,  grow: 240, fruit: 120, color: '#e0282e', fruitName: N('苹果', 'Apple') },
  orange:  { name: N('橘子树', 'Orange Tree'),  level: 6,  cost: 140,  sell: 100, xp: 13, grow: 300, fruit: 140, color: '#f58a1c', fruitName: N('橘子', 'Orange') },
  pear:    { name: N('梨树', 'Pear Tree'),      level: 8,  cost: 200,  sell: 145, xp: 19, grow: 340, fruit: 160, color: '#c8d44a', fruitName: N('梨', 'Pear') },
  peach:   { name: N('桃树', 'Peach Tree'),     level: 10, cost: 280,  sell: 210, xp: 28, grow: 380, fruit: 180, color: '#f59a7a', fruitName: N('桃子', 'Peach') },
  cherry:  { name: N('樱桃树', 'Cherry Tree'),  level: 12, cost: 380,  sell: 300, xp: 40, grow: 420, fruit: 200, color: '#b0102a', fruitName: N('樱桃', 'Cherry') },
  lemon:   { name: N('柠檬树', 'Lemon Tree'),   level: 14, cost: 500,  sell: 390, xp: 52, grow: 460, fruit: 220, color: '#f8e02a', fruitName: N('柠檬', 'Lemon') },
  coconut: { name: N('椰子树', 'Coconut Palm'), level: 18, cost: 800,  sell: 640, xp: 84, grow: 560, fruit: 260, color: '#7a5a2a', fruitName: N('椰子', 'Coconut') },
  oak:     { name: N('橡树', 'Oak'),            level: 3,  cost: 60,   ornamental: true, grow: 180, color: '#3d8a3a' },
  pine:    { name: N('松树', 'Pine'),           level: 3,  cost: 60,   ornamental: true, grow: 180, color: '#2f7a3e' },
  birch:   { name: N('白桦', 'Birch'),          level: 6,  cost: 90,   ornamental: true, grow: 200, color: '#ece8dc' },
  maple:   { name: N('枫树', 'Maple'),          level: 9,  cost: 130,  ornamental: true, grow: 220, color: '#d84a20' },
  sakura:  { name: N('樱花树', 'Sakura'),       level: 13, cost: 220,  ornamental: true, grow: 260, color: '#f288ac' },
};

/* ---------- 动物:grow=幼崽长大秒数;product 产出;feedDur 一次喂食可维持秒数 ---------- */
export const ANIMALS = {
  chicken: { name: N('母鸡', 'Chicken'),  level: 2,  cost: 120,  grow: 60,  product: { name: N('鸡蛋', 'Egg'),       sell: 16,  xp: 3,  time: 45,  icon: 'egg' },   feedCost: 2,  feedDur: 150, variants: 2 },
  duck:    { name: N('鸭子', 'Duck'),      level: 4,  cost: 190,  grow: 70,  product: { name: N('鸭蛋', 'Duck Egg'),  sell: 24,  xp: 4,  time: 55,  icon: 'egg' },   feedCost: 3,  feedDur: 150, variants: 2 },
  rabbit:  { name: N('兔子', 'Rabbit'),    level: 5,  cost: 260,  grow: 80,  product: { name: N('兔毛', 'Rabbit Fur'), sell: 38, xp: 5,  time: 70,  icon: 'wool' },  feedCost: 3,  feedDur: 160, variants: 3 },
  sheep:   { name: N('绵羊', 'Sheep'),     level: 7,  cost: 520,  grow: 100, product: { name: N('羊毛', 'Wool'),       sell: 78,  xp: 9,  time: 100, icon: 'wool' },  feedCost: 5,  feedDur: 180, variants: 1 },
  pig:     { name: N('小猪', 'Pig'),       level: 9,  cost: 820,  grow: 120, product: { name: N('松露', 'Truffle'),    sell: 130, xp: 14, time: 130, icon: 'truffle' }, feedCost: 7,  feedDur: 200, variants: 1 },
  cow:     { name: N('奶牛', 'Cow'),       level: 11, cost: 1250, grow: 150, product: { name: N('牛奶', 'Milk'),       sell: 165, xp: 20, time: 150, icon: 'milk' },  feedCost: 10, feedDur: 220, variants: 2 },
  goat:    { name: N('山羊', 'Goat'),      level: 13, cost: 1050, grow: 130, product: { name: N('羊奶', 'Goat Milk'),  sell: 150, xp: 18, time: 140, icon: 'milk' },  feedCost: 9,  feedDur: 210, variants: 2 },
  alpaca:  { name: N('羊驼', 'Alpaca'),    level: 16, cost: 2400, grow: 170, product: { name: N('羊驼绒', 'Alpaca Fiber'), sell: 290, xp: 34, time: 200, icon: 'wool' }, feedCost: 14, feedDur: 240, variants: 3 },
  dog:     { name: N('小狗', 'Dog'),       level: 3,  cost: 400,  grow: 60,  pet: true, variants: 2 },
  cat:     { name: N('小猫', 'Cat'),       level: 3,  cost: 400,  grow: 60,  pet: true, variants: 4 },
};
export const ANIMAL_CAP = 60;

/* ---------- 鱼 ---------- */
export const FISH = {
  goldfish:  { name: N('金鱼', 'Goldfish'),      level: 3,  cost: 30,   sell: 62,   xp: 6,   grow: 120, rarity: 1, difficulty: 0.25 },
  crucian:   { name: N('鲫鱼', 'Crucian Carp'),  level: 3,  cost: 40,   sell: 84,   xp: 8,   grow: 150, rarity: 1, difficulty: 0.3 },
  grasscarp: { name: N('草鱼', 'Grass Carp'),    level: 5,  cost: 90,   sell: 175,  xp: 16,  grow: 200, rarity: 2, difficulty: 0.4 },
  koi:       { name: N('锦鲤', 'Koi'),           level: 6,  cost: 130,  sell: 270,  xp: 24,  grow: 240, rarity: 2, difficulty: 0.45 },
  bass:      { name: N('鲈鱼', 'Bass'),          level: 8,  cost: 170,  sell: 350,  xp: 32,  grow: 280, rarity: 2, difficulty: 0.5 },
  trout:     { name: N('虹鳟', 'Rainbow Trout'), level: 10, cost: 230,  sell: 480,  xp: 44,  grow: 320, rarity: 3, difficulty: 0.55 },
  catfish:   { name: N('鲶鱼', 'Catfish'),       level: 12, cost: 290,  sell: 640,  xp: 58,  grow: 360, rarity: 3, difficulty: 0.62 },
  sturgeon:  { name: N('鲟鱼', 'Sturgeon'),      level: 16, cost: 720,  sell: 1500, xp: 120, grow: 500, rarity: 4, difficulty: 0.72 },
  arowana:   { name: N('龙鱼', 'Arowana'),       level: 20, cost: 2000, sell: 4800, xp: 300, grow: 700, rarity: 5, difficulty: 0.85 },
};

/* 池塘:w×d 占地,cap 容量 */
export const PONDS = {
  pond_s: { name: N('小池塘', 'Small Pond'),  level: 3,  cost: 250,  w: 3, d: 3, cap: 4 },
  pond_m: { name: N('中池塘', 'Pond'),        level: 8,  cost: 900,  w: 4, d: 4, cap: 8 },
  pond_l: { name: N('大池塘', 'Large Pond'),  level: 14, cost: 2600, w: 6, d: 5, cap: 14 },
};

/* ---------- 装饰 / 建筑 / 功能物件 ----------
   cat: fence 围栏 | floor 地面 | building 建筑 | deco 装饰 | func 功能
   w×d 占地;block 是否阻挡行走;auto 围栏类自动连接 */
const D = (id, cat, zh, en, level, cost, w, d, extra = {}) => ({ id, cat, name: N(zh, en), level, cost, w, d, block: true, ...extra });
export const DECOR = {};
[
  // 围栏
  D('fence_wood',   'fence', '木栅栏', 'Wooden Fence', 1, 8, 1, 1, { auto: true }),
  D('fence_picket', 'fence', '白篱笆', 'Picket Fence', 2, 12, 1, 1, { auto: true }),
  D('hedge',        'fence', '绿篱', 'Hedge', 3, 15, 1, 1, { auto: true }),
  D('fence_stone',  'fence', '石墙', 'Stone Wall', 4, 22, 1, 1, { auto: true }),
  D('fence_iron',   'fence', '铁艺围栏', 'Iron Fence', 8, 34, 1, 1, { auto: true }),
  D('gate_wood',    'fence', '木门', 'Wooden Gate', 1, 20, 1, 1, { auto: 'gate', block: false }),
  // 地面
  D('path_dirt',    'floor', '泥土小路', 'Dirt Path', 1, 2, 1, 1, { block: false }),
  D('path_lawn',    'floor', '修剪草坪', 'Mown Lawn', 2, 2, 1, 1, { block: false }),
  D('path_gravel',  'floor', '碎石路', 'Gravel Path', 2, 3, 1, 1, { block: false }),
  D('path_wood',    'floor', '木板路', 'Plank Path', 3, 6, 1, 1, { block: false }),
  D('path_cobble',  'floor', '鹅卵石路', 'Cobblestone', 3, 5, 1, 1, { block: false }),
  D('path_stone',   'floor', '石板路', 'Stone Tiles', 4, 6, 1, 1, { block: false }),
  D('path_sand',    'floor', '沙地', 'Sand', 5, 3, 1, 1, { block: false }),
  D('path_brick',   'floor', '红砖路', 'Brick Path', 6, 8, 1, 1, { block: false }),
  // 建筑
  D('doghouse',  'building', '狗屋', 'Doghouse', 3, 150, 1, 1),
  D('coop',      'building', '鸡舍', 'Chicken Coop', 3, 320, 2, 2),
  D('shed',      'building', '工具棚', 'Tool Shed', 4, 420, 2, 2),
  D('stall',     'building', '集市摊位', 'Market Stall', 5, 650, 2, 1),
  D('silo',      'building', '粮仓', 'Silo', 6, 900, 2, 2),
  D('well',      'building', '水井', 'Well', 2, 220, 1, 1),
  D('barn',      'building', '红色谷仓', 'Red Barn', 8, 1800, 4, 3),
  D('gazebo',    'building', '凉亭', 'Gazebo', 9, 2000, 3, 3),
  D('windmill',  'building', '风车', 'Windmill', 10, 3000, 3, 3),
  D('greenhouse','building', '温室', 'Greenhouse', 12, 3600, 4, 3),
  // 装饰
  D('haybale',   'deco', '干草垛', 'Hay Bale', 1, 30, 1, 1),
  D('barrel',    'deco', '木桶', 'Barrel', 1, 22, 1, 1),
  D('crates',    'deco', '木箱', 'Crates', 1, 28, 1, 1),
  D('sign',      'deco', '木牌', 'Signpost', 1, 16, 1, 1),
  D('mailbox',   'deco', '邮箱', 'Mailbox', 1, 40, 1, 1),
  D('scarecrow', 'deco', '稻草人', 'Scarecrow', 2, 110, 1, 1),
  D('lamp_post', 'deco', '路灯', 'Lamp Post', 2, 60, 1, 1, { light: true }),
  D('bench',     'deco', '长椅', 'Bench', 2, 70, 2, 1),
  D('planter',   'deco', '花箱', 'Flower Box', 2, 45, 1, 1),
  D('gnome',     'deco', '花园地精', 'Garden Gnome', 3, 90, 1, 1),
  D('wheelbarrow','deco','手推车', 'Wheelbarrow', 3, 75, 1, 1),
  D('picnic',    'deco', '野餐桌', 'Picnic Table', 3, 140, 2, 2),
  D('birdhouse', 'deco', '鸟屋', 'Birdhouse', 3, 85, 1, 1),
  D('campfire',  'deco', '篝火', 'Campfire', 4, 110, 1, 1, { light: true, fire: true }),
  D('lantern',   'deco', '石灯笼', 'Stone Lantern', 4, 130, 1, 1, { light: true }),
  D('birdbath',  'deco', '鸟浴盆', 'Bird Bath', 4, 180, 1, 1),
  D('tent',      'deco', '露营帐篷', 'Camping Tent', 5, 280, 2, 2),
  D('swing',     'deco', '秋千', 'Swing Set', 5, 380, 3, 2),
  D('pinwheel',  'deco', '彩色风车', 'Pinwheel', 5, 60, 1, 1),
  D('rockery',   'deco', '假山', 'Rock Garden', 6, 260, 2, 2),
  D('parasol',   'deco', '遮阳伞桌', 'Parasol Table', 6, 320, 2, 2),
  D('arch',      'deco', '玫瑰拱门', 'Rose Arch', 7, 360, 1, 1, { block: false }),
  D('statue',    'deco', '石像', 'Stone Statue', 8, 700, 1, 1),
  D('fountain',  'deco', '喷泉', 'Fountain', 9, 1500, 3, 3, { fx: 'fountain' }),
  D('snowman',   'deco', '雪人', 'Snowman', 3, 90, 1, 1),
  D('lights',    'deco', '彩灯柱', 'String Lights', 5, 90, 1, 1, { light: true }),
  D('xmastree',  'deco', '圣诞树', 'Holiday Tree', 6, 420, 2, 2, { light: true }),
  D('firework',  'deco', '烟花筒', 'Firework Box', 4, 60, 1, 1),
  // 功能
  D('sprinkler', 'func', '洒水器', 'Sprinkler', 4, 160, 1, 1, { radius: 2 }),
  D('beehive',   'func', '蜂箱', 'Beehive', 5, 240, 1, 1, { product: { name: N('蜂蜜', 'Honey'), sell: 90, xp: 10, time: 110 } }),
  D('sprinkler2','func', '高级洒水器', 'Super Sprinkler', 10, 700, 1, 1, { radius: 3 }),
].forEach((d) => (DECOR[d.id] = d));
export const DECOR_CATS = ['fence', 'floor', 'building', 'deco', 'func'];
export const CAT_NAMES = {
  fence: N('围栏', 'Fences'), floor: N('地面', 'Paths'), building: N('建筑', 'Buildings'),
  deco: N('装饰', 'Decor'), func: N('功能', 'Utility'), pond: N('池塘', 'Ponds'),
};

/* ---------- 房屋 ---------- */
export const HOUSE_LEVELS = [
  { level: 1, w: 4, d: 3, room: [6, 6], cost: 0,     needLevel: 1 },
  { level: 2, w: 5, d: 3, room: [8, 7], cost: 1500,  needLevel: 8 },
  { level: 3, w: 6, d: 4, room: [10, 8], cost: 8000, needLevel: 16 },
];
export const WALL_COLORS = [0xf3e4c6, 0xf6d6d0, 0xd5e8f0, 0xe0efc8, 0xf5f0e8, 0xd9c4a8, 0xe8d6f0, 0xffe7a8];
export const ROOF_COLORS = [0xc8482e, 0x3a6ea8, 0x4a8a4a, 0x7a4a34, 0x5a5a6a, 0xd8892e, 0x8a3a6a, 0x2e2e38];

/* ---------- 工具升级(区域大小) ---------- */
export const TOOL_TIERS = [1, 3, 5];   // 作用范围边长
export const TOOL_UPGRADES = {
  hoe:    { name: N('锄头', 'Hoe'),        costs: [0, 1200, 9000],  levels: [1, 6, 15] },
  can:    { name: N('水壶', 'Watering Can'), costs: [0, 1000, 8000], levels: [1, 5, 14] },
  seed:   { name: N('播种袋', 'Seed Bag'),  costs: [0, 1500, 10000], levels: [1, 7, 16] },
  hand:   { name: N('收获手套', 'Harvest Gloves'), costs: [0, 1800, 12000], levels: [1, 8, 17] },
  fert:   { name: N('肥料桶', 'Fertilizer'), costs: [0, 1400, 9500], levels: [1, 6, 15] },
  clear:  { name: N('开荒工具', 'Clearing Tool'), costs: [0, 1600, 11000], levels: [1, 7, 16] },
};
export const FERT_COST = 6;

/* ---------- 荒地物件(开荒工具清除) ---------- */
export const WILD = {
  grass:  { hits: 1, tool: 'scythe', coins: 1, xp: 1 },
  bush:   { hits: 1, tool: 'scythe', coins: 3, xp: 2 },
  flowers:{ hits: 1, tool: 'scythe', coins: 2, xp: 1 },
  fern:   { hits: 1, tool: 'scythe', coins: 2, xp: 1 },
  rock:   { hits: 2, tool: 'pickaxe', coins: 6, xp: 3 },
  boulder:{ hits: 4, tool: 'pickaxe', coins: 18, xp: 8 },
  stump:  { hits: 3, tool: 'axe', coins: 8, xp: 4 },
  log:    { hits: 2, tool: 'axe', coins: 6, xp: 3 },
  tree:   { hits: 5, tool: 'axe', coins: 20, xp: 10 },
  pinetree:{ hits: 5, tool: 'axe', coins: 20, xp: 10 },
  mushroom:{ hits: 1, tool: 'hand', coins: 25, xp: 4 },
};

/* ---------- 地块(5×5 个 8×8) ---------- */
export const PARCEL = 8;
export const PARCELS_N = 5;
export const GRID = PARCEL * PARCELS_N;            // 40
export const HOME_PARCEL = [2, 2];
export const PARCEL_TYPES = {
  home:   N('家园', 'Homestead'),
  meadow: N('草甸', 'Meadow'),
  forest: N('森林', 'Forest'),
  rocky:  N('岩地', 'Rocky Field'),
  lake:   N('湖畔', 'Lakeside'),
  orchard:N('果园地', 'Orchard Land'),
  flowers:N('花海', 'Flower Field'),
};
/* [列, 行] -> 类型(固定布局) */
export const PARCEL_MAP = [
  ['forest', 'forest', 'rocky',  'forest', 'meadow'],
  ['forest', 'orchard','meadow', 'flowers','forest'],
  ['meadow', 'meadow', 'home',   'meadow', 'lake'],
  ['rocky',  'meadow', 'flowers','orchard','forest'],
  ['lake',   'meadow', 'meadow', 'forest', 'rocky'],
];
export const parcelCost = (bought) => Math.round((260 * Math.pow(1.62, bought)) / 10) * 10;
export const parcelLevel = (bought) => Math.min(30, 2 + bought * 2);


/* ---------- 任务(引导 + 长期目标) ---------- */
// type: till / plant / water / harvest / clear / coins / level / animal / product / fish / catch / place / buyland / pond / house
export const QUESTS = [
  { id: 'q_till',     type: 'till',    n: 6,  reward: { coins: 40,  xp: 15 },  name: N('翻土', 'Till the Soil'),        desc: N('用锄头开垦 6 块土地', 'Till 6 tiles with the hoe') },
  { id: 'q_plant',    type: 'plant',   n: 6,  reward: { coins: 40,  xp: 15 },  name: N('播种', 'Sow Seeds'),            desc: N('种下 6 株作物', 'Plant 6 crops') },
  { id: 'q_water',    type: 'water',   n: 6,  reward: { coins: 40,  xp: 20 },  name: N('浇水', 'Water Them'),           desc: N('给作物浇水 6 次', 'Water plants 6 times') },
  { id: 'q_harvest',  type: 'harvest', n: 8,  reward: { coins: 80,  xp: 30 },  name: N('第一次收获', 'First Harvest'),   desc: N('收获 8 株作物', 'Harvest 8 crops') },
  { id: 'q_clear',    type: 'clear',   n: 8,  reward: { coins: 60,  xp: 25 },  name: N('清理荒地', 'Clear the Land'),    desc: N('用开荒工具清理 8 处杂物', 'Clear 8 obstacles') },
  { id: 'q_place',    type: 'place',   n: 5,  reward: { coins: 80,  xp: 30 },  name: N('小小装饰', 'A Bit of Decor'),   desc: N('摆放 5 件装饰', 'Place 5 decorations') },
  { id: 'q_lv3',      type: 'level',   n: 3,  reward: { coins: 150, xp: 0 },   name: N('农场新手', 'Farm Newbie'),      desc: N('达到 3 级', 'Reach level 3') },
  { id: 'q_chicken',  type: 'animal',  n: 2,  reward: { coins: 120, xp: 40 },  name: N('养鸡', 'Raise Chickens'),       desc: N('拥有 2 只动物', 'Own 2 animals') },
  { id: 'q_product',  type: 'product', n: 5,  reward: { coins: 120, xp: 40 },  name: N('畜牧收入', 'Animal Products'),  desc: N('收集 5 份动物产品', 'Collect 5 animal products') },
  { id: 'q_flower',   type: 'plantFlower', n: 6, reward: { coins: 150, xp: 50 }, name: N('花园梦', 'Garden Dream'),     desc: N('种下 6 朵花', 'Plant 6 flowers') },
  { id: 'q_tree',     type: 'plantTree', n: 2, reward: { coins: 200, xp: 60 },  name: N('植树造林', 'Plant Trees'),      desc: N('种下 2 棵树', 'Plant 2 trees') },
  { id: 'q_pond',     type: 'pond',    n: 1,  reward: { coins: 200, xp: 70 },  name: N('挖个池塘', 'Build a Pond'),     desc: N('建造 1 个池塘', 'Build 1 pond') },
  { id: 'q_fishstock',type: 'stock',   n: 3,  reward: { coins: 200, xp: 70 },  name: N('放养鱼苗', 'Stock the Pond'),   desc: N('放养 3 条鱼', 'Stock 3 fish') },
  { id: 'q_catch',    type: 'catch',   n: 5,  reward: { coins: 300, xp: 90 },  name: N('钓鱼达人', 'Angler'),           desc: N('钓到 5 条鱼', 'Catch 5 fish') },
  { id: 'q_land',     type: 'buyland', n: 1,  reward: { coins: 300, xp: 100 }, name: N('扩张领地', 'Expand'),          desc: N('开垦 1 块新土地', 'Buy 1 new land parcel') },
  { id: 'q_order',    type: 'orders',  n: 2,  reward: { coins: 260, xp: 80 },  name: N('邻里往来', 'Good Neighbors'),   desc: N('完成 2 份村民订单', 'Fulfil 2 villager orders') },
  { id: 'q_fly',      type: 'fly',     n: 1,  reward: { coins: 300, xp: 100 }, name: N('飞上天空', 'Take to the Sky'),  desc: N('在商店买下热气球并升空', 'Buy the balloon and fly') },
  { id: 'q_drive',    type: 'drive',   n: 1,  reward: { coins: 400, xp: 120 }, name: N('农机上路', 'Heavy Machinery'),  desc: N('在商店买下拖拉机并开起来', 'Buy the tractor and drive it') },
  { id: 'q_lv8',      type: 'level',   n: 8,  reward: { coins: 600, xp: 0 },   name: N('小有名气', 'Rising Farmer'),    desc: N('达到 8 级', 'Reach level 8') },
  { id: 'q_house',    type: 'house',   n: 2,  reward: { coins: 500, xp: 150 }, name: N('升级住宅', 'Bigger House'),     desc: N('把房子升级到 2 级', 'Upgrade the house to level 2') },
  { id: 'q_furn',     type: 'furniture', n: 10, reward: { coins: 500, xp: 150 }, name: N('温馨小家', 'Cozy Home'),     desc: N('在房子里摆放 10 件家具', 'Place 10 furniture pieces at home') },
  { id: 'q_harvest2', type: 'harvest', n: 150, reward: { coins: 800, xp: 250 }, name: N('丰收季', 'Bountiful Season'), desc: N('累计收获 150 株作物', 'Harvest 150 crops in total') },
  { id: 'q_lv15',     type: 'level',   n: 15, reward: { coins: 2000, xp: 0 },  name: N('农场主', 'Farm Owner'),         desc: N('达到 15 级', 'Reach level 15') },
  { id: 'q_land3',    type: 'buyland', n: 4,  reward: { coins: 1500, xp: 300 }, name: N('地产大亨', 'Land Baron'),     desc: N('累计开垦 4 块土地', 'Own 4 purchased parcels') },
  { id: 'q_animal10', type: 'animal',  n: 10, reward: { coins: 1800, xp: 350 }, name: N('牧场主', 'Rancher'),          desc: N('拥有 10 只动物', 'Own 10 animals') },
  { id: 'q_catch2',   type: 'catch',   n: 40, reward: { coins: 2500, xp: 400 }, name: N('垂钓大师', 'Master Angler'),  desc: N('累计钓到 40 条鱼', 'Catch 40 fish in total') },
  { id: 'q_lv25',     type: 'level',   n: 25, reward: { coins: 8000, xp: 0 },  name: N('传奇农场', 'Legendary Farm'),   desc: N('达到 25 级', 'Reach level 25') },
];

/* ---------- 成就(对应 Steam 成就 API 名称) ---------- */
export const ACHIEVEMENTS = [
  { id: 'ACH_FIRST_HARVEST', name: N('第一桶金', 'First Harvest'),  desc: N('收获第一株作物', 'Harvest your first crop'), stat: 'harvest', n: 1 },
  { id: 'ACH_HARVEST_100',   name: N('勤劳的农夫', 'Hard Worker'),   desc: N('累计收获 100 株作物', 'Harvest 100 crops'), stat: 'harvest', n: 100 },
  { id: 'ACH_HARVEST_1000',  name: N('丰收之王', 'Harvest King'),    desc: N('累计收获 1000 株作物', 'Harvest 1000 crops'), stat: 'harvest', n: 1000 },
  { id: 'ACH_LEVEL_10',      name: N('渐入佳境', 'Getting There'),   desc: N('达到 10 级', 'Reach level 10'), stat: 'level', n: 10 },
  { id: 'ACH_LEVEL_25',      name: N('资深农场主', 'Veteran'),       desc: N('达到 25 级', 'Reach level 25'), stat: 'level', n: 25 },
  { id: 'ACH_LEVEL_50',      name: N('农场传说', 'Farm Legend'),     desc: N('达到 50 级', 'Reach level 50'), stat: 'level', n: 50 },
  { id: 'ACH_RICH_10K',      name: N('小富即安', 'Comfortable'),     desc: N('金币达到 10,000', 'Hold 10,000 coins'), stat: 'coins', n: 10000 },
  { id: 'ACH_RICH_1M',       name: N('百万富翁', 'Millionaire'),     desc: N('金币达到 1,000,000', 'Hold 1,000,000 coins'), stat: 'coins', n: 1000000 },
  { id: 'ACH_LAND_5',        name: N('扩张领地', 'Expansion'),       desc: N('拥有 5 块开垦地', 'Own 5 purchased parcels'), stat: 'parcels', n: 5 },
  { id: 'ACH_LAND_ALL',      name: N('全境尽收', 'Owner of All'),    desc: N('拥有整片土地', 'Own the whole valley'), stat: 'parcels', n: 24 },
  { id: 'ACH_ANIMALS_10',    name: N('热闹牧场', 'Busy Ranch'),      desc: N('同时拥有 10 只动物', 'Own 10 animals'), stat: 'animals', n: 10 },
  { id: 'ACH_ANIMALS_ALL',   name: N('动物园长', 'Zookeeper'),       desc: N('养过所有种类的动物', 'Own every animal species'), stat: 'animalKinds', n: 10 },
  { id: 'ACH_CATCH_1',       name: N('开竿', 'First Catch'),         desc: N('钓到第一条鱼', 'Catch your first fish'), stat: 'catch', n: 1 },
  { id: 'ACH_CATCH_100',     name: N('渔夫', 'Fisherman'),          desc: N('累计钓到 100 条鱼', 'Catch 100 fish'), stat: 'catch', n: 100 },
  { id: 'ACH_FISH_ALL',      name: N('鱼类图鉴', 'Fish Album'),      desc: N('收集全部鱼种', 'Catch every fish species'), stat: 'fishKinds', n: 9 },
  { id: 'ACH_CROP_ALL',      name: N('作物图鉴', 'Crop Album'),      desc: N('收获全部作物', 'Harvest every crop'), stat: 'cropKinds', n: 16 },
  { id: 'ACH_FLOWER_ALL',    name: N('花之国度', 'Flower Kingdom'),  desc: N('收集全部花卉', 'Harvest every flower'), stat: 'flowerKinds', n: 8 },
  { id: 'ACH_TREE_20',       name: N('森林守护者', 'Forest Keeper'), desc: N('种植 20 棵树', 'Plant 20 trees'), stat: 'trees', n: 20 },
  { id: 'ACH_HOUSE_3',       name: N('豪华庄园', 'Manor'),           desc: N('房子升级到 3 级', 'Upgrade the house to level 3'), stat: 'house', n: 3 },
  { id: 'ACH_FURNITURE_30',  name: N('室内设计师', 'Interior Designer'), desc: N('摆放 30 件家具', 'Place 30 furniture pieces'), stat: 'furniture', n: 30 },
  { id: 'ACH_DECOR_100',     name: N('景观设计师', 'Landscaper'),    desc: N('摆放 100 件装饰', 'Place 100 decorations'), stat: 'decor', n: 100 },
  { id: 'ACH_QUESTS_10',     name: N('任务达人', 'Quest Hunter'),    desc: N('完成 10 个任务', 'Complete 10 quests'), stat: 'quests', n: 10 },
  { id: 'ACH_RAIN',          name: N('喜雨', 'Blessed Rain'),        desc: N('在雨天收获作物', 'Harvest during rain'), stat: 'rainHarvest', n: 1 },
  { id: 'ACH_GIANT',         name: N('天选瓜王', 'Giant Harvest'),   desc: N('收获一株巨型作物', 'Harvest a giant crop'), stat: 'giant', n: 1 },
  { id: 'ACH_FLY',           name: N('山谷之上', 'Above the Valley'), desc: N('乘热气球升空', 'Fly the hot-air balloon'), stat: 'fly', n: 1 },
  { id: 'ACH_ORDERS_20',     name: N('村里红人', 'Village Favorite'), desc: N('完成 20 份村民订单', 'Fulfil 20 orders'), stat: 'orders', n: 20 },
  { id: 'ACH_YEAR',          name: N('四季轮回', 'A Full Year'),     desc: N('经历一整年', 'Live through a full year'), stat: 'years', n: 1 },
  { id: 'ACH_SLEEP',         name: N('一夜好眠', 'Good Night'),      desc: N('在自己的床上睡一觉', 'Sleep in your own bed'), stat: 'sleep', n: 1 },
];
