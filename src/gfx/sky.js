/* ============================================================
   天空 / 昼夜循环 / 光照 / 云 / 极光 / 彩虹 / 雨雪落叶
   t: 0 = 午夜, 0.25 = 日出, 0.5 = 正午, 0.75 = 日落
   主平行光白天是太阳、夜里是月亮,两者都投影。
   ============================================================ */
import * as THREE from 'three';
import { WU, NOISE } from './shading.js';
import { lerp, smooth, clamp, TAU } from '../core/util.js';

/* 图层:1 水面  2 半透明叠加(粒子、气泡、光标)—— 见 post.js 的分步渲染 */
export const LAYER_WATER = 1, LAYER_OVER = 2;

const K = (t, top, hor, sun, sunI, hemiS, hemiG, hemiI, fog, exp = 1) => ({
  t, top: new THREE.Color(top), hor: new THREE.Color(hor), sun: new THREE.Color(sun), sunI,
  hs: new THREE.Color(hemiS), hg: new THREE.Color(hemiG), hI: hemiI, fog: new THREE.Color(fog), exp,
});
const KEYS = [
  K(0.00, 0x060d26, 0x182a55, 0x9db8ff, 0.0, 0x5068b0, 0x1c2440, 1.05, 0x141f40, 1.15),
  K(0.20, 0x1f2c60, 0x8a6f92, 0xff9458, 0.2, 0x6a78b0, 0x3a3044, 0.95, 0x5f5a84, 1.1),
  K(0.265, 0x4a7cc0, 0xffb480, 0xffac62, 3.0, 0xa6bce6, 0x6e5640, 1.15, 0xe6b490, 1.06),
  K(0.34, 0x3a7bd0, 0xc4dcee, 0xffe2b8, 4.3, 0xb4d2fa, 0x64733e, 1.25, 0xb9d2e4, 1.0),
  K(0.50, 0x2f74d2, 0xb6d6f0, 0xfff1da, 4.7, 0xbcdaff, 0x6a7c42, 1.3, 0xb4d0e6, 0.98),
  K(0.64, 0x3a7bce, 0xccd9e2, 0xffe0ae, 4.4, 0xb8d2f4, 0x6a703e, 1.25, 0xc0cfd8, 1.0),
  K(0.72, 0x5468ac, 0xffa660, 0xff9a48, 3.9, 0xb4a6c6, 0x6a4a34, 1.2, 0xe09a6a, 1.1),
  K(0.79, 0x2a3c7e, 0xd0708a, 0xff6a42, 0.7, 0x8478ba, 0x3c2e46, 1.05, 0x7c5c84, 1.14),
  K(0.87, 0x0a1538, 0x22305f, 0x9db8ff, 0.0, 0x5068b0, 0x1c2440, 1.05, 0x18254a, 1.15),
  K(1.00, 0x060d26, 0x182a55, 0x9db8ff, 0.0, 0x5068b0, 0x1c2440, 1.05, 0x141f40, 1.15),
];
const MOON = new THREE.Color(0x8fb0ff);
const _c = new THREE.Color(), _g = new THREE.Color();
function sampleKeys(t) {
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const k = clamp((t - a.t) / (b.t - a.t), 0, 1);
  const s = k * k * (3 - 2 * k);
  return {
    top: a.top.clone().lerp(b.top, s), hor: a.hor.clone().lerp(b.hor, s), sun: a.sun.clone().lerp(b.sun, s),
    sunI: lerp(a.sunI, b.sunI, s), hs: a.hs.clone().lerp(b.hs, s), hg: a.hg.clone().lerp(b.hg, s),
    hI: lerp(a.hI, b.hI, s), fog: a.fog.clone().lerp(b.fog, s), exp: lerp(a.exp, b.exp, s),
  };
}

/* 天空颜色函数:天穹与水面反射共用。OCT 决定云的精细度 */
export const SKY_FN = `
${NOISE}
uniform vec3 uTop, uHor, uSunColor, uSunDir, uMoonDir;
uniform float uNight, uCloudy, uAurora, uRainbow, uFlash;
float skyFbm(vec2 p){ float s = 0.0, a = 0.5, n = 0.0; for (int i = 0; i < SKY_OCT; i++) { s += hfNoise(p) * a; n += a; p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= 0.5; } return s / n; }
vec3 skyColor(vec3 d, float time){
  float h = max(d.y, 0.0);
  vec3 col = mix(uHor, uTop, 1.0 - exp(-h * 3.4));
  float sd = max(dot(d, uSunDir), 0.0), up = smoothstep(-0.12, 0.05, uSunDir.y);
  float low = 1.0 - smoothstep(0.05, 0.5, uSunDir.y);
  col += uSunColor * (pow(sd, 6.0) * 0.22 * low * (1.0 - h) + pow(sd, 40.0) * 0.30 + pow(sd, 400.0) * 0.6) * up * (1.0 - uCloudy * 0.8);
  float md = max(dot(d, uMoonDir), 0.0);
  vec3 disc = uSunColor * smoothstep(0.99955, 0.9998, sd) * 14.0 * up * (1.0 - uCloudy)
    + vec3(0.95, 0.97, 1.0) * smoothstep(0.99925, 0.9995, md) * (0.75 + 0.35 * hfNoise(d.xy * 90.0)) * uNight * 2.2 * (1.0 - uCloudy);
  col += vec3(0.4, 0.5, 0.85) * (pow(md, 24.0) * 0.14 + pow(md, 300.0) * 0.4) * uNight;
  #ifdef SKY_STARS
  if (uNight > 0.01) {
    vec3 p = d * 210.0, ip = floor(p); float r = hfHash(ip.xy + ip.z * 31.7);
    float st = step(0.978, r) * smoothstep(0.42, 0.05, length(fract(p) - 0.5)) * (0.5 + 0.5 * sin(time * 2.0 + r * 900.0)) * (0.4 + hfHash(ip.yz) * 1.8);
    float bd = dot(d, normalize(vec3(0.55, 0.42, -0.72)));
    float mw = exp(-bd * bd * 16.0) * (0.35 + skyFbm(d.xz * 5.0 + d.y * 3.0) * 1.0);
    float dust = exp(-bd * bd * 70.0) * skyFbm(d.zy * 9.0);
    float vis = uNight * smoothstep(0.0, 0.22, d.y) * (1.0 - uCloudy);
    col += (vec3(1.0, 0.95, 0.88) * st * (1.0 + mw * 1.2) + vec3(0.22, 0.25, 0.44) * mw * mw * 0.55 * (1.0 - dust * 0.9)) * vis;
  }
  #endif
  if (uAurora > 0.01 && d.y > 0.02) {
    vec3 au = vec3(0.0);
    for (int i = 0; i < 7; i++) {
      float hh = 0.9 + float(i) * 0.16; vec2 q = d.xz / (d.y + 0.28) * hh;
      float n = hfNoise(q * vec2(0.9, 2.2) + vec2(time * 0.05, time * 0.03) + hfNoise(q * 1.4 - time * 0.04) * 1.3);
      float rib = pow(1.0 - abs(n * 2.0 - 1.0), 9.0);
      au += mix(vec3(0.10, 0.95, 0.50), vec3(0.50, 0.22, 0.95), float(i) / 6.0) * rib * (1.0 - float(i) * 0.09);
    }
    col += au * uAurora * 0.27 * smoothstep(0.02, 0.35, d.y) * (1.0 - uCloudy * 0.9);
  }
  col += disc;
  if (d.y > 0.005) {
    vec2 q = d.xz / (d.y + 0.16) * 1.05 + time * vec2(0.0065, 0.0022);
    float n = skyFbm(q + skyFbm(q * 0.6 + 4.0) * 0.55);
    float cov = mix(0.60, 0.20, uCloudy);
    float dn = smoothstep(cov, cov + 0.27, n);
    vec2 sq = q + (uNight > 0.5 ? uMoonDir.xz : uSunDir.xz) * 0.16;
    float lit = clamp((n - skyFbm(sq + skyFbm(sq * 0.6 + 4.0) * 0.55)) * 3.4 + 0.62, 0.0, 1.25);
    vec3 shade_ = mix(uHor, uTop, 0.45) * mix(0.86, 0.60, uCloudy) + 0.02;
    vec3 bright = mix(uHor * 0.75 + uSunColor * 0.42 * up, vec3(0.13, 0.17, 0.30), uNight * (1.0 - up));
    vec3 cc = mix(shade_, bright, lit * (1.0 - uCloudy * 0.55));
    cc += uSunColor * pow(sd, 10.0) * (1.0 - dn) * 0.7 * up;
    col = mix(col, cc, dn * smoothstep(0.005, 0.16, d.y) * 0.95);
  }
  if (uRainbow > 0.01 && d.y > -0.02) {
    float ang = degrees(acos(clamp(dot(d, -uSunDir), -1.0, 1.0)));
    float k = (ang - 39.6) / 3.2, k2 = (54.0 - ang) / 4.6;
    vec3 rb = clamp(vec3(1.5 - abs(k * 4.0 - 3.6), 1.5 - abs(k * 4.0 - 2.1), 1.5 - abs(k * 4.0 - 0.8)), 0.0, 1.0) * smoothstep(0.0, 0.12, k) * smoothstep(1.0, 0.88, k);
    vec3 r2 = clamp(vec3(1.5 - abs(k2 * 4.0 - 3.6), 1.5 - abs(k2 * 4.0 - 2.1), 1.5 - abs(k2 * 4.0 - 0.8)), 0.0, 1.0) * smoothstep(0.0, 0.12, k2) * smoothstep(1.0, 0.88, k2);
    col += (rb * 0.50 + r2 * 0.14) * uRainbow * smoothstep(-0.02, 0.05, d.y);
  }
  return col + uFlash * vec3(0.55, 0.62, 0.9);
}`;

const SKY_VS = `
varying vec3 vDir;
void main(){
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p; gl_Position.z = gl_Position.w * 0.999999;
}`;
const SKY_FS = `
#define SKY_OCT 5
#define SKY_STARS
uniform float uTime;
varying vec3 vDir;
${SKY_FN}
void main(){
  vec3 d = normalize(vDir);
  vec3 c = d.y < 0.0 ? mix(uHor, uHor * 0.72, clamp(-d.y * 3.0, 0.0, 1.0)) : skyColor(d, uTime);
  gl_FragColor = vec4(c, 1.0);
}`;

/* 飘落物:雪花 / 落叶 / 花瓣,GPU 盒内循环 */
class Drift {
  constructor(scene, kind, n) {
    const sd = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) sd[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aS', new THREE.BufferAttribute(sd, 4));
    this.u = { uTime: WU.uTime, uWind: WU.uWind, uC: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uScale: { value: 1000 }, uLight: { value: new THREE.Color(1, 1, 1) } };
    const snow = kind === 'snow';
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, fog: false,
      vertexShader: `
        attribute vec4 aS; uniform float uTime, uWind, uAmt, uScale; uniform vec3 uC; varying float vA; varying vec3 vC; varying float vR;
        void main(){
          const float B = 22.0, H = 18.0;
          float sp = ${snow ? '1.3 + aS.w * 1.1' : '0.55 + aS.w * 0.5'};
          float y = mod(aS.y * H - uTime * sp, H);
          vec2 q = aS.xz * 2.0 * B + vec2(uTime * ${snow ? '0.8' : '1.1'} * uWind, uTime * 0.3 * uWind);
          q += vec2(sin(uTime * (0.7 + aS.w) + aS.x * 40.0), cos(uTime * (0.6 + aS.w * 0.7) + aS.z * 40.0)) * ${snow ? '0.35' : '0.8'};
          vec3 p = vec3(uC.x - B + mod(q.x - uC.x, 2.0 * B), uC.y - 1.0 + y, uC.z - B + mod(q.y - uC.z, 2.0 * B));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float on = step(fract(aS.w * 7.31 + aS.x), uAmt);
          gl_PointSize = on * clamp(${snow ? '(0.045 + aS.w * 0.05)' : '(0.13 + aS.w * 0.08)'} * uScale / max(-mv.z, 0.5), 1.0, 60.0);
          vA = on * smoothstep(0.0, 1.0, y) * smoothstep(H, H - 3.0, y) * smoothstep(0.6, 2.5, -mv.z);
          vR = uTime * (1.0 + aS.w * 2.0) + aS.x * 30.0;
          vC = ${snow ? 'vec3(1.0)' : kind === 'leaf' ? 'mix(mix(vec3(0.86,0.50,0.07), vec3(0.78,0.22,0.05), aS.z), vec3(0.80,0.62,0.10), step(0.7, aS.x))' : 'mix(vec3(1.0,0.62,0.76), vec3(1.0,0.88,0.93), aS.z)'};
        }`,
      fragmentShader: `
        varying float vA; varying vec3 vC; varying float vR; uniform vec3 uLight;
        void main(){
          vec2 p = gl_PointCoord - 0.5; float a;
          ${snow ? 'a = smoothstep(0.5, 0.12, length(p));' : `
          float c = cos(vR), s = sin(vR); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
          p.y /= 0.30 + 0.7 * abs(cos(vR * 0.73));
          float w = 0.23 * (1.0 - pow(abs(p.x) * 2.1, 2.0)); a = smoothstep(0.02, -0.02, abs(p.y) - w);`}
          if (a * vA < 0.02) discard;
          gl_FragColor = vec4(vC * uLight, a * vA * ${snow ? '0.9' : '1.0'});
        }`,
    });
    this.mesh = new THREE.Points(g, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false;
    this.mesh.layers.set(LAYER_OVER);
    scene.add(this.mesh);
  }
  set(amt, center, light) { this.mesh.visible = amt > 0.004; this.u.uAmt.value = amt; this.u.uC.value.copy(center); this.u.uLight.value.copy(light); }
}

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.t = 0.3;
    this.dayLen = 720;      // 一昼夜 12 分钟
    this.paused = false;
    this.weather = 'clear';
    this.cloudy = 0; this.cloudyTarget = 0.1;
    this.rain = 0; this.rainTarget = 0;
    this.snow = 0; this.snowTarget = 0;
    this.leafAmt = 0; this.petalAmt = 0;
    this.aurora = 0; this.auroraTarget = 0;
    this.rainbow = 0; this.flash = 0; this.mist = 0;
    this.exposure = 1;
    this.shadowExt = 26;

    this.skyU = {
      uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunColor: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
      uNight: { value: 0 }, uTime: WU.uTime, uCloudy: { value: 0 }, uAurora: { value: 0 }, uRainbow: { value: 0 }, uFlash: { value: 0 },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(10, 48, 32),
      new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    dome.renderOrder = 10;             // 最后画,只补没有被遮住的像素
    dome.frustumCulled = false;
    this.dome = dome;
    scene.add(dome);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
    scene.add(this.hemi);
    this.sunLight = new THREE.DirectionalLight(0xffffff, 3);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const sc = this.sunLight.shadow.camera;
    sc.near = 1; sc.far = 170;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;
    this.sunLight.shadow.radius = 2.2;
    scene.add(this.sunLight, this.sunLight.target);
    scene.fog = new THREE.FogExp2(0xcfe4f4, 0.007);

    this.rainMesh = this._makeRain();
    scene.add(this.rainMesh);
    this.flakes = new Drift(scene, 'snow', 5200);
    this.leaves = new Drift(scene, 'leaf', 900);
    this.petals = new Drift(scene, 'petal', 900);

    this.night = 0;
    this._focus = new THREE.Vector3();
    this.keyDir = new THREE.Vector3(0, 1, 0);
    this.setTime(this.t);
  }

  _makeRain() {
    const N = 5200;
    const seed = new Float32Array(N * 6), end = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const x = Math.random(), y = Math.random(), z = Math.random();
      for (let k = 0; k < 2; k++) { const o = i * 2 + k; seed[o * 3] = x; seed[o * 3 + 1] = y; seed[o * 3 + 2] = z; end[o] = k; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.rainU = { uTime: WU.uTime, uCenter: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.rainU, transparent: true, depthWrite: false, fog: false,
      vertexShader: `
        attribute vec3 aSeed; attribute float aEnd;
        uniform float uTime; uniform vec3 uCenter; uniform float uAmt;
        varying float vA;
        void main(){
          float H = 26.0; float B = 34.0;
          float y = mod(aSeed.y * H - uTime * (22.0 + aSeed.z * 8.0), H);
          vec3 p = vec3(0.0, y + uCenter.y - 2.0, 0.0);
          p.xz = uCenter.xz + mod((aSeed.xz - 0.5) * 2.0 * B - uCenter.xz + B, 2.0 * B) - B;
          p += aEnd * vec3(0.09, 0.85, 0.03);
          vA = (1.0 - aEnd * 0.6) * smoothstep(0.0, 3.0, y) * step(aSeed.x * 0.999, uAmt);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying float vA; uniform vec3 uLight; void main(){ gl_FragColor = vec4(uLight, vA * 0.42); }`,
    });
    const ls = new THREE.LineSegments(g, mat);
    ls.frustumCulled = false;
    ls.renderOrder = 5;
    ls.visible = false;
    ls.layers.set(LAYER_OVER);
    return ls;
  }

  setWeather(w) {
    const was = this.weather;
    this.weather = w;
    this.cloudyTarget = w === 'rain' || w === 'storm' ? 1 : w === 'snow' ? 0.85 : w === 'cloudy' ? 0.62 : 0.12;
    this.rainTarget = w === 'rain' || w === 'storm' ? 1 : 0;
    this.snowTarget = w === 'snow' ? 1 : 0;
    if ((was === 'rain' || was === 'storm') && (w === 'clear' || w === 'cloudy')) this._bow = 95;     // 雨过天晴:彩虹
  }
  setTime(t) {
    this.t = ((t % 1) + 1) % 1;
    this.apply(0);
  }
  /* 太阳方向 */
  sunDir(out = new THREE.Vector3()) {
    const a = (this.t - 0.25) * TAU;
    return out.set(Math.cos(a) * 0.86, Math.sin(a), -0.5 + Math.cos(a) * 0.15).normalize();
  }
  get hour() { return this.t * 24; }
  get isNight() { return this.night > 0.5; }

  update(dt, focus) {
    if (!this.paused) this.t = (this.t + dt / this.dayLen) % 1;
    const ease = (v, g, k) => lerp(v, g, 1 - Math.exp(-dt * k));
    this.cloudy = ease(this.cloudy, this.cloudyTarget, 0.5);
    this.rain = ease(this.rain, this.rainTarget, 0.4);
    this.snow = ease(this.snow, this.snowTarget, 0.4);
    this.aurora = ease(this.aurora, this.auroraTarget, 0.4);
    if (this._bow > 0) { this._bow -= dt; this.rainbow = ease(this.rainbow, this.cloudy < 0.6 ? 1 : 0, 0.35); } else this.rainbow = ease(this.rainbow, 0, 0.3);
    WU.uWet.value = ease(WU.uWet.value, this.rain > 0.3 ? 1 : 0, this.rain > 0.3 ? 0.35 : 0.035);
    // 雷暴
    this.flash = Math.max(0, this.flash - dt * 3.2);
    if (this.weather === 'storm' && this.rain > 0.6) {
      this._bolt = (this._bolt ?? 6) - dt;
      if (this._bolt <= 0) { this._bolt = 5 + Math.random() * 11; this.flash = 1; this.onThunder?.(0.4 + Math.random() * 1.6); }
      else if (this._bolt > 4.85 && this._bolt < 4.95) this.flash = 0.8;
    }
    if (focus) this._focus.copy(focus);
    this.apply(dt);
  }

  apply(dt) {
    const k = sampleKeys(this.t);
    const sd = this.sunDir();
    const sunY = sd.y, u = this.skyU;
    const dayK = smooth(-0.08, 0.14, sunY);        // 白天程度
    this.dayK = dayK;
    this.night = 1 - smooth(-0.14, 0.08, sunY);
    const grey = this.cloudy * 0.55 + this.rain * 0.25 + this.snow * 0.12;
    const dark = 1 - grey * 0.68;

    _g.setRGB(0.42, 0.48, 0.56).multiplyScalar(0.12 + dayK * 0.88);
    u.uTop.value.copy(k.top).lerp(_c.copy(_g).multiplyScalar(0.72), this.cloudy * 0.7);
    u.uHor.value.copy(k.hor).lerp(_c.copy(_g).multiplyScalar(0.98), this.cloudy * 0.62);
    u.uSunColor.value.copy(k.sun);
    u.uSunDir.value.copy(sd);
    u.uMoonDir.value.copy(sd).multiplyScalar(-1);
    u.uNight.value = this.night;
    u.uCloudy.value = this.cloudy;
    u.uAurora.value = this.aurora * this.night;
    u.uRainbow.value = this.rainbow * dayK;
    u.uFlash.value = this.flash * 0.5;

    // 主光:白天太阳 / 夜晚月亮(交接时强度接近 0,看不出跳变)
    const isSun = sunY > -0.03, L = this.sunLight;
    const kd = this.keyDir.copy(sd); if (!isSun) kd.multiplyScalar(-1);
    if (kd.y < 0.2) { kd.y = 0.2; kd.normalize(); }
    if (isSun) { L.color.copy(k.sun); L.intensity = k.sunI * dark * smooth(-0.03, 0.09, sunY) * (1 - this.rain * 0.35) * (1 - this.snow * 0.2); }
    else { L.color.copy(MOON); L.intensity = 1.35 * smooth(-0.03, -0.2, sunY) * (1 - this.cloudy * 0.6); }
    // 阴影盒:中心按光空间 texel 对齐,避免移动时抖动
    const f = this._focus, ext = this.shadowExt, sc = L.shadow.camera;
    if (sc.right !== ext) { sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.updateProjectionMatrix(); }
    const tx = (ext * 2) / L.shadow.mapSize.x;
    _z.copy(kd); _x.set(0, 1, 0).cross(_z).normalize(); _y.copy(_z).cross(_x);
    const px = Math.round(f.dot(_x) / tx) * tx, py = Math.round(f.dot(_y) / tx) * tx, pz = f.dot(_z);
    L.target.position.set(0, 0, 0).addScaledVector(_x, px).addScaledVector(_y, py).addScaledVector(_z, pz);
    L.position.copy(L.target.position).addScaledVector(kd, 85);
    L.target.updateMatrixWorld(); L.updateMatrixWorld();
    L.castShadow = L.intensity > 0.05 && this.shadowsEnabled !== false;

    // 半球光 & 雾
    this.hemi.color.copy(k.hs); this.hemi.groundColor.copy(k.hg);
    const snowy = WU.uSeasonB.value.x;
    this.hemi.groundColor.lerp(_c.copy(k.hs).multiplyScalar(0.7), snowy * 0.6);
    this.hemi.intensity = k.hI * (1 - grey * 0.28) * (1 - snowy * 0.12) + this.flash * 2.5;
    const fogC = this.scene.fog.color.copy(k.fog).lerp(_c.copy(_g).multiplyScalar(0.92), this.cloudy * 0.5);
    const morning = Math.exp(-Math.pow((this.t - 0.275) / 0.045, 2)), eve = Math.exp(-Math.pow((this.t - 0.735) / 0.04, 2));
    this.mist = morning * (1 - this.cloudy * 0.5) + eve * 0.45;
    this.scene.fog.density = 0.0052 + this.cloudy * 0.0018 + this.rain * 0.006 + this.snow * 0.007 + this.mist * 0.0020;
    this.exposure = k.exp * (1 - snowy * 0.12 * dayK);

    // 全局着色量
    WU.uSunDirW.value.copy(kd);
    WU.uSunCol.value.copy(L.color).multiplyScalar(L.intensity / 3.2);
    WU.uFogSun.value.copy(L.color).multiplyScalar(isSun ? 0.24 * smooth(0, 0.6, L.intensity) * (1 - this.cloudy * 0.7) * (1.25 - sunY * 0.8) : 0.05).lerp(_c.copy(fogC).multiplyScalar(0), 0);
    const c = WU.uCloud.value;
    c.x -= dt * 0.9; c.y -= dt * 0.32;
    c.z = 0.30 + this.cloudy * 0.4;
    c.w = 0.62 * dayK * (1 - this.cloudy * 0.55) + 0.25 * this.night * (1 - this.cloudy);
    WU.uGlow.value = lerp(0.5, 2.4, this.night);
    WU.uWind.value = 1 + this.cloudy * 0.45 + this.rain * 0.7 + this.snow * 0.2;
    if (this.weather === 'storm') WU.uWind.value += 0.6 * this.rain;

    // 雨雪叶
    const amb = _amb.copy(this.hemi.color).multiplyScalar(this.hemi.intensity * 0.42).add(_c.copy(L.color).multiplyScalar(L.intensity * 0.14));
    this.rainMesh.visible = this.rain > 0.02;
    this.rainU.uAmt.value = this.rain;
    this.rainU.uCenter.value.copy(f);
    this.rainU.uLight.value.copy(amb).multiplyScalar(1.3);
    this.flakes.set(this.snow * 0.95, f, _c.copy(amb).multiplyScalar(1.7));
    const calm = 1 - Math.max(this.rain, this.snow);
    this.leaves.set(this.leafAmt * calm, f, _c.copy(amb).multiplyScalar(1.5));
    this.petals.set(this.petalAmt * calm, f, _c.copy(amb).multiplyScalar(1.35));
    this.ambient = amb;
  }
  setPointScale(s) { for (const d of [this.flakes, this.leaves, this.petals]) d.u.uScale.value = s; }
}
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _amb = new THREE.Color();
