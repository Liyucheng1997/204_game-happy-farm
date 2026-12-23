/* 山谷远景:村庄、湖心灯塔、帆船、飞鸟 —— 坐热气球时能真正飞过去看 */
import * as THREE from 'three';
import { Model, shade } from './builder.js';
import { registerModels, getDef } from './instances.js';
import { bindWorld } from './shading.js';
import { WORLD_MAT } from './materials.js';
import { VILLAGE, LAKE_Y } from './terrain.js';
import { TAU, mulberry32 } from '../core/util.js';

registerModels('far', (id) => {
  const m = new Model();
  if (id === 'lighthouse') {
    m.rock(4.2, { p: [0, -0.6, 0], s: [1.3, 0.55, 1.1], moss: 0.8, seed: 4 }); m.rock(2.0, { p: [3.6, -0.8, 1.6], s: [1, 0.7, 1], seed: 8 });
    for (let i = 0; i < 6; i++) { const a = 1.35 - i * 0.12, b = a - 0.12; m.cyl(b, a, 1.5, { p: [0, 1.3 + i * 1.5, 0], c: i % 2 ? 0xc8483a : 0xf2ece0, seg: 24 }); }
    m.cyl(1.15, 1.15, 0.16, { p: [0, 10.3, 0], c: 0x3a3d44, seg: 24 }); m.cyl(0.55, 0.55, 1.1, { p: [0, 10.4, 0], c: 0xffe8a0, glow: true, seg: 16 });
    m.around(8, (a) => m.cyl(0.04, 0.04, 1.1, { p: [Math.sin(a) * 0.66, 10.4, Math.cos(a) * 0.66], c: 0x3a3d44, seg: 5 }));
    m.coneRoof(0.95, 0.9, { p: [0, 11.5, 0], c: 0xb04a32, seg: 20, tile: 0.2 }); m.box(0.7, 1.3, 0.2, { p: [0, 1.2, 1.32], c: 0x5b4426 });
  } else if (id === 'church') {
    m.box(3.2, 2.6, 5, { c: 0xe8e0d0, c2: 0xf4eee2, ao: 0.2 }); m.stones(3.3, 5.1, 0.5, { rows: 2 }); m.roof(3.9, 5.5, 1.9, { p: [0, 2.6, 0], c: 0x5a6a86, gable: 0xe8e0d0, tile: 0.26 });
    m.box(1.7, 5.4, 1.7, { p: [0, 0, 2.6], c: 0xe8e0d0, c2: 0xf4eee2 }); m.coneRoof(1.35, 2.8, { p: [0, 5.4, 2.6], c: 0x5a6a86, seg: 4, poly: true, tile: 0.24, r: [0, Math.PI / 4, 0] });
    m.box(0.8, 1.6, 0.1, { p: [0, 0, 3.47], c: 0x6a4a2c }); m.cyl(0.42, 0.42, 0.1, { p: [0, 4.4, 3.46], r: [Math.PI / 2, 0, 0], mid: true, c: 0xffe0a0, glow: true, seg: 18 });
    [-1, 1].forEach((s) => [-1.4, 0, 1.4].forEach((z) => m.box(0.08, 1.1, 0.5, { p: [s * 1.6, 1.0, z], c: 0xffd890, glow: true })));
  } else if (id === 'boat') {
    const H = 0x8a5a34;
    for (let i = 0; i < 9; i++) { const z = -1.6 + i * 0.4, w = 0.72 * Math.sqrt(Math.max(0.03, 1 - Math.pow((z + 0.35) / 2.1, 2))); m.rbox(w * 2, 0.42 + Math.abs(z) * 0.07, 0.42, 0.05, { p: [0, -0.12, z], c: i % 2 ? H : shade(H, 1.08), c2: shade(H, 1.2) }); }
    m.box(0.08, 0.07, 3.4, { p: [0.0, 0.42, -0.1], c: 0xe8dcc0 }); m.cyl(0.045, 0.06, 4.2, { p: [0, 0.3, 0.25], c: 0x6a4a2c, seg: 8 }); m.box(0.05, 0.05, 2.0, { p: [0, 0.95, -0.7], c: 0x6a4a2c });
    for (const [x0, y0, z0, x1, y1, z1, x2, y2, z2, c] of [[0, 1.05, 0.2, 0, 4.3, 0.2, 0.32, 1.05, -1.6, 0xfaf4e4], [0, 0.95, 0.45, 0, 3.9, 0.32, 0.22, 0.9, 1.7, 0xe6695a]]) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y0, z0, x1, y1, z1, x2, y2, z2, x0, y0, z0, x2, y2, z2, x1, y1, z1], 3)); g.computeVertexNormals(); m.add(g, { c });
    }
  }
  return { model: m, mat: 'solid' };
});

export class FarWorld {
  constructor(game) {
    this.game = game;
    const rng = mulberry32(31), V = VILLAGE, L = game.sceneryLayer, y = V.y - 0.06;
    const put = (k, x, z, ry, s) => L.place(k, x, game.terrain.heightAt(x, z) - 0.05, z, ry, s);
    this.villageSpots = [];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + 0.2, r = i % 2 ? 8.4 : 12.4, x = V.x + Math.cos(a) * r, z = V.z + Math.sin(a) * r, face = Math.atan2(V.x - x, V.z - z);
      put(`house:${1 + (i % 3)}:${i % 8}:${(i * 3) % 8}`, x, z, face, 1.1);
      if (i % 2) put('tree:' + ['maple', 'birch', 'sakura', 'oak'][i % 4] + ':2', x + 3.1, z + 1.5, rng() * 6, 1.6);
      this.villageSpots.push([x, y + 0.6, z]);
    }
    put('far:church', V.x, V.z - 1.5, 0.6, 1.0); put('decor:windmill', V.x + 15, V.z + 5, 0.9, 1.6); put('decor:well', V.x + 3.4, V.z + 3.4, 0, 1.4);
    for (let i = 0; i < 8; i++) put('decor:lamp_post', V.x + Math.cos(i * 0.785) * 5.4, V.z + Math.sin(i * 0.785) * 5.4, 0, 1.3);
    this.lh = [26, 74]; L.place('far:lighthouse', this.lh[0], LAKE_Y + 0.4, this.lh[1], 0.4, 1);
    // 帆船
    this.boats = [];
    const bm = new THREE.Group();
    game.scene.add(bm);
    for (let i = 0; i < 5; i++) { const g = new THREE.Mesh(BOAT(), WORLD_MAT.double()); g.castShadow = true; bm.add(g); this.boats.push({ g, r: 17 + i * 9, a: i * 1.7, cx: -4 + (i % 2) * 14, cz: 66 + (i % 3) * 8, s: (i % 2 ? 1 : -1) * (0.035 - i * 0.003) }); }
    // 灯塔光束
    const beam = new THREE.ConeGeometry(4.5, 60, 20, 1, true); beam.translate(0, -30, 0); beam.rotateX(Math.PI / 2);
    this.beam = new THREE.Mesh(beam, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } },
      vertexShader: 'varying float vD; varying float vN; void main(){ vD = -position.z / 60.0; vec3 mv = (modelViewMatrix * vec4(position, 1.0)).xyz; vN = abs(dot(normalize(normalMatrix * normal), normalize(mv))); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vD; varying float vN; uniform float uK; void main(){ gl_FragColor = vec4(vec3(1.0, 0.88, 0.62) * uK * pow(1.0 - vD, 1.7) * pow(vN, 1.6) * 0.42, 1.0); }' }));
    this.beam.position.set(this.lh[0], LAKE_Y + 11.4, this.lh[1]); this.beam.layers.set(2); game.scene.add(this.beam);
    // 飞鸟
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.28, 0, 0, -0.22, -0.85, 0, -0.10, 0, 0, 0.28, 0.85, 0, -0.10, 0, 0, -0.22], 3)); bg.setAttribute('aW', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 0], 1));
    this.nb = 26;
    this.birds = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: 0x3a4048, side: THREE.DoubleSide }), this.nb);
    this.birds.material.onBeforeCompile = (sh) => { bindWorld(sh); sh.vertexShader = 'attribute float aW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += aW * sin(uTime * 9.0 + instanceMatrix[3].x * 1.7 + instanceMatrix[3].z) * 0.42;'); };
    this.birds.frustumCulled = false; game.scene.add(this.birds);
    this.flock = Array.from({ length: this.nb }, (_, i) => { const row = Math.ceil(i / 2), s = i % 2 ? 1 : -1; return i < 15 ? [s * row * 1.3, rng() * 0.6, -row * 1.2, 0] : [(rng() - 0.5) * 9, rng() * 4, (rng() - 0.5) * 9, 1]; });
    this.t = 0; this._o = new THREE.Object3D();
  }
  update(dt) {
    this.t += dt;
    const t = this.t, night = this.game.sky.night;
    for (const b of this.boats) { b.a += b.s * dt; b.g.position.set(b.cx + Math.cos(b.a) * b.r, LAKE_Y + 0.02 + Math.sin(t * 1.1 + b.r) * 0.05, b.cz + Math.sin(b.a) * b.r * 0.5); b.g.rotation.set(Math.sin(t * 0.8 + b.r) * 0.03, -b.a + (b.s > 0 ? 0 : Math.PI), Math.sin(t * 0.9 + b.r) * 0.06 + 0.06); }
    this.beam.material.uniforms.uK.value = night; this.beam.visible = night > 0.05; this.beam.rotation.y = t * 0.45;
    this.birds.visible = night < 0.6 && this.game.sky.rain < 0.4;
    if (this.birds.visible) this.flock.forEach((f, i) => {
      const a = t * (f[3] ? 0.085 : -0.05) + (f[3] ? 2 : 0), R = f[3] ? 34 : 58, h = f[3] ? 15 : 24, cx = f[3] ? 8 : -6, cz = f[3] ? 46 : 4, dir = f[3] ? -1 : 1;
      const yaw = -a + (dir > 0 ? Math.PI : 0), c = Math.cos(yaw), s = Math.sin(yaw);
      this._o.position.set(cx + Math.cos(a) * R + f[0] * c + f[2] * s, h + f[1] + Math.sin(t * 0.5 + i) * 0.5, cz + Math.sin(a) * R - f[0] * s + f[2] * c); this._o.rotation.set(0, yaw, 0); this._o.updateMatrix(); this.birds.setMatrixAt(i, this._o.matrix);
    });
    this.birds.instanceMatrix.needsUpdate = true;
  }
}
const BOAT = () => getDef('far:boat').geo;
