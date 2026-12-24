import { CIVIC_BY_KEY } from './catalog';
import { curve, clamp, hash2, lerp } from './rng';
import { DIFFICULTY, frontier, GOVERNMENTS, powerNeed, waterNeed } from './config';
import { yearF } from './calendar';
import { BState, type Building, type Factor, type World } from './world';
import { netHasPort } from './networks';

const TFR = [[1800, 5.6], [1900, 4.7], [1950, 4.1], [1980, 2.7], [2000, 2.15], [2025, 1.85], [2100, 1.9]] as const;
const KID_MORT = [[1800, 0.024], [1900, 0.013], [1950, 0.004], [2000, 0.0008]] as const;    // yearly
const ELDER_MORT = [[1800, 0.105], [1900, 0.085], [1950, 0.068], [2025, 0.05], [2100, 0.042]] as const;
const PART = [[1800, 0.34], [1900, 0.32], [1950, 0.42], [1980, 0.62], [2025, 0.76]] as const;
export const EDU_MAX = [[1800, 80], [1870, 115], [1920, 150], [1960, 185], [2000, 222], [2050, 245]] as const;
export const REF_WAGE = 11;

export function labourForce(w: World, i: number): number { const H = w.hh, a = H.adults[i]; if (!a) return 0; return Math.min(2, 1 + (a > 2 ? 1 : a === 2 && hash2(H.uid[i], 3, 1) < curve(PART, yearF(w.day)) ? 1 : 0)); }

/** Vacant homes a newcomer could actually live in. */
export function vacancies(w: World): Building[] { const v: Building[] = []; for (const b of w.b) if (b && b.homes > b.hh && b.state === BState.ACTIVE && netHasPort(w, b.comp)) v.push(b); return v; }
function pickHome(w: World, v: Building[]): Building | null {
  let best: Building | null = null, bs = -1e9;
  for (let k = 0; k < 6 && v.length; k++) { const j = w.rng.int(v.length), b = v[j]; if (b.hh >= b.homes) { v[j] = v[v.length - 1]; v.pop(); k--; continue; } const i = w.i(b.x, b.y), s = w.lv[i] - w.pol[i] * 0.6 - w.crime[i] * 0.4 + (b.watered ? 20 : 0) + w.rng.range(0, 30); if (s > bs) { bs = s; best = b; } }
  return best;
}
export function newHousehold(w: World, b: Building, adults: number, kids: number, elders: number, age: number, edu: number, sav: number): number {
  const H = w.hh, i = H.add(); H.uid[i] = w.nextUid++; H.home[i] = b.id; H.adults[i] = adults; H.kids[i] = kids; H.elders[i] = elders; H.age[i] = age; H.edu[i] = clamp(Math.round(edu), 0, 250); H.sav[i] = sav; H.hap[i] = 58; H.hea[i] = 62; H.food[i] = 100; H.goods[i] = 50; H.lf[i] = labourForce(w, i); b.hh++; b.people += adults + kids + elders; return i;
}
export function leaveJob(w: World, i: number): void { const H = w.hh; for (const j of [H.w1[i], H.w2[i]]) if (j >= 0) { const b = w.b[j]; if (b && b.workers > 0) b.workers--; } H.w1[i] = H.w2[i] = -1; }
export function removeHousehold(w: World, i: number): void { const H = w.hh, b = w.b[H.home[i]]; if (b) { b.hh--; b.people -= H.people(i); } leaveJob(w, i); w.nat.foreign += H.sav[i]; H.remove(i); }

/** Re-house people when their building goes. Whoever finds nowhere to live leaves the country. */
export function evict(w: World, b: Building): number {
  const H = w.hh, v = vacancies(w).filter((q) => q !== b); let left = 0;
  for (let i = H.n - 1; i >= 0; i--) if (H.home[i] === b.id) { const t = pickHome(w, v); if (t) { const p = H.people(i); H.home[i] = t.id; t.hh++; t.people += p; b.hh--; b.people -= p; } else { left += H.people(i); removeHousehold(w, i); } }
  w.nat.departures += left; return left;
}

export function demography(w: World): void {
  const H = w.hh, n = w.nat, y = yearF(w.day), r = w.rng, tfr = curve(TFR, y) / 300, km = curve(KID_MORT, y) / 12, em = curve(ELDER_MORT, y) / 12, emax = curve(EDU_MAX, y); n.births = n.deaths = 0; const grown: number[] = [];
  for (let i = H.n - 1; i >= 0; i--) {
    const b = w.b[H.home[i]]; if (!b) { removeHousehold(w, i); continue; } const t = w.i(b.x, b.y), hc = w.health[t] / 255;
    const target = 34 + 34 * hc + H.food[i] * 0.16 + (b.watered ? 8 : -6 * waterNeed(y)) - w.pol[t] * 0.09 + clamp((y - 1880) * 0.06, 0, 10); H.hea[i] = Math.round(lerp(H.hea[i], clamp(target, 5, 100), 0.12)); const sick = 1.75 - H.hea[i] / 80;
    if (r.chance(1 / 12)) { H.age[i]++; if (H.age[i] >= 65 && H.adults[i] > 0) { const e = Math.min(2, H.adults[i]); H.adults[i] -= e; H.elders[i] += e; if (H.adults[i]) H.age[i] = 26; leaveSome(w, i); } }
    const a = H.age[i]; if (H.adults[i] && a >= 20 && a < 45 && H.kids[i] < 9 && r.chance(tfr * (H.adults[i] > 1 ? 1 : 0.45) * (0.55 + H.food[i] * 0.0045) * (H.hap[i] > 40 ? 1.05 : 0.8))) { H.kids[i]++; b.people++; n.births++; }
    for (let k = H.kids[i]; k > 0; k--) if (r.chance(km * sick)) { H.kids[i]--; b.people--; n.deaths++; }
    for (let k = H.elders[i]; k > 0; k--) if (r.chance(em * sick)) { H.elders[i]--; b.people--; n.deaths++; }
    if (H.adults[i] && r.chance(0.0035 / 12 * H.adults[i] * sick * (y < 1940 ? 2.2 : 1))) { H.adults[i]--; b.people--; n.deaths++; leaveSome(w, i); }
    if (H.kids[i] && r.chance(H.kids[i] / 204)) { H.kids[i]--; H.adults[i]++; H.edu[i] = Math.round(lerp(H.edu[i], emax * (0.3 + 0.7 * w.edu[t] / 255), 0.4)); if (H.adults[i] > 2 || H.elders[i]) grown.push(H.uid[i]); }
    else if (H.kids[i] && w.edu[t] > 90 && r.chance(0.01)) H.edu[i] = Math.min(emax, H.edu[i] + 1);
    H.lf[i] = labourForce(w, i); if (H.adults[i] > 2 && r.chance(0.05)) grown.push(H.uid[i]);
    if (H.people(i) === 0 || (H.adults[i] === 0 && H.elders[i] === 0)) { if (H.kids[i]) n.departures += H.kids[i]; w.nat.dividend += H.sav[i]; w.nat.foreign -= H.sav[i]; removeHousehold(w, i); }   // estates pass to the community
  }
  // grown children pair up and look for a home of their own
  if (grown.length > 1) { const v = vacancies(w), set = new Set(grown), idx: number[] = []; for (let i = 0; i < H.n; i++) if (set.has(H.uid[i])) idx.push(i);
    for (let k = 0; k + 1 < idx.length; k += 2) { const p = idx[k], q = idx[k + 1]; if (H.adults[p] < 2 && !H.elders[p] || H.adults[q] < 2 && !H.elders[q]) continue; const h = pickHome(w, v); if (!h) break; let s = 0; for (const e of [p, q]) { H.adults[e]--; w.b[H.home[e]]!.people--; const g = H.sav[e] * 0.2; H.sav[e] -= g; s += g; leaveSome(w, e); } newHousehold(w, h, 2, 0, 0, 21, (H.edu[p] + H.edu[q]) / 2, s); }
  }
}
/** Trim job slots after a household loses working members. */
function leaveSome(w: World, i: number): void { const H = w.hh; H.lf[i] = labourForce(w, i); if (H.lf[i] < 2 && H.w2[i] >= 0) { const b = w.b[H.w2[i]]; if (b && b.workers > 0) b.workers--; H.w2[i] = -1; } if (H.lf[i] < 1 && H.w1[i] >= 0) { const b = w.b[H.w1[i]]; if (b && b.workers > 0) b.workers--; H.w1[i] = -1; } }

export function migration(w: World): void {
  const n = w.nat, H = w.hh, r = w.rng, y = yearF(w.day), g = GOVERNMENTS[w.cfg.government].mods, ref = REF_WAGE * frontier(y) * 0.86;
  const vr = n.lf ? n.vac / n.lf : n.jobs ? 1 : 0, un = n.lf ? 1 - n.employed / n.lf : 0, why: Factor[] = [];
  const add = (key: string, label: string, v: number) => { why.push({ key, label, v }); return v; };
  let a = add('jobs', vr > un ? 'Jobs waiting to be filled' : 'Not enough jobs', clamp(vr * 3.2 - Math.max(0, un - 0.045) * 7, -1.7, 0.9));
  a += add('wage', n.wage > ref ? 'Wages above the region' : 'Wages below the region', clamp((n.wage / ref - 1) * 1.2, -0.5, 0.6));
  a += add('mood', n.happiness > 50 ? 'Contented citizens' : 'Unhappy citizens', clamp((n.happiness - 50) / 55, -0.6, 0.5));
  a += add('tax', n.tax.income > 14 ? 'High income tax' : 'Fair taxes', clamp((13 - n.tax.income) * 0.018, -0.5, 0.15)); a += 0.22; n.appeal = clamp(a, -1, 1.7); n.appealWhy = why.sort((p, q) => Math.abs(q.v) - Math.abs(p.v));
  n.arrivals = 0; n.departures = 0;
  // departures: the unhappy, the hungry and the long unemployed
  for (let i = H.n - 1; i >= 0; i--) { const jobless = H.lf[i] > 0 && H.w1[i] < 0; let p = 0; if (H.hap[i] < 30) p += (30 - H.hap[i]) * 0.0035; if (H.food[i] < 55) p += 0.08; if (jobless) p += H.sav[i] < n.wage * 0.8 ? 0.075 : 0.012; if (p > 0 && r.chance(p)) { n.departures += H.people(i); removeHousehold(w, i); } }
  const v = vacancies(w); let free = 0; for (const b of v) free += b.homes - b.hh;
  const wish = (3 + H.n * 0.017) * Math.max(0, n.appeal) * g.migration * (w.flags.airfield ? 1.15 : 1) * r.range(0.75, 1.25), k = Math.min(r.round(wish), Math.ceil(free * 0.55)); const big = curve([[1800, 1], [1950, 0.9], [2000, 0.55], [2050, 0.45]], y);
  for (let j = 0; j < k; j++) { const b = pickHome(w, v); if (!b) break; const ad = r.chance(0.82) ? 2 : 1, ki = ad === 2 ? r.int(1 + Math.round(3.4 * big)) : 0, sav = n.wage * r.range(1.5, 4.5); w.nat.foreign -= sav; newHousehold(w, b, ad, ki, r.chance(0.06) ? 1 : 0, 20 + r.int(22), curve(EDU_MAX, y) * r.range(0.45, 0.9), sav); n.arrivals += ad + ki; }
  w.arrivalsQueue += n.arrivals;
}

/** Monthly hiring and firing. Workers look for the best of a handful of nearby openings. */
export function labourMarket(w: World): void {
  const H = w.hh, n = w.nat, r = w.rng, open: number[] = []; let jobs = 0, vac = 0;
  for (const b of w.b) if (b) { if (b.state !== BState.ACTIVE) { b.want = 0; b.fire = b.workers; continue; } if (b.sector === 'gov') { const c = CIVIC_BY_KEY[b.key]; b.want = Math.max(c.staff ? 1 : 0, Math.round(c.staff * staffShare(w, c.cat, c.key))); } const want = Math.min(b.want, b.jobs); b.fire = Math.max(0, b.workers - want); jobs += Math.max(want, b.workers); const o = Math.max(0, want - b.workers); vac += o; if (netHasPort(w, b.comp)) for (let k = 0; k < (b.sector === 'gov' ? o * 3 : o); k++) open.push(b.id); }
  const slots = new Map<number, number>(); for (const id of open) if (!slots.has(id)) { const b = w.b[id]!; slots.set(id, Math.min(b.want, b.jobs) - b.workers); }
  n.lf = 0; n.employed = 0; const off = H.n ? r.int(H.n) : 0;
  for (let q = 0; q < H.n; q++) {
    const i = (q + off) % H.n; n.lf += H.lf[i];
    for (const s of ['w2', 'w1'] as const) { const j = H[s][i]; if (j >= 0) { const b = w.b[j]; if (!b) H[s][i] = -1; else if (b.fire > 0) { b.fire--; b.workers--; H[s][i] = -1; } } }
    if (H.w1[i] < 0 && H.w2[i] >= 0) { H.w1[i] = H.w2[i]; H.w2[i] = -1; }
    for (let s = 0; s < H.lf[i]; s++) {
      const A = s === 0 ? H.w1 : H.w2; if (A[i] >= 0) { n.employed++; continue; } if (!open.length) continue;
      const hb = w.b[H.home[i]]!; let best = -1, bs = -1e9; for (let k = 0; k < 7; k++) { const id = open[r.int(open.length)], b = w.b[id]!; if ((slots.get(id) ?? 0) <= 0 || b.comp !== hb.comp) continue; const d = Math.abs(b.x - hb.x) + Math.abs(b.y - hb.y), sc = (b.sector === 'office' ? H.edu[i] * 0.12 : 0) - d * 0.5; if (sc > bs) { bs = sc; best = id; } }
      if (best >= 0) { A[i] = best; w.b[best]!.workers++; slots.set(best, slots.get(best)! - 1); n.employed++; vac--; }
    }
  }
  for (const b of w.b) if (b) b.fire = 0; n.jobs = jobs; n.vac = Math.max(0, vac); n.seekers = n.lf - n.employed;
}
export function staffShare(w: World, cat: string, key: string): number { const f = w.nat.fund, k = key.startsWith('school') ? f.education : key === 'clinic_s' || key === 'hospital' ? f.health : key.startsWith('police') || key.startsWith('fire') ? f.safety : cat === 'leisure' || cat === 'landmarks' ? f.leisure : f.works; return clamp(k, 0.4, 1) * (w.nat.frozen ? (k === f.works ? 0.9 : 0.7) : 1); }

const FACT: [string, string][] = [['work', 'Work and wages'], ['food', 'Food on the table'], ['goods', 'Living standards'], ['water', 'Clean water'], ['power', 'Electricity'], ['health', 'Health care'], ['school', 'Schools'], ['safety', 'Crime and safety'], ['air', 'Clean air'], ['parks', 'Parks and culture'], ['tax', 'Taxes'], ['commute', 'Getting to work'], ['gov', 'System of government']];
/** Monthly mood. The averages of each factor are what the approval report shows. */
export function happiness(w: World): void {
  const H = w.hh, n = w.nat, y = yearF(w.day), g = GOVERNMENTS[w.cfg.government].mods, pn = powerNeed(y), wn = waterNeed(y), sum = new Float64Array(FACT.length), v = new Float64Array(FACT.length); let S = 0, W = 0, kids = 0, eld = 0, pop = 0, edu = 0, hea = 0;
  const taxLoad = n.tax.income + n.tax.sales * 0.55 + (n.tax.property - 1) * 2.2, tax = -Math.max(-4, taxLoad - 14 - g.taxTolerance) * 0.95 - Math.max(0, taxLoad - 24) * 1.1, big = clamp((n.pop - 300) / 2500, 0, 1) + clamp((n.pop - 6000) / 40000, 0, 0.35), base = 44 + DIFFICULTY[w.cfg.difficulty].happiness;
  for (let i = 0; i < H.n; i++) {
    const b = w.b[H.home[i]]!, t = w.i(b.x, b.y), p = H.people(i), jb = H.w1[i] >= 0 ? w.b[H.w1[i]] : null, jobs = (H.w1[i] >= 0 ? 1 : 0) + (H.w2[i] >= 0 ? 1 : 0);
    v[0] = H.lf[i] ? (jobs / H.lf[i]) * 11 - (jobs ? 0 : 17) : 3; v[1] = (H.food[i] - 100) * 0.42 + 3; v[2] = (H.goods[i] - 50) * 0.24; v[3] = b.watered ? 3 * wn : -11 * wn; v[4] = b.powered ? 4 * pn : -13 * pn;
    v[5] = (w.health[t] / 255 - 0.34 * big) * 12; v[6] = H.kids[i] ? (w.edu[t] / 255 - 0.34 * big) * 13 : w.edu[t] / 255 * 3; v[7] = w.police[t] / 255 * 3 - w.crime[t] * 0.13; v[8] = -Math.max(0, w.pol[t] - 12) * 0.12; v[9] = w.park[t] / 255 * 7 + w.cult[t] / 255 * 5; v[10] = tax;
    v[11] = jb ? -clamp((Math.abs(jb.x - b.x) + Math.abs(jb.y - b.y) - 16) * 0.18, 0, 8) : 0; v[12] = g.approval;
    let s = base; for (let k = 0; k < v.length; k++) { s += v[k]; sum[k] += v[k] * p; } H.hap[i] = Math.round(clamp(lerp(H.hap[i], clamp(s, 0, 100), 0.22), 0, 100)); S += H.hap[i] * p; W += p; kids += H.kids[i]; eld += H.elders[i]; pop += p; edu += H.edu[i] * H.adults[i]; hea += H.hea[i] * p;
  }
  n.pop = pop; n.hh = H.n; n.kids = kids; n.elders = eld; n.homes = 0; for (const b of w.b) if (b && b.state === BState.ACTIVE) n.homes += b.homes; const ad = pop - kids - eld; n.eduIndex = ad ? edu / ad / 250 : 0; n.healthIndex = W ? hea / W : 60;
  if (W) { n.happiness = S / W; n.factors = FACT.map(([key, label], k) => ({ key, label, v: sum[k] / W })).filter((f) => f.key !== 'gov' || f.v !== 0); }
  const debt = n.gdpM > 0 ? n.debt / (n.gdpM * 12) : 0; const ap = clamp(n.happiness + (n.frozen ? -14 : 0) - Math.max(0, debt - 0.6) * 12 + (w.flags.relief ? w.flags.relief : 0), 0, 100); n.approval = lerp(n.approval, ap, 0.3);
  const un = n.lf ? 1 - n.employed / n.lf : 0; n.stability = lerp(n.stability, clamp(58 + (n.approval - 45) * 0.85 - Math.max(0, un - 0.07) * 130 - Math.max(0, n.crime - 18) * 0.7 - (n.frozen ? 18 : 0), 0, 100), 0.18);
}
