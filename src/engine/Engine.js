// Engine core: renderer, post-processing chain, fixed update order and a tiny
// event bus. Game systems are plain objects with an optional update(dt, t).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export class Emitter {
  constructor() { this.map = new Map(); }
  on(type, fn) {
    if (!this.map.has(type)) this.map.set(type, []);
    this.map.get(type).push(fn);
  }
  emit(type, data) {
    const l = this.map.get(type);
    if (l) for (const fn of l) fn(data);
  }
}

export class Engine {
  constructor(canvas, { lowfx = false } = {}) {
    this.lowfx = lowfx;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowfx ? 1 : 1.5));
    renderer.shadowMap.enabled = !lowfx;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.25, 9000);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // HDR target so emissive organisms can exceed 1.0 and feed the bloom pass.
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: lowfx ? 0 : 4 });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.75, 1.0);
    if (!lowfx) this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.systems = [];
    this.elapsed = 0;

    // Shared context handed to every system.
    this.ctx = {
      engine: this,
      scene: this.scene,
      camera: this.camera,
      renderer,
      events: new Emitter(),
      entities: [],          // everything the scanner can target
      time: { value: 0 },    // shared shader uniform
      started: false,
      shake: 0,
    };

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + 'px';
    this.renderer.domElement.style.height = h + 'px';
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.ctx.events.emit('resize', { w, h });
  }

  step(dt) {
    this.elapsed += dt;
    this.ctx.time.value = this.elapsed;
    for (const s of this.systems) if (s.update) s.update(dt, this.elapsed);
  }

  start() {
    let last = performance.now();
    const frame = (now) => {
      requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      this.step(dt > 0 ? dt : 0);
      this.composer.render();
    };
    requestAnimationFrame(frame);
  }
}
