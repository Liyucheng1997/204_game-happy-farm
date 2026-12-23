/* 相机:围绕焦点的等距风格轨道相机(旋转 / 缩放 / 跟随 / 飞行) */
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, easeInOut } from '../core/util.js';

export class CameraRig {
  constructor(aspect = 16 / 9) {
    this.camera = new THREE.PerspectiveCamera(38, aspect, 0.3, 900);
    this.target = new THREE.Vector3(0, 0.6, 2);
    this.goal = new THREE.Vector3(0, 0.6, 2);
    this.yaw = 0.785; this.yawGoal = 0.785;
    this.pitch = 0.92; this.pitchGoal = 0.92;
    this.dist = 17; this.distGoal = 17;
    this.minDist = 6; this.maxDist = 36;
    this.minPitch = 0.12; this.maxPitch = 1.3;
    this.bounds = { x: 21, z: 21 };
    this.fly = null;
    this.shake = 0;
    this.follow = true;
    this.lookUp = false;
    this.groundFn = null;           // 地形高度,防止镜头钻地
    this.offsetY = 0.6;
  }
  setAspect(a) { this.camera.aspect = a; this.camera.updateProjectionMatrix(); }
  rotate(dyaw, dpitch) {
    this.yawGoal += dyaw;
    this.pitchGoal = clamp(this.pitchGoal + dpitch, this.minPitch, this.maxPitch);
  }
  zoom(delta) {
    this.distGoal = clamp(this.distGoal * Math.exp(delta * 0.0011), this.minDist, this.maxDist);
  }
  pan(dx, dz) {
    this.follow = false;
    this.goal.x = clamp(this.goal.x + dx, -this.bounds.x, this.bounds.x);
    this.goal.z = clamp(this.goal.z + dz, -this.bounds.z, this.bounds.z);
  }
  /* 地面方向基向量(相机朝向的水平投影) */
  forward(out = new THREE.Vector3()) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  right(out = new THREE.Vector3()) { return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }
  flyTo(x, z, dur = 1.2, hold = 1.0) {
    if (this.lookUp) return;
    this.fly = { from: this.goal.clone(), to: new THREE.Vector3(x, this.offsetY, z), t: 0, dur, hold };
  }
  update(dt, followPos) {
    if (this.fly) {
      const f = this.fly;
      f.t += dt;
      const k = easeInOut(clamp(f.t / f.dur, 0, 1));
      this.goal.lerpVectors(f.from, f.to, k);
      if (f.t > f.dur + f.hold) this.fly = null;
    } else if (this.follow && followPos) {
      this.goal.set(clamp(followPos.x, -this.bounds.x, this.bounds.x), this.offsetY, clamp(followPos.z, -this.bounds.z, this.bounds.z));
    }
    this.yaw = dampAngle(this.yaw, this.yawGoal, 10, dt);
    this.pitch = damp(this.pitch, this.pitchGoal, 10, dt);
    this.dist = damp(this.dist, this.distGoal, 9, dt);
    this.target.x = damp(this.target.x, this.goal.x, this.fly ? 30 : 7, dt);
    this.target.y = damp(this.target.y, this.goal.y, 7, dt);
    this.target.z = damp(this.target.z, this.goal.z, this.fly ? 30 : 7, dt);
    const cp = Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * cp * this.dist,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z + Math.cos(this.yaw) * cp * this.dist
    );
    if (this.groundFn) { const g = this.groundFn(this.camera.position.x, this.camera.position.z); this.camera.position.y = Math.max(this.camera.position.y, Math.max(g, -0.9) + 0.45); }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.4;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.4;
    }
    this.camera.lookAt(this.target);
  }
  recenter() { this.follow = true; }
}
