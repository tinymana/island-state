import type { GameConfig } from './config';
import type { Sector } from './catalog';
import { Rng } from './rng';

/** Terrain kinds */
export const T = { SEA: 0, BEACH: 1, GRASS: 2, JUNGLE: 3, HIGHLAND: 4, ROCK: 5, VOLCANIC: 6, WETLAND: 7 } as const;
/** Tree kinds */
export const F = { NONE: 0, JUNGLE: 1, PALM: 2, PINE: 3, MIXED: 4, SCRUB: 5 } as const;
export const WATER = { NONE: 0, SEA: 1, RIVER: 2 } as const;
export const ROAD = { NONE: 0, STREET: 1, AVENUE: 2 } as const;
export const BState = { BUILDING: 0, ACTIVE: 1, ABANDONED: 2 } as const;

/** The part of the world both the simulation and the interface need to judge placement. */
export interface Grid {
  N: number;
  h: Float32Array;          // (N+1)^2 vertex heights, tile units, 0 = sea level
  water: Uint8Array; terrain: Uint8Array; tree: Uint8Array; fert: Uint8Array; ore: Uint8Array;
  zone: Uint8Array; road: Uint8Array; line: Uint8Array; bld: Int32Array;   // bld = building id + 1
}

export interface Building {
  id: number; kind: 'grow' | 'civic'; key: string; sprite: string;
  x: number; y: number; w: number; d: number; z: number; rot: number;
  zone: number; level: number; era: number; built: number;
  state: number; progress: number; days: number;
  homes: number; hh: number; people: number;           // housing
  jobs: number; workers: number; want: number; fire: number;   // employment
  sector: Sector; cash: number; rev: number; costs: number; profit: number; util: number; out: number; name: string;
  powered: number; watered: number; comp: number; bad: number; cond: number;
}

/** Persistent households in structure-of-arrays form. */
export class Households {
  cap = 0; n = 0;
  home!: Int32Array; adults!: Uint8Array; kids!: Uint8Array; elders!: Uint8Array; age!: Uint8Array;
  edu!: Uint8Array; lf!: Uint8Array; w1!: Int32Array; w2!: Int32Array;
  sav!: Float64Array; inc!: Float32Array; hap!: Uint8Array; hea!: Uint8Array; food!: Uint8Array; goods!: Uint8Array; uid!: Uint32Array; budget!: Float64Array;
  static F: [keyof Households, any][] = [['home', Int32Array], ['adults', Uint8Array], ['kids', Uint8Array], ['elders', Uint8Array], ['age', Uint8Array], ['edu', Uint8Array], ['lf', Uint8Array], ['w1', Int32Array], ['w2', Int32Array], ['sav', Float64Array], ['inc', Float32Array], ['hap', Uint8Array], ['hea', Uint8Array], ['food', Uint8Array], ['goods', Uint8Array], ['uid', Uint32Array], ['budget', Float64Array]];
  constructor(cap = 1024) { this.grow(cap); }
  grow(cap: number): void {
    for (const [k, C] of Households.F) { const a = new C(cap); if ((this as any)[k]) a.set((this as any)[k]); (this as any)[k] = a; }
    this.cap = cap;
  }
  add(): number { if (this.n >= this.cap) this.grow(this.cap * 2); const i = this.n++; for (const [k] of Households.F) (this as any)[k][i] = 0; this.w1[i] = this.w2[i] = -1; return i; }
  /** Swap-remove keeps the arrays dense. */
  remove(i: number): void { const l = --this.n; if (i !== l) for (const [k] of Households.F) (this as any)[k][i] = (this as any)[k][l]; }
  people(i: number): number { return this.adults[i] + this.kids[i] + this.elders[i]; }
}

export const SERIES = ['pop', 'gdp', 'gdppc', 'treasury', 'debt', 'unemployment', 'inflation', 'cpi', 'approval', 'stability', 'happiness', 'wage', 'exports', 'imports', 'revenue', 'spending', 'food', 'materials', 'goods', 'services', 'health', 'education', 'crime', 'pollution', 'tourists', 'births', 'deaths', 'arrivals', 'departures'] as const;
export type SeriesKey = (typeof SERIES)[number];

export interface NewsItem { id: number; day: number; sec: 'front' | 'economy' | 'nation' | 'city' | 'world' | 'opinion'; head: string; body: string; w: number; x?: number; y?: number }
export interface Market { stock: number; price: number; prod: number; dom: number; imp: number; exp: number; spoil: number; short: number }
export interface Factor { key: string; label: string; v: number }

export interface Ledger { [k: string]: number }
export interface Nation {
  treasury: number; debt: number; constr: number; exch: number; foreign: number; dividend: number;
  tax: { income: number; sales: number; property: number; corporate: number; tariff: number };
  fund: { education: number; health: number; safety: number; works: number; leisure: number };
  wage: number; market: { food: Market; mat: Market; goods: Market }; svc: { price: number; util: number; cap: number; dem: number };
  cpi: number; cpi0: number; cpiHist: number[]; gdpM: number; gdpHist: number[]; gdpParts: Ledger;
  approval: number; stability: number; happiness: number; factors: Factor[];
  pop: number; hh: number; homes: number; lf: number; employed: number; jobs: number; vac: number; seekers: number; kids: number; elders: number;
  births: number; deaths: number; arrivals: number; departures: number; appeal: number; appealWhy: Factor[];
  eduIndex: number; healthIndex: number; crime: number; pollution: number;
  tradeCap: number; tradeUse: number; tourists: number; tourismAppeal: number;
  revenue: Ledger; spending: Ledger; lastRevenue: Ledger; lastSpending: Ledger; yearRevenue: number; yearSpending: number;
  demand: number[]; demandWhy: string[][]; power: { need: number; cap: number }; waterS: { need: number; cap: number };
  credit: string; rate: number; frozen: boolean;
}

export interface Weather { kind: 'clear' | 'cloudy' | 'rain' | 'storm' | 'hurricane'; until: number; wet: number; x: number; y: number; name: string }

/** Everything that defines a game in progress. Plain data plus typed arrays. */
export class World implements Grid {
  cfg: GameConfig; N: number; day = 0; rng: Rng; version = 1;
  h: Float32Array; water: Uint8Array; terrain: Uint8Array; tree: Uint8Array; fert: Uint8Array; ore: Uint8Array;
  zone: Uint8Array; road: Uint8Array; line: Uint8Array; bld: Int32Array;
  // fields
  lv: Uint8Array; pol: Uint8Array; crime: Uint8Array; traf: Float32Array; edu: Uint8Array; health: Uint8Array; police: Uint8Array; fire: Uint8Array; park: Uint8Array; cult: Uint8Array;
  net: Int32Array; pw: Uint8Array; wt: Uint8Array;
  b: (Building | null)[] = []; free: number[] = [];
  hh = new Households(); nextUid = 1;
  nat!: Nation; hist: Record<SeriesKey, number[]> = Object.fromEntries(SERIES.map((k) => [k, []])) as any; histFrom = 0;
  news: NewsItem[] = []; nextNews = 1; flags: Record<string, number> = {};
  weather: Weather = { kind: 'clear', until: 0, wet: 0.5, x: 0, y: 0, name: '' };
  volcano = { x: 0, y: 0, r: 0 }; start = { x: 0, y: 0, rot: 0 };
  routes: number[][] = [];                     // latest sampled commutes, tile indices
  arrivalsQueue = 0; decision: any = undefined; portNet: Uint8Array | null = null;
  // change tracking (not saved)
  dirty = new Set<string>(); dirtyB = new Set<number>(); netDirty = true; zoneList: number[] | null = null;

  constructor(cfg: GameConfig, N: number) {
    this.cfg = cfg; this.N = N; this.rng = new Rng(cfg.seed + '/sim');
    const t = N * N, u = () => new Uint8Array(t);
    this.h = new Float32Array((N + 1) * (N + 1));
    this.water = u(); this.terrain = u(); this.tree = u(); this.fert = u(); this.ore = u(); this.zone = u(); this.road = u(); this.line = u(); this.bld = new Int32Array(t);
    this.lv = u(); this.pol = u(); this.crime = u(); this.traf = new Float32Array(t); this.edu = u(); this.health = u(); this.police = u(); this.fire = u(); this.park = u(); this.cult = u();
    this.net = new Int32Array(t).fill(-1); this.pw = u(); this.wt = u();
  }
  i(x: number, y: number): number { return y * this.N + x; }
  at(x: number, y: number): Building | null { const v = this.bld[y * this.N + x]; return v ? this.b[v - 1] : null; }
  touch(...k: string[]): void { for (const q of k) this.dirty.add(q); }
  addBuilding(b: Omit<Building, 'id'>): Building {
    const id = this.free.length ? this.free.pop()! : this.b.length; const o = { ...b, id } as Building;
    this.b[id] = o; for (let y = o.y; y < o.y + o.d; y++) for (let x = o.x; x < o.x + o.w; x++) { const i = y * this.N + x; this.bld[i] = id + 1; this.tree[i] = 0; }
    this.touch('bld', 'tree'); this.dirtyB.add(id); this.netDirty = true; return o;
  }
  clearBuilding(o: Building): void {
    for (let y = o.y; y < o.y + o.d; y++) for (let x = o.x; x < o.x + o.w; x++) this.bld[y * this.N + x] = 0;
    this.b[o.id] = null; this.free.push(o.id); this.dirtyB.add(o.id); this.touch('bld'); this.netDirty = true;
  }
}
export const inb = (g: { N: number }, x: number, y: number): boolean => x >= 0 && y >= 0 && x < g.N && y < g.N;
export function corners(g: Grid, x: number, y: number): [number, number, number, number] { const V = g.N + 1, i = y * V + x; return [g.h[i], g.h[i + 1], g.h[i + V], g.h[i + V + 1]]; }
export function slope(g: Grid, x: number, y: number): number { const c = corners(g, x, y); return Math.max(c[0], c[1], c[2], c[3]) - Math.min(c[0], c[1], c[2], c[3]); }
export const midH = (g: Grid, x: number, y: number): number => { const c = corners(g, x, y); return (c[0] + c[1] + c[2] + c[3]) / 4; };
