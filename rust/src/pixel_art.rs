//! Deterministic 160x90 16-color pixel-art renderer for NightFall.
//!
//! Pure integer math only: zero `f32`/`f64`, zero `rand`, zero wall-clock time.
//! Every pixel is drawn as a palette index (0..=15) into an internal framebuffer
//! and converted to exact RGBA8 with alpha = 255 on output.

pub const WIDTH: usize = 160;
pub const HEIGHT: usize = 90;
pub const PALETTE_LEN: usize = 16;
pub const FRAME_BYTES: usize = WIDTH * HEIGHT * 4;

/// Exact 16-color NightFall palette (RGB triples).
pub const PALETTE: [[u8; 3]; PALETTE_LEN] = [
    [0x07, 0x07, 0x0c], //  0: void_black   #07070c
    [0x14, 0x14, 0x22], //  1: night_indigo #141422
    [0x23, 0x23, 0x38], //  2: bastion_slate #232338
    [0x3a, 0x3d, 0x56], //  3: stone_dark   #3a3d56
    [0x5a, 0x60, 0x7a], //  4: stone_mid    #5a607a
    [0x8b, 0x9b, 0xb4], //  5: frost_silver #8b9bb4
    [0xe8, 0xee, 0xf5], //  6: dawn_white   #e8eef5
    [0x2c, 0x14, 0x28], //  7: void_plum    #2c1428
    [0x7a, 0x1c, 0x4b], //  8: rift_magenta #7a1c4b
    [0xcc, 0x33, 0xaa], //  9: void_pink    #cc33aa
    [0x7a, 0x13, 0x1c], // 10: blood_dark   #7a131c
    [0xe0, 0x3c, 0x28], // 11: ember_red    #e03c28
    [0xf4, 0x8c, 0x25], // 12: core_orange  #f48c25
    [0xff, 0xd9, 0x4a], // 13: core_gold    #ffd94a
    [0x1e, 0x6b, 0x4f], // 14: hydro_green  #1e6b4f
    [0x33, 0xd6, 0xa6], // 15: arcane_cyan  #33d6a6
];

const C_VOID: u8 = 0;
const C_INDIGO: u8 = 1;
const C_SLATE: u8 = 2;
const C_STONE_DARK: u8 = 3;
const C_STONE_MID: u8 = 4;
const C_SILVER: u8 = 5;
const C_WHITE: u8 = 6;
const C_PLUM: u8 = 7;
const C_MAGENTA: u8 = 8;
const C_PINK: u8 = 9;
const C_BLOOD: u8 = 10;
const C_RED: u8 = 11;
const C_ORANGE: u8 = 12;
const C_GOLD: u8 = 13;
const C_GREEN: u8 = 14;
const C_CYAN: u8 = 15;

/// Ordered 4x4 Bayer threshold matrix (values 0..=15).
const BAYER4: [[u8; 4]; 4] = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
];

/// Input state snapshot driving `render_fortress`.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct SceneInput {
    pub turn: u32,
    pub wall_health: u32,
    pub max_wall_health: u32,
    pub farmers: u32,
    pub miners: u32,
    pub soldiers: u32,
    pub scientists: u32,
    pub hero_ready: bool,
    pub stance: u8, // 0=STANDARD, 1=MAN_THE_WALLS, 2=SALLY_FORTH
    pub final_stand_active: bool,
    pub final_stand_turns: u32,
    pub demon_strength_int: u32,
    pub game_over: bool,
    pub victory: bool,
}

/// Pure integer hash returning a deterministic pseudo-random `u32`.
#[inline]
fn hash(x: i32, y: i32, seed: u32) -> u32 {
    let mut h = (x as u32)
        .wrapping_mul(374_761_393)
        .wrapping_add((y as u32).wrapping_mul(668_265_263))
        .wrapping_add(seed.wrapping_mul(2_246_822_519));
    h ^= h >> 13;
    h = h.wrapping_mul(1_274_126_177);
    h ^ (h >> 16)
}

#[inline]
fn bayer(x: i32, y: i32) -> u8 {
    let bx = (x & 3) as usize;
    let by = (y & 3) as usize;
    BAYER4[by][bx]
}

#[inline]
fn triangle_wave(t: u32, period: u32) -> u32 {
    let half = period / 2;
    if half == 0 {
        return 0;
    }
    let m = t % period;
    if m < half { m } else { period - m }
}

/// Indexed 160x90 canvas guaranteeing palette fidelity.
struct Canvas {
    px: [u8; WIDTH * HEIGHT],
}

impl Canvas {
    fn new(fill: u8) -> Self {
        Self {
            px: [fill & 0x0f; WIDTH * HEIGHT],
        }
    }

    #[inline]
    fn set(&mut self, x: i32, y: i32, color: u8) {
        if x >= 0 && y >= 0 && (x as usize) < WIDTH && (y as usize) < HEIGHT {
            self.px[(y as usize) * WIDTH + (x as usize)] = color & 0x0f;
        }
    }

    #[inline]
    fn set_dither(&mut self, x: i32, y: i32, color: u8, level_0_to_16: i32) {
        if level_0_to_16 <= 0 {
            return;
        }
        if level_0_to_16 >= 16 || level_0_to_16 > bayer(x, y) as i32 {
            self.set(x, y, color);
        }
    }

    fn fill_rect(&mut self, x: i32, y: i32, w: i32, h: i32, color: u8) {
        let x0 = x.max(0);
        let y0 = y.max(0);
        let x1 = (x + w).min(WIDTH as i32);
        let y1 = (y + h).min(HEIGHT as i32);
        for py in y0..y1 {
            let row = (py as usize) * WIDTH;
            for px in x0..x1 {
                self.px[row + (px as usize)] = color & 0x0f;
            }
        }
    }

    fn hline(&mut self, x0: i32, x1: i32, y: i32, color: u8) {
        let a = x0.min(x1);
        let b = x0.max(x1);
        for x in a..=b {
            self.set(x, y, color);
        }
    }

    fn vline(&mut self, x: i32, y0: i32, y1: i32, color: u8) {
        let a = y0.min(y1);
        let b = y0.max(y1);
        for y in a..=b {
            self.set(x, y, color);
        }
    }

    fn fill_circle(&mut self, cx: i32, cy: i32, r: i32, color: u8) {
        let r2 = r * r;
        for dy in -r..=r {
            for dx in -r..=r {
                if dx * dx + dy * dy <= r2 {
                    self.set(cx + dx, cy + dy, color);
                }
            }
        }
    }

    fn dither_halo(&mut self, cx: i32, cy: i32, r_inner: i32, r_outer: i32, color: u8) {
        if r_outer <= r_inner {
            return;
        }
        let inner2 = r_inner * r_inner;
        let outer2 = r_outer * r_outer;
        let span = outer2 - inner2;
        for dy in -r_outer..=r_outer {
            let y = cy + dy;
            if y < 0 || y >= HEIGHT as i32 {
                continue;
            }
            for dx in -r_outer..=r_outer {
                let x = cx + dx;
                if x < 0 || x >= WIDTH as i32 {
                    continue;
                }
                let d2 = dx * dx + dy * dy;
                if d2 <= outer2 {
                    let level = if d2 <= inner2 {
                        16
                    } else {
                        ((outer2 - d2) * 16) / span
                    };
                    self.set_dither(x, y, color, level);
                }
            }
        }
    }

    fn flush_rgba(&self, out_rgba: &mut [u8; FRAME_BYTES]) {
        for (i, &idx) in self.px.iter().enumerate() {
            let rgb = PALETTE[(idx & 0x0f) as usize];
            let o = i * 4;
            out_rgba[o] = rgb[0];
            out_rgba[o + 1] = rgb[1];
            out_rgba[o + 2] = rgb[2];
            out_rgba[o + 3] = 255;
        }
    }
}

/// Draw a stepped night/void sky with ordered Bayer dithering and twinkling stars.
fn draw_sky_and_stars(
    c: &mut Canvas,
    frame: u32,
    horizon_y: i32,
    final_stand: bool,
    victory: bool,
    seed: u32,
) {
    for y in 0..horizon_y {
        for x in 0..WIDTH as i32 {
            let col = if victory {
                if y < 12 {
                    if ((y * 16) / 12) > bayer(x, y) as i32 {
                        C_SLATE
                    } else {
                        C_INDIGO
                    }
                } else if y < 26 {
                    if (((y - 12) * 16) / 14) > bayer(x, y) as i32 {
                        C_BLOOD
                    } else {
                        C_SLATE
                    }
                } else if y < 44 {
                    if (((y - 26) * 16) / 18) > bayer(x, y) as i32 {
                        C_ORANGE
                    } else {
                        C_BLOOD
                    }
                } else if (((y - 44) * 16) / (horizon_y - 44).max(1)) > bayer(x, y) as i32 {
                    C_GOLD
                } else {
                    C_ORANGE
                }
            } else if final_stand {
                if y < 14 {
                    if ((y * 16) / 14) > bayer(x, y) as i32 {
                        C_INDIGO
                    } else {
                        C_VOID
                    }
                } else if y < 34 {
                    if (((y - 14) * 16) / 20) > bayer(x, y) as i32 {
                        C_PLUM
                    } else {
                        C_INDIGO
                    }
                } else if (((y - 34) * 16) / (horizon_y - 34).max(1)) > bayer(x, y) as i32 {
                    C_BLOOD
                } else {
                    C_PLUM
                }
            } else if y < 16 {
                if ((y * 16) / 16) > bayer(x, y) as i32 {
                    C_INDIGO
                } else {
                    C_VOID
                }
            } else if y < 40 {
                if (((y - 16) * 16) / 24) > bayer(x, y) as i32 {
                    C_SLATE
                } else {
                    C_INDIGO
                }
            } else if (((y - 40) * 16) / (horizon_y - 40).max(1)) > bayer(x, y) as i32 {
                C_PLUM
            } else {
                C_INDIGO
            };
            c.set(x, y, col);
        }
    }

    // Golden diagonal dawn rays behind the keep on victory.
    if victory {
        let cx = 80;
        let cy = 34;
        let phase = ((frame / 3) % 8) as i32;
        for y in 0..horizon_y {
            for x in 0..WIDTH as i32 {
                let dx = x - cx;
                let dy = (cy - y).max(1);
                if y < cy + 8 {
                    let ray_idx = (dx * 5) / dy.max(6);
                    if ((ray_idx + phase) & 1) == 0 && (x + y) & 1 == 0 {
                        let d2 = dx * dx + (y - cy) * (y - cy);
                        if d2 < 70 * 70 && bayer(x, y) < 10 {
                            c.set(x, y, if d2 < 34 * 34 { C_GOLD } else { C_ORANGE });
                        }
                    }
                }
            }
        }
    }

    // Deterministic twinkling stars.
    let star_count = if victory { 18 } else { 52 };
    for i in 0..star_count {
        let sx = (hash(i, 11, seed) % (WIDTH as u32)) as i32;
        let sy = (hash(i, 23, seed) % (horizon_y.saturating_sub(14).max(1) as u32)) as i32 + 1;
        let phase = hash(i, 37, seed) % 16;
        let twinkle = ((frame / 2) + phase) % 16;
        let base_bright = hash(i, 53, seed) % 5;
        let col = if twinkle == 0 {
            C_WHITE
        } else if twinkle == 1 || base_bright == 0 {
            if base_bright == 0 && !victory && (i % 6 == 0) {
                C_CYAN
            } else {
                C_SILVER
            }
        } else if base_bright <= 2 {
            C_STONE_MID
        } else {
            continue;
        };
        c.set(sx, sy, col);
        if twinkle == 0 && i % 5 == 0 {
            c.set(sx - 1, sy, C_STONE_MID);
            c.set(sx + 1, sy, C_STONE_MID);
            c.set(sx, sy - 1, C_STONE_MID);
            c.set(sx, sy + 1, C_STONE_MID);
        }
    }
}

/// Draw pulsing magenta/pink Void Rift cracks in the sky.
fn draw_void_rift(
    c: &mut Canvas,
    start_x: i32,
    start_y: i32,
    length: i32,
    dir: i32,
    frame: u32,
    intensity: u32,
    seed: u32,
) {
    let pulse = triangle_wave(frame + (seed % 7), 16);
    let mut x = start_x;
    let mut y = start_y;
    let bright = pulse >= 5 || intensity >= 3;
    let core_col = if pulse >= 6 && intensity >= 2 {
        C_WHITE
    } else if bright {
        C_PINK
    } else {
        C_MAGENTA
    };
    let halo_col = if bright { C_MAGENTA } else { C_PLUM };

    for step in 0..length {
        c.set(x, y, core_col);
        c.set(x - 1, y, halo_col);
        c.set(x + 1, y, halo_col);
        if step % 3 == 0 {
            c.set(x, y + 1, halo_col);
            c.set(x, y - 1, halo_col);
        }
        // Subtle glow scatter around stronger rifts.
        if intensity >= 2 && step % 2 == 0 {
            if bayer(x + 2, y) < (intensity.min(6) * 2) as u8 {
                c.set(x + 2, y, C_PLUM);
            }
            if bayer(x - 2, y) < (intensity.min(6) * 2) as u8 {
                c.set(x - 2, y, C_PLUM);
            }
        }
        // Branch fork on stronger rifts.
        if step == length / 2 && intensity >= 2 {
            let mut bx = x;
            let mut by = y;
            for b in 0..(length / 3).max(4) {
                bx -= dir;
                by += if (b + step) & 1 == 0 { 1 } else { 0 };
                c.set(bx, by, if b < 2 { core_col } else { C_MAGENTA });
                c.set(bx, by + 1, C_PLUM);
            }
        }

        let r = hash(step, start_y, seed) % 10;
        if r < 4 {
            x += dir;
        } else if r == 4 {
            x -= dir;
        }
        y += 1;
    }
}

/// Draw the distant jagged mountain range behind the fortress.
fn draw_mountains(c: &mut Canvas, base_y: i32, victory: bool, seed: u32) {
    let mut h = 8i32;
    for x in 0..WIDTH as i32 {
        let step = hash(x / 3, 7, seed) % 5;
        if step == 0 {
            h += 2;
        } else if step == 1 {
            h += 1;
        } else if step == 2 {
            h -= 1;
        } else if step == 3 {
            h -= 2;
        }
        // Keep central valley slightly framed.
        let max_h = if x > 55 && x < 105 { 13 } else { 19 };
        h = h.clamp(5, max_h);
        let ridge_y = base_y - h;
        let rim = if victory {
            C_ORANGE
        } else if x > 112 {
            C_PLUM
        } else {
            C_STONE_DARK
        };
        c.set(x, ridge_y, rim);
        for y in (ridge_y + 1)..base_y {
            let col = if y == ridge_y + 1 && !victory && (x & 1 == 0) {
                C_SLATE
            } else if victory {
                C_BLOOD
            } else {
                C_INDIGO
            };
            c.set(x, y, col);
        }
    }
}

/// Draw the Shattered Eclipse Sun halo in the sky.
fn draw_eclipse(
    c: &mut Canvas,
    cx: i32,
    cy: i32,
    r: i32,
    frame: u32,
    defeated: bool,
    victory: bool,
    final_stand: bool,
) {
    let pulse = (triangle_wave(frame, 12) % 3) as i32;
    let outer = r + 5 + pulse;
    if defeated {
        c.dither_halo(cx, cy, r, outer, C_PLUM);
        c.dither_halo(cx, cy, r - 1, r + 3, C_MAGENTA);
    } else if victory {
        c.dither_halo(cx, cy, r, outer + 4, C_ORANGE);
        c.dither_halo(cx, cy, r, r + 4, C_GOLD);
    } else if final_stand {
        c.dither_halo(cx, cy, r, outer + 3, C_RED);
        c.dither_halo(cx, cy, r, r + 4, C_ORANGE);
        c.dither_halo(cx, cy, r, r + 2, C_GOLD);
    } else {
        c.dither_halo(cx, cy, r, outer, C_BLOOD);
        c.dither_halo(cx, cy, r, r + 3, C_ORANGE);
    }

    // Crisp rim ring.
    let r2_hi = (r + 1) * (r + 1);
    let r2_lo = (r - 1) * (r - 1);
    for dy in -(r + 1)..=(r + 1) {
        for dx in -(r + 1)..=(r + 1) {
            let d2 = dx * dx + dy * dy;
            if d2 <= r2_hi && d2 >= r2_lo {
                let rim_col = if defeated {
                    if dy < 0 { C_PINK } else { C_MAGENTA }
                } else if victory {
                    if dy <= 2 { C_WHITE } else { C_GOLD }
                } else if dy < -2 {
                    C_GOLD
                } else if dy < 3 {
                    C_ORANGE
                } else {
                    C_RED
                };
                c.set(cx + dx, cy + dy, rim_col);
            }
        }
    }

    // Dark eclipsed core moon (slightly offset for crescent flare).
    c.fill_circle(cx, cy + 1, r - 1, if victory { C_GOLD } else { C_VOID });
    if !victory && !defeated {
        // Subtle inner rim glint.
        c.set(cx - 2, cy - r + 2, C_WHITE);
        c.set(cx - 1, cy - r + 2, C_WHITE);
        c.set(cx, cy - r + 2, C_GOLD);
    }

    // Shattered floating arc shards around the eclipse.
    let bob = if (frame / 4) & 1 == 0 { 0 } else { -1 };
    let shard_col = if defeated { C_MAGENTA } else { C_GOLD };
    let shard_edge = if defeated { C_PLUM } else { C_ORANGE };
    // Upper-left shard
    c.set(cx - r - 3, cy - 5 + bob, shard_col);
    c.set(cx - r - 4, cy - 4 + bob, shard_edge);
    c.set(cx - r - 3, cy - 4 + bob, shard_col);
    // Upper-right shard
    c.set(cx + r + 3, cy - 6 - bob, shard_col);
    c.set(cx + r + 4, cy - 5 - bob, shard_edge);
    // Bottom-right splinter
    c.set(cx + r + 2, cy + 4 + bob, shard_edge);
    c.set(cx + r + 3, cy + 5 + bob, shard_col);
}

/// Draw a 4-frame animated torch brazier.
fn draw_torch(c: &mut Canvas, x: i32, y: i32, frame: u32, lit: bool) {
    // Iron bowl
    c.set(x - 1, y, C_STONE_MID);
    c.set(x, y, C_STONE_DARK);
    c.set(x + 1, y, C_STONE_MID);
    c.set(x, y + 1, C_STONE_DARK);
    if !lit {
        return;
    }
    let f = (frame + (x as u32)) & 3;
    c.dither_halo(x, y - 1, 1, 5, C_BLOOD);
    c.set(x, y - 1, C_ORANGE);
    c.set(x, y - 2, C_GOLD);
    match f {
        0 => {
            c.set(x - 1, y - 1, C_RED);
            c.set(x + 1, y - 1, C_ORANGE);
            c.set(x, y - 3, C_RED);
        }
        1 => {
            c.set(x - 1, y - 1, C_ORANGE);
            c.set(x + 1, y - 2, C_RED);
            c.set(x, y - 3, C_GOLD);
        }
        2 => {
            c.set(x - 1, y - 2, C_RED);
            c.set(x + 1, y - 1, C_ORANGE);
            c.set(x, y - 3, C_WHITE);
        }
        _ => {
            c.set(x - 1, y - 1, C_RED);
            c.set(x + 1, y - 1, C_RED);
            c.set(x, y - 3, C_ORANGE);
        }
    }
}

/// Draw a flickering damage ember fire on a breached/damaged wall section.
fn draw_wall_fire(c: &mut Canvas, x: i32, y: i32, height: i32, frame: u32, seed: u32) {
    let f = (frame + seed) & 3;
    c.dither_halo(x, y - 1, 1, 4 + height, C_BLOOD);
    for dy in 0..height {
        let sway = if ((f as i32 + dy) & 3) == 0 {
            1
        } else if ((f as i32 + dy) & 3) == 2 {
            -1
        } else {
            0
        };
        let col = match dy {
            0 => C_GOLD,
            1 => C_ORANGE,
            2 => C_RED,
            _ => C_BLOOD,
        };
        c.set(x + sway, y - dy, col);
        if dy < height / 2 {
            c.set(x - 1, y - dy, if dy == 0 { C_ORANGE } else { C_RED });
            c.set(x + 1, y - dy, if dy == 0 { C_ORANGE } else { C_RED });
        }
    }
}

/// Draw a waving pennant flag mounted at pole `(x, top_y)`.
fn draw_banner(c: &mut Canvas, x: i32, top_y: i32, pole_h: i32, frame: u32, color_a: u8, color_b: u8) {
    c.vline(x, top_y, top_y + pole_h, C_STONE_MID);
    c.set(x, top_y - 1, C_GOLD);
    let f = ((frame / 2) + (x as u32)) & 3;
    let tip_dy: i32 = match f {
        0 => 0,
        1 => 1,
        2 => 0,
        _ => -1,
    };
    for dx in 1..=6 {
        let wy = top_y + if dx >= 4 { tip_dy } else { 0 };
        let col = if dx <= 2 { color_a } else { color_b };
        c.set(x + dx, wy, col);
        if dx <= 5 {
            c.set(x + dx, wy + 1, if dx <= 3 { color_a } else { color_b });
        }
        if dx <= 3 {
            c.set(x + dx, wy + 2, color_a);
        }
    }
}

/// Draw a stone wall block with staggered brick mortar pattern.
fn draw_stone_rect(
    c: &mut Canvas,
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    base: u8,
    mortar: u8,
    hi: u8,
) {
    c.fill_rect(x, y, w, h, base);
    for py in y..(y + h) {
        let row_i = py - y;
        if row_i % 3 == 0 {
            c.hline(x, x + w - 1, py, mortar);
        } else {
            let offset = if (row_i / 3) & 1 == 0 { 0 } else { 2 };
            for px in x..(x + w) {
                if (px - x + offset) % 5 == 0 {
                    c.set(px, py, mortar);
                } else if row_i % 3 == 1 && (px - x + offset) % 5 == 1 && (hash(px, py, 91) % 3 == 0) {
                    c.set(px, py, hi);
                }
            }
        }
    }
}

/// Draw a tiny 3x4 farmer sprite with a 2-frame bob.
fn draw_farmer_sprite(c: &mut Canvas, x: i32, ground_y: i32, frame: u32, idx: u32) {
    let bob = if ((frame / 3) + idx) & 1 == 0 { 0 } else { -1 };
    let y = ground_y - 1 + bob;
    // Head / straw hat
    c.set(x, y - 3, C_SILVER);
    c.set(x - 1, y - 3, C_GOLD);
    c.set(x + 1, y - 3, C_GOLD);
    // Emerald tunic
    c.set(x, y - 2, C_GREEN);
    c.set(x - 1, y - 1, C_GREEN);
    c.set(x, y - 1, C_CYAN);
    // Tool / legs
    c.set(x, y, C_STONE_MID);
    c.set(x + 1, y - 1, C_STONE_MID);
}

/// Draw a tiny soldier sprite on ramparts or marching outside the gate.
fn draw_soldier_sprite(
    c: &mut Canvas,
    x: i32,
    ground_y: i32,
    frame: u32,
    stance: u8,
    idx: u32,
) {
    let stride = ((frame / 2) + idx) & 1;
    let y = ground_y - 1;
    // Helmet
    c.set(x, y - 4, C_SILVER);
    c.set(x, y - 3, C_WHITE);
    // Torso armor
    c.set(x, y - 2, C_STONE_MID);
    c.set(x, y - 1, C_STONE_DARK);
    // Legs
    if stance == 2 && stride == 1 {
        c.set(x - 1, y, C_STONE_MID);
        c.set(x + 1, y, C_STONE_MID);
    } else {
        c.set(x, y, C_STONE_MID);
    }
    // Shield / weapon by stance
    match stance {
        1 => {
            // MAN_THE_WALLS: bright cyan tower shield with periodic glint.
            let glint = ((frame + idx * 2) % 8) < 2;
            c.set(x + 1, y - 3, if glint { C_WHITE } else { C_CYAN });
            c.set(x + 1, y - 2, C_CYAN);
            c.set(x + 1, y - 1, C_GREEN);
            c.vline(x - 1, y - 5, y - 1, C_SILVER);
        }
        2 => {
            // SALLY_FORTH: raised sword charging right.
            c.set(x + 1, y - 2, C_ORANGE);
            c.set(x + 2, y - 3, C_SILVER);
            c.set(x + 2, y - 4, if stride == 0 { C_WHITE } else { C_GOLD });
        }
        _ => {
            // STANDARD: upright spear.
            c.vline(x + 1, y - 5, y - 1, C_STONE_MID);
            c.set(x + 1, y - 5, C_SILVER);
        }
    }
}

/// Draw the Commander Hero sprite with gold crest and fluttering cape.
fn draw_hero_sprite(c: &mut Canvas, x: i32, ground_y: i32, frame: u32, facing_right: bool) {
    let dir: i32 = if facing_right { 1 } else { -1 };
    let y = ground_y - 1;
    let flutter = ((frame / 2) & 3) as i32;
    let cape_dx = -dir;
    // Fluttering crimson/orange cape
    c.set(x + cape_dx, y - 4, C_RED);
    c.set(x + cape_dx, y - 3, C_RED);
    c.set(x + cape_dx * 2, y - 3 + (flutter & 1), C_ORANGE);
    c.set(x + cape_dx * 2, y - 2 + (flutter & 1), C_RED);
    c.set(x + cape_dx * 3, y - 1 - (if flutter == 2 { 1 } else { 0 }), C_BLOOD);

    // Gold crested helm
    c.set(x, y - 6, C_GOLD);
    c.set(x - dir, y - 6, C_ORANGE);
    c.set(x, y - 5, C_WHITE);
    // Bright armor
    c.set(x, y - 4, C_SILVER);
    c.set(x, y - 3, C_GOLD);
    c.set(x, y - 2, C_SILVER);
    // Legs
    c.set(x - 1, y, C_STONE_MID);
    c.set(x + 1, y, C_STONE_MID);
    c.set(x, y - 1, C_STONE_DARK);
    // Glowing Incendium blade
    c.set(x + dir, y - 3, C_GOLD);
    c.set(x + dir * 2, y - 4, C_ORANGE);
    c.set(x + dir * 2, y - 5, C_GOLD);
    c.set(x + dir * 2, y - 6, C_WHITE);
}

/// Draw approaching Void Demon shadow silhouettes & glowing eyes from the right edge.
fn draw_void_demons(c: &mut Canvas, ground_y: i32, frame: u32, strength: u32, game_over: bool) {
    let count = if game_over {
        7
    } else if strength == 0 {
        1
    } else {
        (strength / 2 + 1).min(7)
    };
    let creep = ((strength.min(16)) as i32) + if game_over { 12 } else { 0 };
    for i in 0..count {
        let base_x = 156 - (i as i32 * 5) - creep / 2;
        let x = base_x.clamp(112, 157);
        let h = 6 + ((hash(i as i32, 17, 42) % 6) as i32);
        let bob = if ((frame / 3) + i) & 1 == 0 { 0 } else { -1 };
        let top = ground_y - h + bob;

        // Shadowy horned silhouette
        for dy in 0..h {
            let w = if dy == 0 { 1 } else if dy < 3 { 2 } else { 3 };
            for dx in -w..=w {
                let col = if dx == -w || dy == 0 {
                    C_PLUM
                } else {
                    C_VOID
                };
                c.set(x + dx, top + dy, col);
            }
        }
        // Horns
        c.set(x - 2, top - 1, C_PLUM);
        c.set(x + 2, top - 1, C_PLUM);
        c.set(x - 2, top - 2, C_MAGENTA);

        // Pulsing void eyes
        let blink = ((frame + i * 3) % 12) == 0;
        if !blink {
            let eye_col = if (frame + i) & 3 == 0 {
                C_PINK
            } else if i % 3 == 0 {
                C_RED
            } else {
                C_MAGENTA
            };
            c.set(x - 1, top + 2, eye_col);
            c.set(x + 1, top + 2, eye_col);
        }
    }
}

/// Draw drifting snow/frost, rising core sparks, and optional arcane motes.
fn draw_particles(
    c: &mut Canvas,
    frame: u32,
    core_x: i32,
    core_y: i32,
    victory: bool,
    defeated: bool,
    has_science: bool,
    seed: u32,
) {
    // Drifting frost / snow pixels
    let snow_count = if victory { 14 } else { 26 };
    for i in 0..snow_count {
        let sx0 = hash(i, 101, seed) % (WIDTH as u32);
        let sy0 = hash(i, 107, seed) % 72;
        let speed = 1 + (i as u32 % 2);
        let x = ((sx0 + frame * speed) % (WIDTH as u32)) as i32;
        let y = ((sy0 + frame) % 72) as i32;
        let col = if victory {
            C_GOLD
        } else if i % 3 == 0 {
            C_WHITE
        } else {
            C_SILVER
        };
        c.set(x, y, col);
    }

    // Rising Incendium sparks around the core
    let spark_count = if defeated { 8 } else if victory { 22 } else { 16 };
    for i in 0..spark_count {
        let ox = (hash(i, 211, seed) % 24) as i32 - 12;
        let life = (frame + (hash(i, 223, seed) % 20)) % 20;
        let sway = ((triangle_wave(frame + i as u32, 8)) as i32) - 2;
        let x = core_x + ox + sway / 2;
        let y = core_y - (life as i32) * 2;
        if y >= 2 && y < HEIGHT as i32 {
            let col = if defeated {
                if life < 6 { C_RED } else { C_BLOOD }
            } else if life < 5 {
                C_WHITE
            } else if life < 11 {
                C_GOLD
            } else if life < 16 {
                C_ORANGE
            } else {
                C_RED
            };
            c.set(x, y, col);
        }
    }

    // Subtle rising cyan research motes when scientists are active.
    if has_science && !defeated {
        for i in 0..6 {
            let side = if i & 1 == 0 { 69 } else { 90 };
            let life = (frame + i as u32 * 3) % 14;
            let x = side + ((i & 2) - 1);
            let y = 44 - life as i32;
            c.set(x, y, if life < 5 { C_WHITE } else { C_CYAN });
        }
    }
}

/// Render the main animated in-game Bastion scene (`160x90`, strict 16-color RGBA).
pub fn render_fortress(input: &SceneInput, frame: u32, out_rgba: &mut [u8; FRAME_BYTES]) {
    let mut c = Canvas::new(C_VOID);
    let ground_y: i32 = 66;
    let defeated = input.game_over && !input.victory;
    let max_hp = input.max_wall_health.max(1);
    let hp_clamped = input.wall_health.min(max_hp);
    let damage_pct = ((max_hp - hp_clamped) * 100) / max_hp;
    let damaged = input.wall_health * 10 < max_hp * 7;

    // 1. Sky, stars, and victory dawn rays.
    draw_sky_and_stars(&mut c, frame, ground_y, input.final_stand_active, input.victory, 0xA511);

    // 2. Distant Void Rifts in eastern sky.
    if !input.victory {
        let rift_power = (input.demon_strength_int / 2).clamp(1, 6);
        draw_void_rift(&mut c, 134, 6, 26, 1, frame, rift_power, 0x1337);
        if input.demon_strength_int >= 4 || defeated {
            draw_void_rift(&mut c, 148, 12, 22, -1, frame + 3, rift_power, 0x4242);
        }
        if input.demon_strength_int >= 8 || defeated {
            draw_void_rift(&mut c, 122, 16, 18, 1, frame + 6, rift_power, 0x9001);
        }
    }

    // 3. Shattered Eclipse Sun centered above the keep.
    draw_eclipse(
        &mut c,
        80,
        22,
        10,
        frame,
        defeated,
        input.victory,
        input.final_stand_active,
    );

    // 4. Distant mountain silhouette.
    draw_mountains(&mut c, ground_y, input.victory, 0x7777);

    // 5. Incendium Core background aura & Final Stand pillar.
    let core_x = 80;
    let core_y = 39;
    let pulse = triangle_wave(frame, 8) as i32;
    if defeated {
        c.dither_halo(core_x, core_y, 3, 12, C_BLOOD);
    } else if input.final_stand_active {
        // Blazing vertical beam shooting through the eclipse sun.
        c.dither_halo(core_x, core_y, 6, 26 + pulse, C_BLOOD);
        c.dither_halo(core_x, core_y, 4, 18 + pulse, C_ORANGE);
        c.dither_halo(core_x, core_y, 2, 11 + pulse, C_GOLD);
        for y in 0..42 {
            let half_w = 2 + (pulse & 1);
            for dx in -half_w..=half_w {
                let col = if dx.abs() <= 1 {
                    if (y + frame as i32) & 1 == 0 { C_WHITE } else { C_GOLD }
                } else {
                    C_ORANGE
                };
                c.set(core_x + dx, y, col);
            }
        }
    } else if input.victory {
        c.dither_halo(core_x, core_y, 7, 28 + pulse, C_ORANGE);
        c.dither_halo(core_x, core_y, 4, 18 + pulse, C_GOLD);
    } else {
        c.dither_halo(core_x, core_y, 5, 22 + pulse, C_BLOOD);
        c.dither_halo(core_x, core_y, 3, 14 + pulse, C_ORANGE);
        c.dither_halo(core_x, core_y, 2, 8 + (pulse / 2), C_GOLD);
    }

    // 6. Fortress Silhouette: outer ramparts, corner towers, central keep.
    // Left & right rampart walls (x: 49..65, x: 95..111, y: 50..66)
    draw_stone_rect(&mut c, 49, 50, 17, 16, C_STONE_DARK, C_SLATE, C_STONE_MID);
    draw_stone_rect(&mut c, 94, 50, 17, 16, C_STONE_DARK, C_SLATE, C_STONE_MID);
    // Rampart crenellations
    for x in (49..65).step_by(4) {
        c.fill_rect(x, 47, 2, 3, C_STONE_DARK);
        c.hline(x, x + 1, 47, C_SILVER);
    }
    for x in (95..111).step_by(4) {
        c.fill_rect(x, 47, 2, 3, C_STONE_DARK);
        c.hline(x, x + 1, 47, C_SILVER);
    }
    c.hline(49, 65, 50, C_STONE_MID);
    c.hline(94, 110, 50, C_STONE_MID);

    // Corner watchtowers (left x: 42..50, right x: 110..118, y: 40..66)
    draw_stone_rect(&mut c, 42, 40, 9, 26, C_SLATE, C_INDIGO, C_STONE_DARK);
    draw_stone_rect(&mut c, 109, 40, 9, 26, C_SLATE, C_INDIGO, C_STONE_DARK);
    for bx in [42, 46, 49, 109, 113, 116] {
        c.fill_rect(bx, 37, 2, 3, C_STONE_DARK);
        c.hline(bx, bx + 1, 37, C_SILVER);
    }
    // Warm inner-edge rim light from the Incendium Core
    c.vline(50, 41, 65, C_STONE_MID);
    c.vline(109, 41, 65, C_STONE_MID);
    // Arrow slits
    c.vline(46, 45, 48, C_VOID);
    c.vline(113, 45, 48, C_VOID);
    c.vline(46, 55, 58, C_VOID);
    c.vline(113, 55, 58, C_VOID);

    // Central Keep (x: 64..96, y: 34..66)
    draw_stone_rect(&mut c, 64, 34, 32, 32, C_STONE_DARK, C_SLATE, C_STONE_MID);
    // Stepped keep shoulders
    draw_stone_rect(&mut c, 60, 42, 5, 24, C_SLATE, C_INDIGO, C_STONE_DARK);
    draw_stone_rect(&mut c, 95, 42, 5, 24, C_SLATE, C_INDIGO, C_STONE_DARK);
    // Keep top battlements
    for x in (64..96).step_by(4) {
        if x >= 74 && x <= 84 {
            continue; // Opening for central spire
        }
        c.fill_rect(x, 31, 2, 3, C_STONE_DARK);
        c.hline(x, x + 1, 31, C_SILVER);
    }

    // Tall central Incendium spire cradling the glowing core crystal
    draw_stone_rect(&mut c, 73, 30, 3, 18, C_SLATE, C_INDIGO, C_STONE_MID);
    draw_stone_rect(&mut c, 84, 30, 3, 18, C_SLATE, C_INDIGO, C_STONE_MID);
    c.fill_rect(72, 28, 3, 2, C_STONE_MID);
    c.fill_rect(85, 28, 3, 2, C_STONE_MID);
    c.hline(73, 86, 47, C_STONE_MID);
    // Spire inner glow chamber
    c.fill_rect(76, 33, 8, 13, C_VOID);
    if defeated {
        c.fill_rect(78, 38, 4, 6, C_BLOOD);
        c.set(79, 40, C_RED);
        c.set(80, 41, C_ORANGE);
    } else {
        let flick = (frame & 1) as i32;
        c.fill_rect(77, 35 + flick, 6, 9 - flick, C_ORANGE);
        c.fill_rect(78, 36 + flick, 4, 7 - flick, C_GOLD);
        c.fill_rect(79, 37, 2, 4, C_WHITE);
    }

    // Glowing cyan research windows when scientists > 0
    let lab_lit = input.scientists > 0 && !defeated;
    let lab_pulse = if ((frame / 3) & 1) == 0 { C_CYAN } else { C_WHITE };
    for wx in [68, 89] {
        c.fill_rect(wx, 40, 3, 5, if lab_lit { C_CYAN } else { C_INDIGO });
        if lab_lit {
            c.set(wx + 1, 41, lab_pulse);
            c.set(wx + 1, 42, C_WHITE);
            c.dither_halo(wx + 1, 42, 1, 5, C_GREEN);
        }
        c.hline(wx - 1, wx + 3, 45, C_STONE_MID);
    }

    // Arched Main Gate (x: 74..86, y: 54..66)
    c.fill_rect(74, 56, 12, 10, C_VOID);
    c.hline(75, 84, 55, C_VOID);
    c.hline(77, 82, 54, C_VOID);
    // Stone arch trim
    c.hline(76, 83, 53, C_STONE_MID);
    c.set(74, 54, C_STONE_MID);
    c.set(75, 54, C_STONE_MID);
    c.set(84, 54, C_STONE_MID);
    c.set(85, 54, C_STONE_MID);
    // Portcullis bars
    for gx in [76, 78, 80, 82, 84] {
        c.vline(gx, 56, 65, C_STONE_DARK);
    }
    for gy in [58, 61, 64] {
        c.hline(74, 85, gy, C_SLATE);
    }
    // Warm core light spilling out behind portcullis
    if !defeated {
        c.fill_rect(77, 57, 6, 4, if input.final_stand_active { C_ORANGE } else { C_BLOOD });
        c.set(79, 59, C_GOLD);
        c.set(80, 59, C_ORANGE);
    }

    // Waving banners on the keep shoulders
    let (ban_a, ban_b) = match input.stance {
        1 => (C_CYAN, C_GREEN),
        2 => (C_RED, C_ORANGE),
        _ => (C_GOLD, C_RED),
    };
    if !defeated {
        draw_banner(&mut c, 66, 22, 12, frame, ban_a, ban_b);
        draw_banner(&mut c, 94, 22, 12, frame + 2, ban_a, ban_b);
    } else {
        // Broken mast on defeat
        c.vline(66, 27, 34, C_STONE_DARK);
        c.set(67, 29, C_BLOOD);
    }

    // Torch braziers on towers and flanking the gate
    let torches_lit = !defeated;
    draw_torch(&mut c, 46, 39, frame, torches_lit);
    draw_torch(&mut c, 113, 39, frame + 2, torches_lit);
    draw_torch(&mut c, 71, 56, frame + 1, torches_lit);
    draw_torch(&mut c, 89, 56, frame + 3, torches_lit);

    // 7. Wall damage cracks & flickering ember fires (<70% health or defeated).
    if damaged || defeated {
        let crack_count = if defeated {
            12
        } else {
            (damage_pct / 10).clamp(2, 9) as i32
        };
        for i in 0..crack_count {
            let side = if i & 1 == 0 { 52 } else { 96 };
            let cx = side + (hash(i, 31, 0xBEEF) % 14) as i32;
            let cy = 50 + (hash(i, 41, 0xBEEF) % 8) as i32;
            c.set(cx, cy, C_VOID);
            c.set(cx + 1, cy + 1, C_VOID);
            c.set(cx, cy + 2, C_VOID);
            c.set(cx - 1, cy + 3, C_VOID);
            c.set(cx + 1, cy, C_SLATE);
            if i < 6 {
                let fh = if defeated { 5 } else { (damage_pct / 20).clamp(2, 5) as i32 };
                draw_wall_fire(&mut c, cx, cy, fh, frame, i as u32 * 5);
            }
        }
        // Knocked-out breach on the right rampart when defeated.
        if defeated {
            c.fill_rect(101, 47, 7, 10, C_VOID);
            c.fill_rect(102, 57, 5, 3, C_INDIGO);
            draw_wall_fire(&mut c, 103, 56, 5, frame, 17);
            draw_wall_fire(&mut c, 54, 49, 4, frame + 2, 9);
            // Rising dark smoke plumes
            for i in 0..10 {
                let sx = 100 + ((i * 3) % 14) - ((frame / 3) as i32 % 4);
                let sy = 44 - ((frame + i as u32 * 4) % 24) as i32;
                c.set(sx, sy, if i & 1 == 0 { C_INDIGO } else { C_SLATE });
                c.set(sx + 1, sy, C_VOID);
            }
        }
    }

    // 8. Terraced Frozen Ground (y: 66..90).
    for y in ground_y..HEIGHT as i32 {
        for x in 0..WIDTH as i32 {
            let depth = y - ground_y;
            let col = if depth == 0 {
                if (x >= 72 && x <= 88) && !defeated {
                    C_ORANGE
                } else if (x >= 16 && x <= 38) && input.farmers > 0 {
                    C_CYAN
                } else if bayer(x, y) < 12 {
                    C_SILVER
                } else {
                    C_STONE_MID
                }
            } else if depth == 1 {
                if bayer(x, y) < 9 { C_STONE_MID } else { C_STONE_DARK }
            } else if depth < 6 {
                if ((depth - 2) * 4) > bayer(x, y) as i32 {
                    C_SLATE
                } else {
                    C_STONE_DARK
                }
            } else if depth < 14 {
                if ((depth - 6) * 2) > bayer(x, y) as i32 {
                    C_INDIGO
                } else {
                    C_SLATE
                }
            } else if ((depth - 14) * 2) > bayer(x, y) as i32 {
                C_VOID
            } else {
                C_INDIGO
            };
            c.set(x, y, col);
        }
    }
    // Subtle rocky strata lines
    for &(sx, sy, sw) in &[(10, 74, 18), (48, 72, 24), (92, 76, 20), (128, 73, 18), (28, 82, 30)] {
        c.hline(sx, sx + sw, sy, C_SLATE);
    }

    // 9. Hydroponic Greenhouse Dome (left, x: 18..38, y: 56..66).
    let dome_cx = 28;
    let dome_r = 9;
    let farms_active = input.farmers > 0 && !defeated;
    for dy in -dome_r..=0 {
        for dx in -dome_r..=dome_r {
            let d2 = dx * dx + dy * dy;
            if d2 <= dome_r * dome_r {
                let px = dome_cx + dx;
                let py = ground_y + dy;
                if d2 >= (dome_r - 1) * (dome_r - 1) {
                    c.set(px, py, if farms_active { C_CYAN } else { C_STONE_MID });
                } else if dy >= -3 && farms_active {
                    c.set(px, py, if (dx + dy) & 1 == 0 { C_GREEN } else { C_CYAN });
                } else {
                    c.set(px, py, C_INDIGO);
                }
            }
        }
    }
    // Glass ribs
    c.vline(dome_cx, ground_y - dome_r + 1, ground_y - 1, if farms_active { C_SILVER } else { C_STONE_DARK });
    if farms_active {
        c.dither_halo(dome_cx, ground_y - 2, 2, 10, C_GREEN);
        // Animated crop sparkle
        let spx = dome_cx - 4 + ((frame * 3) % 9) as i32;
        c.set(spx, ground_y - 3, C_WHITE);
    }

    // 10. Miner Shaft & Bobbing Lantern (far left, x: 3..14, y: 58..66).
    draw_stone_rect(&mut c, 2, 57, 13, 9, C_SLATE, C_INDIGO, C_STONE_DARK);
    c.fill_rect(5, 60, 7, 6, C_VOID);
    c.hline(4, 12, 59, C_STONE_MID);
    c.vline(4, 59, 65, C_STONE_MID);
    c.vline(12, 59, 65, C_STONE_MID);
    if input.miners > 0 && !defeated {
        let sway = if (frame / 3) & 1 == 0 { 0 } else { 1 };
        let lx = 8 + sway;
        let ly = 62;
        c.dither_halo(lx, ly, 1, 5, C_BLOOD);
        c.set(lx, ly, C_GOLD);
        c.set(lx, ly + 1, C_ORANGE);
        c.set(8, 60, C_STONE_MID);
        c.set(8, 61, C_STONE_MID);
    }

    // 11. Animated Pixel Sprites: Farmers, Soldiers, Hero, Void Demons.
    let vis_farmers = input.farmers.min(5);
    for i in 0..vis_farmers {
        let fx = 18 + (i as i32) * 5;
        draw_farmer_sprite(&mut c, fx, ground_y, frame, i);
    }

    let vis_soldiers = input.soldiers.min(5);
    for i in 0..vis_soldiers {
        if input.stance == 2 {
            // SALLY_FORTH: marching outside the right gate!
            let march = ((frame / 2) % 4) as i32;
            let sx = 94 + (i as i32) * 6 + march;
            draw_soldier_sprite(&mut c, sx, ground_y, frame, 2, i);
        } else {
            // Patrolling ramparts
            let sx = if i < 3 {
                51 + (i as i32) * 5
            } else {
                97 + ((i - 3) as i32) * 5
            };
            draw_soldier_sprite(&mut c, sx, 47, frame, input.stance, i);
        }
    }

    if input.hero_ready && !defeated {
        if input.stance == 2 {
            draw_hero_sprite(&mut c, 122, ground_y, frame, true);
        } else {
            draw_hero_sprite(&mut c, 80, 52, frame, true);
        }
    }

    if !input.victory {
        draw_void_demons(&mut c, ground_y, frame, input.demon_strength_int, defeated);
    }

    // 12. Atmospheric particles (snow, sparks, arcane motes).
    draw_particles(
        &mut c,
        frame,
        core_x,
        core_y,
        input.victory,
        defeated,
        lab_lit,
        0x5151,
    );

    c.flush_rgba(out_rgba);
}

/// Render the dramatic full-bleed `160x90` animated title screen backdrop.
pub fn render_menu(frame: u32, out_rgba: &mut [u8; FRAME_BYTES]) {
    let mut c = Canvas::new(C_VOID);
    let horizon_y: i32 = 62;

    // 1. Deep night-to-plum Bayer-dithered sky & stars.
    draw_sky_and_stars(&mut c, frame, horizon_y, false, false, 0xCAFE);

    // 2. Pulsing distant magenta Void Rifts framing the left and right horizon.
    draw_void_rift(&mut c, 18, 14, 28, 1, frame, 3, 0x1111);
    draw_void_rift(&mut c, 140, 10, 32, -1, frame + 4, 4, 0x2222);
    draw_void_rift(&mut c, 126, 22, 18, 1, frame + 2, 2, 0x3333);

    // 3. Large Shattered Eclipse Sun centered high in the sky.
    draw_eclipse(&mut c, 80, 26, 15, frame, false, false, false);

    // 4. Distant mountain silhouette.
    draw_mountains(&mut c, horizon_y + 4, false, 0x8888);

    // 5. Warm Incendium Core atmospheric glow behind the ruined Bastion heart.
    let core_x = 80;
    let core_y = 53;
    let pulse = triangle_wave(frame, 10) as i32;
    c.dither_halo(core_x, core_y, 6, 30 + pulse, C_BLOOD);
    c.dither_halo(core_x, core_y, 4, 20 + pulse, C_ORANGE);
    c.dither_halo(core_x, core_y, 2, 12 + pulse / 2, C_GOLD);

    // 6. Ruined Bastion silhouette perched on a jagged central cliff.
    // Central craggy cliff base (y: 62..90)
    for y in 62..HEIGHT as i32 {
        let half_w = 24 + (y - 62) * 2;
        for x in (80 - half_w)..=(80 + half_w) {
            let jitter = (hash(x / 2, y / 2, 0xF00D) % 5) as i32 - 2;
            let dist = (x - 80).abs();
            if dist <= half_w + jitter {
                let col = if y == 62 && dist < 24 {
                    C_STONE_MID
                } else if dist > half_w - 3 {
                    C_SLATE
                } else if y > 78 {
                    C_VOID
                } else {
                    C_INDIGO
                };
                c.set(x, y, col);
            }
        }
    }

    // Ruined flanking bastion walls
    draw_stone_rect(&mut c, 48, 56, 18, 12, C_INDIGO, C_VOID, C_SLATE);
    draw_stone_rect(&mut c, 94, 56, 18, 12, C_INDIGO, C_VOID, C_SLATE);
    // Jagged broken battlements
    for &(bx, bh) in &[(48, 4), (53, 2), (59, 3), (95, 3), (101, 5), (107, 2)] {
        c.fill_rect(bx, 56 - bh, 3, bh, C_SLATE);
        c.hline(bx, bx + 2, 56 - bh, C_STONE_MID);
    }

    // Central tall ruined spire silhouette
    draw_stone_rect(&mut c, 65, 44, 30, 22, C_SLATE, C_INDIGO, C_STONE_DARK);
    draw_stone_rect(&mut c, 72, 36, 16, 12, C_SLATE, C_INDIGO, C_STONE_DARK);
    // Spire broken peaks
    c.fill_rect(72, 33, 3, 3, C_STONE_DARK);
    c.fill_rect(85, 31, 3, 5, C_STONE_DARK);
    c.set(86, 30, C_SILVER);
    c.set(73, 32, C_SILVER);

    // Warm rim lighting around the glowing core chamber
    c.fill_rect(76, 46, 8, 13, C_VOID);
    let flick = (frame & 1) as i32;
    c.fill_rect(77, 48 + flick, 6, 9 - flick, C_ORANGE);
    c.fill_rect(78, 49 + flick, 4, 7 - flick, C_GOLD);
    c.fill_rect(79, 50, 2, 4, C_WHITE);
    c.vline(75, 46, 59, C_ORANGE);
    c.vline(84, 46, 59, C_ORANGE);

    // Tiny flanking torches on the ruined walls
    draw_torch(&mut c, 54, 54, frame, true);
    draw_torch(&mut c, 106, 54, frame + 2, true);

    // 7. Foreground dark cliff ridges framing bottom corners.
    for x in 0..WIDTH as i32 {
        let edge_dist = x.min(WIDTH as i32 - 1 - x);
        if edge_dist < 42 {
            let ridge_h = (42 - edge_dist) / 2 + ((hash(x / 3, 9, 0x3333) % 4) as i32);
            let top_y = (HEIGHT as i32) - ridge_h;
            for y in top_y..HEIGHT as i32 {
                c.set(x, y, if y == top_y { C_SLATE } else { C_VOID });
            }
        }
    }

    // 8. Drifting amber embers, cyan arcane motes & snow.
    draw_particles(&mut c, frame, core_x, core_y, false, false, false, 0x2026);
    for i in 0..10 {
        let mx = ((hash(i, 301, 0x9999) + frame * (1 + i as u32 % 2)) % (WIDTH as u32)) as i32;
        let my = ((hash(i, 307, 0x9999) + frame) % (HEIGHT as u32)) as i32;
        c.set(mx, my, if i & 1 == 0 { C_CYAN } else { C_PINK });
    }

    c.flush_rgba(out_rgba);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn is_palette_color(r: u8, g: u8, b: u8, a: u8) -> bool {
        a == 255 && PALETTE.iter().any(|p| p[0] == r && p[1] == g && p[2] == b)
    }

    fn assert_strict_palette(buf: &[u8; FRAME_BYTES], label: &str) {
        for (idx, chunk) in buf.chunks_exact(4).enumerate() {
            assert!(
                is_palette_color(chunk[0], chunk[1], chunk[2], chunk[3]),
                "{label}: pixel {idx} has off-palette RGBA ({},{},{},{})",
                chunk[0],
                chunk[1],
                chunk[2],
                chunk[3]
            );
        }
    }

    fn sample_scene() -> SceneInput {
        SceneInput {
            turn: 7,
            wall_health: 65,
            max_wall_health: 100,
            farmers: 4,
            miners: 3,
            soldiers: 5,
            scientists: 2,
            hero_ready: true,
            stance: 1,
            final_stand_active: false,
            final_stand_turns: 0,
            demon_strength_int: 6,
            game_over: false,
            victory: false,
        }
    }

    #[test]
    fn determinism_proof() {
        let input = sample_scene();
        let mut a = [0u8; FRAME_BYTES];
        let mut b = [0u8; FRAME_BYTES];
        render_fortress(&input, 12, &mut a);
        render_fortress(&input, 12, &mut b);
        assert_eq!(a, b, "render_fortress must be byte-identical for same (input, frame)");

        render_menu(9, &mut a);
        render_menu(9, &mut b);
        assert_eq!(a, b, "render_menu must be byte-identical for same frame");
    }

    #[test]
    fn palette_proof() {
        let mut buf = [0u8; FRAME_BYTES];

        // Menu across multiple frames
        for frame in [0, 3, 7, 15] {
            render_menu(frame, &mut buf);
            assert_strict_palette(&buf, &format!("menu@{frame}"));
        }

        // Standard, damaged, sally forth, final stand, defeat, victory
        let states = [
            sample_scene(),
            SceneInput {
                stance: 2,
                wall_health: 30,
                demon_strength_int: 12,
                ..sample_scene()
            },
            SceneInput {
                final_stand_active: true,
                final_stand_turns: 2,
                ..sample_scene()
            },
            SceneInput {
                game_over: true,
                victory: false,
                wall_health: 0,
                ..sample_scene()
            },
            SceneInput {
                game_over: true,
                victory: true,
                ..sample_scene()
            },
        ];

        for (i, state) in states.iter().enumerate() {
            render_fortress(state, i as u32 * 4, &mut buf);
            assert_strict_palette(&buf, &format!("fortress_state_{i}"));
        }
    }

    #[test]
    fn animation_proof() {
        let input = sample_scene();
        let mut f0 = [0u8; FRAME_BYTES];
        let mut f5 = [0u8; FRAME_BYTES];

        render_fortress(&input, 0, &mut f0);
        render_fortress(&input, 5, &mut f5);
        assert_ne!(f0, f5, "render_fortress must animate between frame 0 and frame 5");

        render_menu(0, &mut f0);
        render_menu(5, &mut f5);
        assert_ne!(f0, f5, "render_menu must animate between frame 0 and frame 5");
    }
}
