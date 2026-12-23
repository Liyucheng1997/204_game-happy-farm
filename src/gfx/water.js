/* ============================================================
   水面:读取已渲染好的画面颜色与深度(post.js 提供)
   · 折射 + 按水深吸收   · 屏幕空间反射,射不中则取天空
   · 岸线泡沫由真实深度差得到(岩石、岸边自动出现)
   · 水底焦散、雨点涟漪、冬天沿岸结冰
   ============================================================ */
import * as THREE from 'three';
import { WU, WORLD_PARS, FOG_FN } from './shading.js';
import { SKY_FN, LAYER_WATER } from './sky.js';
import { EXT, LAKE_Y, POND_Y } from './terrain.js';

const VS = `
varying vec3 vWorld; varying vec3 vLocal;
void main(){
  vLocal = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FS = `
#define SKY_OCT 3
${WORLD_PARS}
${SKY_FN}
${FOG_FN}
uniform int uMode; uniform sampler2D tColor, tDepth; uniform vec2 uRes; uniform mat4 uProj, uProjInv; uniform mat4 uViewInv;
uniform vec3 uAbsorb, uDeep, uFogColor, uAmb; uniform float uFogDensity, uStrength, uRain, uFull;
varying vec3 vWorld; varying vec3 vLocal;
vec3 viewAt(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 p = uProjInv * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float waveH(vec2 p, float t){
  float h = 0.0;
  h += sin(dot(p, vec2(1.0, 0.3)) * 1.3 + t * 1.1) * 0.040;
  h += sin(dot(p, vec2(-0.5, 1.0)) * 2.1 + t * 1.6) * 0.022;
  h += (hfNoise(p * 1.7 + vec2(t * 0.35, t * 0.22)) - 0.5) * 0.070;
  h += (hfNoise(p * 4.3 - vec2(t * 0.55, -t * 0.4)) - 0.5) * 0.026;
  return h * uStrength;
}
vec2 ripple(vec2 p, float t){
  vec2 g = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    vec2 q = p * (1.5 + float(i) * 0.9) + float(i) * 7.3, c = floor(q), f = fract(q) - 0.5;
    float r = hfHash(c + float(i)), ph = fract(t * 0.9 + r * 7.0);
    vec2 o = f - (vec2(hfHash(c + 3.1), hfHash(c + 8.7)) - 0.5) * 0.5; float d = length(o);
    float w = sin((d - ph * 0.45) * 48.0) * smoothstep(0.07, 0.0, abs(d - ph * 0.45)) * (1.0 - ph);
    g += o / max(d, 0.01) * w;
  }
  return g;
}
float caustic(vec2 p, float t){
  float c = 0.0; vec2 q = p * 2.6;
  for (int i = 0; i < 2; i++) { q += vec2(sin(q.y * 1.3 + t * 0.9), cos(q.x * 1.2 - t * 0.8)) * 0.6; c += pow(1.0 - abs(hfNoise(q * 1.2 + t * 0.25) * 2.0 - 1.0), 9.0) * 0.6; q = q * 1.35 + 4.0; }
  return c;
}
void main(){
  if (uMode == 1 && length(vLocal.xz) > 1.0) discard;
  vec2 suv = gl_FragCoord.xy / uRes;
  vec3 toF = vWorld - cameraPosition; float dist = length(toF); vec3 V = toF / dist;
  float t = uTime; vec2 p = vWorld.xz;
  float fadeN = 1.0 / (1.0 + dist * 0.018);
  const float e = 0.06;
  float h0 = waveH(p, t);
  vec3 N = normalize(vec3(-(waveH(p + vec2(e, 0.0), t) - h0) / e * fadeN, 1.0, -(waveH(p + vec2(0.0, e), t) - h0) / e * fadeN));
  if (uRain > 0.05 && dist < 60.0) { vec2 r = ripple(p, t) * uRain * 0.55; N = normalize(N + vec3(r.x, 0.0, r.y)); }
  vec4 sea = seasonAt(p);

  // 折射
  vec3 bed = (uViewInv * vec4(viewAt(suv), 1.0)).xyz;
  float thick0 = distance(bed, vWorld);
  vec2 ruv = clamp(suv + N.xz * vec2(1.0, -1.0) * 0.10 * clamp(thick0, 0.0, 1.0) / (1.0 + dist * 0.10), 0.001, 0.999);
  vec3 bedR = (uViewInv * vec4(viewAt(ruv), 1.0)).xyz;
  if (bedR.y > vWorld.y + 0.01) { ruv = suv; bedR = bed; }
  float thick = distance(bedR, vWorld), dv = max(vWorld.y - bedR.y, 0.0), dvS = max(vWorld.y - bed.y, 0.0);
  vec3 under = min(texture2D(tColor, ruv).rgb, vec3(4.0));
  float cs = cloudShadow(vWorld);
  float ca = caustic(bedR.xz + N.xz * 0.2, t) * exp(-dv * 1.1) * smoothstep(0.0, 0.10, dv);
  under *= 1.0 + ca * 1.1 * dot(uSunCol, vec3(0.333)) * cs * max(uSunDirW.y, 0.0);
  vec3 ab = exp(-uAbsorb * (thick * 0.55 + dv * 0.75));
  vec3 body = uDeep * (uAmb + uSunCol * 0.30 * cs);
  vec3 col = under * ab + body * (1.0 - ab);

  // 反射
  vec3 R = reflect(V, N); R.y = abs(R.y) + 0.02; R = normalize(R);
  vec3 refl = skyColor(R, t);
  float hitK = 0.0;
  if (uFull > 0.5) {
    vec3 vp = (viewMatrix * vec4(vWorld, 1.0)).xyz, vr = normalize((viewMatrix * vec4(R, 0.0)).xyz);
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float st = 0.10 + dist * 0.008, s = st * (0.4 + jit);
    for (int i = 0; i < 26; i++) {
      vec3 q = vp + vr * s; vec4 c = uProj * vec4(q, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || q.z > -0.2) break;
      float dz = viewAt(uv).z - q.z;
      if (dz > 0.0 && dz < st * 2.2 + 0.25) {
        vec2 ed = smoothstep(vec2(0.0), vec2(0.10), uv) * smoothstep(vec2(1.0), vec2(0.90), uv);
        hitK = ed.x * ed.y; refl = mix(refl, min(texture2D(tColor, uv).rgb, vec3(3.0)), hitK); break;
      }
      st *= 1.14; s += st;
    }
  }
  float nv = max(dot(N, -V), 0.0);
  float fres = 0.025 + 0.975 * pow(1.0 - nv, 5.0); fres = clamp(fres * 1.15 + 0.03, 0.0, 1.0);
  col = mix(col, refl, fres);
  // 阳光碎闪
  vec3 H = normalize(uSunDirW - V);
  vec3 N2 = normalize(N + vec3(hfNoise(p * 14.0 + t * 1.3) - 0.5, 0.0, hfNoise(p * 14.0 - t * 1.1 + 9.0) - 0.5) * 0.10);
  col += uSunCol * (pow(max(dot(N2, H), 0.0), 520.0) * 9.0 + pow(max(dot(N, H), 0.0), 60.0) * 0.10) * cs;
  // 岸线泡沫
  float fn = hfNoise(p * 5.0 + vec2(t * 0.25, -t * 0.2)) * 0.6 + hfNoise(p * 13.0 - t * 0.3) * 0.4;
  float w = uMode == 0 ? 0.42 : 0.055;
  float band = 1.0 - smoothstep(0.0, w, dvS + (uMode == 0 ? sin(t * 0.9 + p.x * 0.25 + hfNoise(p * 0.3) * 6.0) * 0.10 : 0.0));
  float foam = smoothstep(0.42, 0.62, band * 0.75 + fn * 0.42) * smoothstep(0.0, 0.02, dvS);
  col = mix(col, (uAmb * 1.5 + uSunCol * 0.75 * cs), foam * (uMode == 0 ? 0.8 : 0.30));
  // 冰
  if (sea.x > 0.01) {
    float iw = uMode == 0 ? 0.9 : 0.33;
    float ik = smoothstep(0.46, 0.54, (1.0 - smoothstep(0.0, iw, dvS)) * 0.72 + hfNoise(p * 1.1) * 0.35 + hfNoise(p * 6.0) * 0.08 + sea.x * 0.12 - 0.12) * smoothstep(0.35, 0.9, sea.x);
    float crack = smoothstep(0.045, 0.0, abs(hfNoise(p * 1.9 + hfNoise(p * 5.0) * 0.3) - 0.5)) * 0.35;
    vec3 ice = vec3(0.62, 0.78, 0.88) * (uAmb * 1.05 + uSunCol * 0.62 * cs) * (0.82 + hfNoise(p * 9.0) * 0.18) + crack * 0.35 * uAmb;
    ice = mix(ice, under * vec3(0.7, 0.9, 1.0), 0.22);
    vec3 Ri = reflect(V, vec3(0.0, 1.0, 0.0));
    ice = mix(ice, skyColor(Ri, t), 0.06 + 0.5 * pow(1.0 - max(-V.y, 0.0), 4.0)) + uSunCol * pow(max(dot(normalize(uSunDirW - V), vec3(0.0, 1.0, 0.0)), 0.0), 220.0) * 0.8;
    col = mix(col, ice, ik * 0.94);
  }
  col = hfFog(col, toF, cameraPosition, uFogColor, uFogDensity, uSunDirW);
  gl_FragColor = vec4(col, smoothstep(0.0, 0.035, dvS));
}`;

export class Water {
  constructor(scene, terrain, sky) {
    this.scene = scene;
    this.shared = {
      tColor: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
      uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() },
      uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0.006 }, uAmb: { value: new THREE.Color(1, 1, 1) }, uRain: { value: 0 }, uFull: { value: 1 },
    };
    this.skyU = sky.skyU;
    const g = new THREE.PlaneGeometry(EXT * 6, EXT * 6);
    g.rotateX(-Math.PI / 2);
    this.lake = new THREE.Mesh(g, this._mat(0));
    this.lake.position.y = LAKE_Y;
    this.lake.renderOrder = 1;
    this.lake.frustumCulled = false;
    this.lake.layers.set(LAYER_WATER);
    scene.add(this.lake);
    this.ponds = new Map();
    this._pondMat = this._mat(1);
    this._pondGeo = new THREE.CircleGeometry(1, 48);
    this._pondGeo.rotateX(-Math.PI / 2);
  }
  _mat(mode) {
    const m = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: true, fog: false,
      uniforms: {
        ...WU, ...this.skyU, ...this.shared, uMode: { value: mode }, uStrength: { value: mode === 0 ? 1.25 : 0.5 },
        uAbsorb: { value: mode === 0 ? new THREE.Vector3(0.62, 0.24, 0.17) : new THREE.Vector3(3.0, 1.35, 1.05) },
        uDeep: { value: mode === 0 ? new THREE.Color(0.016, 0.085, 0.115) : new THREE.Color(0.020, 0.105, 0.105) },
      },
    });
    return m;
  }
  addPond(id, cx, cz, rx, rz) {
    const me = new THREE.Mesh(this._pondGeo, this._pondMat);
    me.position.set(cx, POND_Y, cz);
    me.scale.set(rx * 1.12, 1, rz * 1.12);
    me.renderOrder = 2;
    me.layers.set(LAYER_WATER);
    this.scene.add(me);
    this.ponds.set(id, me);
  }
  removePond(id) {
    const me = this.ponds.get(id);
    if (!me) return;
    this.scene.remove(me);
    this.ponds.delete(id);
  }
  clearPonds() { for (const id of [...this.ponds.keys()]) this.removePond(id); }
  /* post.js 在画水之前调用 */
  bind(rt, camera, w, h) {
    const s = this.shared;
    s.tColor.value = rt.texture; s.tDepth.value = rt.depthTexture; s.uRes.value.set(w, h);
    s.uProj.value.copy(camera.projectionMatrix); s.uProjInv.value.copy(camera.projectionMatrixInverse); s.uViewInv.value.copy(camera.matrixWorld);
  }
  sync(sky) {
    const s = this.shared;
    s.uFogColor.value.copy(sky.scene.fog.color);
    s.uFogDensity.value = sky.scene.fog.density;
    s.uAmb.value.copy(sky.hemi.color).multiplyScalar(sky.hemi.intensity * 0.42);
    s.uRain.value = sky.rain;
  }
}
