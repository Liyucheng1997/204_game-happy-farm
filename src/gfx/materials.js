/* 共享材质 & 全局着色器统一量 */
import * as THREE from 'three';
import { WU, bindWorld } from './shading.js';

export const U = WU;

const cache = new Map();

/* 风:树木与花草共用。返回 begin_vertex 之后的位移代码 */
const WIND = `
{
  float sw = clamp(position.y / uSwayH, 0.0, 1.0); sw *= sw;
  #ifdef USE_INSTANCING
    vec4 hwp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    vec4 hwp = modelMatrix * vec4(position, 1.0);
  #endif
  float ph = hwp.x * 0.8 + hwp.z * 0.6;
  float gust = 0.35 + 1.1 * hfNoise(hwp.xz * 0.12 - vec2(uTime * 0.55, uTime * 0.2));
  transformed.x += (sin(uTime * 1.9 + ph) + 0.35 * sin(uTime * 4.1 + ph * 2.3)) * uSwayA * uWind * gust * sw;
  transformed.z += cos(uTime * 1.5 + ph * 1.2) * uSwayA * uWind * gust * sw * 0.7;
}`;

/* 带风摆的顶点色标准材质
   amp:摆幅  h:摆动权重达到 1 的高度  double:双面
   world:参与季节(积雪/湿润)  tint:绿色随季节变色  snow:积雪比例 */
export function solidMat({ amp = 0, h = 1, double = false, rough = 0.88, metal = 0, world = false, tint = false, snow = 1 } = {}) {
  const key = `s:${amp}:${h}:${double}:${rough}:${metal}:${world}:${tint}:${snow}`;
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: rough, metalness: metal, side: double ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (world) { m.defines.WORLD_SEASON = ''; m.defines.NEAR_FADE = ''; m.defines.SNOW_AMOUNT = snow.toFixed(2); if (tint) m.defines.SEASON_TINT = ''; if (!amp && !metal) m.defines.SURF_GRAIN = ''; }
  if (amp > 0) {
    m.onBeforeCompile = (sh) => {
      bindWorld(sh);
      sh.uniforms.uSwayH = { value: h };
      sh.uniforms.uSwayA = { value: amp };
      sh.vertexShader = 'uniform float uSwayH; uniform float uSwayA;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + WIND);
    };
    m.customProgramCacheKey = () => 'wind';
  }
  cache.set(key, m);
  return m;
}

/* 发光材质:夜晚点亮 */
export function glowMat() {
  if (cache.has('glow')) return cache.get('glow');
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  m.onBeforeCompile = (sh) => {
    bindWorld(sh);
    sh.fragmentShader = 'uniform float uGlow;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= uGlow;');
  };
  m.customProgramCacheKey = () => 'glowmat';
  cache.set('glow', m);
  return m;
}

/* 半透明发光(灯光光晕、萤火虫)用的加色材质 */
export function additiveSpriteMat(map, color = 0xffffff, opacity = 1) {
  return new THREE.SpriteMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
}

export const MAT = {
  solid: () => solidMat(),
  crop: () => solidMat({ amp: 0.045, h: 0.55, double: true }),
  bush2: () => solidMat({ amp: 0.05, h: 2.2, double: true }),
  bush: () => solidMat({ amp: 0.03, h: 0.9, double: true }),
  tree: () => solidMat({ amp: 0.05, h: 3.2, double: true }),
  grass: () => solidMat({ amp: 0.16, h: 0.35, double: true }),
  flag: () => solidMat({ amp: 0.12, h: 0.6, double: true }),
  shiny: () => solidMat({ rough: 0.35, metal: 0.05 }),
  metal: () => solidMat({ rough: 0.4, metal: 0.6 }),
  double: () => solidMat({ double: true }),
};
/* 户外版本:同名材质加上季节效果。作物不变色、少积雪,保证辨识度 */
export const WORLD_MAT = {
  solid: () => solidMat({ world: true }),
  crop: () => solidMat({ amp: 0.045, h: 0.55, double: true, world: true, snow: 0.35 }),
  bush: () => solidMat({ amp: 0.03, h: 0.9, double: true, world: true, tint: true }),
  bush2: () => solidMat({ amp: 0.05, h: 2.2, double: true, world: true, snow: 0.6 }),
  tree: () => solidMat({ amp: 0.05, h: 3.2, double: true, world: true, snow: 0.8 }),
  grass: () => solidMat({ amp: 0.16, h: 0.35, double: true, world: true, tint: true, snow: 0.6 }),
  flag: () => solidMat({ amp: 0.12, h: 0.6, double: true, world: true, snow: 0.3 }),
  shiny: () => solidMat({ rough: 0.35, metal: 0.05, world: true }),
  metal: () => solidMat({ rough: 0.4, metal: 0.6, world: true }),
  double: () => solidMat({ double: true, world: true }),
};
