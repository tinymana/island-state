# Technical architecture

```
 main thread                                   web worker
┌──────────────────────────────┐   commands   ┌───────────────────────────┐
│ React interface   src/ui     │ ───────────▶ │ Host           src/worker │
│ Store (one plain object)     │              │  └ Sim         src/sim    │
│ View: mirror of the map      │ ◀─────────── │     └ World (plain data)  │
│ WebGL2 renderer   src/render │    deltas    └───────────────────────────┘
│ Synthesised audio src/audio  │
│ IndexedDB saves   src/save   │        No server. No API. No account.
└──────────────────────────────┘
```

## Rules that hold everywhere

1. **`src/sim` is pure.** No DOM, no clock, no `Math.random`, no platform transcendental functions. `rng.ts` supplies the generator and its own `exp`, `log`, `pow` and `sin`, so results do not depend on the browser.
2. **The interface never changes the world.** It sends a `Command`; the simulation validates it, charges for it and says why if it refuses. The same command with `dry: true` returns the quote shown under the cursor.
3. **The renderer only reads the View.** It can drop frames, or be replaced, without touching the simulation.
4. **Placement rules are shared.** `placement.ts` runs in both threads, so the ghost under the cursor and the final decision agree.

## Why WebGL2 directly

The brief allowed PixiJS or WebGL. The world is a deformed height-field with animated water, blended ground, a day and night light model and up to thousands of depth-sorted sprites. That is five small shader programs and instanced quads. A sprite library would have added weight without removing any of that work.

## Time

`Host.step` runs about 30 times a second and advances whole simulated days: roughly 1.6 days a second at 1×, 22 at 10×. A day is the smallest tick; monthly systems are spread across the month so that no single tick is heavy:

| Day | System |
|---|---|
| every day | weather, world events, developers, fires, sampled traffic |
| 1 | births, ageing, deaths, migration |
| 4 | hiring and firing |
| 8 | the national economy (`economyMonth`) |
| 12 | utility networks and service coverage |
| 16 | land value, pollution, crime |
| 20 | household mood |
| 27 | month close: history, credit, the newspaper |

## Messages

| To the worker | Purpose |
|---|---|
| `new`, `load`, `stop` | Start, resume or end a nation |
| `preview` | Terrain only, for the setup screen |
| `speed` | 0, 1, 2, 5, 10 |
| `cmd` | Any player action, optionally as a dry run |
| `inspect`, `hist`, `save` | Questions with one reply |

| From the worker | Contents |
|---|---|
| `progress`, `ready` | Loading, then the whole map once |
| `delta` | Only the layers, buildings, routes, stats and stories that changed |
| `reply`, `error` | Answers matched by id |

If a browser blocks workers, `Link` runs the same `Host` on the main thread.

## Rendering

- **Projection:** 2:1 dimetric, 128 × 64 px per tile at zoom 1, 78.384 px per unit of height.
- **Order:** clip depth is the ground diagonal x + y. Building quads carry three columns so their depth follows the front edge of the footprint, which removes the usual isometric sorting faults without sorting anything.
- **Passes:** ground and roads, water, shadows, sprites with night lights, moving things, smoke and fire, rain and fog, overlays.
- **Night:** a second atlas holds only light. A building without power is drawn without it.
- **Movement:** vehicles drive real sampled commutes; ships appear in proportion to trade; aircraft need an airfield.

## Saves

A save is a JSON header plus raw typed arrays, format version 1 (`save.ts`). Slots, three rotating autosaves and settings live in the browser; `.island` files are the same bytes, gzipped. Loading a save and continuing gives the same nation, bit for bit, as never having stopped.

## Publishing

`npm run build` type-checks and writes the site and the game to `docs/`. It also writes `index.html` and `play/index.html` at the repository root, pointing at the same files, so GitHub Pages works with either folder setting. All paths are relative, so any address works. `docs/source.txt` holds a fingerprint of the source; a test fails if the build is stale.

## Measured

| What | Result | Where |
|---|---|---|
| One simulated day, about 20,000 people | 0.83 ms average, 6 ms worst | headless, two cloud CPU cores |
| 186 years from 1850, ending at 58,808 people | 101 s | same |
| Download to play | game 168 KB and simulation 44 KB (gzipped), sprites 2.0 MB, title art 0.5 MB | built files |

Frame rate has **not** been measured on a real graphics card; the build machine has none.
