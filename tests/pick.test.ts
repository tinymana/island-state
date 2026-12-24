import { describe, expect, it } from 'vitest';
import { Renderer } from '../src/render/renderer';
/** Picking is pure arithmetic, so it can be tested without a graphics card. */
const fake = (h: (x: number, y: number) => number): any => { const r = Object.create(Renderer.prototype); r.view = { N: 64 }; r.toWorld = (x: number, y: number) => [x, y]; r.height = h; return r; };
describe('choosing a tile on screen', () => {
  it('finds open water at sea level', () => { const r = fake(() => -1); for (const [x, y] of [[5, 9], [20, 20], [40, 13], [60, 60]]) expect(r.pickTile((x + 0.5 - (y + 0.5)) * 64, (x + y + 1) * 32)).toEqual({ x, y }); });
  it('finds high ground above where it would sit if flat', () => { const Z = 3, r = fake(() => Z); expect(r.pickTile(0, 21 * 32 - Z * 78.384)).toEqual({ x: 10, y: 10 }); });
  it('returns nothing beyond the map', () => { expect(fake(() => 0).pickTile(0, -400)).toBeNull(); });
});
