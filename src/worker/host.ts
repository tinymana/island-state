/** Runs the simulation and answers the interface. Lives in a Web Worker; falls back to the main thread where workers are blocked. */
import { createGame } from '../sim/planner';
import { deserialize, metaOf, serialize } from '../sim/save';
import type { Sim } from '../sim/sim';
import type { Building } from '../sim/world';
import { generateWorld } from '../sim/worldgen';
import { priceOf } from '../sim/sim';

const DAYS: Record<number, number> = { 0: 0, 1: 1.6, 2: 3.4, 5: 9, 10: 22 };
const LAYERS = ['h', 'water', 'terrain', 'tree', 'fert', 'ore', 'zone', 'road', 'line', 'bld', 'lv', 'pol', 'crime', 'traf', 'edu', 'health', 'police', 'fire', 'park', 'pw', 'wt'];
const slim = (b: Building) => ({ id: b.id, kind: b.kind, key: b.key, sprite: b.sprite, x: b.x, y: b.y, w: b.w, d: b.d, z: b.z, rot: b.rot, zone: b.zone, state: b.state, progress: b.progress, built: b.built, powered: b.powered, watered: b.watered, cond: b.cond, people: b.people, workers: b.workers, level: b.level, sector: b.sector, util: b.util });

export class Host {
  sim: Sim | null = null; speed = 0; private acc = 0; private last = 0; private lastStats = 0; private lastRoutes = 0; private lastB = 0; private sentNews = 0; private month = -1; private rr = 0;
  constructor(private post: (m: any, transfer?: Transferable[]) => void) {}
  handle(m: any): void {
    try {
      const s = this.sim, w = s?.w;
      switch (m.t) {
        case 'new': this.speed = 0; this.sim = createGame(m.cfg, (f, label) => this.post({ t: 'progress', f, label })); this.ready(); break;
        case 'preview': { const g = generateWorld(m.cfg); this.post({ t: 'reply', id: m.id, r: { N: g.N, h: g.h, water: g.water, terrain: g.terrain, tree: g.tree } }); break; }
        case 'load': this.speed = 0; this.sim = deserialize(m.data); this.ready(); break;
        case 'speed': this.speed = m.v; this.acc = 0; this.last = 0; break;
        case 'cmd': { const r = s!.cmd(m.c, m.dry); this.post({ t: 'reply', id: m.id, r }); if (!m.dry && r.ok) { this.delta(true); } break; }
        case 'inspect': this.post({ t: 'reply', id: m.id, r: s!.inspect(m.x, m.y) }); break;
        case 'save': { const d = serialize(s!); this.post({ t: 'reply', id: m.id, r: { data: d, meta: metaOf(s!) } }, Object.values(d.arr).map((a) => a.buffer as ArrayBuffer)); break; }
        case 'hist': this.post({ t: 'reply', id: m.id, r: { from: w!.histFrom, h: Object.fromEntries(Object.entries(w!.hist).map(([k, v]) => [k, Float32Array.from(v)])) } }); break;
        case 'stop': this.speed = 0; this.sim = null; break;
      }
    } catch (e: any) { this.post({ t: 'error', id: m.id, message: String(e?.message ?? e) }); }
  }
  private ready(): void { const w = this.sim!.w; w.dirty.clear(); w.dirtyB.clear(); this.sentNews = w.nextNews - 1; this.post({ t: 'ready', N: w.N, cfg: w.cfg, layers: Object.fromEntries(LAYERS.map((k) => [k, (w as any)[k].slice()])), buildings: w.b.filter(Boolean).map((b) => slim(b!)), routes: w.routes.slice(-200), volcano: w.volcano, start: w.start, day: w.day, weather: { ...w.weather }, news: w.news, stats: this.stats(), prices: this.prices() }); }
  private stats(): any { return this.sim!.stats(); }
  private prices(): number { return priceOf(this.sim!.w, 1); }
  step(now: number): void {
    const s = this.sim; if (!s) return; if (!this.last) this.last = now; const dt = Math.min(0.25, (now - this.last) / 1000); this.last = now; if (this.speed > 0 && !s.w.decision) { this.acc = Math.min(this.acc + dt * DAYS[this.speed], 12); const t0 = performance.now(); while (this.acc >= 1 && performance.now() - t0 < 45) { this.acc -= 1; s.tick(); if (s.w.decision) { this.acc = 0; break; } } this.delta(false, now); }
  }
  /** Send only what changed since the last message. */
  private delta(force: boolean, now = performance.now()): void {
    const w = this.sim!.w, m: any = { t: 'delta', day: w.day }, tr: Transferable[] = []; if (w.dirty.size) { m.layers = {}; const all = w.dirty.has('all'); for (const k of LAYERS) if (all || w.dirty.has(k)) { const a = (w as any)[k].slice(); m.layers[k] = a; tr.push(a.buffer); } if (w.dirty.has('weather') || force) m.weather = { ...w.weather }; w.dirty.clear(); }
    if (now - this.lastB > 900) { this.lastB = now; const n = w.b.length, k = Math.ceil(n / 6); for (let i = 0; i < k; i++) { const q = (this.rr + i) % Math.max(1, n); if (w.b[q]) w.dirtyB.add(q); } this.rr += k; if (!m.layers) m.layers = {}; m.layers.traf = w.traf.slice(); m.weather = { ...w.weather }; }
    if (w.dirtyB.size) { m.buildings = [...w.dirtyB].map((i) => (w.b[i] ? slim(w.b[i]!) : { id: i, gone: true })); w.dirtyB.clear(); }
    if (now - this.lastRoutes > 2500) { this.lastRoutes = now; m.routes = w.routes.slice(-200); }
    if (force || now - this.lastStats > 260 || w.decision) { this.lastStats = now; m.stats = this.stats(); m.prices = this.prices(); }
    if (w.nextNews - 1 > this.sentNews) { m.news = w.news.filter((q) => q.id > this.sentNews); this.sentNews = w.nextNews - 1; }
    const mo = Math.floor((w.hist.pop.length)); if (mo !== this.month) { this.month = mo; m.month = mo; } this.post(m, tr);
  }
}
