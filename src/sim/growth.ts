import { BUSINESS_KIND, growSpec, RAW_SPEC, Z, type GrowSpec } from './catalog';
import { costIndex, eraOf, GOVERNMENTS, powerNeed } from './config';
import { clamp, hash2, lerp } from './rng';
import { yearF } from './calendar';
import { canZone, gradePad, nearRoad, spread } from './placement';
import { BState, F, type Building, type World } from './world';
import { netHasPort } from './networks';

const SURNAMES = ['Aldana', 'Baptiste', 'Cordero', 'Delacroix', 'Espina', 'Fontaine', 'Guerra', 'Haywood', 'Iturbe', 'Jansen', 'Kealoha', 'Laurent', 'Marrero', 'Navarro', 'Okafor', 'Pereira', 'Quintana', 'Rosario', 'Santoro', 'Toussaint', 'Ulloa', 'Valdez', 'Whitlock', 'Ximenes', 'Yamada', 'Zamora', 'Bright', 'Castellan', 'Devereaux', 'Ellison', 'Farrow', 'Grant', 'Holloway', 'Moreau', 'Nakoa', 'Pierce'];
export const surname = (uid: number): string => SURNAMES[Math.floor(hash2(uid, 77, 3) * SURNAMES.length)];
export const bizName = (w: World, b: Building): string => { const k = BUSINESS_KIND[b.sector]; return k.length ? `${surname(b.id * 31 + b.built)} ${k[Math.floor(hash2(b.id, b.built, 5) * k.length)]}` : ''; };

/** The style private builders use today: mostly the current era, with laggards early in each one. */
function eraNow(w: World): number { const y = yearF(w.day), e = eraOf(y); if (e === 0) return 0; const into = y - [1800, 1900, 1950, 2000, 2050][e]; return into < 18 && w.rng.next() > 0.35 + into / 18 * 0.65 ? e - 1 : e; }

export function rebuildZoneList(w: World): void { const a: number[] = []; for (let i = 0; i < w.zone.length; i++) if (w.zone[i]) a.push(i); w.zoneList = a; }

/** Highest building level this plot can support right now. */
export function plotLevel(w: World, i: number, z: number): { lvl: number; why: string } {
  if (z === Z.A) return { lvl: 1, why: '' };
  const y = yearF(w.day), lv = w.lv[i], water = w.wt[i] >= 2, power = powerNeed(y) < 0.3 || w.pw[i] >= 2;
  if (z === Z.I) { if (!water) return { lvl: 1, why: 'needs water to grow' }; if (!power) return { lvl: 1, why: 'needs electricity to grow' }; return { lvl: w.nat.pop > 2500 && y >= 1900 ? 3 : 2, why: '' }; }
  if (!water) return { lvl: 1, why: 'needs water to grow taller' };
  if (lv < 102) return { lvl: 1, why: 'land value is too low for denser buildings' };
  if (!power) return { lvl: 1, why: 'needs electricity to grow taller' };
  if (lv < 150) return { lvl: 2, why: 'higher land value would bring towers' };
  if (w.nat.pop < 1500) return { lvl: 2, why: 'the nation is too small for towers' };
  return { lvl: 3, why: '' };
}

function blank(w: World, z: number, spec: GrowSpec, x: number, y: number, lvl: number, era: number): Omit<Building, 'id'> {
  return { kind: 'grow', key: `z${z}`, sprite: w.rng.pick(spec.sprites), x, y, w: spec.n, d: spec.n, z: 0, rot: 0, zone: z, level: lvl, era, built: w.day, state: BState.BUILDING, progress: 0, days: Math.round((14 + 11 * lvl * lvl) * (1 + 0.5 * (spec.n - 1)) * w.rng.range(0.8, 1.3)),
    homes: spec.homes, hh: 0, people: 0, jobs: spec.jobs, workers: 0, want: spec.jobs, fire: 0, sector: spec.sector, cash: 0, rev: 0, costs: 0, profit: 0, util: 0.7, out: 0, name: '', powered: 0, watered: 0, comp: -1, bad: 0, cond: 100 };
}
export function closeFirm(w: World, b: Building): void { if (b.cash > 0) w.nat.dividend += b.cash; else w.nat.foreign += b.cash; b.cash = 0; }
export function privateCost(w: World, s: { homes: number; jobs: number }): number { return (s.homes * 42 + s.jobs * 26) * costIndex(yearF(w.day)); }

/** Some old buildings are loved too well to pull down. */
export const heritage = (b: Building): boolean => b.era <= 1 && hash2(b.x, b.y, 41) < 0.17;

/** One developer looks at one plot. */
function consider(w: World, i: number): void {
  const N = w.N, x = i % N, y = (i / N) | 0, z = w.zone[i]; if (!z || w.road[i] || w.water[i]) return;
  const cur = w.bld[i] ? w.b[w.bld[i] - 1] : null, dem = w.nat.demand[z], inv = GOVERNMENTS[w.cfg.government].mods.invest, corp = clamp(1.25 - w.nat.tax.corporate * 0.012, 0.4, 1.25);
  if (cur) {
    if (cur.kind !== 'grow' || cur.zone !== z || z === Z.A) return;
    if (cur.state === BState.ABANDONED) { if (dem > 0.12 && w.rng.chance(0.2) && netHasPort(w, cur.comp)) { cur.state = BState.ACTIVE; cur.bad = 0; openFirm(w, cur); w.dirtyB.add(cur.id); } else if (w.day - cur.bad > 900 && w.rng.chance(0.03)) { w.clearBuilding(cur); w.touch('zone'); } return; }
    // big commercial blocks change tenants when the city needs the other kind
    if (z === Z.C && cur.level === 3 && cur.state === BState.ACTIVE && w.day - cur.built > 700 && w.rng.chance(0.06)) { const to = cur.sector === 'office' && w.nat.svc.util > 1.08 ? 'shop' : cur.sector === 'shop' && cur.util < 0.6 && w.nat.demand[Z.C] > -0.2 && cur.era > 0 ? 'office' : null; if (to) { closeFirm(w, cur); cur.sector = to; openFirm(w, cur); return; } }
    if (cur.state !== BState.ACTIVE) return; const age = w.day - cur.built, now = eraOf(yearF(w.day)), { lvl } = plotLevel(w, i, z);
    // buildings of an earlier age give way to new ones, faster on valuable land; about one in six is kept as heritage
    if (now > cur.era && age > 365 * 32 && dem > -0.25 && !heritage(cur) && w.rng.chance((lvl > cur.level ? 0.03 : 0.013) * (w.lv[i] > 120 ? 1.6 : 1) * inv)) { if (develop(w, x, y, z, Math.max(cur.level, Math.min(lvl, cur.level + 1)), true)) return; develop(w, x, y, z, cur.level, true); return; }
    if (dem < 0.12 || age < 365 * 6 || lvl <= cur.level || heritage(cur) || !w.rng.chance(0.10 * dem * inv)) return;
    develop(w, x, y, z, cur.level + 1, true); return;
  }
  if (dem <= 0.02 || !w.rng.chance(clamp((0.12 + dem) * inv * (z === Z.R ? 1 : corp), 0, 1))) return;
  if (z === Z.R && w.pol[i] > 90 && w.rng.chance(0.8)) return;
  if (z === Z.A && w.fert[i] < 40) return;
  const { lvl } = plotLevel(w, i, z); let l = lvl; while (l > 1 && w.rng.chance(0.45)) l--;
  for (; l >= 1; l--) if (develop(w, x, y, z, l, false)) return;
}

function develop(w: World, x: number, y: number, z: number, lvl: number, replace: boolean): boolean {
  const N = w.N, yr = yearF(w.day), era = eraNow(w); let spec = growSpec(z, lvl, era); if (!spec) return false;
  if (spec.sector === 'office' && w.nat.svc.util > 0.93) spec = { ...spec, sector: 'shop', jobs: Math.round(spec.jobs * 0.8) };   // department store instead of an office block
  if (z === Z.I && lvl >= 1 && !replace) { const k = rawSite(w, x, y); if (k) spec = RAW_SPEC(k, yr); }
  const n = spec.n, ox = w.rng.int(n), oy = w.rng.int(n);
  for (let k = 0; k < n * n; k++) {
    const ax = x - ((ox + k) % n), ay = y - ((oy + Math.floor(k / n)) % n); if (ax < 2 || ay < 2 || ax + n > N - 2 || ay + n > N - 2) continue;
    let ok = true; const olds = new Set<Building>();
    for (let yy = ay; yy < ay + n && ok; yy++) for (let xx = ax; xx < ax + n && ok; xx++) {
      const j = yy * N + xx; if (w.zone[j] !== z) { ok = false; break; }
      if (w.bld[j]) { const o = w.b[w.bld[j] - 1]!; if (!replace || o.kind !== 'grow' || o.zone !== z || o.level > lvl || (o.level === lvl && o.w >= n && w.day - o.built < 365 * 30) || heritage(o) || o.state === BState.BUILDING || o.x < ax || o.y < ay || o.x + o.w > ax + n || o.y + o.d > ay + n) ok = false; else olds.add(o); }
      else if (!canZone(w, xx, yy).ok) ok = false;
    }
    if (!ok || spread(w, ax, ay, n, n) > 1.0 || !nearRoad(w, ax, ay, n, n, n > 1 ? 1 : 2)) continue;
    // must be connected to a working harbour, or nothing and nobody can reach it
    let c = -1; for (let r = 1; r <= 2 && c < 0; r++) for (let yy = ay - r; yy < ay + n + r && c < 0; yy++) for (let xx = ax - r; xx < ax + n + r; xx++) if (w.road[yy * N + xx] && w.net[yy * N + xx] >= 0) { c = w.net[yy * N + xx]; break; }
    if (!netHasPort(w, c)) continue;
    // ids are recycled, so settle who lives and works here before the old buildings go
    const H = w.hh, gone = new Set([...olds].map((o) => o.id)), stay: number[] = [];
    if (gone.size) { for (let h = 0; h < H.n; h++) { if (gone.has(H.home[h])) stay.push(h); if (gone.has(H.w2[h])) H.w2[h] = -1; if (gone.has(H.w1[h])) { H.w1[h] = H.w2[h]; H.w2[h] = -1; } } for (const o of olds) { closeFirm(w, o); w.clearBuilding(o); } }
    const b = w.addBuilding(blank(w, z, spec, ax, ay, lvl, spec.sector === 'raw' ? 0 : era)); b.z = gradePad(w, ax, ay, n, n); b.comp = c; w.touch('h');
    for (const h of stay) { H.home[h] = b.id; b.hh++; b.people += H.people(h); }
    const cost = privateCost(w, spec); w.nat.foreign -= cost; w.nat.constr += cost; return true;
  }
  return false;
}
function rawSite(w: World, x: number, y: number): 'mine' | 'sawmill' | null {
  const N = w.N; let ore = 0, wood = 0, n = 0; for (let yy = Math.max(0, y - 2); yy <= Math.min(N - 1, y + 2); yy++) for (let xx = Math.max(0, x - 2); xx <= Math.min(N - 1, x + 2); xx++) { const i = yy * N + xx; ore += w.ore[i]; wood += w.tree[i] === F.JUNGLE || w.tree[i] === F.PINE || w.tree[i] === F.MIXED ? 1 : 0; n++; }
  if (ore / n > 70 && w.rng.chance(0.7)) return 'mine'; if (wood / n > 0.42 && yearF(w.day) < 1960 && w.rng.chance(0.4)) return 'sawmill'; return null;
}
export function openFirm(w: World, b: Building): void {
  if (!b.jobs || b.sector === 'none' || b.sector === 'gov') return; const cap = b.jobs * w.nat.wage * 3; w.nat.foreign -= cap; b.cash += cap; b.want = Math.max(1, Math.ceil(b.jobs * 0.6)); b.util = 0.7; b.profit = 0; b.name = bizName(w, b);
}

/** Daily: developers scout plots, crews make progress. */
export function growthDay(w: World): void {
  if (!w.zoneList) rebuildZoneList(w); const Zl = w.zoneList!;
  const tries = Math.min(90, Math.ceil(Zl.length / 45) + 2); for (let k = 0; k < tries && Zl.length; k++) consider(w, Zl[w.rng.int(Zl.length)]);
  for (const b of w.b) if (b && b.state === BState.BUILDING) {
    if (b.kind === 'civic' && w.nat.frozen) continue;
    const before = b.progress; b.progress += 1 / b.days;
    if (b.progress >= 1) { b.progress = 1; b.state = BState.ACTIVE; b.built = w.day; w.netDirty = true; if (b.sector !== 'gov') openFirm(w, b); w.dirtyB.add(b.id); (w as any).onComplete?.(b); }
    else if ((before < 0.5) !== (b.progress < 0.5)) w.dirtyB.add(b.id);
  }
}
/** Average fertility under a farm, 0..1.2 */
export function farmSoil(w: World, b: Building): number { let s = 0; for (let y = b.y; y < b.y + b.d; y++) for (let x = b.x; x < b.x + b.w; x++) s += w.fert[y * w.N + x]; return lerp(0.35, 1.2, clamp(s / (b.w * b.d) / 200, 0, 1)); }
