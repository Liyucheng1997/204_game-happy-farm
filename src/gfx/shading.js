/* ============================================================
   世界着色 —— 所有材质共享的全局光照补丁
   · 云影:一层随风漂移的噪声投在太阳光上
   · 雾:随高度变淡,朝太阳方向染上阳光色
   · 四季:雪、秋色、花期、落叶,全部在着色器里算;换季时一道圆形波浪从 uWave 扩散开
   · 雨后湿润
   通过替换 THREE.ShaderChunk 生效,因此必须在任何材质编译之前导入本模块。
   ============================================================ */
import * as THREE from 'three';

export const BEND_N = 14;
/* 季节向量:x 积雪 y 秋色 z 春意 w 落叶树的叶量 */
export const WU = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uGlow: { value: 0.35 },
  uSeasonA: { value: new THREE.Vector4(0, 0, 0, 1) },
  uSeasonB: { value: new THREE.Vector4(0, 0, 0, 1) },
  uWave: { value: new THREE.Vector4(0, 0, 1e5, 10) },       // 圆心 xz, 半径, 过渡宽度
  uCloud: { value: new THREE.Vector4(0, 0, 0.5, 0) },       // 偏移 xz, 云量, 影子强度
  uWet: { value: 0 },
  uSunDirW: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uFogSun: { value: new THREE.Color(0, 0, 0) },
  uFogH: { value: new THREE.Vector2(0, 0.035) },            // 雾基准高度, 随高度衰减
  uBend: { value: Array.from({ length: BEND_N }, () => new THREE.Vector4(0, 0, 0.01, 0)) },
};

export const NOISE = /* glsl */`
#ifndef HF_NOISE
#define HF_NOISE
float hfHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hfNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hfHash(i), hfHash(i + vec2(1.0, 0.0)), f.x), mix(hfHash(i + vec2(0.0, 1.0)), hfHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float hfFbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += hfNoise(p) * a; p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.9375; }
#endif
`;
export const WORLD_PARS = /* glsl */`
${NOISE}
uniform float uTime; uniform float uWind; uniform float uWet;
uniform vec4 uSeasonA, uSeasonB, uWave, uCloud;
uniform vec3 uSunDirW, uSunCol;
vec4 seasonAt(vec2 p){
  if (uWave.z > 9e4) return uSeasonB;
  float d = distance(p, uWave.xy) + (hfNoise(p * 0.35) - 0.5) * 7.0;
  return mix(uSeasonB, uSeasonA, smoothstep(uWave.z - uWave.w, uWave.z, d));
}
float cloudShadow(vec3 wp){
  if (uCloud.w <= 0.001) return 1.0;
  vec2 q = (wp.xz - uSunDirW.xz * (wp.y / max(uSunDirW.y, 0.25)) + uCloud.xy) * 0.034;
  float n = hfNoise(q) * 0.62 + hfNoise(q * 2.3 + 9.0) * 0.26 + hfNoise(q * 5.1 + 3.0) * 0.12;
  return 1.0 - uCloud.w * smoothstep(1.0 - uCloud.z - 0.11, 1.0 - uCloud.z + 0.13, n);
}
/* 绿色 → 当季颜色。r 为每株随机数 */
vec3 seasonGreen(vec3 c, vec4 sea, float r){
  float g = smoothstep(0.0, 0.10, c.g - max(c.r * 1.02, c.b));
  if (g <= 0.0) return c;
  float l = dot(c, vec3(0.30, 0.59, 0.11));
  vec3 spring = c * vec3(1.10, 1.10, 0.86);
  vec3 autumn = mix(vec3(1.40, 1.05, 0.34), vec3(1.55, 0.82, 0.24), r) * l;
  vec3 o = mix(c, spring, sea.z * 0.75);
  o = mix(o, autumn, sea.y * 0.86);
  o = mix(o, vec3(l) * vec3(1.05, 1.0, 0.86), sea.x * 0.45);
  return mix(c, o, g);
}
`;

const C = THREE.ShaderChunk;
C.common += WORLD_PARS;

const LIT = '#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) || defined( TOON )';
/* 片元世界坐标 + 季节覆盖(仅带 WORLD_SEASON 的材质) */
C.normal_fragment_maps += `
${LIT}
  vec3 hfWPos = cameraPosition + (vec4(- vViewPosition, 0.0) * viewMatrix).xyz;
  #ifdef NEAR_FADE
    { float nd = smoothstep(0.9, 3.0, vViewPosition.z); if (nd < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > nd) discard; }
  #endif
  #ifdef WORLD_SEASON
  {
    vec4 sea = seasonAt(hfWPos.xz);
    vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
    float sn = hfNoise(hfWPos.xz * 1.6 + hfWPos.y) * 0.6 + hfNoise(hfWPos.xz * 7.0) * 0.4;
    #ifdef SEASON_TINT
      diffuseColor.rgb = seasonGreen(diffuseColor.rgb, sea, hfNoise(hfWPos.xz * 0.45));
    #endif
    #ifdef SURF_GRAIN
    {
      vec3 aN = abs(nW); vec2 gp = aN.y > 0.6 ? hfWPos.xz : aN.x > aN.z ? hfWPos.zy : hfWPos.xy;
      float gr = hfNoise(gp * vec2(7.0, 11.0)) * 0.5 + hfNoise(gp * vec2(31.0, 23.0)) * 0.5;
      diffuseColor.rgb *= 0.90 + gr * 0.20;
    }
    #endif
    float snowK = smoothstep(0.02, 0.45, sea.x * 1.5 - 0.95 + (nW.y - 0.42) * 1.5 + (sn - 0.5) * 0.8) * SNOW_AMOUNT * smoothstep(0.0, 0.15, sea.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.83, 0.89, 0.97) * (0.94 + sn * 0.12), snowK);
    float wetK = uWet * smoothstep(-0.2, 0.7, nW.y) * (1.0 - snowK);
    diffuseColor.rgb *= 1.0 - wetK * 0.22;
    #ifdef STANDARD
      roughnessFactor = mix(mix(roughnessFactor, 0.42, wetK * 0.8), 0.75, snowK);
    #endif
  }
  #endif
#endif
`;
/* 云影作用在 0 号平行光(太阳)上 */
C.lights_fragment_begin = C.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  `getDirectionalLightInfo( directionalLight, directLight );
		#if UNROLLED_LOOP_INDEX == 0
			directLight.color *= cloudShadow( hfWPos );
		#endif`
);

/* 雾 */
C.fog_pars_vertex = `#ifdef USE_FOG
  varying vec3 vFogView;
#endif`;
C.fog_vertex = `#ifdef USE_FOG
  vFogView = mvPosition.xyz;
#endif`;
export const FOG_FN = /* glsl */`
uniform vec3 uFogSun; uniform vec2 uFogH; 
vec3 hfFog(vec3 col, vec3 toFrag, vec3 camPos, vec3 fcol, float dens, vec3 sunDir){
  float d = length(toFrag); vec3 dir = toFrag / max(d, 1e-4);
  float k = uFogH.y, y0 = camPos.y - uFogH.x;
  float t = dir.y * k; 
  float od = dens * exp(-max(y0, 0.0) * k) * (abs(t * d) > 1e-3 ? (1.0 - exp(-clamp(t * d, -6.0, 60.0))) / t : d);
  float f = 1.0 - exp(-od * od * 1.15);
  float s = max(dot(dir, sunDir), 0.0);
  vec3 fc = fcol + uFogSun * (pow(s, 6.0) * 0.55 + pow(s, 28.0) * 0.45);
  return mix(col, fc, clamp(f, 0.0, 1.0));
}`;
C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; uniform float fogDensity; varying vec3 vFogView;
  #ifndef HF_NOISE
    uniform vec3 uSunDirW;
  #endif
  ${FOG_FN}
#endif`;
C.fog_fragment = `#ifdef USE_FOG
  gl_FragColor.rgb = hfFog( gl_FragColor.rgb, ( vec4( vFogView, 0.0 ) * viewMatrix ).xyz, cameraPosition, fogColor, fogDensity, uSunDirW );
#endif`;

export function bindWorld(sh) {
  for (const k in WU) if (!sh.uniforms[k]) sh.uniforms[k] = WU[k];
}
THREE.Material.prototype.onBeforeCompile = function (sh) { bindWorld(sh); };

/* 在“无季节、无云影”的中性环境里执行(图标、室内、画廊) */
export function neutralWorld(fn) {
  const a = WU.uSeasonA.value.clone(), b = WU.uSeasonB.value.clone(), w = WU.uWave.value.clone(), c = WU.uCloud.value.w, wet = WU.uWet.value;
  WU.uSeasonA.value.set(0, 0, 0, 1); WU.uSeasonB.value.set(0, 0, 0, 1); WU.uWave.value.z = 1e5; WU.uCloud.value.w = 0; WU.uWet.value = 0;
  try { return fn(); } finally { WU.uSeasonA.value.copy(a); WU.uSeasonB.value.copy(b); WU.uWave.value.copy(w); WU.uCloud.value.w = c; WU.uWet.value = wet; }
}
