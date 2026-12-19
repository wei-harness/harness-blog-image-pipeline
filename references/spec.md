# Scene spec reference (`scripts/render.mjs`)

```json
{ "slug": "blog-slug", "title": "Line one\nline two\nline three",
  "options": [ { "label": "A", "tier": "simple|medium|rich", "theme": "light|neutral|dark", "red": false, "scene": [ ...items ] } ] }
```
Run: `node scripts/render.mjs spec.json --out <dir>` (add `--only B` to re-render one option, `--svg-only` if no rasterizer). Output: `<dir>/option-X/{social-card-1200x630,blog-header-1200x400,blog-thumbnail-1280x720}.{svg,png}`, `contact-sheet.html`, and a JSON report with `warnings`. Rasterizer order: `@resvg/resvg-js` (npm), `rsvg-convert`, Chrome/Edge headless (set `CHROME_PATH` if needed), ImageMagick.

## Coordinates
Isometric grid in "units" (1 unit = 60px before auto-fit). `+x` runs right-down, `+y` runs left-down, `z` is up. The scene is auto-scaled and centred into each frame's art box, so only relative placement matters. Draw order is automatic (far to near). Keep a scene within about 6x6 units.

## Items
| `t` | fields | notes |
|---|---|---|
| `cube` | `kind`, `x`,`y`, `z`=0, `s`=1 (size), `h`=s | kinds below |
| `slab` | `x`,`y`,`z`,`w`,`d`,`h`=.14, `glass`, `red` | thin = see-through floor/plate (draw first); `h`>.3 = solid block. Gates/posts/lintels = several thin tall slabs |
| `cyl` | `x`,`y`,`z`,`r`=.6,`h`=.9,`ghost`,`bands`:[0.33,0.66],`red` | database / cache / tank; `ghost` = dashed standby |
| `link` | `from`:[x,y,z], `to`:[x,y,z], `red`, `curve` | dashed line with end dots, lay on the floor (z=0) |
| `icon` | `kind`, `at`:[x,y,z], `size`=30 | float ~1.5 units above a cube: `check`, `x`, `warning`, `cross` (missing), `sparkle` (AI/agent), `beacon`, `cursor` |
| `shield` | `x`,`y`,`z`,`w`=40 | ONLY when protection/authorization is the idea; stand it on a slab, base at least 0.6 unit inside every edge; keep `w` 40 or less |

Cube kinds and meaning: `blue-solid` normal/healthy unit; `white` outline-only/neutral; `grey` noise/disabled; `ghost` standby/planned/missing; `glow` agent/active/AI; `layers` layered/cached; `layers-filled` built/cached result; `glass` container/environment; `red` or `pink` failed/threat (red rule applies).

## Inventing shapes
If no item expresses a noun, compose it: stacked slabs (a stack/queue), a thin slab plus a tall thin slab (a panel/terminal), `cyl` (storage), `ghost` cube (a thing that should exist), three thin slabs (a gate). To add a new primitive, add a builder in `scripts/render.mjs` next to `cyl()` returning `{svg, bb}` and register it in `compile()`. Keep thin #00ADE4 outlines, flat fills (top lightest, left mid, right light), dots at vertices.

## Frame layout
Taken from the brand Figma templates and stored in `assets/` (no Figma needed at run time): `assets/harness-logo.svg` (placed at 48,541 on the social card only) and `assets/templates/grid-*.svg` (the dashed/solid blueprint grids; the social card's grid is the right-hand panel). Social card: off-white background, black title at (48,52), art over the grid panel. Header and thumbnail: art only on the themed grid (the renderer swaps the light-blue background and grid colours for `neutral`/`dark`). The social card ignores the option theme. Art boxes and title position are the `FRAMES` constant at the top of `render.mjs`. To refresh the assets after a brand update, re-export those nodes from the Blog Image Generation Figma file (`_Templates` page: `Harness logo` inside the social template, and each template's grid) and clean off the exported canvas rectangles.

## Fonts
Title font is `STK Bureau Serif` 68px, 118% line height, -3% tracking, falling back to Georgia/serif. If the brand font is not installed on the machine, the PNG uses the fallback; tell the user.

## Optional: vector hand-edits
Every output is plain SVG, so a designer can open it in Figma/Illustrator later if they want. Nothing in the pipeline needs them.
