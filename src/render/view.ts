import type { Grid } from '../sim/world';
/** What the interface knows about a building. A slim copy of the simulation record. */
export interface VB { id: number; kind: 'grow' | 'civic'; key: string; sprite: string; x: number; y: number; w: number; d: number; z: number; rot: number; zone: number; state: number; progress: number; built: number; powered: number; watered: number; cond: number; people: number; workers: number; level: number; sector: string; util: number }
/** Main-thread mirror of the map. Shares its shape with the simulation grid, so placement rules run on it unchanged. */
export class View implements Grid {
  N: number; h: Float32Array; water: Uint8Array; terrain: Uint8Array; tree: Uint8Array; fert: Uint8Array; ore: Uint8Array; zone: Uint8Array; road: Uint8Array; line: Uint8Array; bld: Int32Array;
  lv: Uint8Array; pol: Uint8Array; crime: Uint8Array; traf: Float32Array; edu: Uint8Array; health: Uint8Array; police: Uint8Array; fire: Uint8Array; park: Uint8Array; pw: Uint8Array; wt: Uint8Array;
  b = new Map<number, VB>(); routes: number[][] = []; volcano = { x: 0, y: 0, r: 0 }; start = { x: 0, y: 0, rot: 0 }; day = 0; weather = 'clear'; weatherX = 0; dry = 0; dirty = new Set<string>(['all']);
  constructor(N: number) { this.N = N; const t = N * N, u = () => new Uint8Array(t); this.h = new Float32Array((N + 1) * (N + 1)); this.water = u(); this.terrain = u(); this.tree = u(); this.fert = u(); this.ore = u(); this.zone = u(); this.road = u(); this.line = u(); this.bld = new Int32Array(t); this.lv = u(); this.pol = u(); this.crime = u(); this.traf = new Float32Array(t); this.edu = u(); this.health = u(); this.police = u(); this.fire = u(); this.park = u(); this.pw = u(); this.wt = u(); }
  apply(m: any): void {
    for (const k in m.layers) { (this as any)[k].set(m.layers[k]); this.dirty.add(k); }
    if (m.buildings) for (const q of m.buildings) { if (q.gone) this.b.delete(q.id); else this.b.set(q.id, q); this.dirty.add('b'); }
    if (m.routes) this.routes = m.routes; if (m.volcano) this.volcano = m.volcano; if (m.start) this.start = m.start; if (m.day !== undefined) this.day = m.day; if (m.weather) { this.weather = m.weather.kind; this.dry = Math.max(0, 0.5 - m.weather.wet) * 1.4; }
  }
  at(x: number, y: number): VB | undefined { const v = this.bld[y * this.N + x]; return v ? this.b.get(v - 1) : undefined; }
}
export type OverlayId = 'none' | 'density' | 'land' | 'traffic' | 'crime' | 'pollution' | 'power' | 'water' | 'jobs' | 'resources' | 'fertility' | 'edu' | 'health' | 'safety' | 'fire' | 'parks';
export const OVERLAYS: { id: OverlayId; name: string; lo: string; hi: string; note: string }[] = [
  { id: 'none', name: 'None', lo: '', hi: '', note: '' },
  { id: 'density', name: 'Population', lo: 'Empty', hi: 'Crowded', note: 'Residents and workers per plot' }, { id: 'land', name: 'Land value', lo: 'Low', hi: 'High', note: 'Decides how dense a district can grow' }, { id: 'traffic', name: 'Traffic', lo: 'Quiet', hi: 'Jammed', note: 'Sampled from real commutes between homes and workplaces' },
  { id: 'crime', name: 'Crime', lo: 'Safe', hi: 'Dangerous', note: 'Rises with crowding, unemployment and unhappiness' }, { id: 'pollution', name: 'Pollution', lo: 'Clean', hi: 'Toxic', note: 'From industry, power stations and traffic' }, { id: 'power', name: 'Electricity', lo: 'No supply', hi: 'Supplied', note: 'Cables follow roads and power lines' }, { id: 'water', name: 'Water', lo: 'No supply', hi: 'Supplied', note: 'Pipes follow roads' },
  { id: 'resources', name: 'Ore deposits', lo: 'None', hi: 'Rich', note: 'Industry zoned here may open mines' }, { id: 'fertility', name: 'Fertile soil', lo: 'Barren', hi: 'Rich', note: 'Farms yield more on fertile land' }, { id: 'edu', name: 'Schools', lo: 'Out of reach', hi: 'Well served', note: 'School coverage' }, { id: 'health', name: 'Health care', lo: 'Out of reach', hi: 'Well served', note: 'Clinic and hospital coverage' }, { id: 'safety', name: 'Policing', lo: 'Unpatrolled', hi: 'Patrolled', note: 'Police coverage' }, { id: 'fire', name: 'Fire cover', lo: 'Exposed', hi: 'Protected', note: 'Fire brigade coverage' }, { id: 'parks', name: 'Parks', lo: 'None', hi: 'Leafy', note: 'Reach of plazas, gardens and parks' },
];
export const ZONE_RGB = [[0, 0, 0], [92, 190, 84], [64, 140, 220], [232, 176, 52], [176, 132, 70], [58, 184, 176]] as const;
type RGB = [number, number, number];
const ramp = (s: RGB[], t: number): RGB => { t = Math.max(0, Math.min(1, t)) * (s.length - 1); const i = Math.min(s.length - 2, Math.floor(t)), f = t - i; return [0, 1, 2].map((k) => Math.round(s[i][k] + (s[i + 1][k] - s[i][k]) * f)) as RGB; };
export const GOOD: RGB[] = [[176, 70, 44], [222, 160, 104], [232, 218, 176], [92, 176, 176], [20, 118, 138]], HEAT: RGB[] = [[240, 222, 178], [236, 164, 96], [208, 84, 48], [128, 24, 28]], SEQ: RGB[] = [[238, 226, 190], [150, 196, 178], [44, 140, 152], [14, 70, 104]];
export const rampOf = (o: OverlayId): RGB[] => (['crime', 'pollution', 'traffic'].includes(o) ? HEAT : ['density', 'resources', 'fertility'].includes(o) ? SEQ : GOOD);
/** Colour for one tile of an overlay, or null to leave the ground showing. */
export function overlayColor(v: View, o: OverlayId, i: number): [number, number, number, number] | null {
  if (v.water[i] === 1) return null; const f = (t: number, a = 200): [number, number, number, number] => [...ramp(rampOf(o), t), a] as any;
  switch (o) {
    case 'density': { const b = v.bld[i] ? v.b.get(v.bld[i] - 1) : undefined; if (!b) return null; return f((b.people + b.workers) / (b.w * b.d) / 70, 235); }
    case 'land': return f((v.lv[i] - 30) / 170); case 'traffic': return v.road[i] ? f(v.traf[i] / (v.road[i] === 2 ? 130 : 60), 245) : null; case 'crime': return v.crime[i] > 3 ? f(v.crime[i] / 120) : null; case 'pollution': return v.pol[i] > 3 ? f(v.pol[i] / 130) : null;
    case 'power': return v.pw[i] ? f((v.pw[i] - 1) / 2, 215) : null; case 'water': return v.wt[i] ? f((v.wt[i] - 1) / 2, 215) : null; case 'resources': return v.ore[i] > 6 ? f(v.ore[i] / 255, 225) : null; case 'fertility': return f(v.fert[i] / 230);
    case 'edu': return f(v.edu[i] / 230); case 'health': return f(v.health[i] / 230); case 'safety': return f(v.police[i] / 230); case 'fire': return f(v.fire[i] / 230); case 'parks': return f(v.park[i] / 220);
  }
  return null;
}
