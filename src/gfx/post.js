/* 后期处理:MSAA + 泛光 + 调色(晕影/饱和度/移轴虚化) + 色调映射 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uVignette: { value: 0.32 },
    uSat: { value: 1.08 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uBlur: { value: 1.2 },
    uContrast: { value: 1.04 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uVignette, uSat, uBlur, uContrast; uniform vec3 uTint;
    varying vec2 vUv;
    void main(){
      float band = smoothstep(0.28, 0.62, abs(vUv.y - 0.5) * 2.0 * 0.62 + abs(vUv.x - 0.5) * 0.25);
      float r = uBlur * band;
      vec4 c = texture2D(tDiffuse, vUv);
      if (r > 0.05) {
        vec2 px = r / uRes;
        vec4 s = c * 2.0;
        s += texture2D(tDiffuse, vUv + vec2(px.x, 0.0));
        s += texture2D(tDiffuse, vUv - vec2(px.x, 0.0));
        s += texture2D(tDiffuse, vUv + vec2(0.0, px.y));
        s += texture2D(tDiffuse, vUv - vec2(0.0, px.y));
        s += texture2D(tDiffuse, vUv + px * 0.7);
        s += texture2D(tDiffuse, vUv - px * 0.7);
        c = s / 8.0;
      }
      vec3 col = c.rgb;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, uSat);
      col = (col - 0.18) * uContrast + 0.18;
      col *= uTint;
      vec2 d = vUv - 0.5;
      float v = 1.0 - dot(d, d) * uVignette * 2.4;
      col *= clamp(v, 0.0, 1.0);
      gl_FragColor = vec4(max(col, 0.0), c.a);
    }`,
};

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, this.rt);
    this.renderPass = new RenderPass(scene, camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.32, 0.7, 1.35);
    this.grade = new ShaderPass(GradeShader);
    this.output = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.grade);
    this.composer.addPass(this.output);
    this.enabled = true;
    const css = renderer.getSize(new THREE.Vector2());
    this.setSize(css.x, css.y);
  }
  setScene(scene, camera) {
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
  }
  /* w,h 为 CSS 像素 */
  setSize(w, h) {
    this.composer.setSize(w, h);
    const pr = this.renderer.getPixelRatio();
    this.grade.uniforms.uRes.value.set(w * pr, h * pr);
  }
  setQuality(q) {
    this.bloom.enabled = q >= 1;
    this.grade.uniforms.uBlur.value = q >= 2 ? 1.3 : 0;
  }
  render(dt) {
    this.composer.render(dt);
  }
}
