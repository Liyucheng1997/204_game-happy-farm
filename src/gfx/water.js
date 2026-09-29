/* ============================================================
   水面着色器:波纹法线 / 菲涅尔天空反射 / 太阳高光 / 岸线泡沫
   两种模式:湖(用高度纹理判断岸线) 与 池塘(椭圆径向)
   ============================================================ */
import * as THREE from 'three';
import { U } from './materials.js';
import { EXT, LAKE_Y, POND_Y } from './terrain.js';

const VS = `
varying vec3 vWorld; varying vec3 vLocal; varying float vDepthFog;
void main(){
  vLocal = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mv = viewMatrix * wp;
  vDepthFog = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FS = `
uniform float uTime; uniform int uMode; uniform sampler2D uHeight; uniform float uExt; uniform float uWaterY;
uniform vec3 uShallow, uDeep, uSky, uSunDir, uSunColor, uAmb, uFogColor; uniform float uFogDensity;
uniform vec2 uPondR; uniform float uStrength;
varying vec3 vWorld; varying vec3 vLocal; varying float vDepthFog;
vec3 waveN(vec2 p, float t){
  vec2 g = vec2(0.0);
  g += vec2(1.0, 0.3) * cos(dot(p, vec2(1.0, 0.3)) * 1.3 + t * 1.1) * 0.05;
  g += vec2(-0.5, 1.0) * cos(dot(p, vec2(-0.5, 1.0)) * 2.1 + t * 1.6) * 0.035;
  g += vec2(0.9, -0.8) * cos(dot(p, vec2(0.9, -0.8)) * 3.7 + t * 2.3) * 0.022;
  g += vec2(-0.3, -0.9) * cos(dot(p, vec2(-0.3, -0.9)) * 6.3 + t * 3.1) * 0.012;
  return normalize(vec3(-g.x * uStrength, 1.0, -g.y * uStrength));
}
void main(){
  float depth; float edge = 0.0; float rad = 0.0;
  if (uMode == 0) {
    vec2 uv = (vWorld.xz + uExt) / (2.0 * uExt);
    float th = texture2D(uHeight, uv).r;
    depth = uWaterY - th;
    if (depth <= 0.0) discard;
    edge = smoothstep(0.32, 0.0, depth + sin(uTime * 1.2 + vWorld.x * 0.6 + vWorld.z * 0.5) * 0.06);
  } else {
    rad = length(vLocal.xz);
    depth = (1.0 - rad) * 0.5;
    if (rad > 1.0) discard;
    edge = smoothstep(0.86, 0.985, rad + sin(uTime * 1.5 + vWorld.x * 3.0 + vWorld.z * 2.0) * 0.012);
  }
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = waveN(vWorld.xz, uTime);
  float dk = uMode == 0 ? smoothstep(0.0, 4.0, depth) : smoothstep(0.0, 0.42, depth);
  vec3 col = mix(uShallow, uDeep, dk);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  col = mix(col, uSky, fres * 0.75);
  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N, H), 0.0), 220.0) * step(0.0, uSunDir.y);
  col *= uAmb;
  col += uSunColor * spec * 1.8;
  // 涟漪高光(小碎闪)
  float sp2 = pow(max(dot(N, H), 0.0), 40.0) * 0.12 * step(0.0, uSunDir.y);
  col += uSunColor * sp2;
  col = mix(col, vec3(1.0) * (0.75 + 0.25 * uAmb), edge * 0.85);
  float alpha = mix(uMode == 0 ? 0.55 : 0.62, uMode == 0 ? 0.94 : 0.9, dk);
  alpha = max(alpha, edge * 0.9);
  float fd = 1.0 - exp(-uFogDensity * uFogDensity * vDepthFog * vDepthFog);
  col = mix(col, uFogColor, clamp(fd, 0.0, 1.0));
  gl_FragColor = vec4(col, alpha);
}`;

function makeMat(mode, uniforms) {
  return new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, fog: false,
    uniforms: { ...uniforms, uMode: { value: mode }, uPondR: { value: new THREE.Vector2(1, 1) }, uStrength: { value: mode === 0 ? 1.4 : 0.7 } },
  });
}

export class Water {
  constructor(scene, terrain) {
    this.scene = scene;
    this.u = {
      uTime: U.uTime, uHeight: { value: terrain.heightTex }, uExt: { value: EXT }, uWaterY: { value: LAKE_Y },
      uShallow: { value: new THREE.Color(0x4fc9c4) }, uDeep: { value: new THREE.Color(0x1d6a9e) },
      uSky: { value: new THREE.Color(0xbfe0f8) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(0xffffff) }, uAmb: { value: new THREE.Color(1, 1, 1) },
      uFogColor: { value: new THREE.Color(0xcfe4f4) }, uFogDensity: { value: 0.007 },
    };
    const g = new THREE.PlaneGeometry(EXT * 2, EXT * 2);
    g.rotateX(-Math.PI / 2);
    this.lake = new THREE.Mesh(g, makeMat(0, this.u));
    this.lake.position.y = LAKE_Y;
    this.lake.renderOrder = 1;
    this.lake.frustumCulled = false;
    this.lake.material.uniforms.uWaterY.value = LAKE_Y;
    scene.add(this.lake);
    this.ponds = new Map();
    this._pondGeo = new THREE.CircleGeometry(1, 44);
    this._pondGeo.rotateX(-Math.PI / 2);
  }
  addPond(id, cx, cz, rx, rz) {
    const mat = makeMat(1, this.u);
    const me = new THREE.Mesh(this._pondGeo, mat);
    me.position.set(cx, POND_Y, cz);
    me.scale.set(rx, 1, rz);
    me.renderOrder = 2;
    this.scene.add(me);
    this.ponds.set(id, me);
  }
  removePond(id) {
    const me = this.ponds.get(id);
    if (!me) return;
    this.scene.remove(me);
    me.material.dispose();
    this.ponds.delete(id);
  }
  clearPonds() {
    for (const id of [...this.ponds.keys()]) this.removePond(id);
  }
  /* 每帧从天空同步光照 */
  sync(sky) {
    const u = this.u;
    u.uSky.value.copy(sky.skyU.uHor.value).lerp(sky.skyU.uTop.value, 0.3);
    u.uSunDir.value.copy(sky.skyU.uSunDir.value);
    u.uSunColor.value.copy(sky.sunLight.color).multiplyScalar(Math.min(1, sky.sunLight.intensity / 3));
    // 环境亮度
    const a = sky.hemi.intensity * 0.45 + sky.sunLight.intensity * 0.16 + sky.moonLight.intensity * 0.2 + 0.06;
    u.uAmb.value.setRGB(a, a, a).multiply(new THREE.Color(1, 1, 1).lerp(sky.hemi.color, 0.4));
    u.uFogColor.value.copy(sky.scene.fog.color);
    u.uFogDensity.value = sky.scene.fog.density;
  }
}
