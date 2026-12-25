<p align="center"><img src="public/art/logo.webp" width="560" alt="Island State"></p>

Build a city. Govern a nation. Shape a civilization. A nation-building strategy game by Tiny Mana Studios that runs in the browser, with no server, no account and no paid services.

![A city in the year 2000](public/art/era-2000.webp)

## Put it online

The finished site and game are already built on `main`.

**Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` → Save.** Either folder choice, `/ (root)` or `/docs`, works.

`index.html` and `play/index.html` at the root are written by the build. Edit the ones in `src/`.

A minute or two later:

- Website: `https://tinymana.github.io/island-state/`
- Game: `https://tinymana.github.io/island-state/play/`

If you add a custom domain, change the address in the `og:image` line of `src/index.html` so shared links show the picture.

## Change something

```bash
npm install
npm run dev      # play at http://localhost:5173/play/
npm test         # about four minutes; includes several simulated centuries
npm run build    # checks the code and rebuilds the site
```

Commit the rebuilt files along with your change. A test fails if you forget to rebuild.

## Where things are

| Folder | Contents |
|---|---|
| `src/sim` | The simulation. Pure TypeScript, no browser code |
| `src/render` | The WebGL2 world |
| `src/ui` | The interface |
| `src/worker`, `src/save`, `src/audio` | Background thread, saves, sound |
| `src/site`, `src/index.html` | The website |
| `tools/sprites` | Blender models for every building, vehicle and tree |
| `tests` | Automated tests |
| `design` | Game design, architecture, data models, visual system, roadmap, asset manifest |

## Controls

| | Desktop | Touch |
|---|---|---|
| Move | Drag, or W A S D | Drag |
| Zoom | Wheel | Pinch |
| Pause | Space | Pause button |
| Speed | 1, 2, 3, 4 | Speed buttons |
| Put a tool away | Right click or Esc | Inspect |

## What is and isn't here

Playable today: settling, building, households, businesses, trade, taxes, debt, storms, fires and the newspaper, from 1800 to beyond 2060. Not built yet: elections and parties, foreign nations and diplomacy, the military, railways, a technology tree. See [the roadmap](design/05-roadmap.md).
