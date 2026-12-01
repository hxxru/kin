// Heightfield terrain: rolling forest floor with flooded basins.
import * as THREE from 'three';
import { Simplex2, smoothstep, lerp } from '../engine/math.js';

export const WATER = -4;
export const WORLD_RADIUS = 250;   // playable radius; terrain extends well past it

export class Terrain {
  constructor(ctx) {
    this.noise = new Simplex2(1337);
    const size = 760, seg = 250;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const n = this.noise;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = this.height(x, z);
      pos.setY(i, h);
      // soil / moss / mineral shore, blended by noise so nothing tiles
      const m = n.fbm(x * 0.02 + 9, z * 0.02 - 4, 3) * 0.5 + 0.5;
      const v = n.noise(x * 0.07, z * 0.07) * 0.5 + 0.5;
      let r = lerp(0.115, 0.03, m), g = lerp(0.06, 0.125, m), b = lerp(0.065, 0.105, m);
      r = lerp(r, 0.13, v * v * 0.8); g = lerp(g, 0.03, v * v * 0.8); b = lerp(b, 0.17, v * v * 0.8);
      const shore = 1 - smoothstep(WATER + 0.2, WATER + 1.6, h);
      r = lerp(r, 0.30, shore); g = lerp(g, 0.27, shore); b = lerp(b, 0.21, shore);
      const deep = 1 - smoothstep(WATER - 3, WATER, h);
      r = lerp(r, 0.03, deep); g = lerp(g, 0.08, deep); b = lerp(b, 0.09, deep);
      col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    // tiling grain so the ground reads as litter and soil up close
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g2 = cv.getContext('2d'), img = g2.createImageData(256, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const v = 185 + 70 * Math.random() * Math.random() - (Math.random() < 0.03 ? 70 : 0);
      img.data.set([v, v, v, 255], (y * 256 + x) * 4);
    }
    g2.putImageData(img, 0, 0);
    const grain = new THREE.CanvasTexture(cv);
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(260, 260);
    grain.colorSpace = THREE.SRGBColorSpace; grain.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.96, metalness: 0 });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    ctx.scene.add(this.mesh);

    // Standing water. Fresnel blend between a dark body colour and the sky.
    this.waterUniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 },
      uSky: { value: new THREE.Color(0.4, 0.5, 0.5) },
      uDeep: { value: new THREE.Color(0.01, 0.045, 0.05) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 0.7, 0.4) },
    }]);
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: this.waterUniforms, fog: true, transparent: true,
        vertexShader: /* glsl */`
          #include <common>
          #include <fog_pars_vertex>
          varying vec3 vWorld;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vec4 mvPosition = viewMatrix * wp;
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: /* glsl */`
          #include <common>
          #include <fog_pars_fragment>
          uniform float uTime; uniform vec3 uSky, uDeep, uSunDir, uSunColor;
          varying vec3 vWorld;
          void main() {
            vec2 p = vWorld.xz;
            float rk = exp(-distance(cameraPosition, vWorld) / 70.0);       // ripples alias into a grid far away
            vec3 n = normalize(vec3(
              (sin(p.x * 0.9 + uTime * 0.8) * 0.03 + sin(p.y * 2.3 - uTime * 1.1) * 0.02) * rk,
              1.0,
              (cos(p.y * 1.1 + uTime * 0.6) * 0.03 + sin(p.x * 2.7 + uTime * 0.9) * 0.02) * rk));
            vec3 v = normalize(cameraPosition - vWorld);
            float f = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 4.0);
            vec3 col = mix(uDeep, uSky * 0.85, 0.04 + 0.8 * f);
            vec3 h = normalize(v + uSunDir);
            col += uSunColor * pow(clamp(dot(n, h), 0.0, 1.0), 500.0) * 4.0;
            gl_FragColor = vec4(col, 0.72 + 0.28 * f);
            #include <fog_fragment>
          }`,
      }),
    );
    water.position.y = WATER;
    ctx.scene.add(water);
    this.ctx = ctx;
  }

  height(x, z) {
    const n = this.noise;
    let h = n.fbm(x * 0.0045, z * 0.0045, 4) * 13;
    h += n.fbm(x * 0.03 + 50, z * 0.03 - 20, 3) * 1.1;
    h -= smoothstep(0.3, 0.8, n.noise(x * 0.008 + 100, z * 0.008 + 100)) * 8;
    const d = Math.hypot(x, z);
    h = lerp(h, 2, smoothstep(34, 8, d));           // level landing site
    h += smoothstep(285, 370, d) * 45;              // rim hills beyond the survey area
    return h;
  }

  dry(x, z, margin = 0.6) { return this.height(x, z) > WATER + margin; }

  update(dt, t) {
    const s = this.ctx.sky.state, u = this.waterUniforms;
    u.uTime.value = t;
    u.uSky.value.copy(s.horizon).lerp(s.zenith, 0.35);
    u.uSunDir.value.copy(s.sunDir);
    u.uSunColor.value.copy(s.sunColor).multiplyScalar(s.light);
  }
}
