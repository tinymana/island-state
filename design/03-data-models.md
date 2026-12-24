# Simulation data models

The authority is `src/sim/world.ts`. This page explains the shapes.

## World

| Group | Fields | Type |
|---|---|---|
| Land | height at (N+1)² corners; water, terrain, tree, fertility, ore per tile | `Float32Array`, `Uint8Array` |
| Plans | zone, road, power line, building id per tile | `Uint8Array`, `Int32Array` |
| Fields | land value, pollution, crime, traffic; education, health, police, fire, park, culture coverage | `Uint8Array`, `Float32Array` |
| Networks | road network id, power and water state per tile | `Int32Array`, `Uint8Array` |
| Things | buildings, households, the nation, monthly history, news, weather, pending decision | see below |

## Household

A structure of arrays, so 50,000 people cost little memory and iterate quickly.

| Field | Meaning |
|---|---|
| `uid` | Stable identity; the surname comes from it |
| `home`, `w1`, `w2` | Building ids: where they live and work |
| `adults`, `kids`, `elders`, `age` | Members, and the age of the head |
| `edu`, `hea`, `hap` | Schooling 0–250, health and mood 0–100 |
| `sav`, `inc`, `budget` | Savings, last month's income, this month's spending |
| `food`, `goods` | How well needs were met |

## Building

`kind` (`grow` or `civic`), footprint, `zone`, `level`, `era`, `built`, `state` (building, active, abandoned), homes and occupants, jobs and workers, and a small company account: `cash`, `rev`, `costs`, `profit`, `util`, `out`. `cond` below 100 means fire damage.

## Nation

Treasury, debt, rate and credit; taxes and department funding; wage and price index; four markets (`stock`, `price`, `prod`, `dom`, `imp`, `exp`, `spoil`, `short`); demand per zone with reasons; approval, stability and the factors behind them; utilities; tourism.

## Invariants (all tested)

| Invariant | Test |
|---|---|
| Treasury + savings + company cash + pools + foreign balance = 0 | `economy.test.ts` |
| stock after = stock before + made + imported − used − exported − spoiled | `economy.test.ts` |
| people after = people before + births + arrivals − deaths − departures | `economy.test.ts` |
| A building's residents and workers equal the households that point at it | `economy.test.ts` |
| Same seed and commands give the same nation | `save.test.ts` |
| Save, load, continue equals never stopping | `save.test.ts` |

## Command

`road`, `line`, `zone`, `civic`, `bulldoze`, `tax`, `fund`, `borrow`, `repay`, `decide`. Each returns `{ ok, cost?, n?, why? }`. New systems add commands; they do not add side doors.

## Reserved for later phases

`Party`, `Election`, `Law`, `ForeignNation`, `Treaty` and `Technology` are not in the save format. Adding them raises `SAVE_VERSION`, with a migration for version 1.
