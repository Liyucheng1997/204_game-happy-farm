/* 地面小件:耕地 */
import { Model, shade } from '../gfx/builder.js';
import { registerModels } from '../gfx/instances.js';
import { hash2 } from '../core/util.js';

registerModels('ground', (id) => {
  const m = new Model();
  if (id === 'soil') {
    m.box(1.0, 0.07, 1.0, { c: 0x7a5232, c2: 0x8a5e38 });
    for (let k = 0; k < 4; k++) {
      m.box(0.15, 0.045, 0.92, { p: [-0.33 + k * 0.22, 0.07, 0], c: 0x9a6a3e, c2: 0xb07c4c, jit: 0.006, seed: k });
    }
    // 土块
    for (let k = 0; k < 6; k++) m.ico(0.03, { p: [(hash2(k, 1) - 0.5) * 0.85, 0.11, (hash2(k, 2) - 0.5) * 0.85], s: [1, 0.6, 1], c: 0x82562f, detail: 0 });
  }
  return { model: m, mat: 'solid', shadow: false };
});
