import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CIVIC, growSpec, RAW_SPEC, Z } from '../src/sim/catalog';
import { START_YEARS } from '../src/sim/config';
const A = JSON.parse(readFileSync('public/sprites/atlas.json', 'utf8')), has = (n: string) => expect(A.sprites[n], n).toBeTruthy();
describe('artwork', () => {
  it('exists for everything that can be built, in every era', () => { for (const z of [Z.R, Z.C, Z.I, Z.A, Z.M]) for (let e = 0; e < 5; e++) for (let l = 1; l <= 3; l++) growSpec(z, l, e)?.sprites.forEach(has); for (const y of START_YEARS) { for (const c of CIVIC) for (let r = 0; r < (c.place === 'coast' && c.w > 1 ? 4 : 1); r++) has(c.sprite(Math.max(y, c.from), r)); RAW_SPEC('mine', y).sprites.forEach(has); RAW_SPEC('sawmill', y).sprites.forEach(has); } });
  it('matches the footprint of its building', () => { for (const c of CIVIC) { const m = A.sprites[c.sprite(Math.max(1960, c.from), 0)]; expect([m.w, m.d], c.key).toEqual([c.w, c.d]); } for (const z of [Z.R, Z.C, Z.I, Z.A]) for (let e = 0; e < 5; e++) for (let l = 1; l <= 3; l++) { const g = growSpec(z, l, e); if (g) for (const s of g.sprites) expect(A.sprites[s].w, s).toBe(g.n); } });
  it('is all present on disk', () => { for (const k of ['day', 'night', 'shadow']) for (const [f] of A.pages[k]) expect(existsSync('public/sprites/' + f)).toBe(true); const src = ['index.html', 'play/index.html', ...readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => 'src/' + f)].map((f) => readFileSync(f, 'utf8')).join('\n'), used = new Set([...src.matchAll(/art\/([\w.-]+\.(?:webp|png))/g)].map((m) => m[1])); expect(used.size).toBeGreaterThan(10); for (const f of used) expect(existsSync('public/art/' + f), f).toBe(true); for (const f of readdirSync('public/art')) expect(used.has(f), `${f} is published but never shown`).toBe(true); });
});
