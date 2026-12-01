// First-person surveyor. Gravity is 0.62 g, so jumps are long and slow.
import * as THREE from 'three';
import { clamp, damp } from '../engine/math.js';
import { WATER, WORLD_RADIUS } from '../world/Terrain.js';

const GRAVITY = 9.81 * 0.62;

export class Player {
  constructor(ctx, input) {
    this.ctx = ctx; this.input = input;
    this.pos = new THREE.Vector3(0, ctx.terrain.height(0, 6), 6);
    this.vel = new THREE.Vector3();
    const H = ctx.sky.H;
    this.yaw = Math.atan2(-H.x, -H.z); this.pitch = 0.2;
    this.onGround = true; this.sprinting = false; this.bobT = 0; this.wading = false;
    this.lamp = new THREE.SpotLight(0xdff2ff, 0, 60, 0.5, 0.6, 1.2);
    this.lamp.position.set(0.25, -0.2, 0);
    this.lamp.target.position.set(0, 0, -1);
    ctx.camera.add(this.lamp, this.lamp.target);
    this.lampOn = false;
    ctx.events.on('footfall', ({ pos }) => {
      const d = pos.distanceTo(this.pos);
      ctx.shake = Math.max(ctx.shake, clamp(1.4 - d / 90, 0, 1) * 0.35);
    });
  }

  update(dt, t) {
    const { ctx, input } = this, T = ctx.terrain, active = ctx.started && !ctx.ui.codexOpen;
    if (active) {
      this.yaw -= input.dx * 0.0022;
      this.pitch = clamp(this.pitch - input.dy * 0.0022, -1.5, 1.5);
      if (input.hit('KeyF')) { this.lampOn = !this.lampOn; }
    }
    this.lamp.intensity = damp(this.lamp.intensity, this.lampOn ? 60 : 0, 10, dt);

    let fwd = 0, right = 0;
    if (active) {
      fwd = (input.down('KeyW') || input.down('ArrowUp') ? 1 : 0) - (input.down('KeyS') || input.down('ArrowDown') ? 1 : 0);
      right = (input.down('KeyD') || input.down('ArrowRight') ? 1 : 0) - (input.down('KeyA') || input.down('ArrowLeft') ? 1 : 0);
    }
    const len = Math.hypot(fwd, right) || 1, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.sprinting = active && (input.down('ShiftLeft') || input.down('ShiftRight')) && fwd > 0;
    this.wading = this.pos.y < WATER - 0.35;
    const speed = (this.sprinting ? 9.5 : 4.6) * (this.wading ? 0.5 : 1);
    const wx = ((-sy * fwd + cy * right) / len) * speed, wz = ((-cy * fwd - sy * right) / len) * speed;
    const k = 1 - Math.exp(-(this.onGround ? 10 : 1.6) * dt);
    this.vel.x += (wx - this.vel.x) * k; this.vel.z += (wz - this.vel.z) * k;
    this.vel.y -= GRAVITY * dt;
    if (active && this.onGround && input.down('Space')) { this.vel.y = 5.4; this.onGround = false; }

    this.pos.addScaledVector(this.vel, dt);
    ctx.flora.pushOut(this.pos, 0.45);
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > WORLD_RADIUS) { this.pos.x *= WORLD_RADIUS / r; this.pos.z *= WORLD_RADIUS / r; ctx.events.emit('boundary', {}); }

    const floor = Math.max(T.height(this.pos.x, this.pos.z), WATER - 1.15);
    if (this.pos.y <= floor) { this.pos.y = floor; this.vel.y = 0; this.onGround = true; }
    else if (this.pos.y > floor + 0.15) this.onGround = false;
    else if (this.vel.y <= 0) { this.pos.y = floor; this.vel.y = 0; this.onGround = true; }   // stick to gentle downslopes

    const moving = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround) this.bobT += moving * dt * 1.5;
    const bob = Math.sin(this.bobT) * 0.035 * Math.min(moving / 4, 1.5);
    ctx.shake *= Math.exp(-dt * 3);
    const sh = ctx.shake;
    const cam = ctx.camera;
    cam.position.set(
      this.pos.x + Math.sin(t * 31) * sh * 0.25,
      this.pos.y + 1.7 + bob + Math.sin(t * 37) * sh * 0.3,
      this.pos.z + Math.cos(t * 29) * sh * 0.25);
    cam.rotation.set(this.pitch, this.yaw, Math.sin(t * 23) * sh * 0.02);
  }
}
