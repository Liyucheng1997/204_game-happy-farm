import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getDef } from '../src/gfx/instances.js';
import { MAT, U } from '../src/gfx/materials.js';
import { leafMat } from '../src/gfx/foliage.js';
import '../src/models/crops.js';
import '../src/models/plants.js';
import '../src/models/tools.js';
import { CROP_IDS } from '../src/models/crops.js';
import { FLOWER_IDS, TREE_IDS, WILD_IDS } from '../src/models/plants.js';
import { TOOL_IDS } from '../src/models/tools.js';
import { Farmer, DEFAULT_LOOK, SKINS, HAIR_COLORS, OUTFITS } from '../src/models/character.js';
import { AnimalRig, ANIMAL_IDS } from '../src/models/animals.js';

const modules = {};
async function tryImport(name, path) {
  try { modules[name] = await import(path); } catch (e) { console.warn('skip', name, e.message); }
}
await tryImport('fish', '../src/models/fish.js');
await tryImport('decor', '../src/models/decor.js');
await tryImport('furniture', '../src/models/furniture.js');
await tryImport('buildings', '../src/models/buildings.js');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8d0ee);
scene.fog = new THREE.Fog(0xa8d0ee, 30, 90);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 300);
camera.position.set(6, 6, 9);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(2, 0.4, 0);

scene.add(new THREE.HemisphereLight(0xdcefff, 0x6a8a4a, 1.0));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.position.set(8, 14, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x86b85a, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

let stage = new THREE.Group();
scene.add(stage);
const animated = [];
const info = document.getElementById('info');

function addModel(key, x, z, scale = 1, ry = 0) {
  let def;
  try { def = getDef(key); } catch (e) { console.error(key, e); return; }
  const m = new THREE.Mesh(def.geo, MAT[def.mat]());
  m.position.set(x, 0, z);
  m.scale.setScalar(scale);
  m.rotation.y = ry;
  m.castShadow = m.receiveShadow = true;
  stage.add(m);
  if (def.leaf) m.add(new THREE.Mesh(def.leaf, leafMat()));
  if (def.glow) {
    const g = new THREE.Mesh(def.glow, new THREE.MeshBasicMaterial({ vertexColors: true }));
    g.position.copy(m.position); g.scale.copy(m.scale); g.rotation.copy(m.rotation);
    stage.add(g);
  }
  return m;
}
function tile(x, z) {
  const t = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.1, 0.98), new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 1 }));
  t.position.set(x, -0.049, z);
  t.receiveShadow = true;
  stage.add(t);
}

const categories = {
  作物() {
    CROP_IDS.forEach((id, r) => {
      for (let s = 0; s < 4; s++) { tile(s * 1.6, r * 1.6); addModel(`crop:${id}:${s}`, s * 1.6, r * 1.6, 1); }
    });
    return `作物 ${CROP_IDS.join(', ')}`;
  },
  花() {
    FLOWER_IDS.forEach((id, r) => {
      for (let s = 0; s < 4; s++) { tile(s * 1.5, r * 1.5); addModel(`flower:${id}:${s}:0`, s * 1.5, r * 1.5); }
      for (let v = 1; v < 3; v++) { tile(6 + v * 1.5, r * 1.5); addModel(`flower:${id}:3:${v}`, 6 + v * 1.5, r * 1.5); }
    });
    return `花 ${FLOWER_IDS.join(', ')}`;
  },
  树() {
    TREE_IDS.forEach((id, r) => {
      for (let s = 0; s < 4; s++) addModel(`tree:${id}:${s}`, s * 2.4, r * 2.4);
    });
    return `树 ${TREE_IDS.join(', ')}`;
  },
  野外() {
    WILD_IDS.forEach((id, r) => {
      for (let v = 0; v < 3; v++) addModel(`wild:${id}:${v}`, v * 2, r * 1.8);
    });
    for (let v = 0; v < 4; v++) for (let i = 0; i < 4; i++) addModel(`grass:${v}`, 8 + i * 0.5, v * 1.2 + i * 0.1);
    return '野外植被 & 草丛';
  },
  工具() {
    TOOL_IDS.forEach((id, i) => addModel(`tool:${id}`, i * 1.2, 0, 1.2, 0.5));
    return '工具';
  },
  角色() {
    const f = new Farmer(DEFAULT_LOOK);
    let i = 0;
    const tools = ['hand', 'hoe', 'can', 'seed', 'axe', 'pickaxe', 'scythe', 'rod', 'shovel', 'hammer', 'fert'];
    const anims = ['swing', 'water', 'pick', 'plant', 'cast', 'cheer', 'pet', 'fishing'];
    tools.forEach((tn, k) => {
      const fm = new Farmer({ skin: k % 6, hairStyle: k % 4, hairColor: k % 8, outfit: k % 8, hat: k % 5 });
      fm.group.position.set(k * 1.5, 0, 0);
      fm.group.rotation.y = 0.4;
      fm.setTool(tn);
      stage.add(fm.group);
      animated.push((dt, t) => {
        fm.update(dt, k === 0 ? 3 : 0);
        if (k > 0 && !fm.anim) fm.play(anims[(k - 1) % anims.length], 1.1);
      });
    });
    return '角色/工具动画';
  },
  动物() {
    ANIMAL_IDS.forEach((id, k) => {
      for (let v = 0; v < 2; v++) {
        const a = new AnimalRig(id, { variant: v });
        a.group.position.set(k * 1.7, 0, v * 2.2);
        stage.add(a.group);
        animated.push((dt, t) => a.update(dt, v ? 1.2 : 0));
      }
      const b = new AnimalRig(id, { baby: true });
      b.group.position.set(k * 1.7, 0, 4.4);
      stage.add(b.group);
      animated.push((dt) => b.update(dt, 0));
    });
    return '动物(行/静/幼)';
  },
};
for (const [name, key] of [['fish', '鱼'], ['decor', '装饰'], ['furniture', '家具'], ['buildings', '建筑']]) {
  const mod = modules[name];
  if (mod && mod.galleryScene) {
    categories[key] = () => mod.galleryScene({ addModel, stage, tile, animated, THREE, scene });
  }
}

const ui = document.getElementById('ui');
let current = null;
function show(name) {
  scene.remove(stage);
  stage.traverse((o) => { if (o.isMesh && o.userData.own) o.geometry.dispose(); });
  stage = new THREE.Group();
  scene.add(stage);
  animated.length = 0;
  info.textContent = categories[name]();
  [...ui.children].forEach((b) => b.classList.toggle('on', b.textContent === name));
  current = name;
  location.hash = name;
}
for (const name of Object.keys(categories)) {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => show(name);
  ui.appendChild(b);
}
show(decodeURIComponent(location.hash.slice(1)) in categories ? decodeURIComponent(location.hash.slice(1)) : '作物');

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  U.uTime.value += dt;
  animated.forEach((f) => f(dt));
  controls.update();
  renderer.render(scene, camera);
});
window.__gallery = { show, camera, controls, scene, renderer, sun, get stage() { return stage; } };
