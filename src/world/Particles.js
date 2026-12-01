// Soft glowing point swarms: spores, pollinators, drifting dust.
import * as THREE from 'three';
import { TAU } from '../engine/math.js';

export function makeSwarm(ctx, rng, { count, radius, yMin, yMax, color, size, amp = 1, speed = 0.5, flat = false }) {
  const pos = new Float32Array(count * 3), seed = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = rng() * TAU, r = Math.sqrt(rng()) * radius;
    pos.set([Math.cos(a) * r, yMin + (flat ? rng() : Math.pow(rng(), 1.6)) * (yMax - yMin), Math.sin(a) * r], i * 3);
    seed.set([0.4 + rng() * 0.6, rng(), rng()], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (yMin + yMax) / 2, 0), radius + yMax + amp * 2);
  const uniforms = {
    uTime: ctx.time, uColor: { value: new THREE.Color(...color) }, uOpacity: { value: 1 },
    uSize: { value: size }, uAmp: { value: amp }, uSpeed: { value: speed }, uScale: { value: 500 },
  };
  ctx.events.on('resize', ({ h }) => { uniforms.uScale.value = h * 0.5 * ctx.renderer.getPixelRatio(); });
  uniforms.uScale.value = window.innerHeight * 0.5 * ctx.renderer.getPixelRatio();
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */`
      uniform float uTime, uSize, uAmp, uSpeed, uScale;
      attribute vec3 aSeed; varying float vFade;
      void main() {
        float t = uTime * uSpeed;
        vec3 p = position + uAmp * vec3(
          sin(t * (0.6 + aSeed.x) + aSeed.y * 6.283) + 0.5 * sin(t * 2.3 * aSeed.z + aSeed.x * 9.0),
          0.6 * sin(t * (0.4 + aSeed.y) + aSeed.z * 6.283),
          cos(t * (0.5 + aSeed.z) + aSeed.x * 6.283) + 0.5 * cos(t * 1.9 * aSeed.y + aSeed.z * 9.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(uSize * aSeed.x * uScale / -mv.z, 1.0);
        vFade = (0.6 + 0.4 * sin(uTime * (1.0 + aSeed.y * 2.0) + aSeed.z * 20.0)) * exp(-0.012 * -mv.z);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uOpacity; varying float vFade;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(uColor, a * a * uOpacity * vFade);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.userData.uniforms = uniforms;
  return points;
}

// Dust that lives in a box wrapped around the camera, so the air always has depth.
export class Dust {
  constructor(ctx, rng) {
    this.ctx = ctx;
    const count = 900, box = 44;
    const pos = new Float32Array(count * 3), seed = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) { pos[i] = rng() * box; seed[i] = rng(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    this.uniforms = {
      uTime: ctx.time, uCam: { value: new THREE.Vector3() }, uBox: { value: box },
      uColor: { value: new THREE.Color(1, 1, 1) }, uScale: { value: 500 },
    };
    const set = () => { this.uniforms.uScale.value = window.innerHeight * 0.5 * ctx.renderer.getPixelRatio(); };
    ctx.events.on('resize', set); set();
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: /* glsl */`
        uniform float uTime, uBox, uScale; uniform vec3 uCam;
        attribute vec3 aSeed; varying float vA;
        void main() {
          vec3 drift = vec3(uTime * 0.25, -uTime * 0.06, uTime * 0.12)
                     + 0.7 * vec3(sin(uTime * 0.4 + aSeed.x * 40.0), sin(uTime * 0.3 + aSeed.y * 40.0), cos(uTime * 0.35 + aSeed.z * 40.0));
          vec3 p = mod(position + drift - uCam, uBox) - uBox * 0.5 + uCam;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = max((0.035 + aSeed.x * 0.05) * uScale / -mv.z, 1.0);
          float dist = length(p - uCam);
          vA = smoothstep(uBox * 0.5, uBox * 0.3, dist) * smoothstep(0.4, 2.0, dist) * (0.3 + 0.7 * aSeed.y);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(uColor, smoothstep(0.5, 0.1, d) * vA);
        }`,
    }));
    this.points.frustumCulled = false;
    ctx.scene.add(this.points);
  }

  update() {
    const s = this.ctx.sky.state;
    this.uniforms.uCam.value.copy(this.ctx.camera.position);
    // sunlit pollen by day, faintly luminous spores by night
    this.uniforms.uColor.value.setRGB(0.5, 0.36, 0.22).multiplyScalar(s.light)
      .add({ r: 0.05 * s.glow, g: 0.22 * s.glow, b: 0.18 * s.glow });
  }
}
