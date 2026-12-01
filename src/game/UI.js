// HUD, toasts, title card and the survey log (codex + ecosystem web).
import { SPECIES, INSIGHTS, FINAL, WEB_POS } from './species.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class UI {
  constructor(ctx, input) {
    this.ctx = ctx; this.input = input;
    this.codexOpen = false; this.tab = 'notes'; this.sel = null; this.warned = {}; this.hintT = 0;
    const root = $('#ui');
    root.innerHTML = `
      <div id="hud" class="hidden">
        <div class="tl"><b>SENN</b> · survey site 7<br><span id="phase"></span></div>
        <div class="tr"><span id="count"></span><br><span class="dim">[Tab] survey log</span></div>
        <div class="bl" id="env"></div>
        <div id="reticle"></div>
        <div id="bracket"><i></i><i></i><i></i><i></i></div>
        <div id="target"><div id="tname"></div><div id="tsub"></div><div id="bar"><div></div></div></div>
        <div id="toasts"></div>
        <div id="prompt"></div>
        <div id="fuel"><div></div></div>
        <div id="leads"></div>
      </div>
      <div id="title">
        <div class="card">
          <h1>KIN</h1>
          <p class="lede">Senn, fourth moon of the gas giant Oro. Gravity 0.62 g. Air pressure 1.9 bar. One orbit, one day: twelve minutes here.</p>
          <p>You have a suit, a thruster pack, a scanner, and a forest nobody has named. Catalogue what lives here. Then work out how it fits together. Organisms behave differently by day, by night, and in the eclipse that comes every morning, so look twice. Your emitter flashes at the wavelength the forest glows in. Things answer it.</p>
          <div class="keys">
            <span><kbd>W A S D</kbd> walk</span><span><kbd>Shift</kbd> run</span><span><kbd>Space</kbd> jump, again in the air to thrust</span>
            <span><kbd>Hold click</kbd> / <kbd>E</kbd> scan</span><span><kbd>Q</kbd> emitter flash</span><span><kbd>G</kbd> grab a Drifter</span><span><kbd>Tab</kbd> survey log</span>
            <span><kbd>Right mouse</kbd> / <kbd>Z</kbd> zoom</span><span><kbd>F</kbd> lamp</span><span><kbd>T</kbd> hold to pass time</span><span><kbd>M</kbd> mute</span>
          </div>
          <button id="begin">Begin survey</button>
        </div>
      </div>
      <div id="codex" class="hidden">
        <div class="panel">
          <header>
            <div class="tabs"><button data-tab="notes">Field notes</button><button data-tab="web">Ecosystem</button></div>
            <div class="right"><span id="cprog"></span><button id="reset">Reset survey</button><button id="close">Close [Tab]</button></div>
          </header>
          <div id="cbody"></div>
        </div>
      </div>`;
    this.hud = $('#hud'); this.title = $('#title'); this.codexEl = $('#codex'); this.toasts = $('#toasts');
    this.bracket = $('#bracket'); this.targetEl = $('#target'); this.bar = $('#bar div');

    $('#begin').addEventListener('click', () => this.begin());
    $('#close').addEventListener('click', () => this.toggleCodex(false));
    $('#reset').addEventListener('click', (e) => {     // two clicks instead of a dialog (dialogs are blocked in embedded frames)
      const b = e.currentTarget;
      if (b.dataset.armed) { delete b.dataset.armed; b.textContent = 'Reset survey'; ctx.codex.reset(); this.renderCodex(); this.renderLeads(); }
      else { b.dataset.armed = '1'; b.textContent = 'Erase all notes?'; setTimeout(() => { delete b.dataset.armed; b.textContent = 'Reset survey'; }, 3000); }
    });
    this.codexEl.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab]'), sp = e.target.closest('[data-sp]');
      if (tab) { this.tab = tab.dataset.tab; this.renderCodex(); }
      if (sp) { this.sel = sp.dataset.sp; this.tab = 'notes'; this.renderCodex(); }
    });

    ctx.events.on('codex', (e) => {
      if (!e.species) return;
      if (e.first) this.toast('New life-form', e.species.name, e.species.color);
      e.fresh.forEach((n) => this.toast('Observation recorded', `${e.species.name}: ${n.title}`, e.species.color));
      e.insights.forEach((i) => this.toast(i.id === FINAL.id ? 'Survey conclusion' : 'Hypothesis confirmed', i.title, '#ffffff', true));
      this.sel = e.species.id;
      this.renderLeads();
    });
    ctx.events.on('grab', () => { if (!this.warned.grab) { this.warned.grab = 1; this.toast('Holding on', 'It is climbing. Space or G to let go.', '#ffb070'); } });
    this.renderLeads();
    ctx.events.on('scan', ({ entity, res }) => {
      if (res.fresh.length) return;
      const miss = ctx.codex.missing(entity.species);
      this.toast('Nothing new', miss.length ? miss[0].hint : 'This entry is complete.', '#8aa');
    });
    ctx.events.on('boundary', () => { if (this.hintT <= 0) { this.toast('Survey boundary', 'Suit tether limit. Turn back.', '#8aa'); this.hintT = 8; } });
    ctx.events.on('release', () => this.toast('Something is happening', 'Look up at the Spires.', '#ffb070'));
  }

  begin() {
    this.ctx.started = true;
    this.title.classList.add('hidden'); this.hud.classList.remove('hidden');
    this.input.enabled = true; this.input.lock();
    this.ctx.audio.init();
    setTimeout(() => this.toast('Survey begun', 'Aim at anything alive and hold to scan.', '#8aa'), 800);
  }

  toggleCodex(open = !this.codexOpen) {
    if (!this.ctx.started) return;
    this.codexOpen = open;
    this.codexEl.classList.toggle('hidden', !open);
    if (open) { this.input.unlock(); this.renderCodex(); } else this.input.lock();
  }

  toast(kicker, text, color = '#fff', big = false) {
    const el = document.createElement('div');
    el.className = 'toast' + (big ? ' big' : '');
    el.style.setProperty('--c', color);
    el.innerHTML = `<small>${esc(kicker)}</small>${esc(text)}`;
    this.toasts.prepend(el);
    while (this.toasts.children.length > 5) this.toasts.lastChild.remove();
    setTimeout(() => el.classList.add('out'), big ? 9000 : 5200);
    setTimeout(() => el.remove(), big ? 9800 : 6000);
  }

  // Up to three open hints for organisms already met.
  renderLeads() {
    const cx = this.ctx.codex, out = [];
    for (const s of SPECIES) {
      if (!cx.known(s.id)) continue;
      const m = cx.missing(s.id)[0];
      if (m && m.hint) out.push(`<div style="--c:${s.color}"><b>${s.name}</b> ${esc(m.hint)}</div>`);
    }
    const unk = SPECIES.length - cx.knownCount();
    if (out.length < 3 && unk) out.push(`<div style="--c:#8aa"><b>${unk} unidentified</b> Keep looking. Some only show at night.</div>`);
    $('#leads').innerHTML = out.length ? '<small>Leads</small>' + out.slice(0, 3).join('') : '';
  }

  renderCodex() {
    const cx = this.ctx.codex;
    $('#cprog').textContent = `${cx.knownCount()}/${SPECIES.length} life-forms · ${cx.noteCount()}/${cx.totalNotes()} notes · ${[...cx.insights].filter((i) => i !== FINAL.id).length}/${INSIGHTS.length} hypotheses`;
    this.codexEl.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    const body = $('#cbody');
    if (this.tab === 'web') { body.innerHTML = this.renderWeb(); return; }
    if (!this.sel || !cx.known(this.sel)) this.sel = (SPECIES.find((s) => cx.known(s.id)) || {}).id || null;
    const list = SPECIES.map((s) => {
      const k = cx.known(s.id), got = s.notes.filter((n) => cx.notes.has(n.id)).length;
      return `<li class="${k ? '' : 'unk'} ${s.id === this.sel ? 'on' : ''}" ${k ? `data-sp="${s.id}"` : ''} style="--c:${s.color}"><i></i>${k ? s.name : 'Unidentified'}<span>${k ? `${got}/${s.notes.length}` : ''}</span></li>`;
    }).join('');
    let entry = '<div class="empty">Nothing recorded yet. Aim at an organism and hold to scan.</div>';
    if (this.sel) {
      const s = cx.byId[this.sel];
      entry = `<h2 style="color:${s.color}">${s.name}</h2><div class="latin">${s.latin} · ${s.kind}</div>` + s.notes.map((n) => (cx.notes.has(n.id)
        ? `<div class="note"><h3>${esc(n.title)}</h3><p>${esc(n.text)}</p></div>`
        : `<div class="note locked"><h3>Unrecorded</h3><p>${esc(n.hint || 'Scan it.')}</p></div>`)).join('');
    }
    body.innerHTML = `<ul class="splist">${list}</ul><div class="entry">${entry}</div>`;
  }

  renderWeb() {
    const cx = this.ctx.codex;
    let edges = '', nodes = '';
    for (const ins of INSIGHTS) {
      if (!cx.insights.has(ins.id)) continue;
      for (const [a, b, label] of ins.edges) {
        const [x1, y1] = WEB_POS[a], [x2, y2] = WEB_POS[b], dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy), nx = -dy / d, ny = dx / d;
        const mx = (x1 + x2) / 2 + nx * 26, my = (y1 + y2) / 2 + ny * 26, t0 = 26 / d;
        const sx = x1 + dx * t0 + nx * 6, sy = y1 + dy * t0 + ny * 6, ex = x2 - dx * t0 + nx * 6, ey = y2 - dy * t0 + ny * 6;
        edges += `<path d="M${sx} ${sy} Q${mx} ${my} ${ex} ${ey}" marker-end="url(#arr)"/><text x="${(sx + ex) / 4 + mx / 2}" y="${(sy + ey) / 4 + my / 2 - 4}">${label}</text>`;
      }
    }
    for (const s of SPECIES) {
      const [x, y] = WEB_POS[s.id], k = cx.known(s.id);
      nodes += `<g ${k ? `data-sp="${s.id}" class="node"` : 'class="node unk"'} style="--c:${s.color}"><circle cx="${x}" cy="${y}" r="20"/><text x="${x}" y="${y + 36}">${k ? s.name : '?'}</text></g>`;
    }
    const ins = INSIGHTS.concat(cx.insights.has(FINAL.id) ? [FINAL] : []).map((i) => (cx.insights.has(i.id)
      ? `<div class="note"><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p></div>`
      : `<div class="note locked"><h3>Open question</h3><p>Needs more observations${i.needs ? ` (${i.needs.filter((n) => cx.notes.has(n)).length}/${i.needs.length} so far)` : ''}.</p></div>`)).join('');
    return `<div class="web"><svg viewBox="0 0 640 430"><defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs><g class="edges">${edges}</g>${nodes}</svg></div><div class="entry">${ins}</div>`;
  }

  update(dt) {
    const { ctx, input } = this, sky = ctx.sky, s = sky.state, sc = ctx.scanner;
    this.hintT -= dt;
    if (ctx.started) {
      if (input.hit('Tab') || input.hit('KeyC') || (this.codexOpen && input.hit('Escape'))) this.toggleCodex();
      if (input.hit('KeyM')) { ctx.audio.muted = !ctx.audio.muted; if (ctx.audio.master) ctx.audio.master.gain.value = ctx.audio.muted ? 0 : 0.85; }
      sky.timeScale = !this.codexOpen && input.down('KeyT') ? 40 : 1;
    }
    // announce the sky's turning points once per orbit
    const tte = sky.timeToEclipse();
    if (ctx.started && s.tag !== this.lastTag) {
      if (s.tag === 'eclipse') this.toast('Eclipse', 'The star is behind Oro.', '#ff9060');
      else if (s.tag === 'night') this.toast('Nightfall', 'Planetshine only. The forest is lighting up.', '#6affd9');
      else if (this.lastTag === 'night') this.toast('Sunrise', `Eclipse in ${mmss(tte)}.`, '#ffd27a');
      this.lastTag = s.tag;
    }
    $('#phase').textContent = s.tag === 'eclipse' ? 'eclipse · totality' : s.tag === 'night' ? `night · Oro ${Math.round(s.phase * 100)}% lit` : `day · eclipse in ${mmss(tte)}`;
    $('#count').textContent = `${ctx.codex.knownCount()}/${SPECIES.length} life-forms`;
    const temp = 31 - 9 * s.dark - 2 * s.eclipse;
    $('#env').innerHTML = `0.62 g · 1.9 bar · ${temp.toFixed(1)} °C<br>O₂ 24% · CO₂ 0.9% <span class="dim">suit sealed</span><br>emitter ${ctx.player.pulseCool > 0 ? '<span class="dim">charging</span>' : 'ready [Q]'}${input.dragLook && !input.locked ? '<br><span class="dim">drag to look</span>' : ''}`;

    const P = ctx.player;
    $('#prompt').textContent = P.ride ? '[Space] let go' : P.grabbable ? '[G] grab tendril' : '';
    $('#fuel').style.opacity = P.fuel < 0.999 ? 1 : 0;
    $('#fuel div').style.width = `${P.fuel * 100}%`;
    const t = sc.target, scr = sc.screen;
    this.bracket.style.display = t && scr.visible ? 'block' : 'none';
    this.targetEl.style.display = t ? 'block' : 'none';
    if (t) {
      const sp = ctx.codex.byId[t.species], known = ctx.codex.known(t.species), pending = ctx.codex.pending(t.species, sc.tags(t)).length;
      this.bracket.style.cssText = `display:${scr.visible ? 'block' : 'none'};left:${scr.x - scr.r}px;top:${scr.y - scr.r}px;width:${scr.r * 2}px;height:${scr.r * 2}px;--c:${known ? sp.color : '#fff'}`;
      $('#tname').textContent = known ? sp.name : 'Unidentified life-form';
      $('#tname').style.color = known ? sp.color : '#fff';
      $('#tsub').textContent = sc.result === 'new' ? 'recorded' : pending ? (known ? 'new behaviour · hold to scan' : 'hold to scan') : 'nothing new right now';
      this.bar.style.width = `${sc.progress * 100}%`;
    }
  }
}
