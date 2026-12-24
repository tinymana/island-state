import { describe, expect, it } from 'vitest';
import { START_YEARS } from '../src/sim/config';
import { moneyTotal } from '../src/sim/economy';
import { wreck } from '../src/sim/events';
import { game, play, un } from './helpers';
const finite = (o: any, path = ''): void => { for (const k in o) { const v = o[k]; if (typeof v === 'number') expect(Number.isFinite(v), path + k).toBe(true); else if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) finite(v, path + k + '.'); } };
describe('a hundred years', () => {
  for (const [y, seed] of [[1800, 'CENT1'], [1900, 'CENT2'], [2000, 'CENT3']] as const) it(`from ${y} stays alive, solvent and sane`, () => {
    const s = game({ startYear: y, seed, startPop: y === 1800 ? 'landing' : 'settlement', islandSize: 'medium', islands: 3 }), w = s.w; let uSum = 0, frozen = 0, n = 0, lowest = 1e9; play(s, 36500, () => { if (w.day % 30 === 0) { n++; uSum += un(s); if (w.nat.frozen) frozen++; if (n > 60) lowest = Math.min(lowest, w.nat.pop); } });
    finite(w.nat); const H = w.hist; expect(H.pop.length).toBe(1200); expect(Math.max(...H.pop)).toBeGreaterThan(3000); expect(lowest).toBeGreaterThan(80); expect(uSum / n).toBeLessThan(0.2); expect(frozen / n).toBeLessThan(0.1); for (const p of H.food) expect(p).toBeLessThan(14); for (const v of H.inflation) expect(Math.abs(v)).toBeLessThan(60); const a = H.approval.reduce((p, q) => p + q, 0) / H.approval.length; expect(a).toBeGreaterThan(35); expect(Math.abs(moneyTotal(w))).toBeLessThan(1); expect(H.gdppc[1199]).toBeGreaterThan(H.gdppc[24] * 1.3); expect(w.news.length).toBeGreaterThan(80);
  }, 400000);
});
describe('every starting era', () => { for (const y of START_YEARS) it(`${y} opens with a working economy`, () => { const s = game({ startYear: y, startPop: 'settlement', seed: 'ERA' + y }); for (let d = 0; d < 365; d++) s.tick(); expect(s.w.nat.pop).toBeGreaterThan(350); expect(s.gdpYear()).toBeGreaterThan(0); expect(un(s)).toBeLessThan(0.45); finite(s.w.nat); }, 60000); });
describe('recovery', () => {
  it('rebuilds after a third of the town is lost', () => { const s = game({ seed: 'STORM' }), w = s.w; play(s, 365 * 6); const before = w.nat.pop; let k = 0; for (const b of w.b.slice()) if (b && b.kind === 'grow' && k++ % 3 === 0) wreck(w, b); w.zoneList = null; let p = 0; for (let i = 0; i < w.hh.n; i++) p += w.hh.people(i); expect(p).toBeLessThan(before * 0.93); play(s, 365 * 6); expect(w.nat.pop).toBeGreaterThan(before * 0.95); }, 90000);
  for (const way of [0, 1]) it(`climbs out of bankruptcy by ${way ? 'default' : 'restructuring'}`, () => {
    const s = game({ seed: 'BUST' }), n = s.w.nat; play(s, 365 * 3); n.debt = s.gdpYear() * 1.6; s.give(-n.treasury - 4000); let asked = 0; const run = (d: number) => { for (let k = 0; k < d; k++) { s.tick(); if (s.w.decision?.id === 'debt') { asked++; expect(s.cmd({ t: 'decide', k: way }).ok).toBe(true); } else if (s.w.decision) s.cmd({ t: 'decide', k: 2 }); } };
    run(180); expect(asked).toBe(1); s.cmd({ t: 'tax', key: 'income', v: 14 }); s.cmd({ t: 'tax', key: 'sales', v: 7 }); for (const k of ['education', 'health', 'safety', 'works', 'leisure'] as const) s.cmd({ t: 'fund', key: k, v: 0.75 }); run(365 * 6); expect(n.frozen).toBe(false); expect(n.treasury).toBeGreaterThan(0); expect(n.pop).toBeGreaterThan(500); expect(Math.abs(moneyTotal(s.w))).toBeLessThan(0.01); if (way) expect(s.cmd({ t: 'borrow', v: 100 }).ok).toBe(false);
  }, 90000);
});
describe('performance', () => { it('simulates a large nation far faster than the game needs', () => { const s = game({ startYear: 2000, startPop: 'town', seed: 'TIDE', islandSize: 'medium', islands: 3 }); const p = play(s, 365 * 10); for (let y = 0; y < 40 && s.w.nat.pop < 20000; y++) for (let d = 0; d < 365; d++) { s.tick(); if (s.w.day % 30 === 0) p.month(); } expect(s.w.nat.pop).toBeGreaterThan(20000); const t = performance.now(); for (let d = 0; d < 365; d++) s.tick(); const ms = performance.now() - t; expect(ms / 365).toBeLessThan(12); /* top speed asks for 22 days a second */ }, 240000); });
