// Everything that moves: Drifters, Trivets, Lurchers, Colossi.
import * as THREE from 'three';
import { Tripod } from '../engine/Tripod.js';
import { paint, flat, displace, merge, addSway } from '../engine/geo.js';
import { mulberry32, TAU, lerp, clamp, damp, Simplex2 } from '../engine/math.js';
import { WATER } from './Terrain.js';
import { TRAILS, trailRadius } from './paths.js';
import { Dust } from './Particles.js';

const V3 = THREE.Vector3;
const C = (r, g, b) => new THREE.Color(r, g, b);
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Accelerate `a` toward (tx, tz); returns remaining distance.
function steer(a, tx, tz, speed, dt, accel = 4) {
  const dx = tx - a.pos.x, dz = tz - a.pos.z, d = Math.hypot(dx, dz), k = 1 - Math.exp(-accel * dt);
  const s = d > 0.05 ? speed / d : 0;
  a.vel.x += (dx * s - a.vel.x) * k; a.vel.z += (dz * s - a.vel.z) * k;
  a.pos.x += a.vel.x * dt; a.pos.z += a.vel.z * dt;
  return d;
}

// ---------------------------------------------------------------- Drifter
function drifterShape(p) {
  const a = Math.atan2(p.z, p.x);
  let s = p.y < 0 ? 1 - 0.5 * Math.pow(-p.y, 1.5) : 1;
  s *= 1 + 0.055 * Math.cos(3 * a);
  p.x *= s; p.z *= s; p.y *= p.y < 0 ? 1.3 : 0.82;
}

function buildDrifterParts(rng) {
  const bladder = displace(new THREE.SphereGeometry(1, 28, 18), drifterShape);
  // dorsal cap of photosynthetic skin, the same pigment as a Spire shelf
  const cap = displace(new THREE.SphereGeometry(1.012, 28, 8, 0, TAU, 0, Math.PI * 0.4), drifterShape);
  const skirt = new THREE.TorusGeometry(0.47, 0.085, 6, 18).rotateX(Math.PI / 2).translate(0, -1.2, 0);
  const tendrils = [];
  for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) {
    const a = k * TAU / 3 + (j - 1) * 0.32, len = 3.2 + rng() * 3.2;
    tendrils.push(new THREE.CylinderGeometry(0.032, 0.006, len, 4, 12).translate(Math.cos(a) * 0.45, -1.2 - len / 2, Math.sin(a) * 0.45));
  }
  return { bladder, dark: merge([cap, skirt]), tendrils: merge(tendrils), organ: new THREE.SphereGeometry(0.26, 10, 8).translate(0, -0.25, 0) };
}

class Drifter {
  constructor(fauna, parts, mats, i) {
    const { ctx, rng } = fauna;
    this.f = fauna; this.rng = rng;
    this.size = 1.5 + rng() * 1.3;
    this.group = new THREE.Group();
    const bl = new THREE.Mesh(parts.bladder, mats.bladder); bl.renderOrder = 2;
    this.group.add(new THREE.Mesh(parts.organ, mats.organ), new THREE.Mesh(parts.dark, mats.dark), new THREE.Mesh(parts.tendrils, mats.tendril), bl);
    this.group.children.forEach((m) => { m.castShadow = m !== bl; });
    ctx.scene.add(this.group);
    this.pos = this.group.position; this.vel = new V3();
    this.grow = 1; this.gas = 1; this.state = 'cruise'; this.timer = rng() * 30; this.swarm = null;
    this.target = new V3(); this.alt = 16 + rng() * 26; this.seed = rng() * 100; this.lure = 0; this.rider = false;
    const a = rng() * TAU, d = 20 + Math.sqrt(rng()) * 220;
    this.pos.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    this.pos.y = ctx.terrain.height(this.pos.x, this.pos.z) + this.alt;
    this.pickTarget();
    this.entity = { species: 'drifter', position: this.pos, radius: this.size * 1.3, range: 110, tags: () => (this.state === 'feed' ? ['feeding'] : this.state === 'settle' || this.state === 'landed' ? ['settling'] : []) };
    ctx.entities.push(this.entity);
  }

  pickTarget() {
    const a = this.rng() * TAU, d = Math.sqrt(this.rng()) * 235;
    this.target.set(Math.cos(a) * d, 0, Math.sin(a) * d);
  }

  // Start again as a pod breaking free of a Spire shelf.
  bud(spire) {
    this.pos.set(spire.x + (this.rng() - 0.5) * 10, spire.top + this.rng() * 6, spire.z + (this.rng() - 0.5) * 10);
    this.vel.set(0, 0, 0);
    this.grow = 0.22; this.gas = 1; this.state = 'cruise'; this.alt = 18 + this.rng() * 26; this.timer = 40 + this.rng() * 60;
    this.pickTarget();
  }

  update(dt, t) {
    const { ctx } = this.f, T = ctx.terrain, sky = ctx.sky.state;
    const ground = Math.max(T.height(this.pos.x, this.pos.z), WATER);
    let tx = this.target.x, tz = this.target.z, alt = this.alt, speed = 1.3;
    this.timer -= dt;
    this.grow = Math.min(this.grow + dt * 0.035, 1);

    let sink = -1.1;
    this.lure -= dt;
    if (this.rider) {                         // carrying the surveyor: climb and tour
      this.state = 'cruise'; alt = 30; speed = 2.4;
      if (dist2(this.pos, this.target) < 8) this.pickTarget();
    } else if (this.lure > 0 && this.state === 'cruise') {   // drawn to the emitter flash
      const P = ctx.player.pos;
      tx = P.x; tz = P.z; alt = this.size * 3 + 2 + (P.y - ground); speed = 2.2; sink = -3.5;
    } else if (this.state === 'cruise') {
      if (dist2(this.pos, this.target) < 8) this.pickTarget();
      if (sky.glow > 0.6 && this.timer < 0 && this.grow > 0.9 && !this.rider) {       // dusk: come down to feed
        const sw = this.f.pickSwarm(this.pos);
        if (sw) { this.state = 'feed'; this.swarm = sw; this.timer = 50 + this.rng() * 60; this.orbit = this.rng() * TAU; }
        else this.timer = 10;
      }
    } else if (this.state === 'feed') {
      this.orbit += dt * 0.12;
      tx = this.swarm.x + Math.cos(this.orbit) * 4; tz = this.swarm.z + Math.sin(this.orbit) * 4;
      alt = 6.5 + this.size * 1.2 + (this.swarm.y - ground); speed = 1.0;
      if (sky.glow < 0.4 || this.timer < 0) { this.state = 'cruise'; this.timer = 30 + this.rng() * 50; }
    } else if (this.state === 'settle') {
      alt = this.size * 1.25; speed = 0.9;
      if (dist2(this.pos, this.target) < 3 && this.pos.y - ground < this.size * 1.4) { this.state = 'landed'; this.timer = 70; }
    } else if (this.state === 'landed') {
      alt = this.size * 0.75; speed = 0;
      this.gas = Math.max(this.gas - dt * 0.012, 0.45);
      if (this.timer < 0) { this.f.settlers--; this.bud(this.f.randomSpire()); }
    }

    const wx = Math.sin(t * 0.07 + this.seed) * 0.35, wz = Math.cos(t * 0.05 + this.seed * 1.7) * 0.35;
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz) || 1, k = 1 - Math.exp(-0.5 * dt);
    const near = Math.min(d / 4, 1);
    this.vel.x += ((dx / d) * speed * near + wx * (speed > 0 ? 1 : 0) - this.vel.x) * k;
    this.vel.z += ((dz / d) * speed * near + wz * (speed > 0 ? 1 : 0) - this.vel.z) * k;
    const wantY = ground + alt + Math.sin(t * 0.4 + this.seed) * 0.8 * (this.state === 'landed' ? 0.1 : 1);
    this.vel.y += (clamp((wantY - this.pos.y) * 0.25, sink, 1.6) - this.vel.y) * k * 2;
    this.pos.addScaledVector(this.vel, dt);

    const s = this.size * this.grow;
    this.group.scale.set(s * lerp(1.15, 1, this.gas), s * this.gas, s * lerp(1.15, 1, this.gas));
    this.group.rotation.set(this.vel.z * 0.08, t * 0.05 + this.seed, -this.vel.x * 0.08);
    this.entity.radius = s * 1.3;
  }
}

// ---------------------------------------------------------------- Trivet
function buildTrivetParts() {
  const shell = new THREE.SphereGeometry(0.42, 16, 10);
  displace(shell, (p) => { const a = Math.atan2(p.z, p.x), f = 1 + 0.16 * Math.cos(3 * a); p.x *= f; p.z *= f; p.y *= p.y > 0 ? 0.62 : 0.4; });
  paint(shell, (p, n, c) => {
    if (n.y < -0.1) c.setRGB(0.36, 0.30, 0.25);
    else { const k = 0.5 + 0.5 * Math.sin(Math.hypot(p.x, p.z) * 30); c.setRGB(lerp(0.12, 0.2, k), lerp(0.10, 0.16, k), lerp(0.17, 0.26, k)); }
  });
  const eyes = [];   // an eye pit between each pair of legs: it sees all round and has no front
  for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + Math.PI / 3; eyes.push(new THREE.SphereGeometry(0.05, 8, 6).translate(Math.cos(a) * 0.36, 0.04, Math.sin(a) * 0.36)); }
  const sail = [];
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 + Math.PI / 3, g = new THREE.SphereGeometry(1, 10, 6).scale(0.26, 0.025, 0.17);
    g.rotateZ(0.55).translate(0.2, 0.3, 0).rotateY(-a);
    sail.push(g);
  }
  const probe = new THREE.CylinderGeometry(0.035, 0.02, 1, 5).translate(0, -0.5, 0);
  return { shell, eyes: merge(eyes), sail: merge(sail), probe };
}

class Trivet {
  constructor(fauna, parts, mats, herd) {
    const { ctx, rng } = fauna;
    this.f = fauna; this.rng = rng; this.herd = herd;
    this.rig = new Tripod({
      bodyHeight: 0.62, hipRadius: 0.27, stance: 0.5, upper: 0.48, lower: 0.56, thick: 0.055,
      stepLen: 0.3, stepTime: 0.17, stepHeight: 0.16, lead: 0.12, kneeOut: 0.9,
      ground: (x, z) => ctx.terrain.height(x, z), material: mats.leg,
    });
    const sc = 0.85 + rng() * 0.4;
    this.sail = new THREE.Mesh(parts.sail, mats.sail);
    this.probe = new THREE.Mesh(parts.probe, mats.leg);
    const shell = new THREE.Mesh(parts.shell, mats.shell);
    this.rig.body.add(shell, new THREE.Mesh(parts.eyes, mats.eye), this.sail, this.probe);
    this.rig.body.scale.setScalar(sc);
    this.rig.body.children.forEach((m) => { m.castShadow = true; });
    this.rig.yaw = rng() * TAU;
    ctx.scene.add(this.rig.group);
    this.pos = this.rig.pos; this.vel = this.rig.vel;
    this.state = 'idle'; this.timer = rng() * 4; this.tx = 0; this.tz = 0; this.lantern = null; this.spread = 0; this.dead = 0;
    this.respawn();
    this.entity = { species: 'trivet', position: this.pos, radius: 0.75, range: 55, active: true, tags: () => [this.state] };
    ctx.entities.push(this.entity);
  }

  respawn() {
    const T = this.f.ctx.terrain;
    for (let n = 0; n < 30; n++) {
      const a = this.rng() * TAU, d = 2 + this.rng() * 7, x = this.herd.x + Math.cos(a) * d, z = this.herd.z + Math.sin(a) * d;
      if (T.dry(x, z)) { this.rig.place(x, z); break; }
    }
    this.state = 'idle'; this.timer = 1 + this.rng() * 3;
  }

  taken() {
    this.dead = 45; this.rig.group.visible = false; this.entity.active = false;
  }

  wanderTo(r) {
    const T = this.f.ctx.terrain;
    for (let n = 0; n < 12; n++) {
      const a = this.rng() * TAU, d = this.rng() * r, x = this.herd.x + Math.cos(a) * d, z = this.herd.z + Math.sin(a) * d;
      if (T.dry(x, z)) { this.tx = x; this.tz = z; this.state = 'wander'; this.timer = 14; return; }
    }
  }

  flee(from) {
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
    const j = (this.rng() - 0.5) * 0.9, c = Math.cos(j), s = Math.sin(j);
    this.tx = this.pos.x + ((dx * c - dz * s) / d) * 24; this.tz = this.pos.z + ((dx * s + dz * c) / d) * 24;
    this.state = 'fleeing'; this.timer = 3.5;
  }

  update(dt, t) {
    const { ctx } = this.f;
    if (this.dead > 0) {
      this.dead -= dt;
      if (this.dead <= 0) { this.respawn(); this.rig.group.visible = true; this.entity.active = true; }
      return;
    }
    const P = ctx.player, sky = ctx.sky.state;
    this.timer -= dt;

    if (this.state !== 'fleeing') {
      let threat = null;
      for (const l of this.f.lurchers) if (l.hunting() && dist2(l.pos, this.pos) < 15) threat = l.pos;
      const pd = dist2(P.pos, this.pos);
      if (!threat && ctx.started && (pd < 2.2 || (pd < 7 && P.sprinting))) threat = P.pos;
      if (threat) this.flee(threat);
    }

    let speed = 0, crouch = 0, spread = 0, probe = 0.05;
    switch (this.state) {
      case 'idle':
        if (this.timer < 0) {
          const r = this.rng();
          const L = r < 0.4 ? ctx.flora.nearestLantern(this.pos.x, this.pos.z, 26) : null;
          if (L && L.cool <= 0) { this.lantern = L; this.state = 'toLantern'; this.timer = 20; }
          else if (r < 0.62 && sky.light > 0.6) { this.state = 'basking'; this.timer = 9 + this.rng() * 9; }
          else this.wanderTo(11);
        }
        break;
      case 'wander':
        speed = 1.3;
        if (steer(this, this.tx, this.tz, speed, dt) < 0.4 || this.timer < 0) { this.state = 'idle'; this.timer = 1 + this.rng() * 4; }
        break;
      case 'toLantern': {
        const L = this.lantern, dx = this.pos.x - L.x, dz = this.pos.z - L.z, d = Math.hypot(dx, dz) || 1;
        speed = 1.7;
        if (steer(this, L.x + (dx / d) * 0.55, L.z + (dz / d) * 0.55, speed, dt) < 0.25) { this.state = 'feeding'; this.timer = 8; this.bit = false; }
        else if (this.timer < 0) this.state = 'idle';
        break;
      }
      case 'feeding':
        crouch = 0.45; probe = 0.5;
        steer(this, this.pos.x, this.pos.z, 0, dt, 8);
        if (!this.bit && this.timer < 7) { this.bit = true; ctx.flora.flareAt(this.lantern.idx, 'graze'); }
        if (this.timer < 0) { this.state = 'idle'; this.timer = 2; }
        break;
      case 'basking':
        spread = 1; crouch = 0.15;
        steer(this, this.pos.x, this.pos.z, 0, dt, 8);
        if (this.timer < 0 || sky.light < 0.5) { this.state = 'idle'; this.timer = 1; }
        break;
      case 'fleeing':
        speed = 5.4;
        steer(this, this.tx, this.tz, speed, dt, 6);
        if (this.timer < 0) { this.state = 'idle'; this.timer = 2 + this.rng() * 3; }
        break;
    }
    if (speed > 0) {
      ctx.flora.pushOut(this.pos, 0.5);
      if (!ctx.terrain.dry(this.pos.x, this.pos.z, 0.1)) { this.pos.x -= this.vel.x * dt * 2; this.pos.z -= this.vel.z * dt * 2; this.vel.set(0, 0, 0); this.state = 'idle'; this.timer = 0.5; }
    } else if (this.state === 'idle') steer(this, this.pos.x, this.pos.z, 0, dt, 8);

    this.rig.crouch = damp(this.rig.crouch, crouch, 4, dt);
    this.rig.stepTime = speed > 3 ? 0.085 : 0.17;
    this.rig.bob = Math.sin(t * 2 + this.pos.x) * 0.015;
    this.spread = damp(this.spread, spread, 2.5, dt);
    this.sail.scale.set(lerp(0.75, 1.9, this.spread), lerp(1.5, 0.75, this.spread), lerp(0.75, 1.9, this.spread));
    this.sail.position.y = lerp(-0.12, 0, this.spread);
    this.probe.scale.y = damp(this.probe.scale.y, probe, 5, dt);
    this.rig.update(dt);
  }
}

// ---------------------------------------------------------------- Lurcher
function buildLurcherParts() {
  const body = new THREE.SphereGeometry(0.42, 16, 12);
  displace(body, (p) => { const a = Math.atan2(p.z, p.x), f = (1 + 0.14 * Math.cos(3 * a)) * (p.y < 0 ? 1 - 0.5 * (-p.y / 0.42) : 1); p.x *= f; p.z *= f; p.y *= p.y < 0 ? 2.4 : 0.8; });
  paint(body, (p, n, c) => { const k = Math.pow(0.5 + 0.5 * Math.sin(p.y * 22 + Math.atan2(p.z, p.x) * 3), 4); c.setRGB(lerp(0.035, 0.30, k), lerp(0.035, 0.05, k), lerp(0.045, 0.05, k)); });
  const arms = [];
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 + Math.PI / 3;
    arms.push(flat(new THREE.ConeGeometry(0.05, 0.95, 5).rotateX(Math.PI).translate(0, -0.45, 0).rotateZ(0.5).translate(0.2, -0.55, 0).rotateY(-a), 0.25, 0.22, 0.2));
  }
  const eyes = [];
  for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + Math.PI / 3; eyes.push(new THREE.SphereGeometry(0.075, 8, 6).translate(Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4)); }
  return { body: merge([body, ...arms]), eyes: merge(eyes) };
}

class Lurcher {
  constructor(fauna, parts, mats, x, z) {
    const { ctx, rng } = fauna;
    this.f = fauna; this.rng = rng;
    this.rig = new Tripod({
      bodyHeight: 1.5, hipRadius: 0.3, stance: 1.55, upper: 1.9, lower: 2.5, thick: 0.13,
      stepLen: 0.9, stepTime: 0.2, stepHeight: 0.6, lead: 0.16, kneeOut: 0.35,
      ground: (x2, z2) => ctx.terrain.height(x2, z2), material: mats.leg,
    });
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.rig.body.add(new THREE.Mesh(parts.body, mats.body), new THREE.Mesh(parts.eyes, this.eyeMat));
    this.rig.body.children[0].castShadow = true;
    this.rig.yaw = rng() * TAU;
    ctx.scene.add(this.rig.group);
    this.pos = this.rig.pos; this.vel = this.rig.vel;
    this.home = new V3(x, 0, z); this.rig.place(x, z);
    this.state = 'rest'; this.timer = 5 + rng() * 10; this.cool = 0; this.tx = x; this.tz = z; this.prey = null; this.cause = null; this.orbit = 0;
    this.entity = { species: 'lurcher', position: this.pos, radius: 1.5, range: 90, tags: () => (this.hunting() ? ['hunting'] : this.state === 'inspect' ? ['inspecting'] : []) };
    ctx.entities.push(this.entity);
  }

  hunting() { return this.state === 'hunt' || this.state === 'chase' || this.state === 'feeding'; }
  free() { return (this.state === 'rest' || this.state === 'prowl') && this.cool <= 0; }

  respond(pos, cause) {
    this.tx = pos.x; this.tz = pos.z; this.cause = cause; this.state = 'hunt'; this.timer = 25;
    this.f.ctx.events.emit('hunt', { pos: this.pos, cause });
  }

  prowl() {
    const T = this.f.ctx.terrain;
    for (let n = 0; n < 12; n++) {
      const a = this.rng() * TAU, d = 6 + this.rng() * 30, x = this.home.x + Math.cos(a) * d, z = this.home.z + Math.sin(a) * d;
      if (T.dry(x, z)) { this.tx = x; this.tz = z; this.state = 'prowl'; this.timer = 30; return; }
    }
  }

  update(dt, t) {
    const { ctx } = this.f, P = ctx.player, sky = ctx.sky.state;
    this.timer -= dt; this.cool -= dt;
    let speed = 0, crouch = 0, eye = 0.5;
    switch (this.state) {
      case 'rest':
        crouch = 0.75; eye = 0.25;
        if (this.timer < 0) { if (sky.glow > 0.5 || this.rng() < 0.3) this.prowl(); else this.timer = 8 + this.rng() * 10; }
        break;
      case 'prowl':
        speed = 1.6; crouch = 0.2;
        if (steer(this, this.tx, this.tz, speed, dt, 2) < 1 || this.timer < 0) { this.state = 'rest'; this.timer = 6 + this.rng() * 14; }
        break;
      case 'hunt': {
        speed = 8; eye = 3;
        const d = steer(this, this.tx, this.tz, speed, dt, 3);
        if (d < 7 || this.timer < 0) {
          if (this.cause === 'player') {
            if (dist2(P.pos, this.pos) < 32) { this.state = 'inspect'; this.timer = 16; this.orbit = Math.atan2(this.pos.z - P.pos.z, this.pos.x - P.pos.x); }
            else { this.state = 'rest'; this.timer = 5; this.cool = 20; }
          } else {
            let best = null, bd = 26;
            for (const tr of this.f.trivets) if (tr.dead <= 0) { const dd = dist2(tr.pos, this.pos); if (dd < bd) { bd = dd; best = tr; } }
            if (best) { this.prey = best; this.state = 'chase'; this.timer = 11; }
            else { this.state = 'rest'; this.timer = 5; this.cool = 15; }
          }
        }
        break;
      }
      case 'chase': {
        speed = 8.6; eye = 4;
        const d = steer(this, this.prey.pos.x, this.prey.pos.z, speed, dt, 5);
        if (d < 1.4) { this.prey.taken(); this.state = 'feeding'; this.timer = 16; ctx.events.emit('kill', { pos: this.pos }); }
        else if (this.timer < 0) { this.state = 'rest'; this.timer = 6; this.cool = 25; }
        break;
      }
      case 'feeding':
        crouch = 0.7; eye = 1.5;
        steer(this, this.pos.x, this.pos.z, 0, dt, 8);
        if (this.timer < 0) { this.state = 'rest'; this.timer = 20; this.cool = 60; }
        break;
      case 'inspect': {
        // circles the intruder at a wary distance, then loses interest
        this.orbit += dt * 0.28; speed = 2.6; eye = 2; crouch = 0.3;
        steer(this, P.pos.x + Math.cos(this.orbit) * 6, P.pos.z + Math.sin(this.orbit) * 6, dist2(P.pos, this.pos) > 9 ? 6 : speed, dt, 3);
        if (this.timer < 0 || dist2(P.pos, this.pos) > 45) { this.prowl(); this.cool = 45; }
        break;
      }
    }
    if (speed > 0) ctx.flora.pushOut(this.pos, 0.8);
    else if (this.state === 'rest') steer(this, this.pos.x, this.pos.z, 0, dt, 8);
    this.rig.crouch = damp(this.rig.crouch, crouch, 3, dt);
    this.rig.stepTime = speed > 4 ? 0.11 : 0.24;
    this.rig.bob = Math.sin(t * 1.3 + this.home.x) * 0.04;
    this.eyeMat.color.setRGB(0.25, 1.0, 0.75).multiplyScalar(eye * (0.8 + 0.2 * Math.sin(t * 7)));
    this.rig.update(dt);
  }
}

// ---------------------------------------------------------------- Colossus
function buildColossusParts(rng, n) {
  const hull = new THREE.SphereGeometry(1, 36, 20);
  displace(hull, (p) => {
    const a = Math.atan2(p.z, p.x), f = 1 + 0.13 * Math.cos(3 * a);
    p.x *= 13 * f; p.z *= 13 * f;
    p.y = p.y > 0 ? p.y * 2.6 - 1.8 * Math.exp(-(p.x * p.x + p.z * p.z) / 45) : p.y * 6;   // dorsal hollow
  });
  paint(hull, (p, nn, c) => {
    const m = n.fbm(p.x * 0.25, p.z * 0.25 + p.y * 0.3, 3) * 0.5 + 0.5;
    if (nn.y < -0.2) c.setRGB(0.30, 0.25, 0.22);
    else c.setRGB(lerp(0.09, 0.22, m * m), lerp(0.08, 0.17, m * m), lerp(0.12, 0.2, m * m));
  });
  const body = [hull], glow = [];
  for (let k = 0; k < 22; k++) {      // the garden it carries
    const a = rng() * TAU, d = 1 + rng() * 8.5, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 2.5 * Math.sqrt(Math.max(1 - (d / 13) ** 2, 0)) - 1.8 * Math.exp(-(d * d) / 45) - 0.15;
    if (k < 8) {
      const R = 0.9 + rng() * 1.5;
      body.push(flat(new THREE.CylinderGeometry(0.08, 0.16, R * 2.4, 5).translate(x, y + R * 1.2, z), 0.1, 0.08, 0.09));
      for (let j = 0; j < 3; j++) { const b = j * TAU / 3 + a; body.push(shelf(R, rng).translate(x + Math.cos(b) * R * 0.7, y + R * 2.3, z + Math.sin(b) * R * 0.7)); }
    } else {
      body.push(flat(new THREE.CylinderGeometry(0.05, 0.09, 1.1, 4).translate(x, y + 0.55, z), 0.34, 0.32, 0.27));
      glow.push(new THREE.SphereGeometry(0.34, 8, 6).scale(1, 1.3, 1).translate(x, y + 1.3, z));
    }
  }
  const trunks = [];
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 + Math.PI / 3;
    trunks.push(new THREE.CylinderGeometry(0.6, 0.12, 19, 6, 14).translate(Math.cos(a) * 5, -9.5 - 4, Math.sin(a) * 5));
  }
  return { body: merge(body), glow: merge(glow), trunks: merge(trunks) };
}

function shelf(R, rng) {
  const g = new THREE.SphereGeometry(1, 10, 6), ph = rng() * TAU;
  displace(g, (p) => { const r2 = p.x * p.x + p.z * p.z, a = Math.atan2(p.z, p.x), f = R * (1 + 0.08 * Math.sin(a * 5 + ph)); p.y = p.y * 0.2 - r2 * R * 0.16; p.x *= f; p.z *= f; });
  return paint(g, (p, n, c) => { if (n.y > 0.05) c.setRGB(0.05, 0.02, 0.07); else c.setRGB(0.03, 0.13, 0.11); });
}

class Colossus {
  constructor(fauna, parts, mats, trail) {
    const { ctx } = fauna;
    this.f = fauna; this.trail = trail; this.a = trail.start;
    this.rig = new Tripod({
      bodyHeight: 44, hipRadius: 8, hipDrop: 2, stance: 20, upper: 22, lower: 29, thick: 2.1, foot: 3.0,
      stepLen: 10, stepTime: 3.1, stepHeight: 7, lead: 3.5, kneeOut: 2.2,
      ground: (x, z) => ctx.terrain.height(x, z), material: mats.leg,
      onStep: (p) => ctx.events.emit('footfall', { pos: p.clone(), mag: 1 }),
    });
    this.rig.body.add(new THREE.Mesh(parts.body, mats.body), new THREE.Mesh(parts.glow, mats.glow), new THREE.Mesh(parts.trunks, mats.trunk));
    this.rig.body.children.forEach((m) => { m.castShadow = true; m.frustumCulled = false; });
    ctx.scene.add(this.rig.group);
    this.pos = this.rig.pos; this.vel = this.rig.vel;
    const r = trailRadius(trail, this.a);
    this.rig.place(Math.cos(this.a) * r, Math.sin(this.a) * r);
    this.anchor = new V3();
    this.entity = { species: 'colossus', position: this.anchor, height: 52, radius: 15, range: 420, tags: () => (dist2(ctx.player.pos, this.pos) < 75 ? ['near'] : []) };
    ctx.entities.push(this.entity);
  }

  update(dt, t) {
    const tr = this.trail, r0 = trailRadius(tr, this.a);
    this.a += (tr.speed / r0) * dt;
    const r = trailRadius(tr, this.a), x = Math.cos(this.a) * r, z = Math.sin(this.a) * r;
    if (dt > 0) this.vel.set((x - this.pos.x) / dt, 0, (z - this.pos.z) / dt);
    this.pos.x = x; this.pos.z = z;
    this.rig.yaw += dt * 0.012;
    this.rig.bob = Math.sin(t * 0.5) * 0.5;
    this.rig.update(dt);
    this.anchor.set(x, this.f.ctx.terrain.height(x, z), z);
  }
}

// ---------------------------------------------------------------- manager
export class Fauna {
  constructor(ctx) {
    this.ctx = ctx;
    const rng = this.rng = mulberry32(90210), scene = ctx.scene, flora = ctx.flora, T = ctx.terrain;
    this.dust = new Dust(ctx, rng);

    // Drifters
    const dp = buildDrifterParts(rng);
    this.dm = {
      bladder: new THREE.MeshStandardMaterial({ color: C(0.95, 0.5, 0.26), transparent: true, opacity: 0.62, roughness: 0.25, emissive: C(1, 0.45, 0.16), emissiveIntensity: 0.05, depthWrite: false }),
      dark: new THREE.MeshStandardMaterial({ color: C(0.055, 0.025, 0.075), roughness: 0.7 }),
      tendril: addSway(new THREE.MeshStandardMaterial({ color: C(0.5, 0.3, 0.22), roughness: 0.6, emissive: C(0.2, 1, 0.8), emissiveIntensity: 0 }), ctx.time, { amp: 0.014, anchorY: -1.2, below: true, freq: 0.9 }),
      organ: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    };
    this.drifters = [];
    for (let i = 0; i < 30; i++) this.drifters.push(new Drifter(this, dp, this.dm, i));
    // a few start low over the landing site so the first thing overhead is alive
    [[14, 13, -30], [-22, 19, -46], [30, 26, -70]].forEach(([x, y, z], i) => { const d = this.drifters[i]; d.pos.set(x, T.height(x, z) + y, z); d.alt = y; });
    this.settlers = 0; this.settleTimer = 20; this.wasEclipse = false;

    // Trivets: herds near Lantern groves
    const tp = buildTrivetParts();
    const tm = {
      shell: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
      leg: new THREE.MeshStandardMaterial({ color: C(0.2, 0.17, 0.17), roughness: 0.6 }),
      sail: new THREE.MeshStandardMaterial({ color: C(0.06, 0.022, 0.085), roughness: 0.5, side: THREE.DoubleSide }),
      eye: new THREE.MeshBasicMaterial({ color: C(0.3, 0.95, 0.65) }),
    };
    const groves = flora.groves.slice().sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    this.herds = []; this.trivets = [];
    for (const g of groves) {
      if (this.herds.length >= 5) break;
      if (this.herds.some((h) => Math.hypot(h.x - g.x, h.z - g.z) < 45)) continue;
      const herd = { x: g.x + 4, z: g.z + 4, grove: g };
      this.herds.push(herd);
      for (let k = 0; k < 5; k++) this.trivets.push(new Trivet(this, tp, tm, herd));
    }

    // Lurchers
    const lp = buildLurcherParts();
    const lm = { body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), leg: new THREE.MeshStandardMaterial({ color: C(0.045, 0.04, 0.05), roughness: 0.45 }) };
    this.lurchers = [];
    for (let n = 0; n < 400 && this.lurchers.length < 3; n++) {
      const a = this.lurchers.length * TAU / 3 + rng() * 1.2, d = 55 + rng() * 55, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (T.dry(x, z, 1)) this.lurchers.push(new Lurcher(this, lp, lm, x, z));
    }
    ctx.events.on('pulse', ({ pos }) => {
      for (const tr of this.trivets) if (tr.dead <= 0 && dist2(tr.pos, pos) < 18) tr.flee(pos);
      this.drifters.filter((d) => d.state === 'cruise' && d.grow >= 1 && dist2(d.pos, pos) < 70)
        .sort((a, b) => dist2(a.pos, pos) - dist2(b.pos, pos)).slice(0, 3).forEach((d) => { d.lure = 30; });
    });
    ctx.events.on('flare', ({ pos, cause }) => {
      if (cause === 'colossus') return;
      let best = null, bd = cause === 'player' ? 150 : 120;
      for (const l of this.lurchers) if (l.free()) { const d = dist2(l.pos, pos); if (d < bd) { bd = d; best = l; } }
      if (best) best.respond(pos, cause);
    });

    // Colossi
    const cn = new Simplex2(11), cp = buildColossusParts(rng, cn);
    this.cm = {
      body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
      leg: new THREE.MeshStandardMaterial({ color: C(0.2, 0.17, 0.17), roughness: 0.85 }),
      trunk: addSway(new THREE.MeshStandardMaterial({ color: C(0.24, 0.2, 0.19), roughness: 0.8 }), ctx.time, { amp: 0.006, anchorY: -4, below: true, freq: 0.5 }),
      glow: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    };
    this.colossi = TRAILS.map((tr) => new Colossus(this, cp, this.cm, tr));
  }

  randomSpire() {
    const list = this.ctx.flora.spires;
    for (let n = 0; n < 20; n++) { const s = list[Math.floor(this.rng() * list.length)]; if (Math.hypot(s.x, s.z) < 240) return s; }
    return list[0];
  }

  pickSwarm(pos) {
    let best = null, bd = 90;
    for (const m of this.ctx.flora.moteSwarms) {
      const d = dist2(m, pos) + (m.users || 0) * 40;
      if (d < bd) { bd = d; best = m; }
    }
    if (best) best.users = (best.users || 0) + 1;
    return best;
  }

  update(dt, t) {
    const ctx = this.ctx, sky = ctx.sky.state, P = ctx.player.pos;
    this.dust.update();

    // Eclipse: the Spires release their pods, nearest trees first.
    const ecl = sky.tag === 'eclipse';
    if (ecl && !this.wasEclipse) {
      const near = ctx.flora.spires.filter((s) => { const d = Math.hypot(s.x - P.x, s.z - P.z); return d > 12 && d < 95; });
      const pool = this.drifters.filter((d) => d.state === 'cruise' && !d.rider && d.lure <= 0).sort((a, b) => dist2(b.pos, P) - dist2(a.pos, P));
      for (let i = 0; i < Math.min(12, pool.length) && near.length; i++) pool[i].bud(near[Math.floor(this.rng() * near.length)]);
      ctx.events.emit('release', {});
    }
    this.wasEclipse = ecl;

    // A steady trickle of mature Drifters comes down to root in the light gaps.
    this.settleTimer -= dt;
    if (this.settleTimer < 0 && this.settlers < 3) {
      this.settleTimer = 35;
      const gaps = ctx.flora.clearings, c = gaps[Math.floor(this.rng() * gaps.length)];
      const cand = this.drifters.filter((d) => d.state === 'cruise' && d.grow >= 1 && !d.rider && d.lure <= 0).sort((a, b) => dist2(a.pos, c) - dist2(b.pos, c))[0];
      if (cand) {
        const a = this.rng() * TAU, r = (c.spawn ? 7 : 2) + this.rng() * 5;
        cand.target.set(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r);
        cand.state = 'settle'; this.settlers++;
      }
    }
    for (const m of ctx.flora.moteSwarms) m.users = 0;
    for (const d of this.drifters) { if (d.state === 'feed' && d.swarm) d.swarm.users = (d.swarm.users || 0) + 1; d.update(dt, t); }
    this.dm.bladder.emissiveIntensity = 0.04 + sky.glow * 0.5;
    this.dm.tendril.emissiveIntensity = sky.glow * 0.5;
    this.dm.organ.color.setRGB(1.0, 0.55, 0.2).multiplyScalar(0.8 + sky.glow * 1.8 + 0.3 * Math.sin(t * 1.1));

    for (const tr of this.trivets) tr.update(dt, t);
    for (const l of this.lurchers) l.update(dt, t);
    for (const c of this.colossi) c.update(dt, t);
    this.cm.glow.color.setRGB(0.3, 1.0, 0.78).multiplyScalar(0.25 + sky.glow * 1.6);
  }
}
