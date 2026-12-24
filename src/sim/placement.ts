/** Placement rules. Pure functions over Grid, shared by the simulation and the build preview. */
import { CIVIC_BY_KEY, type CivicDef } from './catalog';
import { corners, inb, midH, ROAD, slope, T, WATER, type Grid } from './world';

export type Check = { ok: true } | { ok: false; why: string };
const no = (why: string): Check => ({ ok: false, why }); const yes: Check = { ok: true };
export const MAX_ROAD_SLOPE = 1.0, MAX_PAD_SLOPE = 0.75;
/** Seaward unit vector for each quarter turn of a coastal building. */
export const SEAWARD = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;

export function canRoad(g: Grid, x: number, y: number): Check {
  if (!inb(g, x, y) || x < 2 || y < 2 || x > g.N - 3 || y > g.N - 3) return no('Too close to the edge of the map');
  const i = y * g.N + x;
  if (g.bld[i]) return no('A building is in the way');
  if (g.water[i] === WATER.SEA) return midH(g, x, y) < -1.15 ? no('The water is too deep for a bridge') : yes;
  if (g.water[i] === WATER.RIVER) return yes;
  if (slope(g, x, y) > MAX_ROAD_SLOPE) return no('Too steep for a road');
  return yes;
}
export const isBridge = (g: Grid, i: number): boolean => g.road[i] > 0 && g.water[i] > 0;

export function canZone(g: Grid, x: number, y: number): Check {
  if (!inb(g, x, y)) return no('Off the map');
  const i = y * g.N + x;
  if (g.water[i]) return no('Water cannot be zoned'); if (g.road[i]) return no('Road');
  if (g.bld[i]) return no('Built'); if (g.terrain[i] === T.ROCK || slope(g, x, y) > MAX_PAD_SLOPE) return no('Too steep to build on');
  return yes;
}
export const nearRoad = (g: Grid, x: number, y: number, w: number, d: number, r = 2): boolean => {
  for (let yy = Math.max(0, y - r); yy < Math.min(g.N, y + d + r); yy++) for (let xx = Math.max(0, x - r); xx < Math.min(g.N, x + w + r); xx++) if (g.road[yy * g.N + xx] && !g.water[yy * g.N + xx]) return true;
  return false;
};
/** Height spread across a footprint. */
export function spread(g: Grid, x: number, y: number, w: number, d: number): number {
  const V = g.N + 1; let a = 1e9, b = -1e9; for (let yy = y; yy <= y + d; yy++) for (let xx = x; xx <= x + w; xx++) { const h = g.h[yy * V + xx]; if (h < a) a = h; if (h > b) b = h; } return b - a;
}
export function canCivic(g: Grid, def: CivicDef, x: number, y: number, rot = 0): Check {
  const { w, d } = def;
  if (x < 2 || y < 2 || x + w > g.N - 2 || y + d > g.N - 2) return no('Too close to the edge of the map');
  for (let yy = y; yy < y + d; yy++) for (let xx = x; xx < x + w; xx++) { const i = yy * g.N + xx; if (g.bld[i]) return no('A building is in the way'); if (g.road[i]) return no('A road is in the way'); if (g.water[i] === WATER.RIVER) return no('A river is in the way'); }
  if (def.place === 'coast' && w > 1) {
    const [sx, sy] = SEAWARD[rot];
    for (let k = 0; k < w; k++) {
      const fx = sx ? (sx > 0 ? x + w - 1 : x) : x + k, fy = sy ? (sy > 0 ? y + d - 1 : y) : y + k, bx = sx ? (sx > 0 ? x : x + w - 1) : x + k, by = sy ? (sy > 0 ? y : y + d - 1) : y + k;
      if (g.water[fy * g.N + fx] !== WATER.SEA) return no('The front must reach the water');
      for (let q = 1; q <= 3; q++) { const ox = fx + sx * q, oy = fy + sy * q; if (!inb(g, ox, oy) || g.water[oy * g.N + ox] !== WATER.SEA || g.road[oy * g.N + ox]) return no('Ships need open water in front'); }
      if (g.water[by * g.N + bx] || midH(g, bx, by) > 1.0) return no('The back must stand on low shore');
    }
    return yes;
  }
  for (let yy = y; yy < y + d; yy++) for (let xx = x; xx < x + w; xx++) if (g.water[yy * g.N + xx]) return no('Cannot build on water');
  if (spread(g, x, y, w, d) > (w > 1 ? 1.15 : MAX_PAD_SLOPE)) return no('The ground is too steep');
  if (def.place === 'coast' && !within(g, x, y, w, d, 2, (i) => g.water[i] === WATER.SEA)) return no('Must stand by the sea');
  if (def.place === 'beach' && !within(g, x, y, w, d, 4, (i) => g.terrain[i] === T.BEACH)) return no('Needs a beach within four tiles');
  if (def.place === 'thermal' && !within(g, x, y, w, d, 1, (i) => g.terrain[i] === T.VOLCANIC)) return no('Needs volcanic ground');
  return yes;
}
export function within(g: Grid, x: number, y: number, w: number, d: number, r: number, f: (i: number) => boolean): boolean {
  for (let yy = Math.max(0, y - r); yy < Math.min(g.N, y + d + r); yy++) for (let xx = Math.max(0, x - r); xx < Math.min(g.N, x + w + r); xx++) if (f(yy * g.N + xx)) return true; return false;
}
/** Picks the quarter turn that suits a coastal building at this spot. */
export function bestRot(g: Grid, def: CivicDef, x: number, y: number, prefer = 0): number {
  if (def.place !== 'coast' || def.w === 1) return 0;
  for (let k = 0; k < 4; k++) { const r = (prefer + k) % 4; if (canCivic(g, def, x, y, r).ok) return r; }
  let best = prefer, score = -1; for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < def.w; k++) { const [sx, sy] = SEAWARD[r], fx = sx ? (sx > 0 ? x + def.w : x - 1) : x + k, fy = sy ? (sy > 0 ? y + def.d : y - 1) : y + k; if (inb(g, fx, fy) && g.water[fy * g.N + fx] === WATER.SEA) s++; } if (s > score) { score = s; best = r; } } return best;
}
/** L-shaped drag path for roads and lines. */
export function dragPath(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const p: [number, number][] = [], sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0); let x = x0, y = y0; p.push([x, y]);
  const xFirst = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
  const goX = () => { while (x !== x1) { x += sx; p.push([x, y]); } }, goY = () => { while (y !== y1) { y += sy; p.push([x, y]); } };
  if (xFirst) { goX(); goY(); } else { goY(); goX(); } return p;
}
/** Levels a pad for a building; vertices shared with neighbours that are already built stay put. */
export function gradePad(g: Grid, x: number, y: number, w: number, d: number, force?: number): number {
  const V = g.N + 1, own = (xx: number, yy: number) => xx >= x && xx < x + w && yy >= y && yy < y + d; let ls = 0, ln = 0, s = 0, n = 0; const lock: boolean[] = [];
  for (let vy = y; vy <= y + d; vy++) for (let vx = x; vx <= x + w; vx++) {
    let l = false; for (let k = 0; k < 4; k++) { const tx = vx - (k & 1), ty = vy - (k >> 1); if (inb(g, tx, ty) && !own(tx, ty)) { const i = ty * g.N + tx; if (g.bld[i] || g.road[i] || g.water[i]) l = true; } }
    lock.push(l); const h = g.h[vy * V + vx]; s += h; n++; if (l) { ls += h; ln++; }
  }
  const t = force ?? (ln ? (ls / ln) * 0.7 + (s / n) * 0.3 : s / n); let k = 0;
  for (let vy = y; vy <= y + d; vy++) for (let vx = x; vx <= x + w; vx++) if (!lock[k++] || force !== undefined) g.h[vy * V + vx] = Math.fround(Math.max(0.04, t));
  return Math.max(0.04, t);
}
/** Eases a road tile toward level without disturbing buildings. */
export function gradeRoad(g: Grid, x: number, y: number): void {
  if (g.water[y * g.N + x]) return; const V = g.N + 1, c = corners(g, x, y), m = (c[0] + c[1] + c[2] + c[3]) / 4;
  for (let k = 0; k < 4; k++) { const vx = x + (k & 1), vy = y + (k >> 1); let l = false; for (let q = 0; q < 4; q++) { const tx = vx - (q & 1), ty = vy - (q >> 1); if (inb(g, tx, ty) && (g.bld[ty * g.N + tx] || g.water[ty * g.N + tx] || (g.road[ty * g.N + tx] && (tx !== x || ty !== y)))) l = true; } if (!l) g.h[vy * V + vx] = Math.fround(Math.max(0.05, c[k] + (m - c[k]) * 0.6)); }
}
export const civic = (k: string): CivicDef => CIVIC_BY_KEY[k];
export { ROAD };
