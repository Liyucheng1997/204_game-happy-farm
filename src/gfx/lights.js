/* 夜灯:固定数量的点光源,动态分配给镜头附近的路灯、篝火、门灯…… */
import * as THREE from 'three';
import { lerp } from '../core/util.js';

/* 发光物:高度、颜色、强度、照射距离、是否闪烁 */
const EMIT = {
  lamp_post: [1.6, 0xffc878, 9, 8], lantern: [0.85, 0xffb868, 6, 6], campfire: [0.55, 0xff8a3a, 11, 8, true],
  gazebo: [1.6, 0xffcc88, 8, 7], xmastree: [1.3, 0xffc070, 9, 8], stall: [1.5, 0xffc878, 5, 6], lights: [1.5, 0xffb060, 6, 6],
};
export class LightPool {
  constructor(scene, n = 8) {
    this.scene = scene;
    this.slots = [];
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight(0xffc878, 0, 9, 1.7);
      l.position.set(0, -50, 0);
      scene.add(l);
      this.slots.push({ l, id: null, goal: 0, flick: false, base: 0 });
    }
    this.t = 0;
  }
  update(dt, world, focus, night, extra = []) {
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.4;
      const list = [];
      if (night > 0.12) {
        for (const e of world.entities.values()) {
          if (e.kind === 'house') { const [x, z] = world.center(e); list.push({ id: 'h', x, y: 1.35, z: z + e.d / 2 + 0.35, c: 0xffc070, i: 12, r: 9 }); }
          else if (e.kind === 'decor' && EMIT[e.type]) { const [x, z] = world.center(e), s = EMIT[e.type]; list.push({ id: e.id, x, y: s[0], z, c: s[1], i: s[2], r: s[3], f: s[4] }); }
        }
        list.push(...extra);
      }
      for (const o of list) o.d = Math.hypot(o.x - focus.x, o.z - focus.z) - (o.f ? 3 : 0);
      list.sort((a, b) => a.d - b.d); list.length = Math.min(list.length, this.slots.length);
      const want = new Map(list.map((o) => [o.id, o]));
      for (const s of this.slots) { if (s.id !== null && want.has(s.id)) { s.o = want.get(s.id); want.delete(s.id); } else s.goal = 0, s.free = true; if (s.o && s.id === s.o.id && list.includes(s.o)) s.free = false; }
      for (const s of this.slots) if (s.free && s.base < 0.05 && want.size) { const [k, o] = want.entries().next().value; want.delete(k); s.id = k; s.o = o; s.free = false; }
    }
    for (const s of this.slots) {
      const on = s.o && !s.free;
      s.base = lerp(s.base, on ? 1 : 0, 1 - Math.exp(-dt * 5));
      if (s.free && s.base < 0.05) s.id = null;
      if (!s.o) continue;
      s.l.position.set(s.o.x, s.o.y, s.o.z); s.l.color.set(s.o.c); s.l.distance = s.o.r;
      const fl = s.o.f ? 0.82 + Math.sin(performance.now() * 0.013 + s.o.x) * 0.1 + Math.sin(performance.now() * 0.031) * 0.08 : 1;
      s.l.intensity = s.o.i * s.base * Math.min(1, night * 1.3) * fl;
    }
  }
}
