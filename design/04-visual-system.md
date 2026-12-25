# Visual design system

The source is the supplied title art: brass lettering, a navy lacquer plate, a turquoise bay at sundown. The interface is that plate. The world is that bay at noon.

## Color

| Token | Value | Use |
|---|---|---|
| `--ink` / `--navy` | `#081427` / `#0b1b33` | Page and deepest panels |
| `--lac`, `--lac2` | `#10233f`, `#17345a` | Panels and controls |
| `--gold`, `--gold2` | `#e2a93b`, `#f6d98a` | Selection, headings, rules |
| `--parch`, `--mist` | `#f3e9d2`, `#a9bad0` | Primary and secondary text |
| `--sea`, `--coral`, `--leaf` | `#1f9e94`, `#e0714f`, `#7cc576` | Information, warning, good news |

Charts use `#c98500`, `#1f9e94`, `#d95f3f` on `#10233f`, checked for color-blind separation and contrast. Overlays that measure *how much* (people, ore, traffic, crime) darken steadily from low to high, so they also read in grayscale. Overlays that measure *good or bad* (land value, services) run from rust through pale sand to teal, a pair that color-blind players can tell apart. The inspector states the same facts in words.

## Type

| Face | Role |
|---|---|
| Marcellus | Names, headings, large figures. Its cut echoes the logo |
| Alegreya Sans | Everything a player reads or presses |
| Old Standard TT | The Island Herald, nowhere else |

Sentence case throughout. Figures are lining, and tabular in tables.

## Shape

Panels are lacquer with a thin brass line and a 3–4 px corner. Gold fill means *selected* or *the main action*, and nothing else. Icons are one drawn set on a 24 px grid with a single stroke weight. No emoji, no stock icons.

## The world

- One light and one camera angle for everything. Every object is modelled and rendered in Blender by `tools/sprites`, so proportion and shadow always agree.
- Eras are told by material: thatch, lime wash and clay tile; brick, iron and dressed stone; concrete and awnings; glass; planted terraces.
- Terrain is mixed in the shader from sand, grass, jungle, rock and ash. Water runs from pale shallows to navy, with foam at the shore.
- Lightning is a soft glow and is switched off for people who ask their device for less motion.

## Layout

| Width | Arrangement |
|---|---|
| 900 px and wider | Bar on top, reports on the right, building dock below, minimap in the corner |
| Narrower | Two-row bar, building dock and reports stacked at the bottom, panels full height |
| Under 500 px tall (a phone held sideways) | One thin bar, reports as an icon column, one-line build choices |

Map, dock and speed controls are at least 40 px on phones. Checked at every iPhone Duo shape: 382 × 580, 594 × 368, 669 × 867, 951 × 585 and 385 × 571. On touch, placing a building shows it first and asks for confirmation.

## Words

Say what happened and what to do about it. "No road within two tiles", never "Invalid placement". Numbers get units. Refusals give the reason and the price.
