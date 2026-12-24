import { curve, dpow } from './rng';

export type GovernmentId = 'presidential' | 'parliamentary' | 'constitutional' | 'absolute' | 'direct' | 'socialist' | 'authoritarian' | 'corporate' | 'military';
export type ClimateId = 'equatorial' | 'tradewind' | 'dry' | 'temperate';

export interface FlagSpec { pattern: string; a: string; b: string; c: string; emblem: string }

export interface GameConfig {
  nation: string; capital: string; currency: string; symbol: string; motto: string;
  flag: FlagSpec; anthemSeed: number; anthemTitle: string;
  startYear: number; government: GovernmentId;
  startPop: 'landing' | 'settlement' | 'town';
  treasury: 'lean' | 'standard' | 'wealthy';
  islandSize: 'small' | 'medium' | 'large' | 'huge';
  islands: number; climate: ClimateId;
  resources: 'scarce' | 'normal' | 'rich';
  difficulty: 'relaxed' | 'normal' | 'hard';
  disasters: 'off' | 'rare' | 'normal' | 'frequent';
  sandbox: boolean;
  seed: string;
}

export const DEFAULT_CONFIG: GameConfig = {
  nation: 'San Aurelio', capital: 'Port Aurelio', currency: 'Crown', symbol: '₡', motto: 'From the sea, a nation',
  flag: { pattern: 'hoist', a: '#0f2f57', b: '#e2a93b', c: '#f5efe0', emblem: 'sun' }, anthemSeed: 1, anthemTitle: 'Rise, Golden Shore',
  startYear: 1850, government: 'presidential', startPop: 'settlement', treasury: 'standard', islandSize: 'medium', islands: 3,
  climate: 'tradewind', resources: 'normal', difficulty: 'normal', disasters: 'normal', sandbox: false, seed: 'AURELIO',
};

export const START_YEARS = [1800, 1850, 1900, 1950, 1980, 2000, 2025, 2050] as const;
export const MAP_SIZE = { small: 96, medium: 128, large: 160, huge: 192 } as const;

/** Architectural eras. Older buildings stay standing; new ones use the current style. */
export const ERAS = [
  { from: 1800, name: 'Colonial' }, { from: 1900, name: 'Industrial' }, { from: 1950, name: 'Modern' },
  { from: 2000, name: 'Contemporary' }, { from: 2050, name: 'Horizon' },
] as const;
export const eraOf = (year: number): number => (year >= 2050 ? 4 : year >= 2000 ? 3 : year >= 1950 ? 2 : year >= 1900 ? 1 : 0);

/** World technology frontier: output per worker relative to 1800. */
const FRONTIER = [[1800, 1], [1850, 1.35], [1900, 2.2], [1950, 4.6], [1980, 8], [2000, 11], [2025, 14], [2050, 18], [2100, 26], [2200, 40], [2400, 60]] as const;
export const frontier = (year: number): number => curve(FRONTIER, year);
/** Public works get dearer as wages rise. */
export const costIndex = (year: number): number => dpow(frontier(year), 0.85);
/** How much modern life depends on electricity, 0 before the grid exists. */
export const powerNeed = (year: number): number => curve([[1884, 0], [1900, 0.12], [1920, 0.45], [1950, 0.85], [1980, 1], [2025, 1.1], [2060, 1.25]], year);
export const waterNeed = (year: number): number => curve([[1800, 0.35], [1880, 0.5], [1920, 0.8], [1960, 1], [2050, 0.9]], year);

/** Display-only multiplier so money looks right for the starting period. */
export const moneyScale = (startYear: number): number => curve([[1800, 1], [1850, 1.5], [1900, 3], [1950, 8], [1980, 14], [2000, 18], [2025, 20], [2050, 25]], startYear);

export interface GovMods { approval: number; buildCost: number; upkeep: number; invest: number; migration: number; crime: number; taxTolerance: number; tourism: number }
const base: GovMods = { approval: 0, buildCost: 1, upkeep: 1, invest: 1, migration: 1, crime: 1, taxTolerance: 0, tourism: 1 };
export const GOVERNMENTS: Record<GovernmentId, { name: string; blurb: string; mods: GovMods }> = {
  presidential: { name: 'Presidential republic', blurb: 'No bonuses, no burdens. The balanced start.', mods: { ...base } },
  parliamentary: { name: 'Parliamentary republic', blurb: 'Approval +3. Public works cost 5% more.', mods: { ...base, approval: 3, buildCost: 1.05 } },
  constitutional: { name: 'Constitutional monarchy', blurb: 'Tourism +15%, approval +1. Upkeep 4% higher.', mods: { ...base, approval: 1, tourism: 1.15, upkeep: 1.04 } },
  absolute: { name: 'Absolute monarchy', blurb: 'Public works 12% cheaper. Approval −6.', mods: { ...base, buildCost: 0.88, approval: -6 } },
  direct: { name: 'Direct democracy', blurb: 'Approval +6. Citizens tolerate less tax.', mods: { ...base, approval: 6, taxTolerance: -3 } },
  socialist: { name: 'Socialist republic', blurb: 'Services 12% cheaper to run, tax better tolerated. Private building 18% slower.', mods: { ...base, upkeep: 0.88, invest: 0.82, taxTolerance: 3 } },
  authoritarian: { name: 'Authoritarian government', blurb: 'Crime −25%. Approval −7, migration −15%.', mods: { ...base, crime: 0.75, approval: -7, migration: 0.85 } },
  corporate: { name: 'Corporate state', blurb: 'Private building 22% faster. Approval −4.', mods: { ...base, invest: 1.22, approval: -4 } },
  military: { name: 'Military government', blurb: 'Crime −15%, upkeep −6%. Approval −5, migration −10%.', mods: { ...base, crime: 0.85, upkeep: 0.94, approval: -5, migration: 0.9 } },
};

export const CLIMATES: Record<ClimateId, { name: string; blurb: string; rain: number; fert: number; storms: number; tourism: number }> = {
  equatorial: { name: 'Equatorial', blurb: 'Deep jungle and rich soil. Heavy rain, frequent storms.', rain: 1.35, fert: 1.12, storms: 1.3, tourism: 0.95 },
  tradewind: { name: 'Trade wind', blurb: 'Steady breezes, balanced rain. The classic island climate.', rain: 1, fert: 1, storms: 1, tourism: 1.05 },
  dry: { name: 'Dry tropics', blurb: 'Bright, arid and loved by visitors. Water and crops are harder.', rain: 0.55, fert: 0.8, storms: 0.7, tourism: 1.2 },
  temperate: { name: 'Temperate oceanic', blurb: 'Pine highlands and mild summers. Few storms, fewer beachgoers.', rain: 0.95, fert: 0.96, storms: 0.5, tourism: 0.8 },
};

export const DIFFICULTY = {
  relaxed: { name: 'Relaxed', happiness: 5, treasury: 1.5, costs: 0.9, blurb: 'Cheaper works, content citizens' },
  normal: { name: 'Normal', happiness: 0, treasury: 1, costs: 1, blurb: 'The intended balance' },
  hard: { name: 'Hard', happiness: -5, treasury: 0.7, costs: 1.15, blurb: 'Dearer works, demanding citizens' },
} as const;
export const TREASURY = { lean: 0.55, standard: 1, wealthy: 2 } as const;
