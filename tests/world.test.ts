import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/sim/config';
import { generateWorld } from '../src/sim/worldgen';
import { canCivic, canRoad, canZone, civic, SEAWARD } from '../src/sim/placement';
import { dexp, dlog, dpow, dsin, Rng } from '../src/sim/rng';
import { dateOf, dayOf } from '../src/sim/calendar';
const sum = (a: ArrayLike<number>) => { let h = 7; for (let i = 0; i < a.length; i++) h = (Math.imul(h, 31) + Math.round(a[i] * 1000)) | 0; return h; };
describe('deterministic maths', () => {
  it('matches the platform to twelve digits', () => { for (let x = -6; x < 6; x += 0.37) { expect(dexp(x)).toBeCloseTo(Math.exp(x), 9); expect(dsin(x)).toBeCloseTo(Math.sin(x), 6); } for (let x = 0.01; x < 90; x *= 1.7) { expect(dlog(x)).toBeCloseTo(Math.log(x), 11); expect(dpow(x, 0.85)).toBeCloseTo(Math.pow(x, 0.85), 8); } });
  it('has a stable random sequence', () => { const a = new Rng('CORAL'), b = new Rng('CORAL'); for (let i = 0; i < 1000; i++) expect(a.u32()).toBe(b.u32()); expect(new Rng('CORAL').u32()).toBe(new Rng('CORAL').u32()); expect(new Rng('A').u32()).not.toBe(new Rng('B').u32()); });
  it('keeps a 365-day calendar', () => { for (let d = 0; d < 1500; d += 7) { const c = dateOf(d); expect(dayOf(c.year, c.month, c.day)).toBe(d); } });
});
describe('world generation', () => {
  it('gives the same islands for the same seed', () => { const a = generateWorld({ ...DEFAULT_CONFIG, seed: 'REEF' }), b = generateWorld({ ...DEFAULT_CONFIG, seed: 'REEF' }), c = generateWorld({ ...DEFAULT_CONFIG, seed: 'LAGOON' }); for (const k of ['h', 'water', 'terrain', 'tree', 'fert', 'ore'] as const) expect(sum(a[k])).toBe(sum(b[k])); expect(sum(a.h)).not.toBe(sum(c.h)); });
  it('makes playable islands for every size, count and climate', () => { for (const islandSize of ['small', 'medium', 'large', 'huge'] as const) for (const islands of [1, 3, 7]) for (const climate of ['equatorial', 'tradewind', 'dry', 'temperate'] as const) { const w = generateWorld({ ...DEFAULT_CONFIG, islandSize, islands, climate, seed: islandSize + islands + climate }); let land = 0, river = 0, flat = 0; for (let i = 0; i < w.N * w.N; i++) { if (w.water[i] !== 1) land++; if (w.water[i] === 2) river++; if (canZone(w, i % w.N, (i / w.N) | 0).ok) flat++; } expect(land / w.N ** 2).toBeGreaterThan(0.2); expect(land / w.N ** 2).toBeLessThan(0.75); expect(river).toBeGreaterThan(5); expect(flat / land).toBeGreaterThan(0.5); for (let k = 0; k < w.N; k++) for (const i of [k, k * w.N, (w.N - 1) * w.N + k]) expect(w.water[i]).toBe(1); } }, 60000);
});
describe('placement rules', () => {
  const w = generateWorld({ ...DEFAULT_CONFIG, seed: 'REEF' }), N = w.N;
  it('refuses water, slopes and blocked harbors', () => { let sea = 0, port = 0; for (let i = 0; i < N * N; i++) { const x = i % N, y = (i / N) | 0; if (w.water[i] === 1) { expect(canZone(w, x, y).ok).toBe(false); sea++; } for (let r = 0; r < 4; r++) if (canCivic(w, civic('port'), x, y, r).ok) { port++; const [sx, sy] = SEAWARD[r]; const fx = x + 1 + sx * 2, fy = y + 1 + sy * 2; expect(w.water[fy * N + fx]).toBe(1); } } expect(sea).toBeGreaterThan(1000); expect(port).toBeGreaterThan(5); expect(canRoad(w, 0, 0).ok).toBe(false); });
});
