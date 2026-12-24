/**
 * The planner lays out towns the way a sensible player would: street grids that
 * grow from the harbor, services where people live, land zoned to match demand.
 * It founds the starting settlement and plays the long automated tests.
 */
import { CIVIC_BY_KEY, Z } from './catalog';
import { powerNeed } from './config';
import { yearF } from './calendar';
import { canCivic, canRoad, canZone, bestRot, SEAWARD } from './placement';
import { BState, midH, slope, T, type World } from './world';
import { Sim, available, priceOf } from './sim';

const S = 5;
interface Cell { i: number; j: number; use: number }
export class Planner {
  cells = new Map<string, Cell>(); ox = 0; oy = 0; last: number[] = []; constructor(public s: Sim, public avenue = true) { const w = s.w; this.ox = w.start.x % S; this.oy = w.start.y % S; }
  get w(): World { return this.s.w; }
  key(i: number, j: number) { return i + ',' + j; }
  x(i: number) { return this.ox + i * S; } y(j: number) { return this.oy + j * S; }
  /** Rebuild the plan from what stands on the map, for a planner taking over a loaded game. */
  adopt(): void { const w = this.w, n = Math.ceil(w.N / S); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let used = 0, z = 0; for (let y = this.y(j) + 1; y < this.y(j) + S; y++) for (let x = this.x(i) + 1; x < this.x(i) + S; x++) if (x < w.N && y < w.N) { const k = w.i(x, y); if (w.zone[k] || w.bld[k]) { used++; z = w.zone[k] || z; } } if (used > 3) this.cells.set(this.key(i, j), { i, j, use: z || 9 }); } }

  usable(i: number, j: number): { n: number; fert: number; flat: number } | null {
    const w = this.w, x0 = this.x(i), y0 = this.y(j); if (x0 < 3 || y0 < 3 || x0 + S > w.N - 4 || y0 + S > w.N - 4) return null; let n = 0, f = 0, sl = 0;
    for (let y = y0 + 1; y < y0 + S; y++) for (let x = x0 + 1; x < x0 + S; x++) if (canZone(w, x, y).ok && slope(w, x, y) < 0.6) { n++; f += w.fert[w.i(x, y)]; sl += slope(w, x, y); } return { n, fert: n ? f / n : 0, flat: n ? sl / n : 9 };
  }
  ring(i: number, j: number): number[] { const w = this.w, x0 = this.x(i), y0 = this.y(j), r: number[] = []; for (let k = 0; k <= S; k++) r.push(w.i(x0 + k, y0), w.i(x0 + k, y0 + S), w.i(x0, y0 + k), w.i(x0 + S, y0 + k)); return [...new Set(r)]; }
  /** Distance from the street network along unbuilt grid lines, with the way back. */
  reach(max = 16): { d: Int16Array; from: Int32Array } {
    const w = this.w, N = w.N, d = new Int16Array(N * N).fill(-1), from = new Int32Array(N * N).fill(-1), q: number[] = []; for (let i = 0; i < N * N; i++) if (w.road[i]) { d[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) { const i = q[h], x = i % N, y = (i / N) | 0; if (d[i] >= max) continue; for (const j of [i - 1, i + 1, i - N, i + N]) { if (j < 0 || j >= N * N || d[j] >= 0) continue; const jx = j % N, jy = (j / N) | 0; if (Math.abs(jx - x) + Math.abs(jy - y) !== 1 || ((jx - this.ox) % S !== 0 && (jy - this.oy) % S !== 0) || !canRoad(w, jx, jy).ok || w.water[j] === 1) continue; d[j] = d[i] + 1; from[j] = i; q.push(j); } } return { d, from };
  }
  /** Streets around a cell, joined to the network. */
  streets(i: number, j: number, rc = this.reach()): boolean {
    const w = this.w, N = w.N, ring = this.ring(i, j); let near = -1; for (const k of ring) if (rc.d[k] >= 0 && (near < 0 || rc.d[k] < rc.d[near])) near = k; if (near < 0) return false; const go: number[] = []; for (let k = near; k >= 0 && !w.road[k]; k = rc.from[k]) go.push(k);
    const has = new Set([near, ...go]), pool = new Set(ring.filter((k) => !has.has(k) && !w.road[k] && canRoad(w, k % N, (k / N) | 0).ok && !w.water[k])); for (const k of ring) if (w.road[k]) has.add(k); let grew = true; while (grew) { grew = false; for (const k of [...pool]) if (has.has(k - 1) || has.has(k + 1) || has.has(k - N) || has.has(k + N)) { has.add(k); pool.delete(k); go.push(k); grew = true; } }
    if (go.length) { const r = this.s.cmd({ t: 'road', kind: 1, path: go }); if (!r.ok) return false; } return true;
  }
  dist(c: Cell): number { const w = this.w; return Math.abs(this.x(c.i) + 2 - w.start.x) + Math.abs(this.y(c.j) + 2 - w.start.y); }
  zone(z: number): boolean {
    const w = this.w, rc = this.reach(), n = Math.ceil(w.N / S); let best: Cell | null = null, bs = -1e9;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (this.cells.has(this.key(i, j))) continue; const u = this.usable(i, j); if (!u || u.n < (z === Z.A ? 11 : 8)) continue; let rd = 99; for (const k of this.ring(i, j)) if (rc.d[k] >= 0 && rc.d[k] < rd) rd = rc.d[k]; if (rd === 99) continue; const c = { i, j, use: 0 }, d = this.dist(c), t = w.i(this.x(i) + 2, this.y(j) + 2); let near = 0, ind = 0, res = 0; for (const o of this.cells.values()) { const q = Math.abs(o.i - i) + Math.abs(o.j - j); if (q <= 1 && o.use === z) near++; if (q <= 3 && o.use === Z.I) ind++; if (q <= 2 && (o.use === Z.R || o.use === Z.C)) res++; }
      const v = -rd * 0.9 + (z === Z.R ? -d * 0.5 + near * 2 - ind * 7 + w.lv[t] * 0.05 + u.n * 0.4 : z === Z.C ? -d * 1.0 + res * 2 - ind * 2 + u.n * 0.3 : z === Z.I ? -d * 0.25 - res * 3 + near * 6 + w.ore[t] * 0.02 + u.n * 0.4 : u.fert * 0.16 - d * 0.12 + near * 2 - res * 0.8 + u.n); if (v > bs) { bs = v; best = c; } }
    if (!best) return this.rezone(z); this.cells.set(this.key(best.i, best.j), { ...best, use: z }); if (!this.streets(best.i, best.j, rc)) return false; const t: number[] = []; for (let y = this.y(best.j) + 1; y < this.y(best.j) + S; y++) for (let x = this.x(best.i) + 1; x < this.x(best.i) + S; x++) t.push(w.i(x, y));
    // small towns get a parade of shops along one street with homes behind
    if (z === Z.C && w.nat.pop < 4000) { this.s.cmd({ t: 'zone', z: Z.R, tiles: t.slice(8) }); return this.s.cmd({ t: 'zone', z, tiles: t.slice(0, 8) }).ok; }
    return this.s.cmd({ t: 'zone', z, tiles: t }).ok;
  }
  /** The island is full: farmland nearest the centre makes way for the city. */
  rezone(z: number): boolean { const w = this.w; if (z === Z.A || yearF(w.day) < 1925 || w.nat.pop < 3000) return false; let best: Cell | null = null, bs = 1e9; for (const c of this.cells.values()) if (c.use === Z.A) { const d = this.dist(c) * (z === Z.I ? -1 : 1); if (d < bs) { bs = d; best = c; } } if (!best) return false; best.use = z; const t: number[] = []; for (let y = this.y(best.j) + 1; y < this.y(best.j) + S; y++) for (let x = this.x(best.i) + 1; x < this.x(best.i) + S; x++) if (w.at(x, y)?.kind !== 'civic') t.push(w.i(x, y)); this.s.cmd({ t: 'bulldoze', tiles: t }); return this.s.cmd({ t: 'zone', z, tiles: t }).ok; }
  /** Put a public building on free or zoned-but-empty land beside a street, as near the people it serves as possible. */
  civic(key: string, near?: { x: number; y: number }): boolean {
    const w = this.w, d = CIVIC_BY_KEY[key]; if (!available(w, d) || priceOf(w, d.cost) > w.nat.treasury * 0.8) return false; const c0 = near ?? w.start; let best: [number, number, number] | null = null, bs = 1e9;
    const R = d.place === 'land' ? 34 : w.N; for (let y = Math.max(2, c0.y - R); y < Math.min(w.N - d.d - 2, c0.y + R); y++) for (let x = Math.max(2, c0.x - R); x < Math.min(w.N - d.w - 2, c0.x + R); x++) {
      const q = Math.abs(x - c0.x) + Math.abs(y - c0.y); if (q >= bs) continue; const i = w.i(x, y); if (w.bld[i] || w.road[i]) continue; const rot = bestRot(w, d, x, y); if (!canCivic(w, d, x, y, rot).ok) continue; let touch = false; for (let k = -1; k <= d.w && !touch; k++) for (const yy of [y - 1, y + d.d]) if (k >= 0 && k < d.w && w.road[w.i(x + k, yy)] && !w.water[w.i(x + k, yy)]) touch = true; for (let k = 0; k < d.d && !touch; k++) for (const xx of [x - 1, x + d.w]) if (w.road[w.i(xx, y + k)] && !w.water[w.i(xx, y + k)]) touch = true; if (!touch) continue; bs = q; best = [x, y, rot]; }
    if (!best) return d.place === 'land' && d.w > 1 ? this.civicCell(key) : false; return this.s.cmd({ t: 'civic', key, x: best[0], y: best[1], rot: best[2] }).ok;
  }
  /** Opens a fresh block on the edge of town for something large. */
  civicCell(key: string): boolean {
    const w = this.w, d = CIVIC_BY_KEY[key], rc = this.reach(), n = Math.ceil(w.N / S); let best: Cell | null = null, bs = 1e9; if (d.w > S - 1 || d.d > S - 1) return false;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (this.cells.has(this.key(i, j)) || !this.usable(i, j) || !canCivic(w, d, this.x(i) + 1, this.y(j) + 1).ok) continue; let rd = 99; for (const k of this.ring(i, j)) if (rc.d[k] >= 0 && rc.d[k] < rd) rd = rc.d[k]; const v = rd * 2 + this.dist({ i, j, use: 0 }) * 0.2; if (rd < 99 && v < bs) { bs = v; best = { i, j, use: 9 }; } }
    if (!best) return this.clearFor(key); this.cells.set(this.key(best.i, best.j), best); if (!this.streets(best.i, best.j, rc)) return false; return this.s.cmd({ t: 'civic', key, x: this.x(best.i) + 1, y: this.y(best.j) + 1, rot: 0 }).ok;
  }
  /** No free land left: buy out the farm or workshop block farthest from homes. */
  clearFor(key: string): boolean {
    const w = this.w, d = CIVIC_BY_KEY[key]; let best: Cell | null = null, bs = -1; for (const c of this.cells.values()) { if (c.use !== Z.A && c.use !== Z.I) continue; const x0 = this.x(c.i) + 1, y0 = this.y(c.j) + 1; let ok = true, hv = 0; for (let y = y0; y < y0 + d.d && ok; y++) for (let x = x0; x < x0 + d.w; x++) { const i = w.i(x, y), b = w.at(x, y); if (w.road[i] || w.water[i] || slope(w, x, y) > 0.6 || (b && b.kind === 'civic')) { ok = false; break; } hv += b ? b.workers : 0; } const v = this.dist(c) - hv * 0.05; if (ok && v > bs) { bs = v; best = c; } }
    if (!best) return false; const x0 = this.x(best.i) + 1, y0 = this.y(best.j) + 1, t: number[] = []; for (let y = y0; y < y0 + d.d; y++) for (let x = x0; x < x0 + d.w; x++) t.push(w.i(x, y)); this.s.cmd({ t: 'bulldoze', tiles: t }); best.use = 9; return this.s.cmd({ t: 'civic', key, x: x0, y: y0, rot: 0 }).ok;
  }
  count(...k: string[]): number { let n = 0; for (const b of this.w.b) if (b && b.kind === 'civic' && k.includes(b.key)) n++; return n; }
  empties(z: number): number { const w = this.w; let n = 0; for (let i = 0; i < w.zone.length; i++) if (w.zone[i] === z && !w.bld[i]) n++; return n; }
  /** The most crowded spot outside the reach of a service. */
  gap(layer: Uint8Array): { x: number; y: number } | undefined { const w = this.w; let best: any, bs = 0; const cell = new Map<number, [number, number, number]>(); for (const b of w.b) if (b && b.people && layer[w.i(b.x, b.y)] < 80) { const k = (b.y >> 3) * 64 + (b.x >> 3), c = cell.get(k) ?? [0, 0, 0]; c[0] += b.people; c[1] += b.x * b.people; c[2] += b.y * b.people; cell.set(k, c); } for (const c of cell.values()) if (c[0] > bs) { bs = c[0]; best = { x: Math.round(c[1] / c[0]), y: Math.round(c[2] / c[0]) }; } return bs > Math.max(24, w.nat.pop * 0.025) ? best : undefined; }

  month(): void {
    const w = this.w, n = w.nat, y = yearF(w.day), rich = n.treasury > priceOf(w, 900), sumR = Object.values(n.lastRevenue).reduce((a, b) => a + b, 0), sumE = Object.values(n.lastSpending).reduce((a, b) => a + b, 0), D = n.demand; if (w.decision) this.s.cmd({ t: 'decide', k: w.decision.id === 'debt' ? 0 : 1 });
    // keep the books balanced
    if (sumR) { if (sumR < sumE && n.treasury < sumE * 24) { if (n.tax.income < 17) this.s.cmd({ t: 'tax', key: 'income', v: n.tax.income + 0.5 }); else if (n.tax.sales < 9) this.s.cmd({ t: 'tax', key: 'sales', v: n.tax.sales + 0.5 }); } else if (sumR > sumE * 1.15 && n.treasury > sumE * 36 && n.tax.income > 3) this.s.cmd({ t: 'tax', key: 'income', v: n.tax.income - 0.5 }); if (n.debt > 0 && n.treasury > n.debt + sumE * 14) this.s.cmd({ t: 'repay', v: n.debt }); }
    const wNeed = n.waterS.need * 1.12 + 20; if (wNeed > n.waterS.cap && !this.site('well', 'watertower', 'waterworks')) (n.pop > 6000 && this.civic('waterworks')) || (n.pop > 1500 && this.civic('watertower')) || this.civic('well');
    if (powerNeed(y) > 0.09 && n.pop > 250 && n.power.need * 1.15 + 20 > n.power.cap && !this.site('coal', 'oil', 'wind', 'solarfarm', 'geothermal')) { const out = this.outskirts(); (y >= 2000 && this.civic('solarfarm', out)) || this.civic('oil', out) || this.civic('coal', out) || this.civic('wind', out); }
    if (n.tradeCap && n.tradeUse > n.tradeCap * 0.85 && !this.site('port')) this.civic('port'); if (!n.tradeCap && !this.count('port')) this.civic('port');
    if (n.pop > 120 && !this.count('wharf')) this.civic('wharf'); else if (n.market.food.imp > n.market.food.dom * 0.15 && this.count('wharf') < 4 && !this.site('wharf')) this.civic('wharf');
    const pre = w.flags.prelude === 1, room = (...k: string[]) => this.count(...k) < 1 + Math.floor(n.pop / (pre ? 1300 : 480));
    if (pre ? n.pop > 230 && w.day % 90 < 30 : (rich && sumR > sumE * 0.9) || n.treasury > sumE * 40) { let g; const big = n.pop > 3500;
      if (n.pop > 130 && room('school_s', 'school_b') && !this.site('school_s', 'school_b') && ((g = this.gap(w.edu)) || this.seats() < n.kids * 0.9)) (big && this.civic('school_b', g)) || this.civic('school_s', g); else if (n.pop > 160 && room('clinic_s', 'hospital') && !this.site('clinic_s', 'hospital') && ((g = this.gap(w.health)) || this.beds() < n.pop * 0.8)) (big && this.civic('hospital', g)) || this.civic('clinic_s', g);
      else if (n.pop > 520 && room('police_s', 'police_m') && !this.site('police_s', 'police_m') && (g = this.gap(w.police))) (big && this.civic('police_m', g)) || this.civic('police_s', g); else if (n.pop > 520 && room('fire_s', 'fire_m') && !this.site('fire_s', 'fire_m') && (g = this.gap(w.fire))) (big && this.civic('fire_m', g)) || this.civic('fire_s', g); else if (n.pop > 200 && this.count('plaza', 'garden', 'park') < 2 + n.pop / (pre ? 600 : 260) && !this.site('plaza', 'garden', 'park') && (g = this.gap(w.park))) w.day % 7 < 3 && this.civic('park', g) || w.day % 2 && this.civic('plaza', g) || this.civic('garden', g);
      else if (n.pop > 500 && !this.count('church')) this.civic('church'); else if (n.pop > 700 && !this.count('lighthouse')) this.civic('lighthouse'); else if (n.pop > 900 && !this.count('monument')) this.civic('monument'); else if (n.pop > 3200 && !this.count('capitol')) this.civic('capitol'); else if (y > 1930 && n.pop > 5000 && !this.count('airfield')) this.civic('airfield', this.outskirts()); else if (y > 1905 && this.count('resort') < Math.min(6, n.pop / 4000)) this.civic('resort'); }
    if (n.treasury < priceOf(w, 260)) return; const q = Math.max(6, n.pop / 260);
    const go = (z: number, lim: number) => { const wait = w.day - (this.last[z] ?? -999); if (D[z] > 0.12 && wait > 20 && (this.empties(z) < lim || (D[z] > 0.3 && wait > 150))) { this.last[z] = w.day; this.zone(z === Z.R && n.pop > 2500 && D[Z.M] > 0.1 && n.hh % 4 === 0 ? Z.M : z); } };
    go(Z.A, q); go(Z.R, q * 1.4); go(Z.C, q * 0.6); go(Z.I, q * 0.8);
  }
  site(...k: string[]): boolean { return this.w.b.some((b) => b && b.kind === 'civic' && b.state === BState.BUILDING && k.includes(b.key)); }
  seats(): number { let s = 0; for (const b of this.w.b) if (b && b.kind === 'civic' && CIVIC_BY_KEY[b.key].edu) s += CIVIC_BY_KEY[b.key].capacity!; return s; }
  beds(): number { let s = 0; for (const b of this.w.b) if (b && b.kind === 'civic' && CIVIC_BY_KEY[b.key].health) s += CIVIC_BY_KEY[b.key].capacity!; return s; }
  outskirts(): { x: number; y: number } { let far = this.w.start as { x: number; y: number }, d = 0; for (const c of this.cells.values()) if (c.use === Z.I || c.use === Z.A) { const q = this.dist(c) + (c.use === Z.I ? 12 : 0); if (q > d && q < 60) { d = q; far = { x: this.x(c.i) + 2, y: this.y(c.j) + 2 }; } } return far; }
}

/** Finds a sheltered shore with flat land behind it, builds the harbor and the Governor's House. */
export function found(s: Sim): void {
  const w = s.w, N = w.N, port = CIVIC_BY_KEY.port, gov = CIVIC_BY_KEY.governor; let best: { x: number; y: number; rot: number } | null = null, bs = -1e9;
  const flat = new Float64Array((N + 1) * (N + 1)); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, v = !w.water[i] && slope(w, x, y) < 0.42 && w.terrain[i] !== T.ROCK ? 1 : 0; flat[(y + 1) * (N + 1) + x + 1] = v + flat[y * (N + 1) + x + 1] + flat[(y + 1) * (N + 1) + x] - flat[y * (N + 1) + x]; }
  const sum = (x0: number, y0: number, x1: number, y1: number) => { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(N, x1); y1 = Math.min(N, y1); return flat[y1 * (N + 1) + x1] - flat[y0 * (N + 1) + x1] - flat[y1 * (N + 1) + x0] + flat[y0 * (N + 1) + x0]; };
  for (let y = 4; y < N - 7; y++) for (let x = 4; x < N - 7; x++) for (let rot = 0; rot < 4; rot++) {
    if (!canCivic(w, port, x, y, rot).ok) continue; const [sx, sy] = SEAWARD[rot], cx = x + 1 - sx * 9, cy = y + 1 - sy * 9, near = sum(cx - 7, cy - 7, cx + 8, cy + 8), wide = sum(cx - 16, cy - 16, cx + 17, cy + 17); if (near < 100) continue; const v = near * 1.4 + wide * 0.35 + (rot < 2 ? 40 : 0) - Math.abs(cx - N / 2) * 0.3 - Math.abs(cy - N / 2) * 0.3; if (v > bs) { bs = v; best = { x, y, rot }; } }
  if (!best) throw new Error('No harbor site on this map');
  const { x, y, rot } = best, [sx, sy] = SEAWARD[rot], p = s.placeCivic(port, x, y, rot, true), lx = -sx, ly = -sy; void p;
  // a main street runs inland from the quay
  let rx = x + 1 + lx * 2, ry = y + 1 + ly * 2; w.start = { x: rx, y: ry, rot }; const road: number[] = []; for (let k = 0; k < 12; k++) { const a = rx + lx * k, b = ry + ly * k; if (!canRoad(w, a, b).ok || (w.water[w.i(a, b)] && k > 1)) break; road.push(w.i(a, b)); } for (let k = -4; k <= 4; k++) { const a = rx + (ly ? k : 0), b = ry + (lx ? k : 0); if (canRoad(w, a, b).ok && !w.water[w.i(a, b)]) road.push(w.i(a, b)); }
  const n = w.nat, hold = n.treasury; s.give(1e7); s.cmd({ t: 'road', kind: 1, path: [...new Set(road)] }); let gb: [number, number] | null = null, gd = 1e9;
  for (let yy = ry - 14; yy < ry + 14; yy++) for (let xx = rx - 14; xx < rx + 14; xx++) { if (!canCivic(w, gov, xx, yy, 0).ok) continue; let t = false; for (let k = 0; k < 3; k++) if (w.road[w.i(xx + k, yy - 1)] || w.road[w.i(xx + k, yy + 3)] || w.road[w.i(xx - 1, yy + k)] || w.road[w.i(xx + 3, yy + k)]) t = true; if (!t) continue; const d = Math.abs(xx + 1 - rx - lx * 7) + Math.abs(yy + 1 - ry - ly * 7); if (d < gd) { gd = d; gb = [xx, yy]; } }
  if (gb) s.placeCivic(gov, gb[0], gb[1], 0, true); s.give(hold - n.treasury); void midH;
}

/** Create a nation that is ready to play. */
export function createGame(cfg: import('./config').GameConfig, onProgress?: (f: number, label: string) => void): Sim {
  onProgress?.(0.05, 'Raising the islands from the sea'); const s = Sim.create(cfg), w = s.w; onProgress?.(0.2, 'Surveying the coast'); found(s);
  const purse = w.nat.treasury, day0 = w.day, P = new Planner(s), goal = { landing: 90, settlement: 520, town: 2400 }[cfg.startPop], dis = w.cfg.disasters; w.flags.prelude = 1; w.cfg.disasters = 'off';
  // the first cell is wherever the main street already runs
  for (let j = 0; j * S < w.N; j++) for (let i = 0; i * S < w.N; i++) if (P.ring(i, j).some((k) => w.road[k])) { const u = P.usable(i, j); if (u && u.n >= 5) P.cells.set(P.key(i, j), { i, j, use: 9 }); }
  if (P.cells.size === 0) P.cells.set(P.key(0, 0), { i: Math.round((w.start.x - P.ox) / S), j: Math.round((w.start.y - P.oy) / S), use: 9 });
  const seeds = [...P.cells.values()]; let first = true; for (const c of seeds) { const u = P.usable(c.i, c.j)!; if (!u || u.n < 8) continue; const z = first || cfg.startYear >= 1900 ? Z.R : Z.A; first = false; if (z === Z.A && u.fert < 70) continue; s.give(5e6); P.streets(c.i, c.j); const t: number[] = []; for (let y = P.y(c.j) + 1; y < P.y(c.j) + S; y++) for (let x = P.x(c.i) + 1; x < P.x(c.i) + S; x++) t.push(w.i(x, y)); s.cmd({ t: 'zone', z, tiles: t }); c.use = z; }
  let m = 0; const cap = cfg.startPop === 'landing' ? 30 : cfg.startPop === 'settlement' ? 200 : 420;
  for (; m < cap && w.nat.pop < goal; ) { w.nat.treasury < 5e6 && s.give(5e6); s.tick(); if (w.day % 30 === 0) { m++; P.month(); w.nat.tax.income = 10; w.nat.tax.sales = 5; if (m % 6 === 0) onProgress?.(0.2 + 0.75 * Math.min(1, w.nat.pop / goal), 'Welcoming the first families'); } }
  // the clock is set back so that play opens on New Year's Day of the chosen year
  const shift = w.day - day0; for (const b of w.b) if (b) b.built -= shift; w.day = day0; w.weather.until = day0 + 6; w.weather.kind = 'clear'; for (const k of Object.keys(w.flags)) if (w.flags[k] > 1000 && !k.startsWith('x_') && !k.startsWith('n_') && k !== 'officeP') delete w.flags[k]; w.flags.prelude = 0; w.cfg.disasters = dis;
  for (const k of Object.keys(w.hist)) (w.hist as any)[k] = []; w.news = []; w.nextNews = 1; s.give(purse - w.nat.treasury); w.nat.revenue = {}; w.nat.spending = {}; w.nat.yearRevenue = w.nat.yearSpending = 0; w.nat.debt = 0; w.nat.cpi0 = 0; w.nat.cpiHist = []; w.arrivalsQueue = 0; w.flags.inflation = 0;
  s.welcome(); onProgress?.(1, 'Raising the flag'); return s;
}
