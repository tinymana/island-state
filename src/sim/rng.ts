/**
 * Deterministic randomness and maths.
 *
 * Only + - * / and Math.sqrt are exactly specified across JS engines, so exp,
 * log, pow and sin are implemented here from those. The same seed and the same
 * commands give the same nation in every browser.
 */
export class Rng {
  s: Uint32Array;
  constructor(seed: number | string) {
    this.s = new Uint32Array(4);
    let h = typeof seed === 'number' ? seed >>> 0 : hashString(seed);
    for (let i = 0; i < 4; i++) { h = mix(h + 0x9e3779b9); this.s[i] = h; }
    for (let i = 0; i < 12; i++) this.u32();
  }
  /** sfc32 */
  u32(): number {
    const s = this.s;
    const t = (((s[0] + s[1]) | 0) + s[3]) | 0;
    s[3] = (s[3] + 1) | 0;
    s[0] = s[1] ^ (s[1] >>> 9);
    s[1] = (s[2] + (s[2] << 3)) | 0;
    s[2] = (s[2] << 21) | (s[2] >>> 11);
    s[2] = (s[2] + t) | 0;
    return t >>> 0;
  }
  next(): number { return this.u32() / 4294967296; }
  range(a: number, b: number): number { return a + (b - a) * this.next(); }
  int(n: number): number { return Math.floor(this.next() * n); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[this.int(a.length)]; }
  /** Rounds x up or down at random so that the expected value is exact. */
  round(x: number): number { const f = Math.floor(x); return f + (this.next() < x - f ? 1 : 0); }
}

export function mix(h: number): number {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return mix(h >>> 0);
}
export function hash2(x: number, y: number, seed = 0): number {
  return mix((Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647)) >>> 0) / 4294967296;
}

const LN2 = 0.6931471805599453;
export function dexp(x: number): number {
  if (x < -700) return 0;
  if (x > 700) x = 700;
  const k = Math.round(x / LN2), r = x - k * LN2;
  let t = 1, s = 1;
  for (let i = 1; i < 14; i++) { t *= r / i; s += t; }
  let p = 1, b = k < 0 ? 0.5 : 2, n = Math.abs(k);
  while (n) { if (n & 1) p *= b; b *= b; n >>= 1; }
  return s * p;
}
export function dlog(x: number): number {
  if (x <= 0) return -745;
  let k = 0;
  while (x > 1.5) { x *= 0.5; k++; }
  while (x < 0.75) { x *= 2; k--; }
  const z = (x - 1) / (x + 1), z2 = z * z;
  let t = z, s = 0;
  for (let i = 1; i < 30; i += 2) { s += t / i; t *= z2; }
  return 2 * s + k * LN2;
}
export const dpow = (a: number, b: number): number => (a <= 0 ? 0 : dexp(b * dlog(a)));
export function dsin(x: number): number {
  const T = 6.283185307179586;
  x = x - Math.floor(x / T) * T;
  let s = 1;
  if (x > Math.PI) { x -= Math.PI; s = -1; }
  if (x > Math.PI / 2) x = Math.PI - x;
  const x2 = x * x;
  return s * x * (1 - x2 / 6 * (1 - x2 / 20 * (1 - x2 / 42 * (1 - x2 / 72 * (1 - x2 / 110)))));
}
export const dcos = (x: number): number => dsin(x + Math.PI / 2);
export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Piecewise-linear lookup on [x, y] knots. */
export function curve(k: readonly (readonly [number, number])[], x: number): number {
  if (x <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (x <= k[i][0]) return lerp(k[i - 1][1], k[i][1], (x - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
  return k[k.length - 1][1];
}

/** Value noise with quintic interpolation; exact arithmetic only. */
export function noise2(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return lerp(lerp(hash2(xi, yi, seed), hash2(xi + 1, yi, seed), u), lerp(hash2(xi, yi + 1, seed), hash2(xi + 1, yi + 1, seed), u), v);
}
export function fbm(x: number, y: number, seed: number, oct = 4): number {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x, y, seed + i * 17); n += a; x = x * 2.03 + 11.3; y = y * 2.03 + 7.7; a *= 0.5; }
  return s / n;
}
