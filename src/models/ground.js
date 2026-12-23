/* 地面小件:耕地 */
import * as THREE from 'three';
import { Model, mix } from '../gfx/builder.js';
import { registerModels } from '../gfx/instances.js';
import { hash2, clamp } from '../core/util.js';

registerModels('ground', (id) => {
  const m = new Model();
  if (id === 'soil') {
    // 起垄:三条松软的土垄(半埋的扁胶囊,细分后抖动),底色由地形着色器涂出
    for (let k = 0; k < 3; k++) {
      const g = new THREE.CapsuleGeometry(0.115, 0.74, 5, 12, 14);
      g.rotateX(Math.PI / 2);
      m.add(g, { p: [-0.32 + k * 0.32, 0.0, 0], s: [1.12, 0.72, 1], jit: 0.016, seed: k + 3, cf: (x, y, z) => mix(0x5a3820, 0x8a5c36, clamp(y * 7 + 0.35 + (hash2(Math.round(x * 60), Math.round(z * 60), 3) - 0.5) * 0.5, 0, 1)) });
    }
    // 土块
    for (let k = 0; k < 9; k++) m.ico(0.035 + hash2(k, 7) * 0.025, { p: [(hash2(k, 1) - 0.5) * 0.9, 0.03 + hash2(k, 3) * 0.03, (hash2(k, 2) - 0.5) * 0.9], s: [1, 0.6, 1], c: [0x7a4e2c, 0x8e6238, 0x6a4326][k % 3], detail: 0, seed: k });
  }
  return { model: m, mat: 'solid', shadow: false };
});
