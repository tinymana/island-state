# Changelog

## 0.1.1 (25 December 2026)

- **Fixed: the live site was blank.** GitHub Pages was publishing the repository root, which held source files. The site now works from the root or from `docs/`, and a test covers both.
- New layout for phones held sideways, and fixes at every iPhone Duo shape, folded and open
- A "Start the clock" button, so a paused game no longer looks frozen
- "Raise the flag" stays on screen while you set up a nation on a phone
- Approval is visible on narrow phones without scrolling
- The title and website art no longer crop the logo on squarish screens
- If the game cannot load, the page says so instead of staying blank
- Checked in WebKit, the engine iPhone browsers use

## 0.1.0 (24 December 2026)

First playable version. Covers Phase 1 of the roadmap, much of Phase 2, and the first pieces of Phases 3, 5 and 6.

### The game
- Seeded islands with coasts, rivers, a volcano, soil, ore and forest; four climates and sizes
- Nation setup: eight starting years, nine governments, flag designer, generated anthem, four openings
- Roads, avenues, bridges, power lines, five zones, 28 public works
- Buildings that develop, grow, fail, renew and are sometimes kept as heritage, across five eras
- Individually tracked households: birth, school, work, savings, mood, migration, death
- Closed-loop economy with four goods, world prices, harbors, tourism, taxes, debt and default
- Weather, hurricanes, fires, recessions, and decisions that approval remembers
- The Island Herald, with an archive
- Fourteen map overlays, inspector, charts, cabinet advice
- Save slots, autosave, export and import
- Desktop, tablet and phone layouts

### The website
- One harbor photographed at five dates, with a year slider
- What is playable and what is planned, stated separately

### Fixed during testing
- Space bar pressed the last speed button instead of pausing
- Time ran on behind the menu and the newspaper
- Open water could not be selected, so bridges could not be dragged across it
- Lightning was far too bright; it is now a soft glow, and absent with reduced motion
- Night windows were overexposed
- Phone speed buttons were too small, and the studio logo covered a menu button
- Hurricane news read "1 BUILDINGS"; the relief choice promised rebuilding it did not do

### Known limits
- Frame rate has only been checked with software rendering, not on a real graphics card
- Sound has been checked for errors, not by ear
- The autopilot used for testing saves far more money than a player is likely to
