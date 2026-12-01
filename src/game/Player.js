// First-person surveyor. Gravity is 0.62 g, so jumps are long and slow, and a
// small thruster pack goes a long way.
import * as THREE from 'three';
import { clamp, damp } from '../engine/math.js';
import { WATER, WORLD_RADIUS } from '../world/Terrain.js';

const GRAVITY = 9.81 * 0.62;
const _t = new THREE.Vector3();

export class Player {
  constructor(ctx, input) {
    this.ctx = ctx; this.input = input;
    this.pos = new THREE.Vector3(0, ctx.terrain.height(0, 6), 6);
    this.vel = new THREE.Vector3();
    const H = ctx.sky.H;
    this.yaw = Math.atan2(-H.x, -H.z); this.pitch = 0.2;
    this.onGround = true; this.sprinting = false; this.bobT = 0; this.wading = false;
    this.fuel = 1; this.thrusting = false;         // thruster pack
    this.ride = null; this.grabbable = null;       // Drifter being ridden / in reach
    this.pulseCool = 0; this.pulseT = 1;           // 505 nm emitter

    this.lamp = new THREE.SpotLight(0xdff2ff, 0, 60, 0.5, 0.6, 1.2);
    this.lamp.position.set(0.25, -0.2, 0);
    this.lamp.target.position.set(0, 0, -1);
    ctx.camera.add(this.lamp, this.lamp.target);
    this.lampOn = false;

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.ring.visible = false;
    this.flash = new THREE.PointLight(0x58ffd0, 0, 40, 1.4);
    ctx.scene.add(this.ring, this.flash);

    ctx.events.on('footfall', ({ pos }) => {
      const d = pos.distanceTo(this.pos);
      ctx.shake = Math.max(ctx.shake, clamp(1.4 - d / 90, 0, 1) * 0.35);
    });
  }

  // Nearest Drifter whose tendrils are within arm's reach.
  findGrab() {
    let best = null, bd = Infinity;
    for (const d of this.ctx.fauna.drifters) {
      const s = d.size * d.grow;
      if (d.grow < 0.9 || d.state === 'landed') continue;
      const hd = Math.hypot(d.pos.x - this.pos.x, d.pos.z - this.pos.z), dy = d.pos.y - (this.pos.y + 1.7);
      if (hd < s * 0.8 + 1.6 && dy > 0 && dy < s * 6.5 + 1 && hd < bd) { bd = hd; best = d; }
    }
    return best;
  }

  release(kick = 1.5) {
    if (!this.ride) return;
    this.vel.copy(this.ride.vel); this.vel.y = kick;
    this.ride.rider = false; this.ride = null; this.onGround = false;
  }

  update(dt, t) {
    const { ctx, input } = this, T = ctx.terrain, active = ctx.started && !ctx.ui.codexOpen;
    if (active) {
      // field glass: hold right mouse or Z to look closely
      const zoom = input.rightDown || input.down('KeyZ'), cam0 = ctx.camera, fov = damp(cam0.fov, zoom ? 20 : 70, 12, dt);
      if (Math.abs(fov - cam0.fov) > 0.01) { cam0.fov = fov; cam0.updateProjectionMatrix(); }
      const sens = 0.0022 * (cam0.fov / 70);
      this.yaw -= input.dx * sens;
      this.pitch = clamp(this.pitch - input.dy * sens, -1.5, 1.5);
      if (input.hit('KeyF')) this.lampOn = !this.lampOn;
    }
    this.lamp.intensity = damp(this.lamp.intensity, this.lampOn ? 60 : 0, 10, dt);

    // --- emitter: a flash at the Lantern wavelength. See what answers.
    this.pulseCool -= dt;
    if (active && input.hit('KeyQ') && this.pulseCool <= 0) {
      this.pulseCool = 5; this.pulseT = 0;
      this.ring.position.set(this.pos.x, this.pos.y + 0.4, this.pos.z);
      ctx.events.emit('pulse', { pos: this.pos.clone() });
    }
    if (this.pulseT < 1) {
      this.pulseT = Math.min(this.pulseT + dt / 1.3, 1);
      const k = this.pulseT, f = (1 - k) * (1 - k);
      this.ring.visible = k < 1; this.ring.scale.setScalar(1 + k * 17);
      this.ring.material.color.setRGB(0.4 * f, 2.2 * f, 1.7 * f);
      this.flash.position.set(this.pos.x, this.pos.y + 1.4, this.pos.z);
      this.flash.intensity = 70 * f * f;
    }

    // --- riding a Drifter
    this.grabbable = !this.ride && active ? this.findGrab() : null;
    if (active && input.hit('KeyG')) {
      if (this.ride) this.release();
      else if (this.grabbable) { this.ride = this.grabbable; this.ride.rider = true; this.ride.lure = 0; ctx.events.emit('grab', {}); }
    }
    if (this.ride) {
      const d = this.ride, s = d.size * d.grow;
      if (d.state === 'landed' || (active && input.hit('Space'))) this.release(d.state === 'landed' ? 0 : 2.5);
      else {
        _t.set(d.pos.x, d.pos.y - (s * 2.5 + 1.4), d.pos.z);
        this.pos.lerp(_t, 1 - Math.exp(-3 * dt));
        this.pos.y = Math.max(this.pos.y, T.height(this.pos.x, this.pos.z));
        this.vel.copy(d.vel); this.onGround = false; this.thrusting = false; this.sprinting = false;
        this.fuel = Math.min(this.fuel + dt / 4, 1);
        const sway = Math.sin(t * 0.9) * 0.02;
        ctx.camera.position.set(this.pos.x, this.pos.y + 1.7, this.pos.z);
        ctx.camera.rotation.set(this.pitch, this.yaw, sway);
        return;
      }
    }

    let fwd = 0, right = 0;
    if (active) {
      fwd = (input.down('KeyW') || input.down('ArrowUp') ? 1 : 0) - (input.down('KeyS') || input.down('ArrowDown') ? 1 : 0);
      right = (input.down('KeyD') || input.down('ArrowRight') ? 1 : 0) - (input.down('KeyA') || input.down('ArrowLeft') ? 1 : 0);
    }
    const len = Math.hypot(fwd, right) || 1, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.sprinting = active && (input.down('ShiftLeft') || input.down('ShiftRight')) && fwd > 0;
    this.wading = this.pos.y < WATER - 0.35;

    // thruster: press Space again in the air and hold
    if (active && !this.onGround && input.hit('Space') && this.fuel > 0.05) this.thrusting = true;
    if (!active || !input.down('Space') || this.fuel <= 0 || this.onGround) this.thrusting = false;
    if (this.thrusting) {
      this.fuel = Math.max(this.fuel - dt / 1.9, 0);
      this.vel.y = Math.min(this.vel.y + 17 * dt, 5.5);
    } else if (this.onGround) this.fuel = Math.min(this.fuel + dt / 2.2, 1);

    const speed = (this.sprinting ? 9.5 : 4.8) * (this.wading ? 0.5 : 1) * (this.thrusting ? 1.25 : 1);
    const wx = ((-sy * fwd + cy * right) / len) * speed, wz = ((-cy * fwd - sy * right) / len) * speed;
    const k = 1 - Math.exp(-(this.onGround ? 10 : this.thrusting ? 3.5 : 1.6) * dt);
    this.vel.x += (wx - this.vel.x) * k; this.vel.z += (wz - this.vel.z) * k;
    this.vel.y -= GRAVITY * dt;
    if (active && this.onGround && input.down('Space')) { this.vel.y = 6.0; this.onGround = false; }

    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.y < T.height(this.pos.x, this.pos.z) + 30) ctx.flora.pushOut(this.pos, 0.45);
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
    const sh = ctx.shake + (this.thrusting ? 0.03 : 0);
    const cam = ctx.camera;
    cam.position.set(
      this.pos.x + Math.sin(t * 31) * sh * 0.25,
      this.pos.y + 1.7 + bob + Math.sin(t * 37) * sh * 0.3,
      this.pos.z + Math.cos(t * 29) * sh * 0.25);
    cam.rotation.set(this.pitch, this.yaw, Math.sin(t * 23) * sh * 0.02);
  }
}
