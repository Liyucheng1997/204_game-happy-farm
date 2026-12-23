/* ============================================================
   草地 —— 整片真实草叶(GPU 实例化)
   以镜头焦点为中心铺 2×2 米的草块,视锥外的不画;远处换成更稀更宽的草块。
   草的颜色取自地形同一点的颜色,因此与地面无缝衔接;
   长势读取地面遮罩(耕地/道路上不长草、草坪修剪得短、荒地长得高)。
   风、踩踏、季节都在顶点着色器里。
   ============================================================ */
import * as THREE from 'three';
import { WU, bindWorld, BEND_N } from './shading.js';
import { mulberry32, TAU } from '../core/util.js';

const PATCH = 2;

function patchGeo(n, seg, wide) {
  const rng = mulberry32(n * 31 + seg);
  const vpb = seg * 2 + 1;
  const pos = new Float32Array(n * vpb * 3), bl = new Float32Array(n * vpb * 4), idx = [];
  const side = Math.ceil(Math.sqrt(n));
  for (let i = 0; i < n; i++) {
    const x = ((i % side) + rng()) / side * PATCH, z = (Math.floor(i / side) + rng()) / Math.ceil(n / side) * PATCH;
    const r1 = rng(), r2 = rng(), b = i * vpb;
    for (let k = 0; k < vpb; k++) {
      const q = b + k, tip = k === vpb - 1, lv = k >> 1;
      pos[q * 3] = tip ? 0 : (k & 1 ? 1 : -1); pos[q * 3 + 1] = tip ? 1 : lv / seg; pos[q * 3 + 2] = wide;
      bl[q * 4] = x; bl[q * 4 + 1] = z; bl[q * 4 + 2] = r1; bl[q * 4 + 3] = r2;
    }
    for (let s = 0; s < seg - 1; s++) { const a = b + s * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    idx.push(b + vpb - 3, b + vpb - 2, b + vpb - 1);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * vpb * 3), 3));
  g.setAttribute('aBlade', new THREE.BufferAttribute(bl, 4));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
}

const PARS = `
attribute vec4 aBlade; attribute vec2 iPatch;
uniform sampler2D uNear, uMask; uniform vec2 uFocus; uniform float uRadius; uniform vec4 uBend[${BEND_N}];
varying vec3 vGCol;
vec3 gPos, gNor;
void grassSetup(){
  float qx = mod(floor(iPatch.x * 0.5) * 7.0 + floor(iPatch.y * 0.5) * 3.0, 4.0);        // 每块转 90° 的倍数,避免重复感
  vec2 lp = aBlade.xy - 1.0;
  lp = qx < 1.0 ? lp : qx < 2.0 ? vec2(-lp.y, lp.x) : qx < 3.0 ? -lp : vec2(lp.y, -lp.x);
  vec2 root = iPatch + lp + 1.0;
  vec4 gnd = texture2D(uNear, (root + 48.0) / 96.0);
  float inF = step(max(abs(root.x), abs(root.y)), 20.0);
  float mk = mix(0.95, texture2D(uMask, (root + 20.0) / 40.0).a, inF);
  float r1 = aBlade.z, r2 = aBlade.w, t = position.y;
  float green = smoothstep(0.02, 0.07, gnd.g - max(gnd.r, gnd.b));
  float clump = hfNoise(root * 0.9) * 0.65 + hfNoise(root * 0.23 + 5.0) * 0.6;
  vec4 sea = seasonAt(root);
  float h = mk * (0.24 + 0.36 * clump * clump) * (0.6 + r1 * 0.75);
  h *= smoothstep(0.10, 0.24, mk + (r2 - 0.5) * 0.10) * green * step(-0.075, gnd.a + (1.0 - inF) * 0.6);
  h *= 1.0 - smoothstep(uRadius - 7.0, uRadius, distance(root, uFocus) + r2 * 3.0);
  h *= 1.0 + sea.z * 0.12 + sea.y * 0.10 - sea.x * 0.42;
  // 踩踏
  vec2 push = vec2(0.0); float flat_ = 0.0;
  for (int i = 0; i < ${BEND_N}; i++) {
    vec2 d = root - uBend[i].xy; float dl = length(d);
    float k = uBend[i].w * smoothstep(uBend[i].z, uBend[i].z * 0.25, dl);
    push += d / max(dl, 0.05) * k; flat_ = max(flat_, k);
  }
  h *= 1.0 - flat_ * 0.62;
  // 风
  float g1 = hfNoise(root * 0.12 - vec2(uTime * 0.55, uTime * 0.2));
  float g2 = hfNoise(root * 0.5 - vec2(uTime * 1.7, uTime * 0.6));
  float gust = smoothstep(0.30, 0.95, g1) * 0.9 + g2 * 0.32;
  float a = r2 * ${TAU.toFixed(5)};
  vec2 lean = vec2(cos(a), sin(a)) * (0.16 + r1 * 0.30);
  lean += vec2(1.0, 0.38) * (gust - 0.12) * 0.72 * uWind + vec2(sin(uTime * 3.1 + r1 * 20.0 + root.x), cos(uTime * 2.7 + r2 * 20.0)) * 0.05 * uWind;
  lean += push * 1.5;
  float c = t * t;
  vec3 rootW = vec3(root.x, gnd.a - 0.02, root.y);
  vec3 toCam = cameraPosition - rootW; vec2 cs = normalize(vec2(toCam.z, -toCam.x) + 1e-4);
  vec2 rs = vec2(sin(a * 3.0), cos(a * 3.0)); rs *= sign(dot(rs, cs) + 1e-4);
  vec2 sd = normalize(mix(rs, cs, 0.62));
  float w = position.z * (0.75 + r2 * 0.6) * (1.0 - t * 0.72) * step(0.02, h);
  float drop = 1.0 / sqrt(1.0 + dot(lean, lean) * c * 1.2);
  gPos = rootW + vec3(sd.x * position.x * w, h * t * drop, sd.y * position.x * w) + vec3(lean.x, 0.0, lean.y) * h * c;
  gNor = normalize(vec3(lean.x * 0.55 * t + sd.x * position.x * 0.28, 1.0, lean.y * 0.55 * t + sd.y * position.x * 0.28));
  // 颜色:根部与地面一致,叶尖提亮,阵风经过时泛起亮浪
  float tone = 0.86 + 0.28 * (hfNoise(root * 9.0) * 0.5 + r1 * 0.5);
  vec3 base = gnd.rgb * tone;
  vec3 tip = base * vec3(1.55, 1.48, 1.12) + vec3(0.022, 0.020, 0.0);
  vGCol = mix(base * 0.62, tip, t * (0.72 + r1 * 0.4)) * (1.0 + gust * t * 0.42 * uWind) * (0.93 + clump * 0.13);
}
`;

export class Grass {
  constructor(scene, terrain) {
    this.terrain = terrain;
    this.u = { uNear: { value: terrain.nearTex }, uMask: { value: terrain.maskTex }, uFocus: { value: new THREE.Vector2() }, uRadius: { value: 30 } };
    const mat = (this.mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, side: THREE.DoubleSide }));
    mat.defines.WORLD_SEASON = ''; mat.defines.SEASON_TINT = ''; mat.defines.SNOW_AMOUNT = '0.62';
    mat.onBeforeCompile = (sh) => {
      bindWorld(sh); Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + PARS)
        .replace('#include <beginnormal_vertex>', 'grassSetup(); vec3 objectNormal = gNor;')
        .replace('#include <begin_vertex>', 'vec3 transformed = gPos;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGCol;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vGCol;')
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { vec3 vw = normalize((vec4(vViewPosition, 0.0) * viewMatrix).xyz);
            float tr = pow(max(dot(-vw, uSunDirW), 0.0), 3.0) * 0.55;
            reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * tr * cloudShadow(hfWPos); }`);
    };
    mat.customProgramCacheKey = () => 'hfgrass';
    this.root = new THREE.Group(); scene.add(this.root);
    this.layers = [];
    this._fr = new THREE.Frustum(); this._m = new THREE.Matrix4(); this._s = new THREE.Sphere(new THREE.Vector3(), 1.9);
    this.setQuality(2);
  }
  setQuality(q) {
    for (const l of this.layers) { this.root.remove(l.mesh); l.mesh.geometry.dispose(); }
    this.layers = [];
    this.q = q;
    if (q <= 0) return;
    const spec = [null, [[0, 13, 170, 2, 0.026], [13, 24, 70, 1, 0.042]], [[0, 15, 420, 3, 0.017], [15, 33, 170, 2, 0.028]], [[0, 18, 720, 3, 0.0145], [18, 40, 300, 2, 0.023]]][q];
    this.u.uRadius.value = spec[spec.length - 1][1];
    for (const [r0, r1, n, seg, w] of spec) {
      const g = patchGeo(n, seg, w), cap = 1700;
      const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('iPatch', at); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, this.mat);
      mesh.frustumCulled = false; mesh.receiveShadow = true;
      this.root.add(mesh);
      this.layers.push({ r0, r1, mesh, at, cap });
    }
  }
  update(focus, camera) {
    if (!this.layers.length) return;
    this.u.uFocus.value.set(focus.x, focus.z);
    camera.updateMatrixWorld();
    this._fr.setFromProjectionMatrix(this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // LOD 以镜头到草块的距离为准:镜头越远,近处高密度草越没必要
    const cam = camera.position, R = this.u.uRadius.value, high = cam.y > 34;
    for (const l of this.layers) l.n = 0;
    const near = this.layers[0];
    const i0 = Math.floor((focus.x - R) / PATCH), i1 = Math.ceil((focus.x + R) / PATCH), j0 = Math.floor((focus.z - R) / PATCH), j1 = Math.ceil((focus.z + R) / PATCH);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i * PATCH, z = j * PATCH, d = Math.hypot(x + 1 - focus.x, z + 1 - focus.z);
      if (d > R + 1 || Math.abs(x) > 45 || Math.abs(z) > 45) continue;
      this._s.center.set(x + 1, this.terrain.heightAt(x + 1, z + 1) + 0.2, z + 1);
      if (!this._fr.intersectsSphere(this._s)) continue;
      const dc = this._s.center.distanceTo(cam);
      const l = dc < near.r1 * 1.55 && !high ? near : this.layers[1];
      if (l.n >= l.cap) continue;
      l.at.array[l.n * 2] = x; l.at.array[l.n * 2 + 1] = z; l.n++;
    }
    for (const l of this.layers) { l.mesh.geometry.instanceCount = l.n; l.mesh.visible = l.n > 0; l.at.clearUpdateRanges(); l.at.addUpdateRange(0, l.n * 2); l.at.needsUpdate = true; }
  }
  refresh() { this.u.uNear.value = this.terrain.nearTex; this.u.uMask.value = this.terrain.maskTex; }
}
