/* ============================================================
   地形:单张高度场网格(中心细、外围粗),顶点色着色,
   支持挖池塘(碎石雕刻)、远处山脉/湖泊/森林。
   ============================================================ */
import * as THREE from 'three';
import { Model, mix, shade } from './builder.js';
import { registerModels } from './instances.js';
import { fbm, noise2, smooth, lerp, clamp, mulberry32, hash2, TAU } from '../core/util.js';
import { GRID } from '../game/data.js';
import { bindWorld } from './shading.js';

export const HALF = GRID / 2;       // 20
export const EXT = 190;             // 地形半宽
export const LAKE_Y = -0.9;         // 远处大湖水位
export const POND_Y = -0.14;        // 池塘水位

/* 远处村庄的位置(村民从那边来) */
export const VILLAGE = { x: -58, z: -34, r: 15, y: 3.2 };

/* ---- 远景环境高度(不含雕刻) ---- */
function lakeMask(x, z) {
  // 南侧(+z)与部分东侧为湖
  const ang = Math.atan2(z, x);                       // -π..π,+z 方向 = π/2
  let d = Math.abs(ang - Math.PI * 0.55);
  if (d > Math.PI) d = TAU - d;
  const n = fbm(x * 0.03 + 4, z * 0.03 + 9, 3, 7) - 0.5;
  return smooth(1.05 + n * 0.7, 0.35 + n * 0.5, d);
}
export function envHeight(x, z) {
  const dx = Math.max(Math.abs(x) - HALF, 0), dz = Math.max(Math.abs(z) - HALF, 0);
  const e = Math.hypot(dx, dz);
  if (e <= 0) return 0;
  const n1 = fbm(x * 0.045 + 12, z * 0.045 + 3, 4, 1);
  const n2 = fbm(x * 0.015 - 7, z * 0.015 + 21, 4, 2);
  const lm = lakeMask(x, z);
  let h = smooth(0, 6, e) * 0.9;                                  // 田野边缘轻微隆起
  h += smooth(3, 26, e) * (0.9 + n1 * 3.6);                       // 丘陵
  h += smooth(26, 110, e) * (18 + n2 * 46);                       // 远山
  h += (n1 - 0.5) * 1.2 * smooth(2, 12, e);
  // 湖:向下切
  // 山谷里的小村庄:压平一块台地
  const vd = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  h = lerp(h, VILLAGE.y, smooth(VILLAGE.r + 30, VILLAGE.r, vd));
  const lakeE = smooth(3.5, 12, e) * lm;
  h = lerp(h, -6.5 + n1 * 1.2, lakeE * 0.97);
  return h;
}

/* ---- 顶点着色 ---- */
const GRASS_A = new THREE.Color(0x7fae45), GRASS_B = new THREE.Color(0x64973a);
const WILD_A = new THREE.Color(0x688f3c), WILD_B = new THREE.Color(0x527c33);
const FOREST_A = new THREE.Color(0x4f7a34), FOREST_B = new THREE.Color(0x3b642c);
const ROCK = new THREE.Color(0x8b8f95), SNOW = new THREE.Color(0xf2f6fa), SAND = new THREE.Color(0xe6d6a0);
const MUD = new THREE.Color(0x6a5a44), DEEP = new THREE.Color(0x35564f), DIRT = new THREE.Color(0x9a7a50);
const _tmp = new THREE.Color();

/* 坐标轴:中心 0.25 间距,向外指数放大 */
function makeAxis() {
  const pos = [0];
  let x = 0;
  while (x < 24 - 1e-6) { x += 0.25; pos.push(x); }
  let s = 0.5;
  while (x < EXT - 1e-6) { x = Math.min(EXT, x + s); pos.push(x); s *= 1.13; }
  const full = [];
  for (let i = pos.length - 1; i > 0; i--) full.push(-pos[i]);
  for (let i = 0; i < pos.length; i++) full.push(pos[i]);
  return full;
}

export class Terrain {
  constructor(scene) {
    this.scene = scene;
    this.ax = makeAxis();
    this.n = this.ax.length;
    const N = this.n;
    this.H0 = new Float32Array(N * N);
    this.H = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.H0[j * N + i] = envHeight(this.ax[i], this.ax[j]);
    this.H.set(this.H0);
    this.carves = [];
    this._nextCarve = 1;
    this.ownedFn = () => true;
    this.typeFn = () => 'meadow';

    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * N * 3);
    const col = new Float32Array(N * N * 3);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 3;
      pos[k] = this.ax[i]; pos[k + 1] = this.H[j * N + i]; pos[k + 2] = this.ax[j];
    }
    const idx = new Uint32Array((N - 1) * (N - 1) * 6);
    let q = 0;
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo = geo;
    this.buildPaint();
    this.mesh = new THREE.Mesh(geo, this.makeMaterial());
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.recolor();
    geo.computeVertexNormals();
    this.buildHeightTexture();
    this.buildNear();
  }

  /* 世界坐标 -> 网格索引 */
  _idx(v) {
    // 二分查找
    const ax = this.ax;
    let lo = 0, hi = ax.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ax[m] <= v) lo = m; else hi = m; }
    return lo;
  }
  heightAt(x, z) {
    const N = this.n;
    const i = clamp(this._idx(x), 0, N - 2), j = clamp(this._idx(z), 0, N - 2);
    const x0 = this.ax[i], x1 = this.ax[i + 1], z0 = this.ax[j], z1 = this.ax[j + 1];
    const tx = clamp((x - x0) / (x1 - x0), 0, 1), tz = clamp((z - z0) / (z1 - z0), 0, 1);
    const H = this.H;
    return lerp(lerp(H[j * N + i], H[j * N + i + 1], tx), lerp(H[(j + 1) * N + i], H[(j + 1) * N + i + 1], tx), tz);
  }

  /* 池塘雕刻 —— 返回 id */
  carve(cx, cz, rx, rz, depth = 0.55) {
    const c = { id: this._nextCarve++, cx, cz, rx, rz, depth };
    this.carves.push(c);
    this._applyCarves(c);
    return c.id;
  }
  uncarve(id) {
    const i = this.carves.findIndex((c) => c.id === id);
    if (i < 0) return;
    const [c] = this.carves.splice(i, 1);
    this._applyCarves(c);
  }
  static profile(dx, dz, c) {
    const d = Math.hypot(dx / c.rx, dz / c.rz);
    return -c.depth * (1 - smooth(0.5, 1.15, d));
  }
  _applyCarves(c) {
    const N = this.n;
    const pad = 1.4;
    const i0 = clamp(this._idx(c.cx - c.rx - pad), 0, N - 1), i1 = clamp(this._idx(c.cx + c.rx + pad) + 1, 0, N - 1);
    const j0 = clamp(this._idx(c.cz - c.rz - pad), 0, N - 1), j1 = clamp(this._idx(c.cz + c.rz + pad) + 1, 0, N - 1);
    const pos = this.geo.attributes.position;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = this.ax[i], z = this.ax[j];
      let h = this.H0[j * N + i];
      for (const cc of this.carves) {
        if (Math.abs(x - cc.cx) < cc.rx + pad && Math.abs(z - cc.cz) < cc.rz + pad) h += Terrain.profile(x - cc.cx, z - cc.cz, cc);
      }
      this.H[j * N + i] = h;
      pos.setY(j * N + i, h);
    }
    pos.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.recolor(c.cx - c.rx - pad - 1, c.cx + c.rx + pad + 1, c.cz - c.rz - pad - 1, c.cz + c.rz + pad + 1);
  }

  /* 地面遮罩(40×40,线性插值):R 耕地 G 湿润 A 草长;paint:rgb 路面颜色 a 强度。由 World.renderGround 写入 */
  buildPaint() {
    const mk = () => { const t = new THREE.DataTexture(new Uint8Array(GRID * GRID * 4), GRID, GRID, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    this.maskTex = mk(); this.paintTex = mk();
  }
  makeMaterial() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
    m.defines.WORLD_SEASON = ''; m.defines.SEASON_TINT = ''; m.defines.SNOW_AMOUNT = '1.0';
    m.onBeforeCompile = (sh) => {
      bindWorld(sh);
      sh.uniforms.uMask = { value: this.maskTex }; sh.uniforms.uPaint = { value: this.paintTex };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uMask, uPaint;')
        .replace('#include <normal_fragment_maps>', `
        {
          vec3 wp = cameraPosition + (vec4(- vViewPosition, 0.0) * viewMatrix).xyz;
          vec2 q = wp.xz;
          float dist = length(vViewPosition), near_ = 1.0 - smoothstep(30.0, 70.0, dist);
          float inF = step(max(abs(q.x), abs(q.y)), 19.98);
          vec4 mk = texture2D(uMask, (q + 20.0) / 40.0) * inF, pt = texture2D(uPaint, (q + 20.0) / 40.0) * inF;
          float nA = hfNoise(q * 2.6), nB = hfNoise(q * 8.0), nC = hfNoise(q * 25.0), nD = hfNoise(q * 0.11 + 3.0);
          float edge = (nA - 0.5) * 0.30 + (nB - 0.5) * 0.24;
          // 草地底色细节
          diffuseColor.rgb *= mix(1.0, 0.78 + 0.26 * nB + 0.20 * nC, near_) * (0.90 + 0.2 * nD);
          float steep = 1.0 - smoothstep(0.50, 0.74, normalize((vec4(normal, 0.0) * viewMatrix).xyz).y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.155, 0.125) * (0.7 + nA * 0.7), steep * 0.85);
          // 小路
          float pk = smoothstep(0.40, 0.56, pt.a + edge * 0.75);
          vec3 pc = pt.rgb / max(pt.a, 0.05); pc *= pc;
          pc *= 0.72 + 0.34 * nB + 0.26 * nC;
          pc = mix(pc, pc * 1.5, smoothstep(0.80, 0.86, hfNoise(q * 13.0)) * 0.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, pc, pk);
          // 耕地
          float sk = smoothstep(0.38, 0.54, mk.r + edge * 0.62);
          vec3 sc = mix(vec3(0.105, 0.052, 0.024), vec3(0.215, 0.115, 0.055), nB * 0.55 + nC * 0.45);
          float wet = smoothstep(0.1, 0.8, mk.g / max(mk.r, 0.2)) * sk;
          sc *= mix(1.0, 0.42, wet);
          diffuseColor.rgb = mix(diffuseColor.rgb, sc, sk);
          roughnessFactor = mix(roughnessFactor, 0.5, wet);
          // 细微起伏
          float bk = mix(0.10, 0.34, max(sk, pk * 0.6)) * near_;
          if (bk > 0.01) {
            const float e = 0.035; float h0 = nB * 0.6 + nC * 0.4;
            float hx = hfNoise((q + vec2(e, 0.0)) * 8.0) * 0.6 + hfNoise((q + vec2(e, 0.0)) * 25.0) * 0.4;
            float hz = hfNoise((q + vec2(0.0, e)) * 8.0) * 0.6 + hfNoise((q + vec2(0.0, e)) * 25.0) * 0.4;
            normal = normalize(normal - (viewMatrix * vec4(hx - h0, 0.0, hz - h0, 0.0)).xyz * bk * 2.2);
          }
        }
        #include <normal_fragment_maps>`);
    };
    m.customProgramCacheKey = () => 'hfterrain';
    return m;
  }

  /* 近景颜色 + 高度图(±48 米,每 0.25 米一格),草地着色用 */
  buildNear() {
    const S = (this.nearN = 384);
    this.nearData = new Uint16Array(S * S * 4);
    this.nearTex = new THREE.DataTexture(this.nearData, S, S, THREE.RGBAFormat, THREE.HalfFloatType);
    this.nearTex.magFilter = this.nearTex.minFilter = THREE.LinearFilter;
    this.updateNear();
  }
  updateNear(x0 = -48, x1 = 48, z0 = -48, z1 = 48) {
    const S = this.nearN, D = this.nearData, col = this.geo.attributes.color.array, N = this.n, ax = this.ax, F = THREE.DataUtils.toHalfFloat;
    if (!S) return;
    const a = (v) => clamp(Math.floor((v + 48) * 4), 0, S - 1);
    for (let j = a(z0); j <= a(z1); j++) for (let i = a(x0); i <= a(x1); i++) {
      const x = -48 + (i + 0.5) / 4, z = -48 + (j + 0.5) / 4;
      const gi = clamp(this._idx(x), 0, N - 2), gj = clamp(this._idx(z), 0, N - 2);
      const tx = (x - ax[gi]) / (ax[gi + 1] - ax[gi]), tz = (z - ax[gj]) / (ax[gj + 1] - ax[gj]);
      const p = gj * N + gi, k = (j * S + i) * 4;
      for (let c = 0; c < 3; c++) D[k + c] = F(lerp(lerp(col[p * 3 + c], col[(p + 1) * 3 + c], tx), lerp(col[(p + N) * 3 + c], col[(p + N + 1) * 3 + c], tx), tz));
      D[k + 3] = F(lerp(lerp(this.H[p], this.H[p + 1], tx), lerp(this.H[p + N], this.H[p + N + 1], tx), tz));
    }
    this.nearTex.needsUpdate = true;
  }


  /* 重新着色(区域可选) */
  recolor(x0 = -EXT, x1 = EXT, z0 = -EXT, z1 = EXT) {
    const N = this.n, col = this.geo.attributes.color;
    const i0 = clamp(this._idx(x0), 0, N - 1), i1 = clamp(this._idx(x1) + 1, 0, N - 1);
    const j0 = clamp(this._idx(z0), 0, N - 1), j1 = clamp(this._idx(z1) + 1, 0, N - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = this.ax[i], z = this.ax[j];
      this._colorAt(x, z, this.H[j * N + i], _tmp);
      col.setXYZ(j * N + i, _tmp.r, _tmp.g, _tmp.b);
    }
    col.needsUpdate = true;
    if (this.nearTex) this.updateNear(x0, x1, z0, z1);
  }
  /* 平滑的“已开垦度” */
  ownedness(x, z) {
    const gx = x + HALF - 0.5, gz = z + HALF - 0.5;
    const i = Math.floor(gx), j = Math.floor(gz);
    const tx = gx - i, tz = gz - j;
    const g = (a, b) => (a < 0 || b < 0 || a >= GRID || b >= GRID ? 0 : this.ownedFn(a, b) ? 1 : 0);
    return lerp(lerp(g(i, j), g(i + 1, j), tx), lerp(g(i, j + 1), g(i + 1, j + 1), tx), tz);
  }
  _colorAt(x, z, h, out) {
    const inField = Math.abs(x) <= HALF + 0.01 && Math.abs(z) <= HALF + 0.01;
    const nn = fbm(x * 0.35, z * 0.35, 3, 5);
    const n2 = noise2(x * 1.9, z * 1.9, 11);
    if (inField) {
      const ow = this.ownedness(x, z);
      const own = _tmp2.copy(GRASS_A).lerp(GRASS_B, smooth(0.35, 0.65, nn)).multiplyScalar(0.96 + n2 * 0.08);
      const ci = clamp(Math.floor(x + HALF), 0, GRID - 1), cj = clamp(Math.floor(z + HALF), 0, GRID - 1);
      const type = this.typeFn(ci, cj);
      const wildBase = type === 'forest' ? FOREST_A : WILD_A;
      const wildB = type === 'forest' ? FOREST_B : WILD_B;
      const wild = _tmp3.copy(wildBase).lerp(wildB, smooth(0.3, 0.7, nn)).multiplyScalar(0.94 + n2 * 0.12);
      if (type === 'rocky') wild.lerp(_tmp4.set(0x8a8a6a), smooth(0.45, 0.62, fbm(x * 0.5 + 3, z * 0.5, 3, 2)) * 0.6);
      out.copy(wild).lerp(own, ow);
    } else {
      const e = Math.hypot(Math.max(Math.abs(x) - HALF, 0), Math.max(Math.abs(z) - HALF, 0));
      const fo = smooth(0.25, 0.65, fbm(x * 0.05 + 3, z * 0.05 - 4, 3, 8));
      out.copy(WILD_A).lerp(FOREST_B, fo * 0.9 + smooth(2, 14, e) * 0.35);
      out.multiplyScalar(0.92 + n2 * 0.14);
      // 高山:岩石 / 雪
      const rock = smooth(17, 30, h + (nn - 0.5) * 11);
      out.lerp(ROCK, rock);
      out.lerp(SNOW, smooth(38, 48, h + (nn - 0.5) * 12));
    }
    // 水边沙滩 / 水下
    if (h < LAKE_Y + 0.5) out.lerp(SAND, smooth(LAKE_Y + 0.5, LAKE_Y + 0.1, h) * (inField ? 0 : 1));
    if (h < LAKE_Y - 0.3 && !inField) out.lerp(DEEP, smooth(LAKE_Y - 0.3, LAKE_Y - 2.5, h));
    // 池塘底
    if (inField && h < -0.02) out.lerp(MUD, smooth(-0.02, -0.3, h) * 0.85);
    return out;
  }

  /* 湖水岸线用的高度纹理 */
  buildHeightTexture() {
    const S = 512;
    const data = new Uint16Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = -EXT + ((i + 0.5) / S) * EXT * 2, z = -EXT + ((j + 0.5) / S) * EXT * 2;
      data[j * S + i] = THREE.DataUtils.toHalfFloat(this.heightAt(x, z));
    }
    const tex = new THREE.DataTexture(data, S, S, THREE.RedFormat, THREE.HalfFloatType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.heightTex = tex;
  }
}
const _tmp2 = new THREE.Color(), _tmp3 = new THREE.Color(), _tmp4 = new THREE.Color();

/* ======================= 远景树 / 岩石 ======================= */
registerModels('scenery', (id) => {
  const m = new Model();
  const R = (i, k) => hash2(i, k, 77);
  const trunk = (h, r, c) => { m.cyl(r * 0.10, r, h * 1.35, { c, seg: 6 }); for (let i = 0; i < 5; i++) { const a = i * 2.4, y = h * (0.5 + i * 0.09), L = 0.9 + R(i, 3) * 0.4; m.tube([[0, y, 0], [Math.sin(a) * L * 0.5, y + L * 0.4, Math.cos(a) * L * 0.5], [Math.sin(a) * L, y + L * 1.0, Math.cos(a) * L]], r * 0.36, { c, seg: 3, tseg: 4, taper: 0.2 }); } };
  if (id === 'pine') {
    m.cyl(0.06, 0.26, 5.2, { c: 0x5a3e28, seg: 5 });
    m.needles({ y: 0.7, h: 5.1, r: 1.75, n: 120, tiers: 6, size: 1.05, c: 0x23492c, c2: 0x557f42, seed: 3 });
  } else if (id === 'round') {
    trunk(2.9, 0.28, 0x6a4c34);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3, r = 0.85 + R(i, 1) * 0.3; m.foliage({ p: [Math.sin(a) * 0.95, 2.5 + R(i, 2) * 0.7, Math.cos(a) * 0.95], r, sy: 0.85, n: 17, size: 0.98, c: 0x3a662a, c2: 0x86a944, seed: i + 1 }); }
    m.foliage({ p: [0, 3.5, 0], r: 1.15, sy: 0.8, n: 26, size: 0.98, c: 0x42702e, c2: 0x92b34a, seed: 9 });
  } else if (id === 'rock') {
    m.ico(1.4, { p: [0, 0.7, 0], s: [1.2, 0.9, 1], c: 0x7c7e80, c2: 0xa6a6a4, detail: 2, jit: 0.16, vary: 0.05, ao: 0.4 });
  } else if (id === 'birch') {
    trunk(3.6, 0.15, 0xe4e0d4);
    [[0, 2.5, 0, 0.8], [0.35, 3.3, 0.1, 0.72], [-0.25, 3.9, -0.1, 0.62], [0.05, 4.5, 0, 0.42]].forEach(([x, y, z, r], i) => m.foliage({ p: [x, y, z], r, sy: 1.0, n: 20, size: 0.66, c: 0x6d9438, c2: 0xb4c95c, seed: i + 21 }));
  }
  return { model: m, mat: 'solid' };
});

/* 在远景生成树木的位置列表(静态) */
export function scatterScenery(terrain, count = 2600) {
  const rng = mulberry32(2024);
  const out = [];
  let tries = 0;
  while (out.length < count && tries < count * 25) {
    tries++;
    const x = (rng() - 0.5) * 2 * (EXT - 6), z = (rng() - 0.5) * 2 * (EXT - 6);
    const dx = Math.max(Math.abs(x) - HALF, 0), dz = Math.max(Math.abs(z) - HALF, 0);
    const e = Math.hypot(dx, dz);
    if (e < 0.6 || Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r + 1) continue;
    const h = terrain.heightAt(x, z);
    if (h < LAKE_Y + 0.55 || h > 30) continue;
    // 密度:靠近田野密,林地噪声
    const forest = fbm(x * 0.04 + 9, z * 0.04 - 3, 3, 4);
    const dens = smooth(0.32, 0.62, forest) * (e < 20 ? 1 : 0.85) + (e < 5 ? 0.35 : 0);
    if (rng() > dens) continue;
    const kind = h > 11 || forest > 0.6 ? 'pine' : rng() < 0.16 ? 'birch' : rng() < 0.55 ? 'round' : 'pine';
    out.push({ kind, x, y: h - 0.05, z, s: 0.75 + rng() * 0.7 + (e > 40 ? 0.5 : 0), ry: rng() * TAU });
  }
  return out;
}
