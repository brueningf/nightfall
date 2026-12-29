# NightFall Pixel-Art Guide

This guide documents the deterministic fixed-resolution pixel-art renderer implemented in `rust/src/pixel_art.rs`.

## 1. Resolution & Aspect Ratio Budget

- **Internal canvas:** `160 × 90` pixels (`14,400` pixels, `16:9` widescreen).
- **Buffer format:** RGBA8 (`FRAME_BYTES = 160 * 90 * 4 = 57,600` bytes). Every pixel has alpha strictly equal to `255`.
- **Presentation scaling:** Rendered with `image-rendering: pixelated; image-rendering: crisp-edges;` in integer or nearest-neighbor scaling. Never apply bilinear filtering, anti-aliasing, CSS blur, or gradients over the canvas.

## 2. Fixed 16-Color Palette

Every single pixel emitted by `render_menu` and `render_fortress` maps directly through an indexed framebuffer to one of these 16 exact RGB triples:

| Index | Name | Hex | Role |
| ---: | :--- | :--- | :--- |
| 0 | `void_black` | `#07070c` | Deepest sky, gate interior, demon bodies, cracks |
| 1 | `night_indigo` | `#141422` | Night sky mid-band, mountain silhouettes, glass |
| 2 | `bastion_slate` | `#232338` | Distant horizon sky, mortar, cliff strata |
| 3 | `stone_dark` | `#3a3d56` | Primary fortress stonework, shadowed walls |
| 4 | `stone_mid` | `#5a607a` | Stone highlights, coping rims, armor, portcullis |
| 5 | `frost_silver` | `#8b9bb4` | Battlement snow caps, stars, ground crust, blades |
| 6 | `dawn_white` | `#e8eef5` | Hot core center, specular glints, brightest stars |
| 7 | `void_plum` | `#2c1428` | Horizon void tint, rift halo, demon rim edge |
| 8 | `rift_magenta` | `#7a1c4b` | Void rift core, corrupted eclipse rim, demon eyes |
| 9 | `void_pink` | `#cc33aa` | Peak void rift lightning, pulsing demon eyes |
| 10 | `blood_dark` | `#7a131c` | Warm aura outer falloff, dawn base, deep embers |
| 11 | `ember_red` | `#e03c28` | Flame edges, hero cape, `SALLY_FORTH` banner |
| 12 | `core_orange` | `#f48c25` | Incendium glow, torch flames, gate light spill |
| 13 | `core_gold` | `#ffd94a` | Core heart, eclipse rim, hero crest, victory rays |
| 14 | `hydro_green` | `#1e6b4f` | Hydroponic crops, farmer tunics, lab glow falloff |
| 15 | `arcane_cyan` | `#33d6a6` | Lab windows, shield glints, dome glass, motes |

## 3. Determinism & Math Rules

- **Zero floating point:** No `f32` or `f64` anywhere in the renderer.
- **Zero external RNG or time:** No `rand` crate and no wall-clock reads.
- **Pure integer hash:** `hash(x, y, seed) -> u32` drives stars, mountain ridges, brick highlights, cracks, sparks, and snow.
- **Byte-identical output:** Identical `(SceneInput, frame)` inputs always produce identical `57,600`-byte RGBA buffers.

## 4. Dithering Rules

Smooth gradients are prohibited. All atmospheric transitions (sky bands, frozen ground depth strata, Incendium Core halos, torch glow, eclipse coronas, and lab window light) use an **ordered 4×4 Bayer threshold matrix** (`BAYER4`, thresholds `0..=15`) evaluated with integer division:

```text
level_0_to_16 > BAYER4[y & 3][x & 3]
```

## 5. Scene Layout & Pixel Budget

### `render_fortress` (`160 × 90`)
- **Sky (`y: 0..66`):** Ordered dither sky (night indigo/plum, crimson surge on `final_stand_active`, golden dawn rays on `victory`), twinkling stars, eastern Void Rift cracks scaled by `demon_strength_int`, and the Shattered Eclipse Sun centered at `(80, 22)`.
- **Central Bastion (`x: 42..118, y: 28..66`):**
  - Flanking ramparts (`x: 49..65`, `x: 94..111`, top `y: 50`), crenellations to `y: 47`.
  - Corner watchtowers (`x: 42..50`, `x: 109..117`, top `y: 40`) with arrow slits and torches.
  - Central keep (`x: 64..96`, top `y: 34`) cradling the Incendium Core spire (`(80, 39)`).
  - Arched gate (`x: 74..86, y: 54..66`) with portcullis and warm core spill.
  - Cyan research windows (`x: 68..71`, `x: 89..92`) lit when `scientists > 0`.
- **Terraced Frozen Ground (`y: 66..90`):** Dithered frost crust transitioning into slate/indigo/void rock strata.
- **Economy Structures (Left):**
  - Hydroponic greenhouse dome centered at `(28, 66)` (`r = 9`), emerald/cyan when `farmers > 0`.
  - Mine shaft (`x: 2..15, y: 57..66`) with bobbing warm lantern when `miners > 0`.
- **Wall Damage:** When `wall_health < 70%` of `max_wall_health`, cracks and flickering ember fires (`10`, `11`, `12`, `13`) appear proportional to damage. On `game_over && !victory`, the right rampart is breached with smoke plumes and a dimmed core.

### `render_menu` (`160 × 90`)
- Full-bleed title backdrop featuring a large Shattered Eclipse Sun at `(80, 26)` (`r = 15`), twin pulsing magenta Void Rifts on left/right horizons, a ruined Bastion silhouetted on a jagged cliff with its flickering Incendium Core at `(80, 53)`, dark foreground corner ridges, and drifting snow, embers, and arcane motes.

## 6. Sprite Conventions (Strict Integer Grid)

- **Farmers** (max 5 visible): `3×4` pixels near the greenhouse dome, emerald tunic + straw hat, gentle 2-frame bob.
- **Soldiers** (max 5 visible): `3×6` pixels.
  - `STANDARD (0)`: patrolling ramparts with upright spears.
  - `MAN_THE_WALLS (1)`: tight rampart formation with glinting cyan tower shields.
  - `SALLY_FORTH (2)`: marching right outside the gate with raised blades.
- **Commander Hero** (`hero_ready`): `4×7` pixels with gold crested helm, glowing blade, and 4-frame fluttering crimson/orange cape. Stands on the central parapet or leads `SALLY_FORTH` outside the gate.
- **Void Demons** (right edge, scaled by `demon_strength_int`): horned `void_black`/`void_plum` silhouettes with blinking magenta/pink/red eyes creeping closer as strength increases.

## 7. Animation Cadence

- **Target rate:** **8 FPS stepped** (`125 ms` per `frame` increment) driven purely by the integer `frame: u32` counter.
- Sub-cycles run on integer divisors of `frame`:
  - `frame & 1`: rapid core flicker.
  - `frame & 3`: 4-frame torch flames, wall fires, banner flutter.
  - `frame / 2`: soldier stride, cape flutter, star twinkle.
  - `frame / 3`: farmer bob, demon bob, research window pulse.
  - `triangle_wave(frame, 8..16)`: smooth stepped breathing for core halos, eclipse corona, and Void Rifts.

## 8. Verification

Run the built-in unit tests inside the `rust/` crate:

```bash
cargo test pixel_art
```

Tests verify:
1. **Determinism:** identical `(input, frame)` yields byte-identical buffers.
2. **Palette purity:** every pixel in `render_menu` and `render_fortress` (across states and frames) belongs strictly to `PALETTE` with `alpha = 255`.
3. **Animation:** frame `0` and frame `5` produce distinct outputs for both entry points.
