/* 地面小件:耕地 */
import { Model, shade } from '../gfx/builder.js';
import { registerModels } from '../gfx/instances.js';
import { hash2 } from '../core/util.js';

registerModels('ground', (id) => {
  const m = new Model();
  if (id === 'soil') {
    m.box(1.0, 0.06, 1.0, { c: 0x5e3b22, c2: 0x6c4529 });
    // 起垄:四条圆润的土垄(半埋圆柱)
    for (let k = 0; k < 4; k++) {
      m.cyl(0.118, 0.118, 0.94, { p: [-0.345 + k * 0.23, 0.055, 0], r: [Math.PI / 2, 0, 0], mid: true, c: 0x835531, c2: 0x9a683e, seg: 8, jit: 0.008, seed: k, ao: 0.1 });
    }
    // 土块
    for (let k = 0; k < 9; k++) m.ico(0.035 + hash2(k, 7) * 0.025, { p: [(hash2(k, 1) - 0.5) * 0.9, 0.11 + hash2(k, 3) * 0.02, (hash2(k, 2) - 0.5) * 0.9], s: [1, 0.6, 1], c: [0x7a4e2c, 0x8e6238, 0x6a4326][k % 3], detail: 0, seed: k });
  }
  return { model: m, mat: 'solid', shadow: false };
});
