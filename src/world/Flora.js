// Everything rooted: Spires, Rootlings, Lanterns (and the Weft that joins
// them), Sunbowls and the understory. All geometry is generated here.
import * as THREE from 'three';
import { paint, flat, displace, merge, addSway } from '../engine/geo.js';
import { mulberry32, TAU, lerp, clamp, Simplex2 } from '../engine/math.js';
import { WATER } from './Terrain.js';
import { nearTrail } from './paths.js';
import { makeSwarm } from './Particles.js';

const V3 = THREE.Vector3;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3(), _p = new V3(), _e = new THREE.Euler();
const UP = new V3(0, 1, 0);

// One lobe of a canopy shelf: near-black above (it absorbs almost everything
// the K-dwarf emits), teal below.
function shelfLobe(R, rng) {
  const g = new THREE.SphereGeometry(1, 14, 8);
  const th = 0.3 + R * 0.05, droop = R * 0.16, ph = rng() * TAU;
  displace(g, (p) => {
    const r2 = p.x * p.x + p.z * p.z, a = Math.atan2(p.z, p.x);
    const ruffle = 1 + 0.07 * Math.sin(a * 5 + ph) + 0.04 * Math.sin(a * 11 + ph * 2);
    p.y = p.y * th - r2 * droop;
    p.x *= R * ruffle; p.z *= R * ruffle;
  });
  return paint(g, (p, n, c) => {
    const r = Math.min(Math.hypot(p.x, p.z) / R, 1), k = r * r;
    if (n.y > 0.05) c.setRGB(lerp(0.035, 0.15, k), lerp(0.016, 0.04, k), lerp(0.05, 0.17, k));
    else c.setRGB(0.06 + 0.08 * r, 0.26 + 0.16 * r, 0.23 + 0.14 * r);
  });
}

function buildSpire(rng) {
  const H = 54 + rng() * 12, body = [], glow = [], pts = [];
  for (let k = 0; k <= 16; k++) {
    const y = H * Math.pow(k / 16, 1.7);
    pts.push(new THREE.Vector2(0.22 + 1.15 * (1 - y / H) + 2.3 * Math.exp(-y / 2.6), y));
  }
  const trunk = new THREE.LatheGeometry(pts, 14), bph = rng() * TAU;
  displace(trunk, (p) => {       // three buttresses: the body plan shows even here
    const a = Math.atan2(p.z, p.x);
    const f = 1 + 0.42 * Math.cos(3 * a + bph) * Math.exp(-p.y / 7) + 0.04 * Math.sin(a * 7 + p.y * 0.4);
    p.x *= f; p.z *= f;
  });
  paint(trunk, (p, n, c) => {    // pale silica growth bands
    const b = 0.5 + 0.5 * Math.sin(p.y * 1.9 + Math.sin(p.y * 0.3) * 2), k = b * b, moss = Math.exp(-p.y / 4);
    c.setRGB(lerp(0.075, 0.18, k) * (1 - moss * 0.5), lerp(0.06, 0.145, k) + moss * 0.035, lerp(0.07, 0.135, k) + moss * 0.025);
  });
  body.push(trunk);
  const levels = 4 + (rng() < 0.5 ? 1 : 0);
  for (let l = 0; l < levels; l++) {
    const f = l / (levels - 1), y = H * 0.40 + f * H * 0.56;
    const R = lerp(14, 5, f) * (0.85 + rng() * 0.3), twist = l * Math.PI / 3 + rng() * 0.4;
    for (let k = 0; k < 3; k++) {
      const a = twist + k * TAU / 3, Rl = R * 0.62;
      const cx = Math.cos(a) * R * 0.5, cz = Math.sin(a) * R * 0.5;
      body.push(shelfLobe(Rl, rng).translate(cx, y, cz));
      for (let j = 0; j < 3; j++) {   // float pods: unreleased larvae
        const pa = rng() * TAU, pr = Rl * (0.3 + rng() * 0.45);
        const pod = new THREE.SphereGeometry(0.38 + rng() * 0.3, 8, 6).scale(1, 1.35, 1);
        glow.push(pod.translate(cx + Math.cos(pa) * pr, y - (pr / Rl) ** 2 * Rl * 0.16 - 0.9, cz + Math.sin(pa) * pr));
      }
      for (let j = 0; j < 2; j++) {   // hanging air-roots
        const la = a + (rng() - 0.5) * 1.6, len = 5 + rng() * 10;
        const li = new THREE.CylinderGeometry(0.06, 0.02, len, 4, 1);
        body.push(flat(li.translate(cx + Math.cos(la) * Rl * 0.93, y - Rl * 0.15 - len / 2, cz + Math.sin(la) * Rl * 0.93), 0.05, 0.075, 0.065));
      }
    }
  }
  return { body: merge(body), glow: merge(glow), H };
}

function buildFrond() {
  const blades = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(0.5, 1, 2, 5).translate(0, 0.5, 0);
    displace(g, (p) => {
      const t = p.y, w = Math.sin(Math.min(t * 1.15 + 0.12, 1) * Math.PI) * 0.9 + 0.1, bend = t * 1.3;
      p.x *= w;
      const fold = Math.abs(p.x) * 0.45;
      p.y = Math.sin(bend) * 1.05 + fold * 0.5;
      p.z = (1 - Math.cos(bend)) * 1.05 + 0.04;
    });
    paint(g, (p, n, c) => { const t = clamp(p.z * 0.9 + p.y * 0.35, 0, 1); c.setRGB(0.3 + t, 0.3 + t, 0.3 + t); });
    blades.push(g.rotateY(k * TAU / 3 + 0.3));
  }
  return merge(blades);
}

function buildLantern() {
  const stalk = [], bulb = [];
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3, lean = 0.38;
    stalk.push(new THREE.CylinderGeometry(0.022, 0.05, 0.75, 5).translate(0, 0.375, 0).rotateX(lean).rotateY(a));
    const b = new THREE.SphereGeometry(0.2, 12, 9);
    displace(b, (p) => { const an = Math.atan2(p.z, p.x), f = 1 + 0.12 * Math.cos(3 * an); p.x *= f; p.z *= f; p.y *= 1.3; });
    bulb.push(b.translate(0, 0.75 * Math.cos(lean) + 0.14, 0.75 * Math.sin(lean) + 0.03).rotateY(a));
  }
  stalk.push(new THREE.SphereGeometry(0.3, 8, 5).scale(1, 0.25, 1));
  return { stalk: merge(stalk), bulb: merge(bulb) };
}

function buildSunbowl() {
  const pts = [];
  for (let k = 0; k <= 9; k++) { const r = 0.03 + 0.72 * k / 9; pts.push(new THREE.Vector2(r, r * r * 0.85)); }
  const dish = paint(new THREE.LatheGeometry(pts, 20), (p, n, c) => {
    const r = Math.hypot(p.x, p.z) / 0.75;
    c.setRGB(lerp(1.0, 0.75, r * r), lerp(0.82, 0.3, r * r), lerp(0.5, 0.32, r * r));
  });
  const focus = flat(new THREE.SphereGeometry(0.085, 8, 6).translate(0, 0.29, 0), 0.2, 0.05, 0.04);
  const pin = flat(new THREE.CylinderGeometry(0.012, 0.012, 0.29, 4).translate(0, 0.145, 0), 0.2, 0.05, 0.04);
  const stalk = new THREE.CylinderGeometry(0.03, 0.06, 1.2, 5).translate(0, 0.6, 0);
  return { dish: merge([dish, focus, pin]), stalk };
}

function buildRootling(rng) {
  const parts = [];
  const stalk = new THREE.CylinderGeometry(0.05, 0.15, 4, 6, 6).translate(0, 2, 0);
  displace(stalk, (p) => { p.x += Math.sin(p.y * 0.8) * 0.12; });
  parts.push(flat(stalk, 0.11, 0.09, 0.1));
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3;
    parts.push(shelfLobe(0.95, rng).translate(Math.cos(a) * 0.75, 3.05, Math.sin(a) * 0.75));
  }
  // the giveaway: a collapsed Drifter bladder still crowning the stalk
  const bag = new THREE.SphereGeometry(0.55, 12, 9);
  displace(bag, (p) => {
    const a = Math.atan2(p.z, p.x), w = 1 + 0.12 * Math.sin(a * 9 + p.y * 7) + 0.06 * Math.cos(3 * a);
    p.x *= w; p.z *= w; p.y *= 0.5;
  });
  parts.push(paint(bag.translate(0.12, 4.12, 0), (p, n, c) => {
    if (n.y > 0.4) c.setRGB(0.07, 0.03, 0.09); else c.setRGB(0.5, 0.26, 0.15);
  }));
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 + 0.5;
    const t = new THREE.CylinderGeometry(0.02, 0.008, 1.6, 4).translate(0.12 + Math.cos(a) * 0.4, 3.3, Math.sin(a) * 0.4);
    parts.push(flat(t, 0.45, 0.3, 0.22));
  }
  return merge(parts);
}

export class Flora {
  constructor(ctx) {
    this.ctx = ctx;
    const rng = mulberry32(4242), T = ctx.terrain, scene = ctx.scene, H = ctx.sky.H;
    this.rng = rng;
    this.trunks = []; this.spires = []; this.lanterns = []; this.groves = []; this.bowls = [];
    this.queue = []; this.evt = 0; this.clock = 0;

    // --- light gaps
    this.clearings = [{ x: 0, z: 0, r: 15, spawn: true }];
    for (let n = 0; n < 4000 && this.clearings.length < 10; n++) {
      const a = rng() * TAU, d = 48 + rng() * 170, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!T.dry(x, z, 1.5) || nearTrail(x, z, 26)) continue;
      if (this.clearings.some((c) => Math.hypot(c.x - x, c.z - z) < 55)) continue;
      this.clearings.push({ x, z, r: 13 + rng() * 8 });
    }
    const inClearing = (x, z, pad = 0) => this.clearings.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + pad);

    // --- Spires
    const variants = [buildSpire(rng), buildSpire(rng), buildSpire(rng)];
    const placed = [[], [], []];
    for (let n = 0; n < 9000 && this.trunks.length < 150; n++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * 345, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!T.dry(x, z, 1) || inClearing(x, z, 5) || nearTrail(x, z, 12)) continue;
      if (d < 85 && (x * H.x + z * H.z) / d > 0.955) continue;
      if (this.trunks.some((t) => Math.hypot(t.x - x, t.z - z) < 19)) continue;
      const v = Math.floor(rng() * 3), s = 0.72 + rng() * 0.6, y = T.height(x, z) - 0.6;
      placed[v].push({ x, y, z, s, rot: rng() * TAU, sy: s * (0.9 + rng() * 0.25) });
      this.trunks.push({ x, z, r: 2.1 * s });
      const sp = { x, y, z, s, top: y + variants[v].H * 0.45 * s };
      this.spires.push(sp);
      if (d < 265) ctx.entities.push({ species: 'spire', position: new V3(x, y + 1, z), height: 34 * s, radius: 3.2 * s, range: 150, tags: () => [] });
    }
    const spireMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    this.podMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    variants.forEach((v, i) => {
      const body = new THREE.InstancedMesh(v.body, spireMat, placed[i].length);
      const pods = new THREE.InstancedMesh(v.glow, this.podMat, placed[i].length);
      placed[i].forEach((p, j) => {
        _m.compose(_p.set(p.x, p.y, p.z), _q.setFromAxisAngle(UP, p.rot), _s.set(p.s, p.sy, p.s));
        body.setMatrixAt(j, _m); pods.setMatrixAt(j, _m);
      });
      body.castShadow = true; body.receiveShadow = true;
      scene.add(body, pods);
    });

    // --- Rootlings in the light gaps
    const rootGeo = buildRootling(rng), roots = [];
    for (const c of this.clearings) {
      const count = c.spawn ? 2 : 3 + Math.floor(rng() * 4);
      for (let k = 0; k < count; k++) {
        const a = rng() * TAU, d = c.spawn ? 9.5 + rng() * 2 : rng() * c.r * 0.8;
        const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
        if (!T.dry(x, z)) continue;
        const s = 0.7 + rng() * 0.9, y = T.height(x, z) - 0.1;
        roots.push({ x, y, z, s });
        this.trunks.push({ x, z, r: 0.25 });
        ctx.entities.push({ species: 'rootling', position: new V3(x, y, z), height: 4.3 * s, radius: 1.1 * s, range: 40, tags: () => [] });
      }
    }
    this.rootlings = roots;
    const rootMesh = new THREE.InstancedMesh(rootGeo, spireMat, roots.length);
    roots.forEach((p, j) => rootMesh.setMatrixAt(j, _m.compose(_p.set(p.x, p.y, p.z), _q.setFromAxisAngle(UP, rng() * TAU), _s.setScalar(p.s))));
    rootMesh.castShadow = true; rootMesh.receiveShadow = true;
    scene.add(rootMesh);

    // --- Lantern groves around Spire roots, joined by the Weft
    const veins = [];
    const hosts = this.spires.filter((s) => Math.hypot(s.x, s.z) < 250);
    const addGrove = (gx, gz, n, rMin, rMax) => {
      const grove = { x: gx, z: gz, y: T.height(gx, gz), lanterns: [] };
      for (let k = 0; k < n; k++) {
        const a = rng() * TAU, d = rMin + rng() * (rMax - rMin), x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
        if (!T.dry(x, z, 0.4)) continue;
        const y = T.height(x, z), idx = this.lanterns.length;
        const L = { x, y, z, s: 0.8 + rng() * 0.9, flare: 0, ph: rng() * TAU, cool: 0, evt: -1, nb: [], idx };
        this.lanterns.push(L); grove.lanterns.push(idx);
        ctx.entities.push({ species: 'lantern', position: new V3(x, y + 0.7 * L.s, z), radius: 0.75 * L.s, range: 32, tags: () => (L.flare > 0.2 ? ['flare'] : []) });
        let px = gx, pz = gz;       // a wandering filament from host to fruiting body
        for (let j = 1; j <= 7; j++) {
          const t = j / 7, nx = lerp(gx, x, t) + (rng() - 0.5) * 1.2 * (j < 7), nz = lerp(gz, z, t) + (rng() - 0.5) * 1.2 * (j < 7);
          veins.push(px, T.height(px, pz) + 0.07, pz, nx, T.height(nx, nz) + 0.07, nz);
          px = nx; pz = nz;
        }
      }
      if (grove.lanterns.length) this.groves.push(grove);
    };
    for (const h of hosts) if (rng() < 0.42) addGrove(h.x, h.z, 3 + Math.floor(rng() * 4), 3.5 * h.s + 1, 10);
    const first = hosts.slice().sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    if (first && !this.groves.some((g) => g.x === first.x)) addGrove(first.x, first.z, 5, 4, 9);
    for (const L of this.lanterns) for (const M of this.lanterns) {
      if (L !== M && Math.hypot(L.x - M.x, L.z - M.z) < 17) L.nb.push(M.idx);
    }
    const lg = buildLantern(), nL = this.lanterns.length;
    const stalks = new THREE.InstancedMesh(lg.stalk, new THREE.MeshStandardMaterial({ color: new THREE.Color(0.34, 0.32, 0.27), roughness: 0.8 }), nL);
    this.bulbs = new THREE.InstancedMesh(lg.bulb, new THREE.MeshBasicMaterial({ color: 0xffffff }), nL);
    this.bulbs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nL * 3), 3);
    this.lanterns.forEach((L, j) => {
      _m.compose(_p.set(L.x, L.y - 0.03, L.z), _q.setFromAxisAngle(UP, L.ph), _s.setScalar(L.s));
      stalks.setMatrixAt(j, _m); this.bulbs.setMatrixAt(j, _m);
    });
    stalks.receiveShadow = true;
    scene.add(stalks, this.bulbs);
    const vg = new THREE.BufferGeometry();
    vg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(veins), 3));
    this.veinMat = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    scene.add(new THREE.LineSegments(vg, this.veinMat));
    this.lights = [0, 1, 2].map(() => {
      const l = new THREE.PointLight(0x58ffd0, 0, 18, 1.6);
      scene.add(l); return l;
    });

    // spore plumes over each grove (only luminous enough to see in the dark)
    this.moteSwarms = this.groves.map((g) => {
      const sw = makeSwarm(ctx, rng, { count: 110, radius: 8, yMin: 0.4, yMax: 15, color: [0.35, 1.5, 1.15], size: 0.17, amp: 1.3, speed: 0.35 });
      sw.position.set(g.x, g.y, g.z); sw.visible = false;
      scene.add(sw);
      const ent = { species: 'mote', position: new V3(g.x, g.y + 5, g.z), radius: 6, range: 45, active: false, tags: () => [] };
      ctx.entities.push(ent);
      return { sw, ent, x: g.x, y: g.y, z: g.z };
    });

    // --- Sunbowls + their Flits
    const sb = buildSunbowl(), bowlAt = (x, z) => {
      if (!T.dry(x, z, 0.5) || this.trunks.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 1.5)) return;
      const B = { x, y: T.height(x, z) - 0.05, z, s: 0.8 + rng() * 0.7, open: 1, rate: 0.5 + rng() * 0.9 };
      this.bowls.push(B);
      ctx.entities.push({ species: 'sunbowl', position: new V3(x, B.y + 1.25 * B.s, z), radius: 0.8 * B.s, range: 30, tags: () => (B.open < 0.35 ? ['closed'] : B.open > 0.8 ? ['open'] : []) });
    };
    this.flitSwarms = [];
    for (const c of this.clearings) {
      const n = c.spawn ? 6 : 6 + Math.floor(rng() * 6);
      for (let k = 0; k < n; k++) {
        const a = rng() * TAU, d = (c.spawn ? 5 : 1) + rng() * (c.r - 2);
        bowlAt(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d);
      }
      const sw = makeSwarm(ctx, rng, { count: 80, radius: c.r * 0.8, yMin: 0.7, yMax: 3.2, color: [1.6, 1.3, 0.7], size: 0.1, amp: 1.1, speed: 2.4, flat: true });
      const y = T.height(c.x, c.z);
      sw.position.set(c.x, y, c.z); scene.add(sw);
      const ent = { species: 'flit', position: new V3(c.x, y + 1.8, c.z), radius: c.spawn ? 4 : 5, range: 40, active: true, tags: () => [] };
      ctx.entities.push(ent);
      this.flitSwarms.push({ sw, ent });
    }
    const nB = this.bowls.length;
    const bowlStalks = new THREE.InstancedMesh(sb.stalk, new THREE.MeshStandardMaterial({ color: new THREE.Color(0.11, 0.07, 0.13), roughness: 0.8 }), nB);
    this.dishes = new THREE.InstancedMesh(sb.dish, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.22, metalness: 0.35 }), nB);
    this.bowls.forEach((B, j) => bowlStalks.setMatrixAt(j, _m.compose(_p.set(B.x, B.y, B.z), _q.identity(), _s.setScalar(B.s))));
    this.dishes.castShadow = true;
    scene.add(bowlStalks, this.dishes);

    // --- understory
    const dens = new Simplex2(77), frondGeo = buildFrond(), fr = [];
    const hues = [[0.20, 0.06, 0.24], [0.05, 0.17, 0.16], [0.26, 0.05, 0.11], [0.10, 0.08, 0.26]];
    for (let n = 0; n < 120000 && fr.length < 9000; n++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * 300, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const k = dens.fbm(x * 0.02, z * 0.02, 2) * 0.5 + 0.5;
      if (rng() > k * k * 1.6 + 0.12 || !T.dry(x, z, 0.3) || Math.hypot(x, z) < 3) continue;
      fr.push({ x, z, s: rng() < 0.45 ? 0.18 + rng() * 0.3 : 0.5 + rng() * rng() * 1.7, k });
    }
    const frondMat = addSway(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.65 }), ctx.time, { amp: 0.07, freq: 1.4 });
    const fronds = new THREE.InstancedMesh(frondGeo, frondMat, fr.length);
    const col = new THREE.Color();
    fr.forEach((f, j) => {
      fronds.setMatrixAt(j, _m.compose(_p.set(f.x, T.height(f.x, f.z) - 0.05, f.z), _q.setFromAxisAngle(UP, rng() * TAU), _s.set(f.s, f.s * (0.8 + rng() * 0.6), f.s)));
      const h = hues[Math.floor(rng() * hues.length)], v = 0.7 + rng() * 0.9;
      fronds.setColorAt(j, col.setRGB(h[0] * v, h[1] * v, h[2] * v));
    });
    fronds.receiveShadow = true;
    scene.add(fronds);

    // glow-tipped reeds along the waterline
    const reed = new THREE.CylinderGeometry(0.01, 0.028, 1, 4, 4).translate(0, 0.5, 0);
    displace(reed, (p) => { p.x += p.y * p.y * 0.12; });
    const tip = new THREE.SphereGeometry(0.035, 6, 5).scale(1, 2.2, 1).translate(0.12, 1.02, 0);
    const rd = [];
    for (let n = 0; n < 80000 && rd.length < 900; n++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * 280, x = Math.cos(a) * d, z = Math.sin(a) * d, h = T.height(x, z);
      if (h < WATER - 0.5 || h > WATER + 2.2) continue;
      rd.push({ x, y: h, z });
    }
    const reeds = new THREE.InstancedMesh(reed, addSway(new THREE.MeshStandardMaterial({ color: new THREE.Color(0.07, 0.10, 0.10), roughness: 0.7 }), ctx.time, { amp: 0.05 }), rd.length);
    this.tipMat = addSway(new THREE.MeshBasicMaterial({ color: 0xffffff }), ctx.time, { amp: 0.05 });
    const tips = new THREE.InstancedMesh(tip, this.tipMat, rd.length);
    rd.forEach((r, j) => {
      _m.compose(_p.set(r.x, r.y, r.z), _q.setFromEuler(_e.set((rng() - 0.5) * 0.3, rng() * TAU, (rng() - 0.5) * 0.3)), _s.set(1, 1.4 + rng() * 2.2, 1));
      reeds.setMatrixAt(j, _m); tips.setMatrixAt(j, _m);
    });
    scene.add(reeds, tips);

    // boulders
    const rockGeo = new THREE.IcosahedronGeometry(1, 1), rn = new Simplex2(5);
    displace(rockGeo, (p) => { const f = 1 + 0.3 * rn.noise(p.x * 1.3 + p.y, p.z * 1.3 - p.y); p.multiplyScalar(f); p.y *= 0.62; });
    const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color(0.16, 0.14, 0.14), roughness: 0.95, flatShading: true }), 170);
    for (let j = 0; j < 170; j++) {
      const a = rng() * TAU, d = 16 + Math.sqrt(rng()) * 280, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.3 + rng() * rng() * 3.2;
      rocks.setMatrixAt(j, _m.compose(_p.set(x, T.height(x, z) - 0.1 * s, z), _q.setFromEuler(_e.set(rng(), rng() * TAU, rng())), _s.setScalar(s)));
      if (s > 1.2) this.trunks.push({ x, z, r: s * 0.8 });
    }
    rocks.castShadow = true; rocks.receiveShadow = true;
    scene.add(rocks);

    ctx.events.on('pulse', ({ pos }) => {
      for (const L of this.lanterns) if (Math.hypot(L.x - pos.x, L.z - pos.z) < 14) this.flareAt(L.idx, 'player');
    });
    ctx.events.on('footfall', ({ pos, mag }) => {
      if (mag < 0.5) return;
      for (const L of this.lanterns) if (Math.hypot(L.x - pos.x, L.z - pos.z) < 32) this.flareAt(L.idx, 'colossus');
    });
  }

  // Push a walker out of trunks and boulders.
  pushOut(pos, r) {
    for (const t of this.trunks) {
      const dx = pos.x - t.x, dz = pos.z - t.z, min = t.r + r, d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-6) { const d = Math.sqrt(d2), k = (min - d) / d; pos.x += dx * k; pos.z += dz * k; }
    }
  }

  nearestLantern(x, z, maxD = Infinity) {
    let best = null, bd = maxD;
    for (const L of this.lanterns) { const d = Math.hypot(L.x - x, L.z - z); if (d < bd) { bd = d; best = L; } }
    return best;
  }

  // A bitten or bumped Lantern flares, and the flash runs outward through the Weft.
  flareAt(idx, cause) {
    const L = this.lanterns[idx];
    if (L.cool > 0) return false;
    L.cool = 6; L.flare = 1; L.evt = ++this.evt;
    for (const n of L.nb) {
      const M = this.lanterns[n];
      this.queue.push({ idx: n, at: this.clock + Math.hypot(L.x - M.x, L.z - M.z) / 4.5, amp: 0.7, evt: this.evt });
    }
    this.ctx.events.emit('flare', { pos: new V3(L.x, L.y, L.z), cause, idx });
    return true;
  }

  update(dt, t) {
    this.clock += dt;
    const s = this.ctx.sky.state, glow = s.glow, P = this.ctx.player.pos;

    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      if (q.at > this.clock) continue;
      this.queue.splice(i, 1);
      const L = this.lanterns[q.idx];
      if (L.evt === q.evt) continue;
      L.evt = q.evt; L.flare = Math.max(L.flare, q.amp);
      if (q.amp > 0.3) for (const n of L.nb) {
        const M = this.lanterns[n];
        if (M.evt !== q.evt) this.queue.push({ idx: n, at: this.clock + Math.hypot(L.x - M.x, L.z - M.z) / 4.5, amp: q.amp * 0.72, evt: q.evt });
      }
    }

    const arr = this.bulbs.instanceColor.array, near = [];
    for (const L of this.lanterns) {
      L.cool -= dt; L.flare *= Math.exp(-dt / 2.2);
      const d = Math.hypot(L.x - P.x, L.z - P.z);
      if (d < 1.5 && this.ctx.started) this.flareAt(L.idx, 'player');
      const b = 0.05 + glow * (0.85 + 0.35 * Math.sin(t * 0.9 + L.ph)) + L.flare * 3.2;
      const day = 0.42 * (1 - glow);     // pale and unpigmented in daylight
      arr[L.idx * 3] = (0.06 + L.flare * 0.3) * b + day; arr[L.idx * 3 + 1] = 1.0 * b + day * 0.95; arr[L.idx * 3 + 2] = 0.66 * b + day * 0.8;
      if (d < 40) near.push([d, L, b]);
    }
    this.bulbs.instanceColor.needsUpdate = true;
    near.sort((a, b) => a[0] - b[0]);
    this.lights.forEach((l, i) => {
      const n = near[i];
      if (!n) { l.intensity = 0; return; }
      l.position.set(n[1].x, n[1].y + 1.1, n[1].z);
      l.intensity = Math.max(n[2] - 0.2, 0) * 12;
    });

    this.podMat.color.setRGB(1.0, 0.42, 0.10).multiplyScalar(0.2 + glow * 0.95 + 0.15 * glow * Math.sin(t * 0.7));
    this.tipMat.color.setRGB(1.0, 0.22, 0.55).multiplyScalar(0.25 + glow * 2.2);
    this.veinMat.color.setRGB(0.10, 0.75, 0.6).multiplyScalar(glow * (0.5 + 0.25 * Math.sin(t * 1.3)));

    for (const m of this.moteSwarms) {
      m.sw.visible = glow > 0.02; m.ent.active = glow > 0.5;
      m.sw.userData.uniforms.uOpacity.value = glow;
    }
    for (const f of this.flitSwarms) {
      f.sw.visible = s.light > 0.05; f.ent.active = s.light > 0.5;
      f.sw.userData.uniforms.uOpacity.value = s.light;
    }

    // Sunbowls track the star and shut the moment the light drops.
    _p.copy(s.sunDir).multiplyScalar(0.9).addScaledVector(UP, 0.55).normalize();
    this.bowls.forEach((B, j) => {
      const target = s.light > 0.4 ? 1 : 0;
      B.open = clamp(B.open + Math.sign(target - B.open) * dt * B.rate * (target ? 0.25 : 1), 0, 1);
      const o = B.open * B.open * (3 - 2 * B.open);
      _q.setFromUnitVectors(UP, _s.copy(UP).lerp(_p, o).normalize());
      _s.set(B.s * lerp(0.25, 1, o), B.s * lerp(1.9, 1, o), B.s * lerp(0.25, 1, o));
      this.dishes.setMatrixAt(j, _m.compose(new V3(B.x, B.y + 1.18 * B.s, B.z), _q, _s));
    });
    this.dishes.instanceMatrix.needsUpdate = true;
  }
}
