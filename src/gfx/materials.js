/* 共享材质 & 全局着色器统一量 */
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 },
  uWind: { value: 1 },   // 风强度
  uGlow: { value: 0.35 }, // 发光体亮度(夜晚增大)
};

const cache = new Map();

/* 带风摆的顶点色标准材质
   amp:摆幅  h:摆动权重达到 1 的高度  double:双面 */
export function solidMat({ amp = 0, h = 1, double = false, rough = 0.88, metal = 0 } = {}) {
  const key = `s:${amp}:${h}:${double}:${rough}:${metal}`;
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: rough,
    metalness: metal,
    side: double ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (amp > 0) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.uTime;
      sh.uniforms.uWind = U.uWind;
      sh.uniforms.uSwayH = { value: h };
      sh.uniforms.uSwayA = { value: amp };
      sh.vertexShader =
        'uniform float uTime; uniform float uWind; uniform float uSwayH; uniform float uSwayA;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          {
            float sw = clamp(position.y / uSwayH, 0.0, 1.0); sw *= sw;
            #ifdef USE_INSTANCING
              vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            #else
              vec4 wp = modelMatrix * vec4(position, 1.0);
            #endif
            float ph = wp.x * 0.8 + wp.z * 0.6;
            float gust = 0.6 + 0.4 * sin(uTime * 0.35 + wp.x * 0.09);
            transformed.x += (sin(uTime * 1.9 + ph) + 0.35 * sin(uTime * 4.1 + ph * 2.3)) * uSwayA * uWind * gust * sw;
            transformed.z += cos(uTime * 1.5 + ph * 1.2) * uSwayA * uWind * gust * sw * 0.7;
          }`
        );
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
    sh.uniforms.uGlow = U.uGlow;
    sh.fragmentShader = 'uniform float uGlow;\n' + sh.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.rgb *= uGlow;'
    );
  };
  m.customProgramCacheKey = () => 'glowmat';
  cache.set('glow', m);
  return m;
}

/* 半透明发光(灯光光晕、萤火虫)用的加色材质 */
export function additiveSpriteMat(map, color = 0xffffff, opacity = 1) {
  return new THREE.SpriteMaterial({
    map,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

export const MAT = {
  solid: () => solidMat(),
  crop: () => solidMat({ amp: 0.045, h: 0.55, double: true }),
  bush: () => solidMat({ amp: 0.03, h: 0.9, double: true }),
  tree: () => solidMat({ amp: 0.05, h: 3.2, double: true }),
  grass: () => solidMat({ amp: 0.16, h: 0.35, double: true }),
  flag: () => solidMat({ amp: 0.12, h: 0.6, double: true }),
  shiny: () => solidMat({ rough: 0.35, metal: 0.05 }),
  metal: () => solidMat({ rough: 0.4, metal: 0.6 }),
  double: () => solidMat({ double: true }),
};
