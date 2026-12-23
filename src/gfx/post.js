/* ============================================================
   渲染管线(自写,不依赖 EffectComposer)
   1 不透明场景 → A(MSAA + 深度)
   2 半分辨率环境光遮蔽 + 体积光(沿视线在阴影贴图里步进)
   3 A × AO → B,同时写回深度
   4 水面(读 A 的颜色/深度)与粒子 → B
   5 辉光金字塔   6 景深   7 合成:体积光、色调映射、调色、暗角、颗粒
   ============================================================ */
import * as THREE from 'three';
import { WU, WORLD_PARS, neutralWorld } from './shading.js';
import { LAYER_WATER, LAYER_OVER } from './sky.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const DEPTH = `
uniform sampler2D tDepth; uniform mat4 uProjInv, uViewInv;
vec3 viewAt(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 p = uProjInv * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

const AO_FS = `
varying vec2 vUv; uniform vec2 uRes; uniform float uProjY, uRad; ${DEPTH}
void main(){
  float d0 = texture2D(tDepth, vUv).x;
  if (d0 > 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = viewAt(vUv); vec2 px = 1.0 / uRes;
  vec3 r = viewAt(vUv + vec2(px.x, 0.0)) - p, l = p - viewAt(vUv - vec2(px.x, 0.0));
  vec3 u = viewAt(vUv + vec2(0.0, px.y)) - p, b = p - viewAt(vUv - vec2(0.0, px.y));
  vec3 dx = abs(r.z) < abs(l.z) ? r : l, dy = abs(u.z) < abs(b.z) ? u : b;
  vec3 n = normalize(cross(dx, dy));
  float ph = ign(gl_FragCoord.xy) * 6.2831853, occ = 0.0, ws = 0.0;
  for (int i = 0; i < AO_N; i++) {
    float k = (float(i) + 0.5) / float(AO_N), a = ph + float(i) * 2.39996;
    float rad = uRad * mix(0.12, 1.0, k * k);                    // 近处细节 + 远处柔和
    vec2 off = vec2(cos(a), sin(a)) * rad * uProjY / -p.z * 0.5;
    off.x *= uRes.y / uRes.x;
    vec3 v = viewAt(vUv + off) - p;
    float dd = dot(v, v), vn = dot(v, n) - 0.012 * -p.z * 0.12 - 0.01;
    float w = 1.0; ws += w;
    occ += w * max(vn, 0.0) / (sqrt(dd) + 0.04) * smoothstep(rad * rad * 5.0, 0.0, dd);
  }
  float ao = clamp(1.0 - occ / ws * 2.1, 0.0, 1.0);
  ao = mix(ao, 1.0, smoothstep(45.0, 110.0, -p.z));
  gl_FragColor = vec4(ao, 0.0, 0.0, 1.0);
}`;

/* 体积光:rgb 不需要,单通道存散射量 */
const VOL_FS = `
varying vec2 vUv; uniform sampler2DShadow tShadow; uniform mat4 uShadowM; uniform float uMist, uHasShadow; ${DEPTH}
${WORLD_PARS}
void main(){
  vec3 wp = (uViewInv * vec4(viewAt(vUv), 1.0)).xyz;
  vec3 dir = wp - cameraPosition; float len = length(dir); dir /= len;
  float L = min(len, 75.0), j = ign(gl_FragCoord.xy);
  float g = 0.62, c = dot(dir, uSunDirW);
  float ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.14 + 0.10;
  float s = 0.0; const int N = VOL_N;
  // 只在靠近地面的雾层里步进
  float top = 9.0, t0 = 0.0, t1 = L;
  if (cameraPosition.y > top) t0 = min((top - cameraPosition.y) / min(dir.y, -0.001), L);
  if (dir.y > 0.001) t1 = min(L, (top - cameraPosition.y) / dir.y);
  if (t1 > t0) {
    float dt = (t1 - t0) / float(N);
    for (int i = 0; i < N; i++) {
      vec3 q = cameraPosition + dir * (t0 + (float(i) + j) * dt);
      float lit = 1.0;
      if (uHasShadow > 0.5) { vec4 sc = uShadowM * vec4(q, 1.0); if (all(greaterThan(sc.xyz, vec3(0.0))) && all(lessThan(sc.xyz, vec3(1.0)))) lit = texture(tShadow, sc.xyz); }
      float dens = exp(-max(q.y, 0.0) * 0.33) * (0.55 + 0.9 * hfNoise(q.xz * 0.16 + vec2(uTime * 0.10, q.y * 0.4)));
      s += lit * dens * cloudShadow(q) * dt;
    }
  }
  gl_FragColor = vec4(s * ph * uMist, 0.0, 0.0, 1.0);
}`;
const BLUR_FS = `
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uDir; ${DEPTH}
void main(){
  float z0 = viewAt(vUv).z, s = 0.0, w = 0.0;
  for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uDir * float(i); float z = viewAt(uv).z; float k = exp(-abs(z - z0) / (0.12 + abs(z0) * 0.012)) * (1.0 - abs(float(i)) * 0.18) + 1e-4; s += texture2D(tSrc, uv).r * k; w += k; }
  gl_FragColor = vec4(s / w, 0.0, 0.0, 1.0);
}`;
const COPY_FS = `
varying vec2 vUv; uniform sampler2D tColor, tAO; uniform float uAO; uniform sampler2D tDepth;
void main(){
  vec4 c = texture2D(tColor, vUv);
  float ao = mix(1.0, texture2D(tAO, vUv).r, uAO);
  c.rgb *= mix(vec3(ao), vec3(1.0), clamp((1.0 - ao) * vec3(0.10, 0.03, 0.0), 0.0, 1.0));    // 暗部略带暖色
  gl_FragColor = vec4(min(c.rgb, vec3(60.0)), 1.0); gl_FragDepth = texture2D(tDepth, vUv).x;
}`;
const DOWN_FS = `
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst, uThr;
vec3 S(vec2 o){ vec3 c = texture2D(tSrc, vUv + o * uPx).rgb; if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uThr, uThr * 2.4, l); c /= 1.0 + l * 0.12; } return c; }
void main(){
  vec3 a = S(vec2(-1., -1.)) + S(vec2(1., -1.)) + S(vec2(-1., 1.)) + S(vec2(1., 1.));
  vec3 b = S(vec2(-2., -2.)) + S(vec2(2., -2.)) + S(vec2(-2., 2.)) + S(vec2(2., 2.));
  vec3 e = S(vec2(-2., 0.)) + S(vec2(2., 0.)) + S(vec2(0., -2.)) + S(vec2(0., 2.));
  gl_FragColor = vec4(a * 0.125 + b * 0.03125 + e * 0.0625 + S(vec2(0.)) * 0.125, 1.0);
}`;
const UP_FS = `
varying vec2 vUv; uniform sampler2D tSrc, tBase; uniform vec2 uPx; uniform float uK;
void main(){
  vec3 s = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture2D(tSrc, vUv + vec2(x, y) * uPx).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0);
  gl_FragColor = vec4(texture2D(tBase, vUv).rgb + s / 16.0 * uK, 1.0);
}`;
const DOF_FS = `
varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uRes; uniform float uFocusD, uAper, uTilt; ${DEPTH}
float coc(vec2 uv){ float z = -viewAt(uv).z; float c = clamp(abs(z - uFocusD) / max(z, 0.1) * uAper, 0.0, 1.0);
  float band = smoothstep(0.26, 0.62, abs(uv.y - 0.5)); return max(c, band * uTilt); }
void main(){
  float c0 = coc(vUv), R = 15.0 * uRes.y / 1080.0; vec3 col = texture2D(tColor, vUv).rgb;
  float z0 = -viewAt(vUv).z, w = 1.0, a = ign(gl_FragCoord.xy) * 6.28318;
  for (int i = 0; i < 40; i++) {
    float r = sqrt((float(i) + 0.5) / 40.0); a += 2.39996;
    vec2 o = vec2(cos(a), sin(a)) * r * R / uRes, uv = vUv + o;
    float c = coc(uv), z = -viewAt(uv).z; if (z > z0 + 0.4) c = min(c, c0 * 1.5);
    float k = smoothstep(r - 0.12, r + 0.12, c);
    vec3 s = min(texture2D(tColor, uv).rgb, vec3(12.0)); k *= 1.0 + dot(s, vec3(0.2)) * 0.5;
    col += s * k; w += k;
  }
  gl_FragColor = vec4(col / w, 1.0);
}`;
const FINAL_FS = `
varying vec2 vUv; uniform sampler2D tColor, tBloom, tVol; uniform vec2 uRes; uniform vec3 uVolCol, uTint, uLift, uShadowTint; uniform float uExp, uBloom, uVig, uSat, uCon, uTime, uMono, uGrain, uSharp, uFade;
vec3 aces(vec3 v){
  v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v;
  v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v, 0.0, 1.0);
}
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 px = 1.0 / uRes;
  vec3 c = texture2D(tColor, vUv).rgb;
  if (uSharp > 0.0) { vec3 n = texture2D(tColor, vUv + vec2(px.x, 0.0)).rgb + texture2D(tColor, vUv - vec2(px.x, 0.0)).rgb + texture2D(tColor, vUv + vec2(0.0, px.y)).rgb + texture2D(tColor, vUv - vec2(0.0, px.y)).rgb;
    vec3 d = c - n * 0.25; c += clamp(d * uSharp, -0.12 * (c + 0.05), 0.12 * (c + 0.05)); }
  c += texture2D(tVol, vUv).r * uVolCol;
  c += texture2D(tBloom, vUv).rgb * uBloom;
  c *= uExp * uTint;
  c = aces(c * 1.42);
  c = pow(c, vec3(1.0 / 2.2));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  // 自然饱和度:本来就艳的颜色少加
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), sat = (mx - mn) / max(mx, 0.001);
  c = mix(vec3(l), c, 1.0 + (uSat - 1.0) * (1.0 - sat * 0.7));
  c = mix(c, c * c * (3.0 - 2.0 * c), uCon);
  c += uShadowTint * (1.0 - l) * (1.0 - l);
  c = c * (1.0 - uLift) + uLift;
  c = mix(c, vec3(l) * vec3(1.03, 1.0, 0.95), uMono);
  vec2 d = vUv - 0.5; c *= 1.0 - dot(d, d) * uVig;
  c += (h(vUv * uRes + fract(uTime) * 61.0) - 0.5) * (uGrain + 1.0 / 255.0);
  gl_FragColor = vec4(c * uFade, 1.0);
}`;

/* 拍照滤镜 / 季节调色共用的参数组 */
export const LOOKS = {
  natural: { tint: [1, 1, 1], sat: 1.10, con: 0.16, lift: [0, 0, 0], shadow: [0, 0, 0], mono: 0, grain: 0, vig: 0.42 },
  spring: { tint: [1.02, 1.0, 0.99], sat: 1.13, con: 0.12, lift: [0.012, 0.010, 0.014], shadow: [0.004, 0, 0.008], mono: 0, grain: 0, vig: 0.36 },
  summer: { tint: [1.02, 1.0, 0.96], sat: 1.14, con: 0.18, lift: [0, 0, 0], shadow: [0, 0.004, 0.006], mono: 0, grain: 0, vig: 0.42 },
  autumn: { tint: [1.02, 1.0, 0.95], sat: 1.04, con: 0.18, lift: [0.010, 0.004, 0], shadow: [0.010, 0.002, 0], mono: 0, grain: 0, vig: 0.50 },
  winter: { tint: [0.97, 1.0, 1.05], sat: 1.04, con: 0.12, lift: [0.004, 0.008, 0.016], shadow: [0, 0.004, 0.014], mono: 0, grain: 0, vig: 0.40 },
  film: { tint: [1.07, 1.0, 0.88], sat: 0.92, con: 0.26, lift: [0.035, 0.028, 0.035], shadow: [0.0, 0.012, 0.016], mono: 0, grain: 0.05, vig: 0.8 },
  dream: { tint: [1.06, 1.0, 1.04], sat: 1.12, con: 0.0, lift: [0.05, 0.035, 0.06], shadow: [0.03, 0.01, 0.04], mono: 0, grain: 0, vig: 0.3, bloom: 2.6 },
  mono: { tint: [1, 1, 1], sat: 1, con: 0.35, lift: [0.01, 0.01, 0.01], shadow: [0, 0, 0], mono: 1, grain: 0.06, vig: 0.85 },
  dusk: { tint: [1.14, 0.94, 0.84], sat: 1.18, con: 0.22, lift: [0.02, 0.0, 0.03], shadow: [0.02, 0.0, 0.05], mono: 0, grain: 0.01, vig: 0.7 },
};

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene; this.camera = camera;
    this.farm = true;                 // 室内场景关闭水面 / 体积光
    this.quality = 2; this.samples = 4;
    this.dof = { on: false, focus: 15, aperture: 0.6 };
    this.look = null; this.lookCur = JSON.parse(JSON.stringify(LOOKS.natural));
    this.fade = 1;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad);
    this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const D = () => ({ tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() } });
    const mk = (fs, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, fog: false, toneMapped: false, ...o });
    const V2 = () => ({ value: new THREE.Vector2(1, 1) });
    this.m = {
      ao: mk(AO_FS, { ...D(), uRes: V2(), uProjY: { value: 1 }, uRad: { value: 0.95 } }, { defines: { AO_N: 14 } }),
      vol: mk(VOL_FS, { ...WU, ...D(), tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uMist: { value: 0.03 }, uHasShadow: { value: 1 } }, { defines: { VOL_N: 18 } }),
      blur: mk(BLUR_FS, { ...D(), tSrc: { value: null }, uDir: V2() }),
      copy: mk(COPY_FS, { tColor: { value: null }, tAO: { value: null }, tDepth: { value: null }, uAO: { value: 1 } }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth }),
      down: mk(DOWN_FS, { tSrc: { value: null }, uPx: V2(), uFirst: { value: 0 }, uThr: { value: 1.25 } }),
      up: mk(UP_FS, { tSrc: { value: null }, tBase: { value: null }, uPx: V2(), uK: { value: 1 } }),
      dof: mk(DOF_FS, { ...D(), tColor: { value: null }, uRes: V2(), uFocusD: { value: 15 }, uAper: { value: 0.6 }, uTilt: { value: 0 } }),
      final: mk(FINAL_FS, { tColor: { value: null }, tBloom: { value: null }, tVol: { value: null }, uRes: V2(), uVolCol: { value: new THREE.Color() }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3() }, uShadowTint: { value: new THREE.Vector3() }, uExp: { value: 1 }, uBloom: { value: 0.09 }, uVig: { value: 0.4 }, uSat: { value: 1.1 }, uCon: { value: 0.15 }, uTime: WU.uTime, uMono: { value: 0 }, uGrain: { value: 0 }, uSharp: { value: 0.35 }, uFade: { value: 1 } }),
    };
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    const css = renderer.getSize(new THREE.Vector2());
    this.setSize(css.x, css.y);
  }
  setScene(scene, camera) { this.scene = scene; this.camera = camera; }
  _free() { for (const r of [this.A, this.B, this.C, this.h1, this.h2, this.v1, this.v2, ...(this.mips || []), ...(this.ups || [])]) { r?.depthTexture?.dispose(); r?.dispose(); } }
  /* w,h 为 CSS 像素 */
  setSize(w, h) {
    const pr = this.renderer.getPixelRatio();
    const W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr));
    if (this.W === W && this.H === H && this._s === this.samples) return;
    this._free();
    this.W = W; this.H = H; this._s = this.samples;
    const T = THREE.HalfFloatType;
    const rt = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a), Math.max(1, b), { type: T, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, ...o });
    const depth = () => { const d = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter; return d; };
    this.A = rt(W, H, { samples: this.samples, depthBuffer: true, depthTexture: depth() });
    this.B = rt(W, H, { depthBuffer: true, depthTexture: depth() });
    this.C = rt(W, H);
    const hw = W >> 1, hh = H >> 1, R8 = { type: THREE.UnsignedByteType, format: THREE.RedFormat };
    this.h1 = rt(hw, hh, R8); this.h2 = rt(hw, hh, R8);
    this.v1 = rt(hw, hh, { format: THREE.RedFormat }); this.v2 = rt(hw, hh, { format: THREE.RedFormat });
    this.mips = []; this.ups = [];
    let a = hw, b = hh;
    for (let i = 0; i < 6; i++) { this.mips.push(rt(a, b)); if (i < 5) this.ups.push(rt(a, b)); a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); }
  }
  setQuality(q) {
    this.quality = q;
    this.samples = q >= 2 ? 4 : q === 1 ? 2 : 0;
    const n = q >= 3 ? 22 : 14, vn = q >= 3 ? 28 : 18;
    if (this.m.ao.defines.AO_N !== n) { this.m.ao.defines.AO_N = n; this.m.ao.needsUpdate = true; this.m.vol.defines.VOL_N = vn; this.m.vol.needsUpdate = true; }
  }
  _pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.qs, this.qc);
  }
  _depth(mat, rt) { const u = mat.uniforms, c = this.camera; u.tDepth.value = rt.depthTexture; u.uProjInv.value.copy(c.projectionMatrixInverse); u.uViewInv.value.copy(c.matrixWorld); }

  render(dt, ctx = this.ctx || {}) { if (this.farm) this._render(dt, ctx); else neutralWorld(() => this._render(dt, ctx)); }
  _render(dt, ctx) {
    const r = this.renderer, m = this.m, cam = this.camera, q = this.quality;
    const { sky, water } = ctx;
    const farm = this.farm && sky;
    r.info.autoReset = false; r.info.reset();
    const tone = r.toneMapping, ac = r.autoClear;
    r.toneMapping = THREE.NoToneMapping; r.autoClear = false;
    const mask = cam.layers.mask;

    // 1 不透明
    cam.layers.set(0);
    r.setRenderTarget(this.A); r.clear(true, true, false);
    r.shadowMap.autoUpdate = true; r.shadowMap.needsUpdate = true;
    r.render(this.scene, cam);
    r.shadowMap.autoUpdate = false;

    // 2 AO + 体积光
    const hw = this.h1.width, hh = this.h1.height;
    const useAO = q >= 1;
    if (useAO) {
      this._depth(m.ao, this.A); m.ao.uniforms.uRes.value.set(hw, hh); m.ao.uniforms.uProjY.value = cam.projectionMatrix.elements[5];
      this._pass(m.ao, this.h1);
      this._depth(m.blur, this.A);
      m.blur.uniforms.tSrc.value = this.h1.texture; m.blur.uniforms.uDir.value.set(1 / hw, 0); this._pass(m.blur, this.h2);
      m.blur.uniforms.tSrc.value = this.h2.texture; m.blur.uniforms.uDir.value.set(0, 1 / hh); this._pass(m.blur, this.h1);
    }
    const useVol = farm && q >= 2 && sky.sunLight.intensity > 0.05;
    if (useVol) {
      const L = sky.sunLight, sm = L.shadow.map?.depthTexture;
      this._depth(m.vol, this.A);
      m.vol.uniforms.uHasShadow.value = sm && L.castShadow ? 1 : 0;
      m.vol.uniforms.tShadow.value = sm || null; m.vol.uniforms.uShadowM.value.copy(L.shadow.matrix);
      m.vol.uniforms.uMist.value = 0.007 + sky.mist * 0.024 + sky.rain * 0.010;
      this._pass(m.vol, this.v1);
      this._depth(m.blur, this.A);
      m.blur.uniforms.tSrc.value = this.v1.texture; m.blur.uniforms.uDir.value.set(1.6 / hw, 0); this._pass(m.blur, this.v2);
      m.blur.uniforms.tSrc.value = this.v2.texture; m.blur.uniforms.uDir.value.set(0, 1.6 / hh); this._pass(m.blur, this.v1);
    }

    // 3 合入 AO、写回深度
    m.copy.uniforms.tColor.value = this.A.texture; m.copy.uniforms.tDepth.value = this.A.depthTexture;
    m.copy.uniforms.tAO.value = useAO ? this.h1.texture : this.white; m.copy.uniforms.uAO.value = 0.9;
    r.setRenderTarget(this.B); r.clear(true, true, false);
    this._pass(m.copy, this.B);

    // 4 水面 + 半透明
    if (farm && water) { water.bind(this.A, cam, this.W, this.H); water.shared.uFull.value = q >= 1 ? 1 : 0; }
    cam.layers.mask = (1 << LAYER_WATER) | (1 << LAYER_OVER);
    const bg = this.scene.background; this.scene.background = null;      // 带背景色的场景会强制清屏,第二遍必须关掉
    r.setRenderTarget(this.B);
    r.render(this.scene, cam);
    this.scene.background = bg;
    cam.layers.mask = mask;

    // 5 景深
    let src = this.B;
    const tilt = this.dof.on ? 0 : q >= 2 && farm ? (this.dof.tilt ?? 0.22) : 0;
    if (this.dof.on || tilt > 0.01) {
      const u = m.dof.uniforms;
      this._depth(m.dof, this.B); u.tColor.value = this.B.texture; u.uRes.value.set(this.W, this.H);
      u.uFocusD.value = this.dof.focus; u.uAper.value = this.dof.on ? this.dof.aperture : 0; u.uTilt.value = tilt;
      this._pass(m.dof, this.C); src = this.C;
    }

    // 6 辉光
    const look = this.lookCur;
    if (q >= 1) {
      let s = src.texture, sw = this.W, sh = this.H;
      this.mips.forEach((t, i) => { const u = m.down.uniforms; u.tSrc.value = s; u.uPx.value.set(1 / sw, 1 / sh); u.uFirst.value = i ? 0 : 1; this._pass(m.down, t); s = t.texture; sw = t.width; sh = t.height; });
      let up = this.mips[5];
      for (let i = 4; i >= 0; i--) { const u = m.up.uniforms; u.tSrc.value = up.texture; u.tBase.value = this.mips[i].texture; u.uPx.value.set(1 / up.width, 1 / up.height); u.uK.value = 1.0; this._pass(m.up, this.ups[i]); up = this.ups[i]; }
    }

    // 7 合成
    const f = m.final.uniforms;
    f.tColor.value = src.texture; f.tBloom.value = q >= 1 ? this.ups[0].texture : this.black; f.tVol.value = useVol ? this.v1.texture : this.black;
    f.uRes.value.set(this.W, this.H);
    if (useVol) f.uVolCol.value.copy(sky.sunLight.color).multiplyScalar(sky.sunLight.intensity);
    f.uExp.value = (farm ? sky.exposure : (this.indoorExp ?? 1)) * (this.expMul ?? 1);
    f.uBloom.value = 0.062 * (look.bloom || 1);
    f.uTint.value.fromArray(look.tint); f.uLift.value.fromArray(look.lift); f.uShadowTint.value.fromArray(look.shadow);
    f.uSat.value = look.sat; f.uCon.value = look.con; f.uMono.value = look.mono; f.uGrain.value = look.grain; f.uVig.value = look.vig;
    f.uFade.value = this.fade;
    this._pass(m.final, null);
    r.toneMapping = tone; r.autoClear = ac; r.shadowMap.autoUpdate = true;
  }
  /* 平滑过渡到某套调色 */
  setLook(target, k = 1) {
    const a = this.lookCur, b = target;
    for (const n of ['sat', 'con', 'mono', 'grain', 'vig']) a[n] += (b[n] - a[n]) * k;
    a.bloom = (a.bloom || 1) + ((b.bloom || 1) - (a.bloom || 1)) * k;
    for (const n of ['tint', 'lift', 'shadow']) for (let i = 0; i < 3; i++) a[n][i] += (b[n][i] - a[n][i]) * k;
  }
}
