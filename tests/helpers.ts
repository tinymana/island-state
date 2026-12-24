import { DEFAULT_CONFIG, type GameConfig } from '../src/sim/config';
import { createGame, Planner } from '../src/sim/planner';
import type { Sim } from '../src/sim/sim';
export const game = (c: Partial<GameConfig> = {}): Sim => createGame({ ...DEFAULT_CONFIG, islandSize: 'small', islands: 1, ...c });
/** Let the planner govern for a number of days. */
export function play(s: Sim, days: number, each?: (d: number) => void): Planner { const p = new Planner(s); p.adopt(); for (let d = 0; d < days; d++) { s.tick(); if (s.w.day % 30 === 0) p.month(); each?.(d); } return p; }
export const un = (s: Sim): number => (s.w.nat.lf ? 1 - s.w.nat.employed / s.w.nat.lf : 0);
