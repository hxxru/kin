// Survey state: which notes are recorded, which hypotheses are confirmed.
import { SPECIES, INSIGHTS, FINAL } from './species.js';

const KEY = 'kin-survey-v1';

export class Codex {
  constructor(ctx) {
    this.ctx = ctx;
    this.notes = new Set(); this.insights = new Set();
    this.byId = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (d) { d.notes.forEach((n) => this.notes.add(n)); d.insights.forEach((n) => this.insights.add(n)); }
    } catch { /* storage unavailable: play without saving */ }
  }

  save() {
    try { localStorage.setItem(KEY, JSON.stringify({ notes: [...this.notes], insights: [...this.insights] })); } catch { /* ignore */ }
  }

  reset() { this.notes.clear(); this.insights.clear(); this.save(); this.ctx.events.emit('codex', {}); }

  known(id) { return this.byId[id].notes.some((n) => this.notes.has(n.id)); }
  knownCount() { return SPECIES.filter((s) => this.known(s.id)).length; }
  noteCount() { return this.notes.size; }
  totalNotes() { return SPECIES.reduce((a, s) => a + s.notes.length, 0); }

  // Would a scan with these tags record anything new?
  pending(id, tags) {
    return this.byId[id].notes.filter((n) => !this.notes.has(n.id) && (!n.when || tags.includes(n.when)));
  }
  missing(id) { return this.byId[id].notes.filter((n) => !this.notes.has(n.id)); }

  observe(id, tags) {
    const sp = this.byId[id], fresh = this.pending(id, tags), first = !this.known(id);
    if (!fresh.length) return { fresh, first: false, insights: [] };
    fresh.forEach((n) => this.notes.add(n.id));
    const won = [];
    for (const ins of INSIGHTS) {
      if (!this.insights.has(ins.id) && ins.needs.every((n) => this.notes.has(n)) && (!ins.any || ins.any.some((n) => this.notes.has(n)))) { this.insights.add(ins.id); won.push(ins); }
    }
    if (!this.insights.has(FINAL.id) && INSIGHTS.every((i) => this.insights.has(i.id))) { this.insights.add(FINAL.id); won.push(FINAL); }
    this.save();
    this.ctx.events.emit('codex', { species: sp, fresh, first, insights: won });
    return { fresh, first, insights: won };
  }
}
