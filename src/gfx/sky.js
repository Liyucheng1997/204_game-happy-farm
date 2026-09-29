/* ============================================================
   天空 / 昼夜循环 / 光照 / 云 / 雨
   t: 0 = 午夜, 0.25 = 日出, 0.5 = 正午, 0.75 = 日落
   ============================================================ */
import * as THREE from 'three';
import { Model } from '../gfx/builder.js';
import { U } from './materials.js';
import { lerp, smooth, clamp, TAU, mulberry32 } from '../core/util.js';

const K = (t, top, hor, sun, sunI, hemiS, hemiG, hemiI, fog, exp = 1) => ({
  t, top: new THREE.Color(top), hor: new THREE.Color(hor), sun: new THREE.Color(sun), sunI,
  hs: new THREE.Color(hemiS), hg: new THREE.Color(hemiG), hI: hemiI, fog: new THREE.Color(fog), exp,
});
const KEYS = [
  K(0.00, 0x040914, 0x0e1a38, 0x8aa8ff, 0.0, 0x2a3a6a, 0x141c30, 0.55, 0x0e1830, 1.25),
  K(0.20, 0x1c2858, 0x7a6688, 0xff9a60, 0.3, 0x5a6a9a, 0x3a3448, 0.7, 0x7a6a88, 1.15),
  K(0.27, 0x5288cc, 0xffb884, 0xffc484, 2.0, 0xa8c4e8, 0x7a6a50, 0.95, 0xf0c8a0, 1.0),
  K(0.36, 0x4a90e0, 0xbfdcf5, 0xfff0d8, 3.0, 0xcfe8ff, 0x7a9a58, 1.05, 0xcfe4f4, 1.0),
  K(0.50, 0x3a86e6, 0xbcdcf8, 0xfff6e8, 3.3, 0xd4ecff, 0x82a860, 1.1, 0xc8e2f6, 1.0),
  K(0.64, 0x4a8ee0, 0xc8def0, 0xffe8c0, 3.0, 0xd0e4f8, 0x7a9a58, 1.05, 0xcce0f0, 1.0),
  K(0.73, 0x5a68a8, 0xffa060, 0xffa458, 1.9, 0xc0a8b8, 0x6a5048, 0.9, 0xf0a878, 1.0),
  K(0.80, 0x243a78, 0xb06a80, 0xff6a50, 0.35, 0x6a70a8, 0x3a3048, 0.7, 0x8a6a88, 1.1),
  K(0.88, 0x0a1232, 0x18244a, 0x8aa8ff, 0.0, 0x2a3a6a, 0x141c30, 0.55, 0x121e3e, 1.25),
  K(1.00, 0x040914, 0x0e1a38, 0x8aa8ff, 0.0, 0x2a3a6a, 0x141c30, 0.55, 0x0e1830, 1.25),
];
const _c = new THREE.Color();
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

const SKY_VS = `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w * 0.99999;
}`;
const SKY_FS = `
uniform vec3 uTop, uHor, uSunColor, uSunDir, uMoonDir;
uniform float uNight, uTime, uCloudy;
varying vec3 vDir;
float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
void main(){
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHor, uTop, pow(h, 0.5));
  col = mix(col, uHor, uCloudy * 0.55);
  if (d.y < 0.0) col = mix(uHor, uHor * 0.7, clamp(-d.y * 3.0, 0.0, 1.0));
  float sd = max(dot(d, uSunDir), 0.0);
  float sunV = smoothstep(0.9993, 0.9997, sd) * 3.0 + pow(sd, 90.0) * 0.5 + pow(sd, 8.0) * 0.28;
  col += uSunColor * sunV * (1.0 - uCloudy * 0.75) * step(-0.05, uSunDir.y);
  float md = dot(d, uMoonDir);
  col += vec3(0.9, 0.94, 1.0) * smoothstep(0.9985, 0.9989, md) * uNight * 1.2 * (1.0 - uCloudy);
  col += vec3(0.5, 0.6, 0.9) * pow(max(md, 0.0), 30.0) * 0.12 * uNight;
  // stars
  vec3 p = d * 260.0; vec3 ip = floor(p);
  float r = h13(ip);
  float dd = length(fract(p) - 0.5);
  float st = step(0.985, r) * smoothstep(0.32, 0.05, dd) * (0.55 + 0.45 * sin(uTime * 2.0 + r * 60.0));
  col += vec3(1.0, 0.97, 0.9) * st * uNight * smoothstep(0.0, 0.25, d.y) * (1.0 - uCloudy);
  gl_FragColor = vec4(col, 1.0);
}`;

/* 低多边形云团 */
function cloudModel(seed) {
  const rng = mulberry32(seed);
  const m = new Model();
  const n = 5 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i++) {
    const x = (i - n / 2) * 2.2 + (rng() - 0.5), r = 2.2 + rng() * 2.2 - Math.abs(i - n / 2) * 0.28;
    m.ico(Math.max(1.4, r), { p: [x, r * 0.35, (rng() - 0.5) * 2.5], s: [1.2, 0.8, 1], c: 0xf6f8ff, c2: 0xffffff, detail: 1, jit: 0.2, seed: seed + i, ao: 0.35 });
  }
  return m;
}

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.t = 0.3;
    this.dayLen = 720;      // 一昼夜 12 分钟
    this.paused = false;
    this.weather = 'clear';
    this.cloudy = 0;        // 平滑后的云量 0~1
    this.cloudyTarget = 0.1;
    this.rain = 0;          // 平滑后的雨量
    this.rainTarget = 0;

    // 天空穹顶
    this.skyU = {
      uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunColor: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
      uNight: { value: 0 }, uTime: U.uTime, uCloudy: { value: 0 },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(500, 32, 20),
      new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.dome = dome;
    scene.add(dome);

    // 灯光
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
    scene.add(this.hemi);
    this.sunLight = new THREE.DirectionalLight(0xffffff, 3);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const sc = this.sunLight.shadow.camera;
    sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 120;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.04;
    this.sunLight.shadow.radius = 3;
    scene.add(this.sunLight, this.sunLight.target);
    this.moonLight = new THREE.DirectionalLight(0x8aa8ff, 0);
    scene.add(this.moonLight, this.moonLight.target);
    scene.fog = new THREE.FogExp2(0xcfe4f4, 0.007);

    // 云
    this.clouds = new THREE.Group();
    this.cloudMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, transparent: true, opacity: 0.95 });
    this.cloudList = [];
    const rng = mulberry32(99);
    for (let i = 0; i < 16; i++) {
      const me = new THREE.Mesh(cloudModel(i * 7 + 3).build(), this.cloudMat);
      const sc2 = 1.2 + rng() * 1.6;
      me.scale.set(sc2, sc2 * (0.7 + rng() * 0.3), sc2);
      me.position.set((rng() - 0.5) * 260, 34 + rng() * 22, (rng() - 0.5) * 260);
      me.rotation.y = rng() * TAU;
      me.userData.speed = 0.6 + rng() * 0.8;
      me.userData.rank = i / 16;
      this.clouds.add(me);
      this.cloudList.push(me);
    }
    scene.add(this.clouds);

    // 雨
    this.rainMesh = this._makeRain();
    scene.add(this.rainMesh);

    this.night = 0;
    this._focus = new THREE.Vector3();
    this.setTime(this.t);
  }

  _makeRain() {
    const N = 2600;
    const pos = new Float32Array(N * 2 * 3);
    const seed = new Float32Array(N * 2 * 3);
    const end = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const x = Math.random(), y = Math.random(), z = Math.random();
      for (let k = 0; k < 2; k++) {
        const o = (i * 2 + k);
        seed[o * 3] = x; seed[o * 3 + 1] = y; seed[o * 3 + 2] = z;
        end[o] = k;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.rainU = { uTime: U.uTime, uCenter: { value: new THREE.Vector3() }, uAmt: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.rainU, transparent: true, depthWrite: false, fog: false,
      vertexShader: `
        attribute vec3 aSeed; attribute float aEnd;
        uniform float uTime; uniform vec3 uCenter; uniform float uAmt;
        varying float vA;
        void main(){
          float H = 26.0; float B = 34.0;
          float y = mod(aSeed.y * H - uTime * (22.0 + aSeed.z * 8.0), H);
          vec3 p = vec3((aSeed.x - 0.5) * 2.0 * B, y, (aSeed.z - 0.5) * 2.0 * B);
          p.xz += uCenter.xz - mod(uCenter.xz, 1.0) * 0.0;
          p.xz = uCenter.xz + mod(p.xz - uCenter.xz + B, 2.0 * B) - B;
          p.y += uCenter.y - 2.0;
          p += aEnd * vec3(0.09, 0.85, 0.03);
          vA = (1.0 - aEnd * 0.6) * smoothstep(0.0, 3.0, y) * step(aSeed.x, uAmt);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(0.72, 0.8, 0.95, vA * 0.42); }`,
    });
    const ls = new THREE.LineSegments(g, mat);
    ls.frustumCulled = false;
    ls.renderOrder = 5;
    ls.visible = false;
    return ls;
  }

  setWeather(w) {
    this.weather = w;
    this.cloudyTarget = w === 'rain' ? 1 : w === 'cloudy' ? 0.65 : 0.12;
    this.rainTarget = w === 'rain' ? 1 : 0;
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
    if (!this.paused) {
      this.t = (this.t + dt / this.dayLen) % 1;
    }
    this.cloudy = lerp(this.cloudy, this.cloudyTarget, 1 - Math.exp(-dt * 0.5));
    this.rain = lerp(this.rain, this.rainTarget, 1 - Math.exp(-dt * 0.4));
    if (focus) this._focus.copy(focus);
    this.apply(dt);
  }

  apply(dt) {
    const k = sampleKeys(this.t);
    const sd = this.sunDir();
    const sunY = sd.y;
    const dayK = smooth(-0.08, 0.14, sunY);        // 白天程度
    this.night = 1 - smooth(-0.14, 0.08, sunY);
    const grey = this.cloudy * 0.5 + this.rain * 0.25;
    const dark = 1 - grey * 0.55;

    // 天空色
    const gcol = _c.setRGB(0.55, 0.6, 0.66);
    this.skyU.uTop.value.copy(k.top).lerp(gcol.clone().multiplyScalar(0.7 * (0.25 + dayK * 0.75)), this.cloudy * 0.6);
    this.skyU.uHor.value.copy(k.hor).lerp(gcol.clone().multiplyScalar(0.85 * (0.25 + dayK * 0.75)), this.cloudy * 0.55);
    this.skyU.uSunColor.value.copy(k.sun);
    this.skyU.uSunDir.value.copy(sd);
    this.skyU.uMoonDir.value.copy(sd).multiplyScalar(-1);
    this.skyU.uNight.value = this.night;
    this.skyU.uCloudy.value = this.cloudy * 0.9;

    // 太阳光(阴影)
    const shadowDir = sd.clone();
    if (shadowDir.y < 0.3) { shadowDir.y = 0.3; shadowDir.normalize(); }
    const f = this._focus;
    // 光源位置按 texel 对齐,避免阴影抖动
    const step = 52 / 2048;
    const fx = Math.round(f.x / step) * step, fz = Math.round(f.z / step) * step;
    this.sunLight.target.position.set(fx, 0, fz);
    this.sunLight.position.set(fx + shadowDir.x * 70, shadowDir.y * 70, fz + shadowDir.z * 70);
    this.sunLight.color.copy(k.sun);
    this.sunLight.intensity = k.sunI * dark * smooth(-0.02, 0.16, sunY) * (1 - this.rain * 0.3);
    this.sunLight.castShadow = this.sunLight.intensity > 0.05 && this.shadowsEnabled !== false;

    // 月光
    const md = sd.clone().multiplyScalar(-1);
    this.moonLight.position.set(md.x * 60, Math.max(md.y, 0.3) * 60, md.z * 60);
    this.moonLight.position.add(f);
    this.moonLight.target.position.copy(f);
    this.moonLight.intensity = 0.55 * this.night * (1 - this.cloudy * 0.5);

    // 半球光 & 雾
    this.hemi.color.copy(k.hs);
    this.hemi.groundColor.copy(k.hg);
    this.hemi.intensity = k.hI * (1 - grey * 0.3);
    const fogC = k.fog.clone().lerp(gcol.clone().multiplyScalar(0.8 * (0.2 + dayK * 0.8)), this.cloudy * 0.45);
    this.scene.fog.color.copy(fogC);
    this.scene.fog.density = 0.0062 + this.cloudy * 0.002 + this.rain * 0.006;
    this.renderer.toneMappingExposure = k.exp;

    // 云
    this.cloudMat.color.setRGB(1, 1, 1).lerp(_c.setRGB(0.5, 0.52, 0.58), this.cloudy * 0.8).multiplyScalar(0.55 + dayK * 0.5);
    for (const c of this.cloudList) {
      c.position.x += dt * c.userData.speed * 1.1;
      if (c.position.x > 150) c.position.x = -150;
      c.visible = c.userData.rank < 0.18 + this.cloudy * 0.85;
    }
    // 雨
    this.rainMesh.visible = this.rain > 0.02;
    this.rainU.uAmt.value = this.rain;
    this.rainU.uCenter.value.copy(this._focus);

    // 发光体亮度
    U.uGlow.value = lerp(0.5, 2.3, this.night);
    U.uWind.value = 1 + this.cloudy * 0.6 + this.rain * 0.8;
    this.dome.position.copy(this._focus);
  }
}
