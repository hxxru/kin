// Soundscape, fully synthesised (WebAudio, no samples).
//
// Everything shares one tuning: E minor pentatonic over E2, with B as the
// forest's signature pitch (the Lantern flash, the emitter, the scan chime).
// Sounds come from the things that make them, panned and attenuated by where
// they are, and all of it runs through one reverb and one echo so the animals,
// the interface and the slow chord bed sit in the same space.
import { clamp } from './math.js';

const ROOT = 82.41;                          // E2
const PENT = [0, 3, 5, 7, 10];               // E G A B D
const semi = (s) => ROOT * Math.pow(2, s / 12);
const deg = (d, oct = 0) => semi(PENT[((d % 5) + 5) % 5] + 12 * (Math.floor(d / 5) + oct));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (l) => l[Math.floor(Math.random() * l.length)];

// Chord beds, in semitones above E2: bass, then four pad voices.
const CHORDS = {
  day: [[0, 12, 19, 22, 26], [5, 17, 22, 24, 27], [3, 15, 19, 22, 26], [10, 17, 19, 24, 29]],
  night: [[0, 12, 15, 19, 26], [8, 15, 19, 24, 27], [5, 12, 15, 19, 22], [0, 7, 15, 22, 24]],
  eclipse: [[0, 7, 12, 17, 24]],
};

export class AudioSys {
  constructor(ctx) {
    this.ctx = ctx; this.ac = null; this.muted = false;
    this.t = { drift: 3, trivet: 2, bell: 2, flit: 1, horn: 25, chord: 0, lurch: 1 };
    this.lastTag = null; this.chordIdx = 0; this.lastRipple = 0; this.scanStep = -1;
    this.stepPhase = 0; this.wasGround = true; this.fallV = 0;
    const ev = ctx.events;
    ev.on('footfall', ({ pos }) => this.thud(pos));
    ev.on('flare', ({ pos }) => this.bell(pos, 14 + Math.floor(Math.random() * 3), 0.16, 2.6));       // B, the forest's note
    ev.on('ripple', ({ pos, amp, idx }) => this.ripple(pos, amp, idx));
    ev.on('hunt', ({ pos }) => this.rattle(pos, 9, 0.1));
    ev.on('kill', ({ pos }) => { const s = this.at(pos, 30); this.noise({ dur: 0.5, vol: 0.2 * s.gain, freq: 300, pan: s.pan, rev: 0.5 }); });
    ev.on('pulse', () => this.pulse());
    ev.on('grab', () => { this.tone({ f: deg(0, 2), d: 1.5, vol: 0.06, rev: 0.6 }); this.tone({ f: deg(3, 2), d: 1.8, vol: 0.05, rev: 0.6, when: 0.12 }); });
    ev.on('release', () => this.release());
    ev.on('scan', ({ res }) => { if (!res.fresh.length) { this.tone({ f: deg(1, 1), type: 'triangle', d: 0.3, vol: 0.06 }); this.tone({ f: deg(0, 1), type: 'triangle', d: 0.5, vol: 0.06, when: 0.14 }); } });
    ev.on('codex', (e) => {
      if (!e.fresh) return;
      if (e.insights && e.insights.length) this.fanfare();
      else [10, 13, 15].forEach((d, i) => this.tone({ f: deg(d, 0), type: 'triangle', d: 1.6, vol: 0.06, rev: 0.6, echo: 0.3, when: i * 0.08 }));
    });
  }

  init() {
    if (this.ac) { this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = this.ac = new AC();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
    this.master = ac.createGain(); this.master.gain.value = 0.85;
    this.master.connect(comp).connect(ac.destination);
    this.dry = ac.createGain(); this.dry.connect(this.master);

    // one shared space: a long, dark, diffuse tail (dense air, tall trunks)
    const len = Math.floor(ac.sampleRate * 3.4), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.4 * t); d[i] = lp * Math.pow(1 - t, 2.6) * (i < 400 ? i / 400 : 1); }
    }
    const conv = ac.createConvolver(); conv.buffer = ir;
    this.rev = ac.createGain(); const wet = ac.createGain(); wet.gain.value = 0.9;
    this.rev.connect(conv).connect(wet).connect(this.master);
    // and one echo, feeding the reverb
    const delay = ac.createDelay(1); delay.delayTime.value = 0.43;
    const fb = ac.createGain(); fb.gain.value = 0.34;
    const dlp = ac.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 1800;
    this.echo = ac.createGain();
    this.echo.connect(delay).connect(dlp).connect(fb).connect(delay);
    dlp.connect(this.dry); dlp.connect(this.rev);

    // looping noise source shared by wind, thruster and percussive hits
    const nb = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    const loop = (type, freq, q) => {
      const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = rnd(0.9, 1.1);
      const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ac.createGain(); g.gain.value = 0;
      s.connect(f).connect(g).connect(this.dry); g.connect(this.rev); s.start(0, Math.random() * 3);
      return { f, g };
    };
    this.windLow = loop('lowpass', 260, 0.3);       // body of the air
    this.windHigh = loop('bandpass', 1500, 0.8);    // leaves and altitude
    this.thrust = loop('bandpass', 900, 0.7);

    // chord bed: a sine bass and four soft detuned voices through a slow filter
    this.padF = ac.createBiquadFilter(); this.padF.type = 'lowpass'; this.padF.frequency.value = 900; this.padF.Q.value = 0.4;
    this.padG = ac.createGain(); this.padG.gain.value = 0;
    this.padF.connect(this.padG); this.padG.connect(this.dry); this.padG.connect(this.rev);
    this.pad = CHORDS.day[0].map((s, i) => {
      const g = ac.createGain(); g.gain.value = i === 0 ? 0.5 : 0.2; g.connect(this.padF);
      return [0, 1].map((k) => {
        const o = ac.createOscillator(); o.type = i === 0 ? 'sine' : k ? 'triangle' : 'sine';
        o.frequency.value = semi(s - (i === 0 ? 12 : 0)); o.detune.value = k ? rnd(4, 9) : -rnd(2, 6);
        o.connect(g); o.start(); return o;
      });
    });
    // riding hum: the bladder you are hanging from
    this.humG = ac.createGain(); this.humG.gain.value = 0; this.humG.connect(this.dry); this.humG.connect(this.rev);
    [deg(0, 0), deg(3, 0) * 1.003, deg(0, 1) * 0.998].forEach((f) => { const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(this.humG); o.start(); });
  }

  // --- voices -------------------------------------------------------------

  route(node, pan, rev, echo) {
    const ac = this.ac, p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    node.connect(p).connect(this.dry);
    if (rev > 0) { const s = ac.createGain(); s.gain.value = rev; p.connect(s).connect(this.rev); }
    if (echo > 0) { const s = ac.createGain(); s.gain.value = echo; p.connect(s).connect(this.echo); }
  }

  tone({ f, type = 'sine', a = 0.008, d = 1, vol = 0.05, pan = 0, rev = 0.35, echo = 0, to = 0, glide = 0.3, vib = 0, when = 0, lp = 0 }) {
    if (!this.ac || vol < 0.0015) return;
    const ac = this.ac, t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + glide);
    if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = rnd(4, 6); lg.gain.value = f * vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + a + d + 0.1); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    let out = o;
    if (lp) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); out = fl; }
    out.connect(g); this.route(g, pan, rev, echo);
    o.start(t); o.stop(t + a + d + 0.1);
  }

  noise({ dur = 0.2, vol = 0.1, type = 'lowpass', freq = 600, q = 0.7, pan = 0, rev = 0.3, when = 0, a = 0.004 }) {
    if (!this.ac || vol < 0.0015) return;
    const ac = this.ac, t = ac.currentTime + when, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    s.connect(f).connect(g); this.route(g, pan, rev, 0);
    s.start(t, Math.random() * 3, dur + 0.1);
  }

  // Where a world position sits in the stereo field, and how loud.
  at(pos, ref = 20) {
    const P = this.ctx.player, dx = pos.x - P.pos.x, dz = pos.z - P.pos.z, dy = (pos.y || 0) - P.pos.y, d = Math.hypot(dx, dz, dy) || 1;
    return { pan: ((dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw)) / d) * 0.85, gain: 1 / (1 + (d / ref) * (d / ref)), d };
  }

  // --- the cast -----------------------------------------------------------

  // Lantern: a soft glassy bell. A fundamental plus two inharmonic partials.
  bell(pos, d, vol, dur = 2) {
    const s = this.at(pos, 14), f = deg(d, 0), v = vol * s.gain;
    this.tone({ f, d: dur, vol: v, pan: s.pan, rev: 0.7, echo: 0.25 });
    this.tone({ f: f * 2.76, d: dur * 0.35, vol: v * 0.25, pan: s.pan, rev: 0.7 });
    this.tone({ f: f * 5.4, d: dur * 0.12, vol: v * 0.12, pan: s.pan, rev: 0.5 });
  }

  // A flare running through the Weft plays itself: each Lantern has its own note.
  ripple(pos, amp, idx) {
    const now = this.ac ? this.ac.currentTime : 0;
    if (!this.ac || now - this.lastRipple < 0.07) return;
    this.lastRipple = now;
    this.bell(pos, 10 + (idx * 3) % 11, 0.1 * amp, 1.6);
  }

  // Drifter: a slow, sliding call. Bigger animals sing lower.
  drifterCall(dr) {
    const s = this.at(dr.pos, 45), oct = dr.size > 2.3 ? 0 : 1, start = Math.floor(rnd(0, 5)), n = 2 + Math.floor(Math.random() * 2);
    let d0 = start, when = 0;
    for (let i = 0; i < n; i++) {
      const d1 = d0 + pick([-2, -1, 1, 2]), len = rnd(1.1, 2.2);
      this.tone({ f: deg(d0, oct + 1), to: deg(d1, oct + 1), glide: len * 0.8, a: 0.35, d: len, vol: 0.075 * s.gain, pan: s.pan, rev: 0.9, vib: 0.006, when, lp: 1400 });
      this.tone({ f: deg(d0, oct + 2), to: deg(d1, oct + 2), glide: len * 0.8, a: 0.4, d: len * 0.7, vol: 0.018 * s.gain, pan: s.pan, rev: 0.9, when });
      d0 = d1; when += len * 0.85;
    }
  }

  // Trivet: dry two-note chips; a rasp while it feeds; a trill when it bolts.
  trivetVoice(tr) {
    const s = this.at(tr.pos, 12), base = 15 + Math.floor(Math.random() * 3);
    if (tr.state === 'fleeing') for (let i = 0; i < 6; i++) this.tone({ f: deg(base + 2, 1), to: deg(base + 3, 1), glide: 0.03, d: 0.05, vol: 0.05 * s.gain, pan: s.pan, type: 'triangle', when: i * 0.055, rev: 0.25 });
    else if (tr.state === 'feeding') for (let i = 0; i < 4; i++) this.noise({ dur: 0.05, vol: 0.05 * s.gain, type: 'bandpass', freq: 2600, q: 3, pan: s.pan, when: i * 0.13, rev: 0.15 });
    else { this.tone({ f: deg(base, 1), d: 0.07, vol: 0.04 * s.gain, pan: s.pan, type: 'triangle', rev: 0.3 }); this.tone({ f: deg(base + pick([1, 2, -1]), 1), d: 0.09, vol: 0.04 * s.gain, pan: s.pan, type: 'triangle', when: 0.11, rev: 0.3 }); }
  }

  rattle(pos, n, vol) {
    const s = this.at(pos, 35);
    for (let i = 0; i < n; i++) this.noise({ dur: 0.025, vol: vol * s.gain * 2, type: 'bandpass', freq: 1900 - i * 110, q: 6, pan: s.pan, when: i * (0.05 + i * 0.006), rev: 0.4 });
  }

  // Colossus footfall: a sub drop, a body of noise, and the room answering.
  thud(pos) {
    const s = this.at(pos, 70), v = clamp(s.gain * 1.6, 0, 1);
    if (!this.ac || v < 0.02) return;
    this.tone({ f: 62, to: 26, glide: 0.6, a: 0.005, d: 1.5, vol: 0.5 * v, pan: s.pan * 0.5, rev: 0.5 });
    this.noise({ dur: 0.7, vol: 0.3 * v, freq: 170, pan: s.pan, rev: 0.8 });
    this.noise({ dur: 0.12, vol: 0.12 * v, type: 'bandpass', freq: 900, q: 1, pan: s.pan, rev: 0.6 });
  }

  // Colossus call: a long horn on the root and fifth, two octaves down.
  horn(c) {
    const s = this.at(c.pos, 150), v = clamp(s.gain * 1.3, 0, 1);
    [[ROOT / 2, 1], [ROOT * 0.75, 0.6], [ROOT, 0.3]].forEach(([f, k]) => {
      this.tone({ f, to: f * 0.94, glide: 5.5, type: 'sawtooth', a: 1.6, d: 4.5, vol: 0.11 * v * k, pan: s.pan * 0.6, rev: 1.0, lp: 330, vib: 0.003 });
    });
  }

  // Emitter: the forest's own note, played back at it.
  pulse() {
    const B = deg(3, 2);
    this.tone({ f: B, d: 2.2, vol: 0.12, rev: 0.9, echo: 0.6 });
    this.tone({ f: B * 2, d: 0.9, vol: 0.05, rev: 0.9, echo: 0.5 });
    this.tone({ f: B * 1.5, d: 1.4, vol: 0.03, rev: 0.9, when: 0.02 });
    this.noise({ dur: 0.35, vol: 0.06, type: 'bandpass', freq: 3000, q: 1.5, rev: 0.7 });
  }

  // Eclipse release: pods lifting off all round, as a slow rising scatter.
  release() {
    for (let i = 0; i < 22; i++) this.tone({ f: deg(5 + Math.floor(i * 0.55 + rnd(0, 2)), 0), a: 0.15, d: rnd(1.5, 3), vol: 0.035, pan: rnd(-0.9, 0.9), rev: 1, echo: 0.2, when: i * 0.28 + rnd(0, 0.2), vib: 0.004 });
  }

  fanfare() {
    [5, 7, 8, 10, 12, 13, 15, 17].forEach((d, i) => this.tone({ f: deg(d, 0), type: i % 2 ? 'sine' : 'triangle', d: 2.6, vol: 0.07, pan: (i % 2 ? 0.4 : -0.4), rev: 0.9, echo: 0.4, when: i * 0.11 }));
    this.tone({ f: deg(0, 0), a: 0.4, d: 5, vol: 0.12, rev: 0.8 });
  }

  setChord(tag) {
    const set = CHORDS[tag] || CHORDS.day;
    this.chordIdx = (this.chordIdx + 1 + Math.floor(Math.random() * (set.length - 1))) % set.length;
    const ch = set[this.chordIdx], now = this.ac.currentTime;
    this.pad.forEach((pair, i) => pair.forEach((o) => o.frequency.setTargetAtTime(semi(ch[i] - (i === 0 ? 12 : 0)), now, i === 0 ? 0.8 : 1.6 + i * 0.4)));
  }

  // --- per-frame ----------------------------------------------------------

  update(dt, t) {
    if (!this.ac) return;
    const { ctx } = this, s = ctx.sky.state, P = ctx.player, sc = ctx.scanner, T = this.t, now = this.ac.currentTime;
    const set = (param, v, tc = 0.3) => param.setTargetAtTime(v, now, tc);
    const alt = clamp((P.pos.y - ctx.terrain.height(P.pos.x, P.pos.z)) / 30, 0, 1);

    // air
    const gust = 0.5 + 0.5 * Math.sin(t * 0.11) * Math.sin(t * 0.047 + 1);
    set(this.windLow.g.gain, 0.05 + 0.05 * gust + 0.05 * alt);
    set(this.windLow.f.frequency, 180 + 160 * gust);
    set(this.windHigh.g.gain, 0.006 + 0.014 * gust * s.light + 0.035 * alt + (P.ride ? 0.015 : 0));
    set(this.windHigh.f.frequency, 1100 + 900 * gust + 600 * alt);
    set(this.thrust.g.gain, P.thrusting ? 0.16 : 0, 0.05);
    set(this.thrust.f.frequency, P.thrusting ? 700 + 500 * (1 - P.fuel) : 500, 0.1);
    set(this.humG.gain, P.ride ? 0.03 : 0, 0.8);

    // chord bed follows the sky
    if (s.tag !== this.lastTag) {
      this.lastTag = s.tag; T.chord = 0;
      if (s.tag === 'eclipse') { this.tone({ f: ROOT / 2, a: 2.5, d: 9, vol: 0.22, rev: 0.6 }); this.tone({ f: deg(3, 2), a: 3, d: 8, vol: 0.03, rev: 1, vib: 0.004 }); }
    }
    T.chord -= dt;
    if (T.chord <= 0) { T.chord = rnd(17, 26); this.setChord(s.tag); }
    set(this.padG.gain, 0.085 + 0.035 * s.glow, 1.5);
    set(this.padF.frequency, (s.tag === 'eclipse' ? 380 : 520 + 700 * s.light) * (1 + 0.25 * Math.sin(t * 0.07)), 1.5);

    // Drifters call to each other; nearer ones are more likely to be the one heard
    T.drift -= dt;
    if (T.drift <= 0) {
      T.drift = rnd(5, 12) * (s.glow > 0.5 ? 0.7 : 1);
      const near = ctx.fauna.drifters.filter((d) => d.grow > 0.6).sort((a, b) => a.pos.distanceToSquared(P.pos) - b.pos.distanceToSquared(P.pos));
      const d = P.ride && Math.random() < 0.5 ? P.ride : near[Math.floor(Math.random() * Math.random() * Math.min(near.length, 8))];
      if (d) this.drifterCall(d);
    }
    // Trivets
    T.trivet -= dt;
    if (T.trivet <= 0) {
      T.trivet = rnd(1.2, 4.5);
      const near = ctx.fauna.trivets.filter((tr) => tr.dead <= 0 && tr.pos.distanceTo(P.pos) < 45);
      if (near.length) { const tr = pick(near); this.trivetVoice(tr); if (tr.state === 'fleeing') T.trivet = 0.5; }
    }
    // Lurcher: slow clicks while it is sizing you up
    T.lurch -= dt;
    if (T.lurch <= 0) { T.lurch = rnd(0.8, 1.6); for (const l of ctx.fauna.lurchers) if (l.state === 'inspect') this.rattle(l.pos, 3, 0.06); }
    // Lanterns ring quietly in the dark
    T.bell -= dt;
    if (T.bell <= 0) {
      T.bell = rnd(0.8, 3.2);
      if (s.glow > 0.4) { const L = pick(ctx.flora.lanterns); if (L && Math.hypot(L.x - P.pos.x, L.z - P.pos.z) < 45) this.bell(L, 5 + (L.idx * 3) % 11, 0.05 * s.glow, 3); else T.bell = 0.25; }
    }
    // Flits twitter over the Sunbowls by day
    T.flit -= dt;
    if (T.flit <= 0) {
      T.flit = rnd(0.25, 1.4);
      if (s.light > 0.5) {
        let best = null, bd = 30;
        for (const f of ctx.flora.flitSwarms) { const d = f.ent.position.distanceTo(P.pos); if (d < bd) { bd = d; best = f; } }
        if (best) { const sp = this.at(best.ent.position, 9), n = 2 + Math.floor(Math.random() * 4), f0 = deg(pick([20, 22, 23, 25]), 1); for (let i = 0; i < n; i++) this.tone({ f: f0 * rnd(0.98, 1.03), to: f0 * 1.12, glide: 0.03, d: 0.035, vol: 0.022 * sp.gain, pan: sp.pan + rnd(-0.3, 0.3), when: i * rnd(0.04, 0.07), rev: 0.2 }); }
      }
    }
    // Colossi call across the forest
    T.horn -= dt;
    if (T.horn <= 0) { T.horn = rnd(38, 70); this.horn(pick(ctx.fauna.colossi)); }

    // footsteps, landings, wading
    const moving = Math.hypot(P.vel.x, P.vel.z), phase = Math.floor(P.bobT / Math.PI);
    if (P.onGround && !P.ride && moving > 1 && phase !== this.stepPhase) {
      this.stepPhase = phase;
      if (P.wading) this.noise({ dur: 0.28, vol: 0.07, type: 'bandpass', freq: rnd(900, 1500), q: 0.8, pan: rnd(-0.2, 0.2), rev: 0.3, a: 0.02 });
      else { this.noise({ dur: 0.07, vol: P.sprinting ? 0.075 : 0.05, freq: rnd(420, 700), pan: phase % 2 ? 0.15 : -0.15, rev: 0.12 }); this.noise({ dur: 0.03, vol: 0.012, type: 'highpass', freq: 3500, pan: phase % 2 ? 0.15 : -0.15, rev: 0.1 }); }
    }
    if (P.onGround && !this.wasGround && this.fallV < -3) { this.noise({ dur: 0.16, vol: clamp(-this.fallV * 0.018, 0.04, 0.2), freq: 260, rev: 0.25 }); this.tone({ f: 70, to: 40, glide: 0.15, d: 0.25, vol: clamp(-this.fallV * 0.02, 0.03, 0.2), rev: 0.1 }); }
    this.wasGround = P.onGround; if (!P.onGround) this.fallV = P.vel.y;

    // scanner: climbs the scale as it resolves, lands on B
    const step = sc.scanning ? Math.floor(sc.progress * 6) : -1;
    if (step !== this.scanStep) { this.scanStep = step; if (step >= 0) this.tone({ f: deg(10 + step, 0), type: 'triangle', d: 0.22, vol: 0.035, rev: 0.4 }); }
  }
}
