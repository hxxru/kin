// Fully synthesised soundscape (WebAudio). No samples.
import { clamp } from './math.js';

const SCALE = [0, 3, 5, 7, 10, 12, 15, 17];

export class AudioSys {
  constructor(ctx) {
    this.ctx = ctx; this.ac = null; this.next = 2; this.muted = false;
    const ev = ctx.events;
    ev.on('footfall', ({ pos }) => { const d = pos.distanceTo(ctx.player.pos); this.thud(clamp(1.3 - d / 160, 0, 1)); });
    ev.on('flare', ({ pos }) => { const d = pos.distanceTo(ctx.player.pos); if (d < 40) this.ping(660 + Math.random() * 40, 1.2, 0.07 * (1 - d / 40), 'sine'); });
    ev.on('hunt', ({ pos }) => { const d = pos.distanceTo(ctx.player.pos); if (d < 130) this.rattle(0.12 * (1 - d / 130)); });
    ev.on('codex', (e) => { if (e.insights && e.insights.length) this.chord([0, 7, 12, 16, 19], 0.09); else if (e.fresh) this.chord([0, 7, 12], 0.06); });
    ev.on('pulse', () => { this.ping(505, 0.9, 0.09, 'sine'); this.ping(1010, 0.5, 0.04, 'sine', 0.03); });
    ev.on('grab', () => this.chord([0, 5], 0.05));
    ev.on('scan', ({ res }) => { if (!res.fresh.length) this.ping(180, 0.25, 0.06, 'triangle'); });
  }

  init() {
    if (this.ac) { this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = this.ac = new AC();
    this.master = ac.createGain(); this.master.gain.value = 0.7; this.master.connect(ac.destination);
    // wind: looped noise through a slowly breathing low-pass
    const buf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { last = last * 0.98 + (Math.random() * 2 - 1) * 0.02; d[i] = last * 6; }
    this.noiseBuf = buf;
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    this.windF = ac.createBiquadFilter(); this.windF.type = 'lowpass'; this.windF.frequency.value = 500;
    this.windG = ac.createGain(); this.windG.gain.value = 0.22;
    src.connect(this.windF).connect(this.windG).connect(this.master); src.start();
    // two-voice drone; opens up at night
    this.droneG = ac.createGain(); this.droneG.gain.value = 0.02;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
    [55, 82.5, 110.4].forEach((f) => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); });
    lp.connect(this.droneG).connect(this.master);
    const th = ac.createBufferSource(); th.buffer = buf; th.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.6;
    this.thrustG = ac.createGain(); this.thrustG.gain.value = 0;
    th.connect(bp).connect(this.thrustG).connect(this.master); th.start();
    this.scanO = ac.createOscillator(); this.scanO.type = 'sine';
    this.scanG = ac.createGain(); this.scanG.gain.value = 0;
    this.scanO.connect(this.scanG).connect(this.master); this.scanO.start();
  }

  env(dur, vol) {
    const g = this.ac.createGain(), t = this.ac.currentTime;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.master);
    return g;
  }

  ping(freq, dur, vol, type = 'sine', delay = 0) {
    if (!this.ac || vol <= 0.001) return;
    const o = this.ac.createOscillator(), t = this.ac.currentTime + delay;
    o.type = type; o.frequency.value = freq;
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }

  chord(steps, vol) { steps.forEach((s, i) => this.ping(392 * Math.pow(2, s / 12), 1.6, vol, 'sine', i * 0.09)); }

  thud(vol) {
    if (!this.ac || vol <= 0.01) return;
    const o = this.ac.createOscillator(), t = this.ac.currentTime;
    o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(24, t + 0.7);
    o.connect(this.env(1.3, vol * 0.9)); o.start(); o.stop(t + 1.4);
    const n = this.ac.createBufferSource(); n.buffer = this.noiseBuf;
    const f = this.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
    n.connect(f).connect(this.env(0.9, vol * 0.8)); n.start(t, Math.random() * 2, 1);
  }

  rattle(vol) { for (let i = 0; i < 7; i++) this.ping(1500 - i * 90, 0.05, vol, 'square', i * 0.06); }

  update(dt, t) {
    if (!this.ac) return;
    const s = this.ctx.sky.state, sc = this.ctx.scanner;
    this.windF.frequency.value = 380 + 260 * Math.sin(t * 0.13) + 120 * Math.sin(t * 0.31);
    this.droneG.gain.value = 0.012 + s.glow * 0.03;
    this.scanG.gain.value += ((sc.scanning ? 0.035 : 0) - this.scanG.gain.value) * Math.min(dt * 20, 1);
    this.scanO.frequency.value = 420 + sc.progress * 520;
    this.thrustG.gain.value += ((this.ctx.player.thrusting ? 0.5 : 0) - this.thrustG.gain.value) * Math.min(dt * 12, 1);
    this.next -= dt;
    if (this.next < 0) {       // sparse animal calls: bright chips by day, slow bell tones in the dark
      if (s.glow > 0.5) { this.next = 1.2 + Math.random() * 3.5; this.ping(196 * Math.pow(2, SCALE[Math.floor(Math.random() * SCALE.length)] / 12), 2.4, 0.03, 'sine'); }
      else { this.next = 0.6 + Math.random() * 2.5; const f = 2400 + Math.random() * 1600; this.ping(f, 0.07, 0.012, 'sine'); this.ping(f * 1.2, 0.07, 0.012, 'sine', 0.09); }
    }
  }
}
