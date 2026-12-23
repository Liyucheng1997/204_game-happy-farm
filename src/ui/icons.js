/* 把程序化 3D 模型渲染成图标(dataURL),用于商店/工具栏/图鉴 */
import * as THREE from 'three';
import { getDef } from '../gfx/instances.js';
import { MAT, glowMat } from '../gfx/materials.js';
import { leafMat } from '../gfx/foliage.js';
import { neutralWorld } from '../gfx/shading.js';
import { AnimalRig } from '../models/animals.js';
import { FishRig } from '../models/fish.js';

const SIZE = 128;
let R = null;
const cache = new Map();

function setup() {
  if (R) return R;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x8a9a6a, 1.5));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.8);
  sun.position.set(3, 6, 4);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  R = { renderer, scene, camera, holder: new THREE.Group() };
  scene.add(R.holder);
  return R;
}

function modelObject(key) {
  const def = getDef(key);
  const g = new THREE.Group();
  if (def.geo.attributes.position) g.add(new THREE.Mesh(def.geo, MAT[def.mat]()));
  if (def.leaf) g.add(new THREE.Mesh(def.leaf, leafMat()));
  if (def.glow) g.add(new THREE.Mesh(def.glow, new THREE.MeshBasicMaterial({ vertexColors: true })));
  return g;
}

function snapshot(obj, { yaw = 0.75, pitch = 0.5, roll = 0, pad = 1.08, offY = 0, size = SIZE } = {}) {
  const { renderer, scene, camera, holder } = setup();
  if (renderer.domElement.width !== size) renderer.setSize(size, size, false);
  holder.clear();
  holder.add(obj);
  obj.rotation.z += roll;
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const c = box.getCenter(new THREE.Vector3());
  const sz = box.getSize(new THREE.Vector3());
  const r = Math.max(sz.length() * 0.5, 0.05);
  const dist = (r / Math.sin((camera.fov * Math.PI) / 360)) * pad;
  camera.position.set(
    c.x + Math.sin(yaw) * Math.cos(pitch) * dist,
    c.y + Math.sin(pitch) * dist + offY,
    c.z + Math.cos(yaw) * Math.cos(pitch) * dist
  );
  camera.lookAt(c.x, c.y + offY * 0.3, c.z);
  camera.near = Math.max(0.05, dist - r * 2);
  camera.far = dist + r * 3;
  camera.updateProjectionMatrix();
  neutralWorld(() => renderer.render(scene, camera));
  const url = renderer.domElement.toDataURL('image/png');
  holder.clear();
  return url;
}

export const Icons = {
  /* 模型 key → 图标 */
  model(key, opts) {
    const ck = key + JSON.stringify(opts || {});
    if (cache.has(ck)) return cache.get(ck);
    let url = '';
    try { url = snapshot(modelObject(key), opts); } catch (e) { console.warn('icon fail', key, e); }
    cache.set(ck, url);
    return url;
  },
  tool(name) {
    return this.model('tool:' + name, { yaw: 0.6, pitch: 0.3, roll: -0.75, pad: 1.0 });
  },
  crop(id) { return this.model(`crop:${id}:3`, { yaw: 0.7, pitch: 0.7, pad: 0.95 }); },
  flower(id, v = 0) { return this.model(`flower:${id}:3:${v}`, { yaw: 0.6, pitch: 0.45, pad: 0.95 }); },
  tree(id, ripe = true) { return this.model(`tree:${id}:${ripe ? 3 : 2}`, { yaw: 0.6, pitch: 0.4, pad: 0.98 }); },
  decor(def) {
    if (def.cat === 'fence') return this.model(def.auto === 'gate' ? `fence:${def.id}:2` : `fence:${def.id}:6`, { yaw: 0.7, pitch: 0.5, pad: 0.98 });
    if (def.cat === 'floor') return this.model('floor:' + def.id, { yaw: 0.5, pitch: 1.0, pad: 1.0 });
    return this.model('decor:' + def.id, { yaw: 0.65, pitch: 0.42, pad: 0.98 });
  },
  pond(id) {
    const k = { pond_s: '3:3', pond_m: '4:4', pond_l: '6:5' }[id];
    const ck = 'pond' + id;
    if (cache.has(ck)) return cache.get(ck);
    const g = modelObject('pondrim:' + k);
    const [w, d] = k.split(':').map(Number);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4fb8d8 }));
    water.scale.set(w / 2 * 0.93, 1, d / 2 * 0.93);
    water.position.y = 0.02;
    g.add(water);
    const url = snapshot(g, { yaw: 0.5, pitch: 0.9, pad: 1.0 });
    cache.set(ck, url);
    return url;
  },
  animal(sp, variant = 0) {
    const ck = 'animal' + sp + variant;
    if (cache.has(ck)) return cache.get(ck);
    const rig = new AnimalRig(sp, { variant, baby: false });
    rig.update(0.016, 0);
    const url = snapshot(rig.group, { yaw: 0.65, pitch: 0.3, pad: 1.0 });
    rig.dispose();
    cache.set(ck, url);
    return url;
  },
  fish(id) {
    const ck = 'fish' + id;
    if (cache.has(ck)) return cache.get(ck);
    const rig = new FishRig(id, 1.5);
    rig.group.rotation.y = Math.PI * 0.5 - 0.35;
    const url = snapshot(rig.group, { yaw: 0.1, pitch: 0.35, pad: 0.98 });
    rig.dispose();
    cache.set(ck, url);
    return url;
  },
  house(level, wall, roof) { return this.model(`house:${level}:${wall}:${roof}`, { yaw: 0.6, pitch: 0.35, pad: 0.95 }); },
  farmer(look) {
    return null;
  },
  obj(key, obj, opts) {
    if (cache.has(key)) return cache.get(key);
    const url = snapshot(obj, opts);
    cache.set(key, url);
    return url;
  },
  /* 需要时才构建对象 */
  lazy(key, make, opts) { return cache.has(key) ? cache.get(key) : this.obj(key, make(), opts); },
  clear() { cache.clear(); },
  /* 宣传图用:任意尺寸渲染(不缓存) */
  big(key, opts = {}) { return snapshot(modelObject(key), opts); },
  bigObj(obj, opts = {}) { return snapshot(obj, opts); },
};
