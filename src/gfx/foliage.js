/* ============================================================
   树叶 —— 始终朝向镜头的叶簇卡片 + 球面法线,得到蓬松柔和的树冠。
   每片叶簇自带:中心 aCtr、随机数 aRnd(+2 表示常绿)、夏季色 color、春季色 aAlt。
   季节在顶点着色器里处理:冬天叶量下降、秋天按每棵树随机变金/橙/红。
   ============================================================ */
import * as THREE from 'three';
import { WU, bindWorld } from './shading.js';
import { mulberry32, TAU } from '../core/util.js';

const _c = new THREE.Color(), _c2 = new THREE.Color(), _n = new THREE.Vector3(), _v = new THREE.Vector3();

/* 收集器:Model.foliage() 往里加叶簇,build 时合成一个几何体 */
export class LeafSet {
  constructor() { this.items = []; }
  /* 在椭球壳上撒叶簇。o: p 中心 r 半径 sy 竖直压缩 n 数量 size 叶簇大小
     c/c2 底/顶颜色 alt/alt2 春季底/顶颜色 ever 常绿 seed */
  blob(o) {
    const rng = mulberry32((o.seed || 1) * 7919 + 13);
    const n = o.n, sy = o.sy ?? 0.85;
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + 0.5) / n) * 2, a = i * 2.39996 + rng() * 0.7;
      const s = Math.sqrt(1 - y * y);
      _n.set(Math.cos(a) * s, y, Math.sin(a) * s);
      if (y < -0.55 && rng() < 0.6) continue;
      const k = i % 5 === 0 ? 0.45 : 0.72 + rng() * 0.24;                     // 少量填充内部
      this.items.push({
        x: o.p[0] + _n.x * o.r * k, y: o.p[1] + _n.y * o.r * k * sy, z: o.p[2] + _n.z * o.r * k,
        nx: _n.x, ny: _n.y * 0.9 + 0.25, nz: _n.z,
        size: o.size * (0.8 + rng() * 0.45), rnd: rng(), ever: !!o.ever, cell: Math.floor(rng() * 4),
        c: o.c, c2: o.c2 ?? o.c, alt: o.alt ?? o.c, alt2: o.alt2 ?? o.alt ?? o.c2 ?? o.c,
        t: Math.min(1, Math.max(0, _n.y * 0.5 + 0.5 + (rng() - 0.5) * 0.3)), ao: k < 0.6 ? 0.55 : 1, v: 0.9 + rng() * 0.2,
      });
    }
    return this;
  }
  /* 针叶树:沿圆锥面分层下垂的叶簇 */
  cone(o) {
    const rng = mulberry32((o.seed || 1) * 104729 + 5);
    for (let i = 0; i < o.n; i++) {
      const t = 1 - Math.sqrt(1 - (i + 0.5) / o.n), a = i * 2.39996 + rng() * 0.5;
      const saw = 1 - ((t * o.tiers) % 1);
      const r = o.r * (1 - t) * (0.62 + 0.42 * saw) + 0.02, k = i % 4 === 0 ? 0.5 : 1;
      this.items.push({
        x: Math.cos(a) * r * k, y: o.y + t * o.h, z: Math.sin(a) * r * k, nx: Math.cos(a), ny: 0.55, nz: Math.sin(a),
        size: o.size * (1.05 - t * 0.62) * (0.85 + rng() * 0.3), rnd: rng(), ever: true, cell: Math.floor(rng() * 4),
        c: o.c, c2: o.c2, alt: o.c, alt2: o.c2, t: saw * 0.3 + t * 0.4, ao: k < 1 ? 0.5 : 0.72 + 0.28 * (1 - saw), v: 0.9 + rng() * 0.2,
      });
    }
    return this;
  }
  add(set, m4) {
    const s = m4 ? Math.hypot(m4.elements[0], m4.elements[1], m4.elements[2]) : 1;
    for (const it of set.items) {
      const o = { ...it };
      if (m4) { _v.set(it.x, it.y, it.z).applyMatrix4(m4); o.x = _v.x; o.y = _v.y; o.z = _v.z; o.size = it.size * s; _v.set(it.nx, it.ny, it.nz).transformDirection(m4); o.nx = _v.x; o.ny = _v.y; o.nz = _v.z; }
      this.items.push(o);
    }
  }
  /* 稀疏版(远景 LOD) */
  build() {
    const N = this.items.length;
    if (!N) return null;
    const pos = new Float32Array(N * 12), nor = new Float32Array(N * 12), col = new Float32Array(N * 12), alt = new Float32Array(N * 12), uv = new Float32Array(N * 8), dat = new Float32Array(N * 12);
    const idx = new Uint32Array(N * 6);
    let ymin = Infinity, ymax = -Infinity;
    for (const o of this.items) { ymin = Math.min(ymin, o.y); ymax = Math.max(ymax, o.y); }
    this.items.forEach((o, i) => {
      _n.set(o.nx, o.ny, o.nz).normalize();
      const hk = (o.y - ymin) / Math.max(0.01, ymax - ymin);
      const sh = o.ao * o.v * (0.62 + 0.42 * hk);
      _c.set(o.c).lerp(_c2.set(o.c2), o.t * 0.6 + hk * 0.4).multiplyScalar(sh);
      const r = _c.r, g = _c.g, b = _c.b;
      _c.set(o.alt).lerp(_c2.set(o.alt2), o.t * 0.6 + hk * 0.4).multiplyScalar(Math.min(1, sh * 1.12));
      for (let k = 0; k < 4; k++) {
        const q = i * 4 + k, ux = k & 1, uy = k >> 1;
        pos[q * 3] = o.x; pos[q * 3 + 1] = o.y; pos[q * 3 + 2] = o.z;
        nor[q * 3] = _n.x; nor[q * 3 + 1] = _n.y; nor[q * 3 + 2] = _n.z;
        col[q * 3] = r; col[q * 3 + 1] = g; col[q * 3 + 2] = b;
        alt[q * 3] = _c.r; alt[q * 3 + 1] = _c.g; alt[q * 3 + 2] = _c.b;
        uv[q * 2] = ux; uv[q * 2 + 1] = uy;
        dat[q * 3] = o.size; dat[q * 3 + 1] = o.rnd * 0.98 + (o.ever ? 2 : 0); dat[q * 3 + 2] = o.cell;
      }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    });
    const G = new THREE.BufferGeometry();
    const at = (n, a, s) => G.setAttribute(n, new THREE.BufferAttribute(a, s));
    at('position', pos, 3); at('normal', nor, 3); at('color', col, 3); at('aAlt', alt, 3); at('uv', uv, 2); at('aLeaf', dat, 3);
    G.setIndex(new THREE.BufferAttribute(idx, 1));
    G.computeBoundingSphere(); G.computeBoundingBox();
    return G;
  }
}

/* 叶簇图集(2×2):程序画出来的小叶子,白底带明暗 */
let _tex = null;
function leafTexture() {
  if (_tex) return _tex;
  const S = 256, cv = document.createElement('canvas');
  cv.width = cv.height = S * 2;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const rng = mulberry32(77);
  for (let c = 0; c < 4; c++) {
    g.save(); g.beginPath(); g.rect((c & 1) * S, (c >> 1) * S, S, S); g.clip();
    g.translate((c & 1) * S + S / 2, (c >> 1) * S + S / 2);
    const n = 82;
    for (let i = 0; i < n; i++) {
      const t = 1 - i / n, a = rng() * TAU, r = Math.sqrt(t) * S * 0.41;
      const L = S * (0.062 + rng() * 0.040), w = L * 0.56;
      g.save();
      g.translate(Math.cos(a) * r, Math.sin(a) * r);
      g.rotate(a + (rng() - 0.5) * 1.8);
      const v = Math.round(255 * (0.66 + 0.34 * (1 - t) + (rng() - 0.5) * 0.12));
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -w * 1.3, L, 0); g.quadraticCurveTo(0, w * 1.3, -L, 0); g.fill();
      g.strokeStyle = `rgba(0,0,0,.13)`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L * 0.8, 0); g.stroke();
      g.restore();
    }
    g.restore();
  }
  // 透明处填充平均灰,避免 mipmap 黑边
  const im = g.getImageData(0, 0, cv.width, cv.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 250) { const k = d[i + 3] / 255; for (let q = 0; q < 3; q++) d[i + q] = d[i + q] * k + 205 * (1 - k); }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), cv.width, cv.height, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (_tex = t);
}

const LEAF_PARS = `
attribute vec3 aAlt; attribute vec3 aLeaf; varying vec2 vLUv; varying vec3 vLCol; varying float vLRnd;
float leafSize; vec3 leafWP;
void leafSetup(){
  #ifdef USE_INSTANCING
    mat4 im = modelMatrix * instanceMatrix;
  #else
    mat4 im = modelMatrix;
  #endif
  leafWP = (im * vec4(position, 1.0)).xyz;
  vec3 root = im[3].xyz;
  vec4 sea = seasonAt(root.xz);
  float tr = hfHash(floor(root.xz * 3.0) + 0.5);
  float ever = step(1.5, aLeaf.y), r = aLeaf.y - ever * 2.0;
  float keep = mix(smoothstep(r - 0.06, r + 0.02, sea.w * 1.06 - 0.03), 1.0, ever);
  leafSize = aLeaf.x * length(im[0].xyz) * keep;
  vec2 c = vec2(mod(aLeaf.z, 2.0), floor(aLeaf.z / 2.0));
  vLUv = (c + mix(vec2(0.02), vec2(0.98), uv)) * 0.5;
  vLRnd = r;
  #ifdef USE_COLOR
    vec3 cc = color;
    vec3 sp = mix(cc * vec3(1.08, 1.10, 0.85), aAlt, step(0.004, distance(aAlt, cc)));
    cc = mix(cc, sp, sea.z);
    float l = dot(color, vec3(0.3, 0.59, 0.11));
    vec3 au = tr < 0.38 ? vec3(1.72, 1.16, 0.26) : tr < 0.72 ? vec3(1.85, 0.80, 0.20) : vec3(1.70, 0.44, 0.19);
    au = mix(au, vec3(2.0, 1.22, 0.2), r * 0.35) * (l * 0.86 + 0.05);
    cc = mix(cc, au, sea.y * (1.0 - ever));
    vLCol = cc;
  #endif
}
vec2 leafOffset(){
  vec2 q = uv - 0.5;
  float a = aLeaf.y * 40.0 + sin(uTime * 1.7 + leafWP.x * 1.3 + leafWP.z + aLeaf.y * 9.0) * 0.10 * uWind;
  float s = sin(a), c = cos(a);
  return vec2(c * q.x - s * q.y, s * q.x + c * q.y) * leafSize;
}
void leafWind(inout vec3 p){
  float g = hfNoise(leafWP.xz * 0.12 - vec2(uTime * 0.55, uTime * 0.2));
  float k = clamp(position.y * 0.32, 0.0, 1.0);
  p.x += (sin(uTime * 1.6 + leafWP.x * 0.5) * 0.4 + g * 1.3 - 0.35) * 0.085 * uWind * k;
  p.z += sin(uTime * 1.3 + leafWP.z * 0.7 + 1.0) * 0.045 * uWind * k;
}
`;
const patchVS = (vs) => vs
  .replace('#include <common>', '#include <common>\n' + LEAF_PARS)
  .replace('#include <begin_vertex>', '#include <begin_vertex>\n leafSetup(); leafWind(transformed);')
  .replace('#include <project_vertex>', `#include <project_vertex>
    mvPosition.xy += leafOffset();
    gl_Position = projectionMatrix * mvPosition;`);

let _mat = null, _depth = null;
export function leafMat() {
  if (_mat) return _mat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42 });
  m.alphaToCoverage = true;
  m.defines.WORLD_SEASON = ''; m.defines.SNOW_AMOUNT = '0.52';
  const tex = { value: leafTexture() };
  m.onBeforeCompile = (sh) => {
    bindWorld(sh);
    sh.uniforms.uLeaf = tex;
    sh.vertexShader = patchVS(sh.vertexShader);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uLeaf; varying vec2 vLUv; varying vec3 vLCol; varying float vLRnd;')
      .replace('#include <color_fragment>', `
        vec4 lt = texture2D(uLeaf, vLUv);
        vec2 dx = dFdx(vLUv * 512.0), dy = dFdy(vLUv * 512.0);
        float mip = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
        diffuseColor.a = lt.a * (1.0 + mip * 0.22);
        diffuseColor.rgb = vLCol * (0.50 + lt.r * 0.70);
        { float nd = smoothstep(1.6, 4.2, vViewPosition.z); if (nd < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > nd) discard; }`)
      // 球面法线,不随正反面翻转
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      // 逆光透亮
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 vw = normalize((vec4(vViewPosition, 0.0) * viewMatrix).xyz);
          float tr = pow(max(dot(-vw, uSunDirW), 0.0), 3.0) * 0.5 + 0.06;
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * tr * cloudShadow(hfWPos) * step(0.0, uSunDirW.y);
        }`);
  };
  m.customProgramCacheKey = () => 'leaf2';
  return (_mat = m);
}
export function leafDepthMat() {
  if (_depth) return _depth;
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  const tex = { value: leafTexture() };
  m.onBeforeCompile = (sh) => {
    bindWorld(sh);
    sh.uniforms.uLeaf = tex;
    sh.vertexShader = patchVS(sh.vertexShader);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uLeaf; varying vec2 vLUv;')
      .replace('#include <map_fragment>', 'if (texture2D(uLeaf, vLUv).a < 0.45) discard;');
  };
  m.customProgramCacheKey = () => 'leafdepth2';
  return (_depth = m);
}
