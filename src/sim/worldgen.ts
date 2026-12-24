import { CLIMATES, MAP_SIZE, type GameConfig } from './config';
import { clamp, dcos, dpow, dsin, fbm, hash2, hashString, lerp, noise2, Rng, smooth } from './rng';
import { F, T, WATER, World, midH, slope } from './world';

interface Isle { x: number; y: number; r: number; big: boolean }

/** Seeded archipelago: coastline, plains, ridges, a volcano, rivers, soil, ore and forest. */
export function generateWorld(cfg: GameConfig): World {
  const N = MAP_SIZE[cfg.islandSize], V = N + 1, w = new World(cfg, N), seed = hashString(cfg.seed) & 0x7fffffff, rng = new Rng(cfg.seed + '/terrain');
  const cl = CLIMATES[cfg.climate], c = N / 2;

  // --- islands
  const isles: Isle[] = [];
  const mainR = N * (cfg.islands === 1 ? 0.4 : cfg.islands === 2 ? 0.365 : 0.34);
  const push = cfg.islands === 1 ? 0 : N * 0.07, pa = rng.range(0, 6.283);
  isles.push({ x: c + dcos(pa) * push, y: c + dsin(pa) * push, r: mainR, big: true });
  for (let k = 1, tries = 0; k < cfg.islands && tries < 900; tries++) {
    const r = N * rng.range(0.07, tries > 400 ? 0.1 : 0.15), x = rng.range(r + 9, N - r - 9), y = rng.range(r + 9, N - r - 9);
    if (isles.every((q) => { const dx = q.x - x, dy = q.y - y; return Math.sqrt(dx * dx + dy * dy) > q.r * 1.08 + r * 1.08 + 3; })) { isles.push({ x, y, r, big: false }); k++; }
  }
  // --- shape field: >0 land, <0 sea
  const shape = new Float32Array(V * V);
  for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) {
    const wx = x + (fbm(x / 17, y / 17, seed + 5, 3) - 0.5) * 17 + (noise2(x / 5, y / 5, seed + 8) - 0.5) * 3.2, wy = y + (fbm(x / 17, y / 17, seed + 6, 3) - 0.5) * 17 + (noise2(x / 5, y / 5, seed + 9) - 0.5) * 3.2;
    let s = -9;
    for (const q of isles) { const dx = wx - q.x, dy = wy - q.y, d = Math.sqrt(dx * dx + dy * dy); s = Math.max(s, (q.r - d) / Math.min(q.r, 20)); }
    const edge = Math.min(x, y, N - x, N - y); s = Math.min(s, (edge - 6) / 7);
    shape[y * V + x] = s;
  }
  // --- volcano and ridges
  const m = isles[0], va = rng.range(0, 6.283), vd = m.r * 0.34, vx = m.x + dcos(va) * vd, vy = m.y + dsin(va) * vd, vr = m.r * rng.range(0.4, 0.48), peak = N * 0.055 + 3.2;
  w.volcano = { x: vx, y: vy, r: vr };
  for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) {
    const i = y * V + x, s = shape[i]; let h: number;
    if (s <= 0) h = s > -0.22 ? s * 1.6 : -0.35 + (s + 0.22) * 2.4;
    else {
      const cliff = smooth(0.52, 0.66, noise2(x / 11, y / 11, seed + 31)), inland = smooth(0, 0.55, s);
      const plain = 0.10 + 0.75 * inland + (fbm(x / 13, y / 13, seed + 40, 3) - 0.5) * 0.9 * inland;
      h = lerp(Math.min(plain, 0.05 + s * 2.2), 0.55 + plain * 0.95, cliff * smooth(0.0, 0.10, s));
      const mask = smooth(0.52, 0.72, fbm(x / 24, y / 24, seed + 51, 3)) * smooth(0.25, 0.8, s), rid = 1 - Math.abs(noise2(x / 9, y / 9, seed + 60) * 2 - 1);
      h += mask * (0.9 + 3.1 * rid * rid * (0.55 + fbm(x / 6, y / 6, seed + 61, 2) * 0.8));
      const dx = x - vx + (noise2(x / 6, y / 6, seed + 70) - 0.5) * 3, dy = y - vy + (noise2(x / 6, y / 6, seed + 71) - 0.5) * 3, d = Math.sqrt(dx * dx + dy * dy) / vr;
      if (d < 1) { let v = peak * dpow(1 - d, 1.55) * (0.9 + 0.2 * noise2(x / 4, y / 4, seed + 72)); if (d < 0.13) v = peak * dpow(0.87, 1.55) * 0.98 - (0.13 - d) * 13; h += v * smooth(0, 0.35, s); }
      h = Math.max(h, 0.03);
    }
    w.h[i] = Math.fround(clamp(h, -3.2, 40));
  }
  // --- base tiles
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, a = w.h[y * V + x], b = w.h[y * V + x + 1], d = w.h[(y + 1) * V + x], e = w.h[(y + 1) * V + x + 1];
    const land = (a > 0 ? 1 : 0) + (b > 0 ? 1 : 0) + (d > 0 ? 1 : 0) + (e > 0 ? 1 : 0);
    w.water[i] = land >= 3 && (a + b + d + e) / 4 > 0.015 ? WATER.NONE : WATER.SEA;
  }
  // --- drainage: flood inward from the sea so that every tile knows its way down
  const order: number[] = [], parent = new Int32Array(N * N).fill(-1), seen = new Uint8Array(N * N), th = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) th[i] = midH(w, i % N, (i / N) | 0) + hash2(i % N, (i / N) | 0, seed + 80) * 0.12;
  const heap = new Heap(th); for (let i = 0; i < N * N; i++) if (w.water[i] === WATER.SEA) { seen[i] = 1; heap.push(i, -1); }
  while (heap.size) {
    const [i, lvl] = heap.pop(); order.push(i); const x = i % N, y = (i / N) | 0;
    for (const [dx, dy] of N4) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (seen[j]) continue; seen[j] = 1; parent[j] = i; heap.push(j, Math.max(lvl, th[j])); }
  }
  const flow = new Float32Array(N * N).fill(1); for (let k = order.length - 1; k >= 0; k--) { const i = order[k]; if (parent[i] >= 0) flow[parent[i]] += flow[i]; }
  // rivers start where enough rain has gathered, highest flow first
  const want = Math.max(1, Math.round((N / 40) * cl.rain)), mouths: [number, number][] = [];
  for (let i = 0; i < N * N; i++) if (w.water[i] === 0 && parent[i] >= 0 && w.water[parent[i]] === WATER.SEA && flow[i] > N * 0.55) mouths.push([flow[i], i]);
  mouths.sort((p, q) => q[0] - p[0] || p[1] - q[1]);
  const kids: number[][] = Array.from({ length: N * N }, () => []); for (let i = 0; i < N * N; i++) if (parent[i] >= 0) kids[parent[i]].push(i);
  const used: number[] = [];
  for (const [, mouth] of mouths) {
    if (used.length >= want) break;
    if (used.some((u) => Math.abs((u % N) - (mouth % N)) + Math.abs(((u / N) | 0) - ((mouth / N) | 0)) < N * 0.13)) continue;
    used.push(mouth); let i = mouth, len = 0;
    while (i >= 0 && flow[i] > N * 0.13 && len < N) { w.water[i] = WATER.RIVER; len++; let best = -1; for (const j of kids[i]) if (best < 0 || flow[j] > flow[best]) best = j; i = best; }
  }
  for (let i = 0; i < N * N; i++) if (w.water[i] === WATER.RIVER) { const x = i % N, y = (i / N) | 0; for (const k of [y * V + x, y * V + x + 1, (y + 1) * V + x, (y + 1) * V + x + 1]) w.h[k] = Math.fround(Math.max(0.02, w.h[k] - 0.05)); }
  // --- distance to sea and to rivers
  const dSea = distance(N, (i) => w.water[i] === WATER.SEA), dRiv = distance(N, (i) => w.water[i] === WATER.RIVER);
  const rich = cfg.resources === 'rich' ? 1.35 : cfg.resources === 'scarce' ? 0.65 : 1;
  const ores: [number, number, number][] = []; for (let k = 0; k < Math.round((N / 13) * rich); k++) { for (let t = 0; t < 60; t++) { const x = rng.int(N), y = rng.int(N), i = y * N + x; if (w.water[i] === 0 && midH(w, x, y) > 0.9 && dSea[i] > 3) { ores.push([x, y, rng.range(2.2, 4.6)]); break; } } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; if (w.water[i] === WATER.SEA) { w.terrain[i] = T.SEA; continue; }
    const h = midH(w, x, y), sl = slope(w, x, y), dx = x - vx, dy = y - vy, vol = Math.sqrt(dx * dx + dy * dy) / vr, moist = clamp(fbm(x / 15, y / 15, seed + 90, 4) * 1.15 * (0.55 + cl.rain * 0.45) + (dRiv[i] < 6 ? (6 - dRiv[i]) * 0.035 : 0), 0, 1);
    let t: number = moist > 0.5 ? T.JUNGLE : T.GRASS;
    if (h > 3.4) t = T.HIGHLAND; if (sl > 1.05) t = T.ROCK; if (vol < 0.42) t = T.VOLCANIC;
    if (dSea[i] <= 1.5 && h < 0.42 && sl < 0.5) t = T.BEACH; else if (dRiv[i] <= 1.5 && h < 0.35 && moist > 0.6) t = T.WETLAND;
    w.terrain[i] = t;
    const f = (0.3 + moist * 0.75) * cl.fert * (1 - smooth(0.3, 1.0, sl)) * (h > 3 ? 0.6 : 1) * (t === T.BEACH ? 0.25 : 1) * (vol > 0.42 && vol < 0.85 ? 1.25 : 1) * (dRiv[i] < 5 ? 1.15 : 1);
    w.fert[i] = t === T.ROCK || t === T.VOLCANIC ? 0 : clamp(Math.round(f * 215), 0, 255);
    let o = 0; for (const [ox, oy, r] of ores) { const ex = x - ox, ey = y - oy, q = 1 - Math.sqrt(ex * ex + ey * ey) / r; if (q > o) o = q; } w.ore[i] = Math.round(clamp(o * 1.5, 0, 1) * 255);
    // trees
    const den = fbm(x / 7, y / 7, seed + 101, 3) * 0.75 + moist * 0.55 + (hash2(x, y, seed + 102) - 0.5) * 0.35 + (h > 1 ? 0.12 : 0) + (sl > 0.4 ? 0.1 : 0);
    if (w.water[i] || t === T.VOLCANIC && vol < 0.36) continue;
    if (t === T.BEACH) { if (hash2(x, y, seed + 103) < 0.3) w.tree[i] = F.PALM; }
    else if (t !== T.ROCK && den > 0.66) w.tree[i] = h > 3 || (cfg.climate === 'temperate' && h > 1.1) ? F.PINE : dSea[i] < 5 ? (hash2(x, y, seed + 104) < 0.45 ? F.PALM : F.MIXED) : cfg.climate === 'dry' ? (hash2(x, y, seed + 104) < 0.5 ? F.SCRUB : F.MIXED) : hash2(x, y, seed + 104) < 0.16 ? F.MIXED : F.JUNGLE;
    else if (den > 0.55 && hash2(x, y, seed + 105) < 0.4) w.tree[i] = F.SCRUB;
  }
  w.touch('all');
  return w;
}
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Chebyshev-ish two-pass distance transform (chamfer 1 / 1.4). */
export function distance(N: number, f: (i: number) => boolean): Float32Array {
  const d = new Float32Array(N * N).fill(999);
  for (let i = 0; i < N * N; i++) if (f(i)) d[i] = 0;
  const r = (i: number, x: number, y: number, c: number) => { if (x >= 0 && y >= 0 && x < N && y < N) { const v = d[y * N + x] + c; if (v < d[i]) d[i] = v; } };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; r(i, x - 1, y, 1); r(i, x, y - 1, 1); r(i, x - 1, y - 1, 1.4); r(i, x + 1, y - 1, 1.4); }
  for (let y = N - 1; y >= 0; y--) for (let x = N - 1; x >= 0; x--) { const i = y * N + x; r(i, x + 1, y, 1); r(i, x, y + 1, 1); r(i, x + 1, y + 1, 1.4); r(i, x - 1, y + 1, 1.4); }
  return d;
}
/** Binary heap keyed by level, ties broken by tile height then index, so order never depends on the engine. */
class Heap {
  a: number[] = []; k: number[] = []; constructor(public th: Float32Array) {}
  get size() { return this.a.length; }
  less(i: number, j: number) { const p = this.k[i] - this.k[j]; if (p) return p < 0; const q = this.th[this.a[i]] - this.th[this.a[j]]; if (q) return q < 0; return this.a[i] < this.a[j]; }
  swap(i: number, j: number) { [this.a[i], this.a[j]] = [this.a[j], this.a[i]]; [this.k[i], this.k[j]] = [this.k[j], this.k[i]]; }
  push(v: number, key: number) { this.a.push(v); this.k.push(key); let i = this.a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (!this.less(i, p)) break; this.swap(i, p); i = p; } }
  pop(): [number, number] { const v = this.a[0], k = this.k[0], l = this.a.pop()!, lk = this.k.pop()!; if (this.a.length) { this.a[0] = l; this.k[0] = lk; let i = 0; for (;;) { let m = i; const L = 2 * i + 1, R = L + 1; if (L < this.a.length && this.less(L, m)) m = L; if (R < this.a.length && this.less(R, m)) m = R; if (m === i) break; this.swap(i, m); i = m; } } return [v, k]; }
}
