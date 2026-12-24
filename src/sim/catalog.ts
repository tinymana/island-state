import { eraOf } from './config';

export const Z = { NONE: 0, R: 1, C: 2, I: 3, A: 4, M: 5 } as const;
export const ZONE_NAMES = ['Unzoned', 'Residential', 'Commercial', 'Industrial', 'Agricultural', 'Mixed use'];
export const ZONE_COST = 2;   // per tile, times costIndex

export type Sector = 'none' | 'farm' | 'raw' | 'factory' | 'shop' | 'office' | 'gov' | 'fish' | 'resort';
export type Category = 'transport' | 'utilities' | 'services' | 'leisure' | 'landmarks';
export type Placement = 'land' | 'coast' | 'beach' | 'thermal';

export interface CivicDef {
  key: string; name: string; cat: Category; w: number; d: number;
  cost: number; staff: number; upkeep: number; from: number; until?: number;
  sprite: (year: number, rot: number) => string;
  place: Placement; blurb: string;
  /** service strength and radius */
  edu?: number; health?: number; police?: number; fire?: number; park?: number; culture?: number; radius?: number;
  capacity?: number;            // people served
  power?: number; water?: number; useP?: number; useW?: number; fuel?: number; pollution?: number;
  trade?: number; sector?: Sector; jobs?: number; days: number; minPop?: number; unique?: boolean; value?: number; auto?: boolean;
}

const s = (n: string) => () => n;
const D = (d: Partial<CivicDef> & Pick<CivicDef, 'key' | 'name' | 'cat' | 'cost' | 'sprite' | 'blurb'>): CivicDef => ({ w: 1, d: 1, staff: 0, upkeep: 0, from: 1800, place: 'land', days: 40, ...d });
const pe = (y: number) => (y >= 1960 ? 2 : y >= 1890 ? 1 : 0);

/** Costs are in 1800 prices and scale with costIndex(year). staff are government jobs. */
export const CIVIC: CivicDef[] = [
  D({ key: 'governor', name: "Governor's House", cat: 'landmarks', w: 3, d: 3, cost: 2500, staff: 12, upkeep: 10, sprite: s('governor'), unique: true, auto: true, radius: 12, value: 40, culture: 0.4, blurb: 'The first seat of government. Raises land value nearby.', useP: 6, useW: 4 }),
  D({ key: 'capitol', name: 'National Capitol', cat: 'landmarks', w: 4, d: 4, cost: 16000, staff: 70, upkeep: 60, sprite: s('capitol'), unique: true, radius: 20, value: 80, culture: 1, minPop: 3000, days: 420, blurb: 'A golden dome for a growing republic. Lifts approval and land value across the capital.', useP: 24, useW: 12 }),
  D({ key: 'port', name: 'Harbor', cat: 'transport', w: 3, d: 3, cost: 2600, staff: 20, upkeep: 14, place: 'coast', trade: 1300, sprite: (y, r) => `port_${pe(y)}_${r}`, days: 90, pollution: 26, blurb: 'Every import, export and immigrant passes through a harbor. Capacity grows with technology.', useP: 8, useW: 4 }),
  D({ key: 'wharf', name: 'Fishing wharf', cat: 'transport', w: 2, d: 2, cost: 700, jobs: 14, sector: 'fish', upkeep: 0, place: 'coast', sprite: (y, r) => `wharf_${y >= 1930 ? 1 : 0}_${r}`, days: 45, blurb: 'A private fleet lands food from the coast. Catches fall if wharves crowd together.', useP: 2, useW: 2 }),
  D({ key: 'airfield', name: 'Airfield', cat: 'transport', w: 6, d: 3, cost: 9000, staff: 50, upkeep: 40, from: 1928, trade: 900, sprite: s('airfield'), days: 260, pollution: 60, blurb: 'Brings more visitors and migrants, and helps offices sell abroad.', useP: 30, useW: 8 }),

  D({ key: 'well', name: 'Public well', cat: 'utilities', cost: 120, staff: 0, upkeep: 2, water: 95, sprite: s('well'), days: 15, blurb: 'Clean water for a village. Serves everything on the same road network.' }),
  D({ key: 'watertower', name: 'Water tower', cat: 'utilities', cost: 700, staff: 1, upkeep: 5, from: 1868, water: 520, sprite: s('watertower'), days: 40, useP: 4, blurb: 'Pressurised groundwater for a growing town.' }),
  D({ key: 'waterworks', name: 'Waterworks', cat: 'utilities', w: 3, d: 3, cost: 3800, staff: 18, upkeep: 24, from: 1895, water: 4600, sprite: s('waterworks'), days: 150, useP: 40, blurb: 'Treats river water for a whole city. Half output if no river is within five tiles.' }),
  D({ key: 'coal', name: 'Coal power station', cat: 'utilities', w: 3, d: 3, cost: 4200, staff: 26, upkeep: 20, from: 1885, power: 2600, fuel: 0.035, pollution: 210, sprite: s('coal'), days: 200, useW: 60, blurb: 'Dependable power, heavy smoke. Burns materials bought at market price.' }),
  D({ key: 'oil', name: 'Oil power station', cat: 'utilities', w: 3, d: 3, cost: 6200, staff: 24, upkeep: 30, from: 1925, power: 5200, fuel: 0.026, pollution: 150, sprite: s('oil'), days: 220, useW: 60, blurb: 'Twice the output of coal with less smoke. Fuel costs follow world prices.' }),
  D({ key: 'geothermal', name: 'Geothermal plant', cat: 'utilities', w: 2, d: 2, cost: 5200, staff: 8, upkeep: 26, from: 1960, power: 3000, place: 'thermal', sprite: s('geothermal'), days: 240, pollution: 12, useW: 30, blurb: 'Clean power from volcanic heat. Must stand on volcanic ground.' }),
  D({ key: 'wind', name: 'Wind turbine', cat: 'utilities', cost: 900, staff: 0, upkeep: 8, from: 1985, power: 420, sprite: s('wind'), days: 50, blurb: 'Clean power. Output rises with altitude and open coast.' }),
  D({ key: 'solarfarm', name: 'Solar farm', cat: 'utilities', w: 2, d: 2, cost: 1900, staff: 1, upkeep: 10, from: 1998, power: 950, sprite: s('solarfarm'), days: 60, blurb: 'Clean, silent power. Best in dry climates.' }),

  D({ key: 'school_s', name: 'Schoolhouse', cat: 'services', cost: 420, staff: 5, upkeep: 4, edu: 0.75, radius: 11, capacity: 180, sprite: s('school_s'), days: 35, useP: 2, useW: 1, blurb: 'Teaches a village to read. Educated workers produce more.' }),
  D({ key: 'school_b', name: 'Public school', cat: 'services', w: 2, d: 2, cost: 2400, staff: 34, upkeep: 14, edu: 1, radius: 18, capacity: 1250, from: 1870, sprite: (y) => (y >= 1975 ? 'school_m' : 'school_b'), days: 120, useP: 14, useW: 8, blurb: 'Full schooling for a district.' }),
  D({ key: 'clinic_s', name: 'Clinic', cat: 'services', cost: 520, staff: 6, upkeep: 6, health: 0.7, radius: 11, capacity: 480, sprite: s('clinic_s'), days: 40, useP: 3, useW: 2, blurb: 'Fewer deaths, healthier children.' }),
  D({ key: 'hospital', name: 'Hospital', cat: 'services', w: 2, d: 2, cost: 4600, staff: 95, upkeep: 40, health: 1, radius: 22, capacity: 6000, from: 1900, sprite: s('hospital'), days: 180, useP: 40, useW: 26, blurb: 'Modern medicine for a whole city.' }),
  D({ key: 'police_s', name: 'Watch house', cat: 'services', cost: 380, staff: 7, upkeep: 3, police: 0.75, radius: 12, sprite: s('police_s'), days: 35, useP: 2, useW: 1, blurb: 'A constable and a cell. Keeps crime down nearby.' }),
  D({ key: 'police_m', name: 'Police station', cat: 'services', cost: 1500, staff: 28, upkeep: 14, police: 1, radius: 20, from: 1930, sprite: s('police_m'), days: 80, useP: 10, useW: 4, blurb: 'Patrols a wide district.' }),
  D({ key: 'fire_s', name: 'Fire brigade', cat: 'services', cost: 400, staff: 6, upkeep: 3, fire: 0.75, radius: 13, from: 1820, sprite: s('fire_s'), days: 35, useP: 2, useW: 2, blurb: 'Stops small fires becoming large ones.' }),
  D({ key: 'fire_m', name: 'Fire station', cat: 'services', cost: 1400, staff: 22, upkeep: 12, fire: 1, radius: 21, from: 1930, sprite: s('fire_m'), days: 80, useP: 8, useW: 6, blurb: 'Fast engines for a wide district.' }),

  D({ key: 'plaza', name: 'Plaza', cat: 'leisure', cost: 180, upkeep: 2, park: 0.8, radius: 6, value: 18, sprite: s('plaza'), days: 20, useW: 2, blurb: 'A fountain, palms and somewhere to sit. Shops like to be near it.' }),
  D({ key: 'garden', name: 'Garden', cat: 'leisure', cost: 130, upkeep: 2, park: 0.7, radius: 5, value: 14, sprite: s('garden'), days: 15, useW: 2, blurb: 'Flowering trees. Lifts land value and mood.' }),
  D({ key: 'park', name: 'City park', cat: 'leisure', w: 2, d: 2, cost: 620, staff: 3, upkeep: 6, park: 1, radius: 10, value: 30, sprite: s('park'), days: 45, useW: 6, blurb: 'The green heart of a neighbourhood.' }),
  D({ key: 'resort', name: 'Beach resort', cat: 'leisure', w: 3, d: 3, cost: 4200, jobs: 60, sector: 'resort', from: 1905, place: 'beach', sprite: (y) => `resort_${Math.max(1, Math.min(3, eraOf(y)))}`, days: 200, useP: 40, useW: 50, blurb: 'Private hotel paid for by foreign visitors. Needs a beach within four tiles, clean air and safe streets.' }),

  D({ key: 'church', name: 'Mission church', cat: 'landmarks', w: 2, d: 2, cost: 900, staff: 2, upkeep: 3, culture: 0.8, radius: 14, value: 12, sprite: s('church'), days: 110, useW: 1, useP: 1, blurb: 'A gathering place. Strengthens community in the district.' }),
  D({ key: 'monument', name: 'Independence obelisk', cat: 'landmarks', cost: 800, upkeep: 1, culture: 0.5, radius: 10, value: 26, sprite: s('monument'), days: 60, blurb: 'Marks the founding. Raises pride and land value.' }),
  D({ key: 'lighthouse', name: 'Lighthouse', cat: 'landmarks', cost: 1100, staff: 1, upkeep: 4, culture: 0.4, radius: 8, value: 20, place: 'coast', sprite: s('lighthouse'), days: 80, unique: false, blurb: 'Guides ships in. Each of the first two adds 10% to harbor capacity.' }),
];
export const CIVIC_BY_KEY: Record<string, CivicDef> = Object.fromEntries(CIVIC.map((c) => [c.key, c]));

export interface GrowSpec { sprites: string[]; n: number; homes: number; jobs: number; sector: Sector }
const g = (zone: string, lvl: number, era: number, vs: string) => vs.split('').map((v) => `${zone}${lvl}_e${era}_${v}`);

/** What private developers put up, by zone, level (1-3) and architectural era. */
export function growSpec(zone: number, level: number, era: number): GrowSpec | null {
  const at = (a: number[]) => a[era];
  switch (zone) {
    case Z.R:
      if (level === 1) return { sprites: g('r', 1, era, ['abcdefbcef', 'abc', 'abc', 'abc', 'ab'][era]), n: 1, homes: at([2, 2, 2, 2, 2]), jobs: 0, sector: 'none' };
      if (level === 2) return { sprites: g('r', 2, era, 'ab'), n: 1, homes: at([6, 10, 15, 18, 20]), jobs: 0, sector: 'none' };
      return { sprites: g('r', 3, era, 'ab'), n: 2, homes: at([24, 64, 120, 160, 200]), jobs: 0, sector: 'none' };
    case Z.C:
      if (level === 1) return { sprites: g('c', 1, era, era === 0 ? 'aabbcd' : 'ab'), n: 1, homes: 0, jobs: at([5, 6, 7, 7, 7]), sector: 'shop' };
      if (level === 2) return era === 0 ? { sprites: ['c2_e0_b'], n: 1, homes: 0, jobs: 13, sector: 'shop' } : { sprites: g('c', 2, era, 'ab'), n: 2, homes: 0, jobs: at([24, 44, 62, 74, 74]), sector: 'shop' };
      return era === 0 ? { sprites: ['c2_e0_a'], n: 2, homes: 0, jobs: 34, sector: 'shop' } : { sprites: g('c', 3, era, 'ab'), n: 2, homes: 0, jobs: at([0, 130, 230, 330, 400]), sector: 'office' };
    case Z.I:
      if (level === 1) return { sprites: g('i', 1, era, era === 4 ? 'a' : 'ab'), n: 1, homes: 0, jobs: at([8, 10, 12, 10, 8]), sector: 'factory' };
      if (level === 2) return { sprites: g('i', 2, era, era === 4 ? 'a' : 'ab'), n: 2, homes: 0, jobs: at([36, 50, 56, 44, 36]), sector: 'factory' };
      return era === 0 ? null : { sprites: g('i', 3, era, 'a'), n: 3, homes: 0, jobs: at([0, 150, 170, 130, 110]), sector: 'factory' };
    case Z.A: {
      const e = era >= 2 ? 2 : 0;
      return level === 1 ? { sprites: g('a', 1, e, 'abcd').map((x) => x.replace('a1', 'a')), n: 2, homes: 0, jobs: at([8, 7, 5, 4, 4]), sector: 'farm' } : null;
    }
    case Z.M: {
      if (level === 1) { const c = growSpec(Z.C, 1, era)!; return { ...c, homes: 2, jobs: 4 }; }
      if (level === 2) { const c = growSpec(Z.C, 2, era)!; return { ...c, homes: Math.round(c.jobs * 0.34), jobs: Math.round(c.jobs * 0.5) }; }
      const r = growSpec(Z.R, 3, era)!; return { ...r, homes: Math.round(r.homes * 0.85), jobs: Math.round(r.homes * 0.3), sector: 'shop' };
    }
  }
  return null;
}
export const RAW_SPEC = (kind: 'mine' | 'sawmill', year: number): GrowSpec => ({ sprites: [kind === 'sawmill' ? 'sawmill' : year >= 1930 ? 'mine_new' : 'mine_old'], n: 2, homes: 0, jobs: year >= 1950 ? 18 : 24, sector: 'raw' });
export const SECTOR_NAMES: Record<Sector, string> = { none: 'Housing', farm: 'Agriculture', raw: 'Mining and timber', factory: 'Manufacturing', shop: 'Retail and services', office: 'Offices', gov: 'Public service', fish: 'Fishing', resort: 'Tourism' };
export const BUSINESS_KIND: Record<Sector, string[]> = {
  none: [], gov: [], farm: ['Plantation', 'Estate', 'Farm', 'Growers'], raw: ['Mining Co.', 'Timber Co.', 'Quarry'], factory: ['Works', 'Mill', 'Manufacturing', 'Foundry'],
  shop: ['Mercantile', 'Trading House', 'Emporium', 'Market'], office: ['Bank', 'Insurance', 'Shipping Line', 'Exchange', 'Holdings'], fish: ['Fisheries'], resort: ['Beach Hotel', 'Grand Resort', 'Bay Club'],
};
