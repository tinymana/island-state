import { CIVIC_BY_KEY, type Sector } from './catalog';
import { GOVERNMENTS, powerNeed, waterNeed } from './config';
import { clamp, hash2, smooth } from './rng';
import { BState, midH, T, type Building, type World } from './world';
import { yearF } from './calendar';
import { within } from './placement';

const P_JOB: Record<Sector, number> = { none: 0, farm: 0.12, raw: 0.5, factory: 0.75, shop: 0.28, office: 0.34, gov: 0, fish: 0.15, resort: 0.6 };
const W_JOB: Record<Sector, number> = { none: 0, farm: 0.1, raw: 0.2, factory: 0.32, shop: 0.1, office: 0.08, gov: 0, fish: 0.1, resort: 0.7 };
export function useOf(w: World, b: Building): { p: number; w: number } {
  const y = yearF(w.day), pn = powerNeed(y), wn = waterNeed(y);
  if (b.kind === 'civic') { const c = CIVIC_BY_KEY[b.key]; return { p: (c.useP ?? 0) * pn, w: (c.useW ?? 0) * wn }; }
  return { p: (b.hh * 0.5 + b.workers * P_JOB[b.sector]) * pn, w: (b.hh * 0.55 + b.workers * W_JOB[b.sector]) * wn };
}
/** Actual output of a utility building where it stands. */
export function supplyOf(w: World, b: Building): { p: number; w: number } {
  const c = CIVIC_BY_KEY[b.key]; if (b.kind !== 'civic' || b.state !== BState.ACTIVE) return { p: 0, w: 0 };
  const staff = c.staff ? clamp(b.workers / c.staff, 0.25, 1) : 1, f = clamp(w.nat.fund.works, 0.5, 1.25) * (w.nat.frozen ? 0.7 : 1); let p = (c.power ?? 0) * staff, q = (c.water ?? 0) * staff;
  if (c.key === 'wind') p *= 0.65 + clamp(midH(w, b.x, b.y) * 0.16, 0, 0.65) + (within(w, b.x, b.y, 1, 1, 4, (i) => w.water[i] === 1) ? 0.2 : 0);
  if (c.key === 'solarfarm') p *= w.cfg.climate === 'dry' ? 1.3 : w.cfg.climate === 'equatorial' ? 0.85 : 1;
  if (c.key === 'waterworks' && !within(w, b.x, b.y, 3, 3, 5, (i) => w.water[i] === 2)) q *= 0.5;
  if (c.water) q *= w.cfg.climate === 'dry' ? 0.8 : 1;
  if (c.fuel) p *= b.util;             // share of fuel it managed to buy last month
  return { p: p * (0.7 + 0.3 * f), w: q * (0.7 + 0.3 * f) };
}

/**
 * Roads carry pipes and cables. Each connected set of roads, power lines and
 * utility buildings is one network with its own supply and demand.
 */
export function computeNetworks(w: World): void {
  const N = w.N, net = w.net.fill(-1), q = new Int32Array(N * N); let nc = 0;
  const cond = (i: number) => w.road[i] > 0 || w.line[i] > 0;
  for (let s = 0; s < N * N; s++) {
    if (net[s] >= 0 || !cond(s)) continue; let a = 0, z = 0; q[z++] = s; net[s] = nc;
    while (a < z) { const i = q[a++], x = i % N; const go = (j: number) => { if (net[j] < 0 && cond(j)) { net[j] = nc; q[z++] = j; } }; if (x > 0) go(i - 1); if (x < N - 1) go(i + 1); if (i >= N) go(i - N); if (i < N * N - N) go(i + N); }
    nc++;
  }
  // which network does each building touch (roads within two tiles)
  const compOf = (b: Building): number => { for (let r = 1; r <= 2; r++) for (let y = Math.max(0, b.y - r); y < Math.min(N, b.y + b.d + r); y++) for (let x = Math.max(0, b.x - r); x < Math.min(N, b.x + b.w + r); x++) { const c = net[y * N + x]; if (c >= 0) return c; } return -1; };
  const sp = new Float64Array(nc + 1), sw = new Float64Array(nc + 1), dp = new Float64Array(nc + 1), dw = new Float64Array(nc + 1), port = new Uint8Array(nc + 1);
  // a utility station bridges the networks it touches only through roads and lines, keeping rules simple to read on the map
  for (const b of w.b) if (b) { b.comp = compOf(b); if (b.comp < 0 || b.state === BState.BUILDING) continue; const s = supplyOf(w, b), u = useOf(w, b); sp[b.comp] += s.p; sw[b.comp] += s.w; dp[b.comp] += u.p; dw[b.comp] += u.w; if (b.key === 'port' && b.kind === 'civic' && b.state === BState.ACTIVE) port[b.comp] = 1; }
  const n = w.nat; n.power = { need: 0, cap: 0 }; n.waterS = { need: 0, cap: 0 }; for (let c = 0; c < nc; c++) { n.power.need += dp[c]; n.power.cap += sp[c]; n.waterS.need += dw[c]; n.waterS.cap += sw[c]; }
  for (const b of w.b) if (b) {
    const c = b.comp, u = useOf(w, b), pr = b.kind === 'civic' ? 1.6 : 1, h = hash2(b.id, b.built, 9), op = b.powered, ow = b.watered;
    b.powered = c >= 0 && sp[c] > 0 && (sp[c] >= dp[c] || h < (sp[c] / Math.max(1e-9, dp[c])) * pr) ? 1 : 0; b.watered = c >= 0 && sw[c] > 0 && (sw[c] >= dw[c] || h < (sw[c] / Math.max(1e-9, dw[c])) * pr) ? 1 : 0;
    if (b.powered !== op || b.watered !== ow) w.dirtyB.add(b.id); void u;
  }
  w.pw.fill(0); w.wt.fill(0);
  for (let i = 0; i < N * N; i++) { const c = net[i]; if (c < 0) continue; const pv = sp[c] <= 0 ? 1 : sp[c] >= dp[c] ? 3 : 2, wv = sw[c] <= 0 ? 1 : sw[c] >= dw[c] ? 3 : 2, x = i % N, y = (i / N) | 0; for (let yy = Math.max(0, y - 2); yy <= Math.min(N - 1, y + 2); yy++) for (let xx = Math.max(0, x - 2); xx <= Math.min(N - 1, x + 2); xx++) { const j = yy * N + xx; if (w.pw[j] < pv) w.pw[j] = pv; if (w.wt[j] < wv) w.wt[j] = wv; } }
  (w as any).portNet = port; w.netDirty = false; w.touch('pw', 'wt');
}
export const netHasPort = (w: World, c: number): boolean => c >= 0 && !!(w as any).portNet?.[c];

/** Service coverage. Overlapping buildings combine like independent chances. */
export function computeCoverage(w: World): void {
  const N = w.N, L = { edu: new Float32Array(N * N), health: new Float32Array(N * N), police: new Float32Array(N * N), fire: new Float32Array(N * N), park: new Float32Array(N * N), cult: new Float32Array(N * N) }, f = w.nat.fund;
  // seats in schools and clinics are shared by everyone who needs them
  let pupils = 0, patients = 0; for (const b of w.b) if (b && b.kind === 'civic' && b.state === BState.ACTIVE) { const c = CIVIC_BY_KEY[b.key]; if (c.edu) pupils += c.capacity!; if (c.health) patients += c.capacity!; }
  const fe = clamp(pupils / Math.max(1, w.nat.kids), 0.3, 1), fh = clamp(patients / Math.max(1, w.nat.pop), 0.3, 1), fr = w.nat.frozen ? 0.6 : 1;
  for (const b of w.b) if (b && b.kind === 'civic' && b.state === BState.ACTIVE && b.comp >= 0) {
    const c = CIVIC_BY_KEY[b.key]; if (!c.radius) continue; const st = (c.staff ? clamp(b.workers / c.staff, 0.2, 1) : 1) * (b.powered || !c.useP ? 1 : 1 - 0.35 * powerNeed(yearF(w.day))) * fr;
    const add = (A: Float32Array, v: number, k: number) => { if (!v) return; const R = c.radius!, cx = b.x + b.w / 2, cy = b.y + b.d / 2; for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(N, cy + R); y++) for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(N, cx + R); x++) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, q = Math.sqrt(dx * dx + dy * dy) / R; if (q >= 1) continue; const s = clamp(v * k * st * (1 - smooth(0.45, 1, q)), 0, 0.98), i = y * N + x; A[i] = A[i] + s - A[i] * s; } };
    const lin = (x: number) => 0.35 + 0.65 * x;
    add(L.edu, c.edu ?? 0, lin(f.education) * fe); add(L.health, c.health ?? 0, lin(f.health) * fh); add(L.police, c.police ?? 0, lin(f.safety)); add(L.fire, c.fire ?? 0, lin(f.safety)); add(L.park, c.park ?? 0, lin(f.leisure)); add(L.cult, c.culture ?? 0, lin(f.leisure));
  }
  const put = (d: Uint8Array, s: Float32Array) => { for (let i = 0; i < N * N; i++) d[i] = Math.round(s[i] * 255); };
  put(w.edu, L.edu); put(w.health, L.health); put(w.police, L.police); put(w.fire, L.fire); put(w.park, L.park); put(w.cult, L.cult); w.touch('edu', 'health', 'police', 'fire', 'park');
}

export function blur(a: Float32Array, N: number, r: number, passes = 2): void {
  const t = new Float32Array(N * N);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < N; y++) { let s = 0; for (let x = -r; x <= r; x++) s += x >= 0 && x < N ? a[y * N + x] : 0; for (let x = 0; x < N; x++) { t[y * N + x] = s / (2 * r + 1); s += (x + r + 1 < N ? a[y * N + x + r + 1] : 0) - (x - r >= 0 ? a[y * N + x - r] : 0); } }
    for (let x = 0; x < N; x++) { let s = 0; for (let y = -r; y <= r; y++) s += y >= 0 && y < N ? t[y * N + x] : 0; for (let y = 0; y < N; y++) { a[y * N + x] = s / (2 * r + 1); s += (y + r + 1 < N ? t[(y + r + 1) * N + x] : 0) - (y - r >= 0 ? t[(y - r) * N + x] : 0); } }
  }
}
/** Industry gets dirtier until the clean-air era, then steadily cleaner. */
const dirt = (y: number): number => (y < 1900 ? 0.55 + (y - 1800) * 0.004 : y < 1970 ? 0.95 + (y - 1900) * 0.007 : Math.max(0.22, 1.44 - (y - 1970) * 0.0155));

let seaDist: { key: string; d: Float32Array } | null = null;
import { distance } from './worldgen';
export function computeFields(w: World): void {
  const N = w.N, y0 = yearF(w.day), pol = new Float32Array(N * N), act = new Float32Array(N * N), val = new Float32Array(N * N), dn = new Float32Array(N * N), n = w.nat;
  for (const b of w.b) if (b && b.state !== BState.BUILDING) {
    let p = 0; if (b.kind === 'civic') { const c = CIVIC_BY_KEY[b.key]; p = (c.pollution ?? 0) * (c.fuel ? b.util : 1); if (c.value && b.state === BState.ACTIVE) { const R = c.radius ?? 6, cx = b.x + b.w / 2, cy = b.y + b.d / 2; for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(N, cy + R); y++) for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(N, cx + R); x++) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, q = 1 - Math.sqrt(dx * dx + dy * dy) / R; if (q > 0) val[y * N + x] += c.value * q; } } }
    else if (b.sector === 'factory') p = b.workers * 1.5 * dirt(y0); else if (b.sector === 'raw') p = b.workers * 1.3 * dirt(y0);
    const a = w.N * 0 + (b.people + b.workers * 1.1) / (b.w * b.d); for (let y = b.y; y < b.y + b.d; y++) for (let x = b.x; x < b.x + b.w; x++) { const i = y * N + x; pol[i] += p / (b.w * b.d) * 9; act[i] = a * (b.sector === 'factory' || b.sector === 'raw' ? 0.35 : 1) * (b.state === BState.ABANDONED ? 0 : 1); dn[i] = b.people / (b.w * b.d); if (b.state === BState.ABANDONED) val[i] -= 60; }
  }
  for (let i = 0; i < N * N; i++) if (w.road[i]) pol[i] += w.traf[i] * 0.035 * (y0 < 1905 ? 0.3 : dirt(y0));
  blur(pol, N, 2, 2); blur(act, N, 3, 2); blur(val, N, 1, 1); blur(dn, N, 2, 1);
  const key = w.cfg.seed + N; if (!seaDist || seaDist.key !== key) seaDist = { key, d: distance(N, (i) => w.water[i] === 1) }; const ds = seaDist.d;
  const pt = n.tax.property, cr = GOVERNMENTS[w.cfg.government].mods.crime, un = n.lf ? 1 - n.employed / n.lf : 0; let cs = 0, ps = 0, wt = 0;
  for (let i = 0; i < N * N; i++) {
    const P = clamp(pol[i] * (w.tree[i] ? 0.75 : 1), 0, 255); w.pol[i] = Math.round(w.pol[i] + (P - w.pol[i]) * 0.5);
    const C = clamp((dn[i] * 1.4 + act[i] * 0.5) * (0.45 + un * 4.5 + (100 - n.happiness) * 0.006) * cr * (1 - w.police[i] / 255 * 0.88), 0, 255); w.crime[i] = Math.round(w.crime[i] + (C - w.crime[i]) * 0.35);
    if (w.water[i] === 1) { w.lv[i] = 0; continue; }
    const x = i % N, y = (i / N) | 0, near = w.net[i] >= 0 || w.pw[i] ? 12 : 0;
    const L = 46 + near + 34 * (1 - smooth(1, 8, ds[i])) + Math.min(16, midH(w, x, y) * 5) + (w.terrain[i] === T.BEACH ? 14 : 0) + act[i] * 2.1 / (1 + act[i] * 0.011) + val[i] + w.park[i] * 0.13 + w.edu[i] * 0.085 + w.health[i] * 0.06 + w.police[i] * 0.04 + w.fire[i] * 0.03 - w.pol[i] * 0.55 - w.crime[i] * 0.4 - (pt - 1) * 7;
    w.lv[i] = clamp(Math.round(w.lv[i] + (L - w.lv[i]) * 0.3), 0, 255); if (dn[i] > 0) { cs += w.crime[i] * dn[i]; ps += w.pol[i] * dn[i]; wt += dn[i]; }
  }
  n.crime = wt ? cs / wt / 2.55 : 0; n.pollution = wt ? ps / wt / 2.55 : 0; w.touch('lv', 'pol', 'crime');
}

/** Sampled commutes along the real road graph. Each path stands for `weight` workers. */
export function sampleTraffic(w: World, samples: number, weight: number): void {
  const N = w.N, H = w.hh; if (!H.n) return; const prev = new Int32Array(N * N).fill(-2), q = new Int32Array(N * N), stampd: number[] = [];
  const door = (b: Building): number => { let best = -1, bd = 9; for (let r = 1; r <= 2 && best < 0; r++) for (let y = Math.max(0, b.y - r); y < Math.min(N, b.y + b.d + r); y++) for (let x = Math.max(0, b.x - r); x < Math.min(N, b.x + b.w + r); x++) { const i = y * N + x; if (w.road[i]) { const d = Math.abs(x + 0.5 - b.x - b.w / 2) + Math.abs(y + 0.5 - b.y - b.d / 2); if (d < bd) { bd = d; best = i; } } } return best; };
  for (let s = 0; s < samples; s++) {
    const k = w.rng.int(H.n), jb = H.w1[k] >= 0 ? w.b[H.w1[k]] : null, hb = w.b[H.home[k]]; if (!jb || !hb) continue; const a = door(hb), z = door(jb); if (a < 0 || z < 0 || a === z || w.net[a] !== w.net[z]) continue;
    let h = 0, t = 0; q[t++] = z; prev[z] = -1; stampd.push(z); let found = false;
    while (h < t && !found) { const i = q[h++], x = i % N; for (const j of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) { if (j < 0 || j >= N * N || prev[j] !== -2 || !w.road[j]) continue; prev[j] = i; stampd.push(j); q[t++] = j; if (j === a) { found = true; break; } } }
    if (found) { const path: number[] = []; let i = a; while (i >= 0) { path.push(i); w.traf[i] += weight; i = prev[i]; } if (path.length > 3) { w.routes.push(path); if (w.routes.length > 260) w.routes.shift(); } }
    for (const j of stampd) prev[j] = -2; stampd.length = 0;
  }
}
