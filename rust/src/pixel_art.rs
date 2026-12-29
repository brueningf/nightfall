//! Deterministic 160x90 16-color pixel-art renderer for NightFall (v2).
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
    [0x07, 0x07, 0x0c], //  0: void_black    #07070c
    [0x14, 0x14, 0x22], //  1: night_indigo  #141422
    [0x23, 0x23, 0x38], //  2: bastion_slate #232338
    [0x3a, 0x3d, 0x56], //  3: stone_dark    #3a3d56
    [0x5a, 0x60, 0x7a], //  4: stone_mid     #5a607a
    [0x8b, 0x9b, 0xb4], //  5: frost_silver  #8b9bb4
    [0xe8, 0xee, 0xf5], //  6: dawn_white    #e8eef5
    [0x2c, 0x14, 0x28], //  7: void_plum     #2c1428
    [0x7a, 0x1c, 0x4b], //  8: rift_magenta  #7a1c4b
    [0xcc, 0x33, 0xaa], //  9: void_pink     #cc33aa
    [0x7a, 0x13, 0x1c], // 10: blood_dark    #7a131c
    [0xe0, 0x3c, 0x28], // 11: ember_red     #e03c28
    [0xf4, 0x8c, 0x25], // 12: core_orange   #f48c25
    [0xff, 0xd9, 0x4a], // 13: core_gold     #ffd94a
    [0x1e, 0x6b, 0x4f], // 14: hydro_green   #1e6b4f
    [0x33, 0xd6, 0xa6], // 15: arcane_cyan   #33d6a6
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

/// Fixed-point 16-step cosine & sine tables scaled by 16 (-16..=16).
const COS16: [i32; 16] = [16, 15, 11, 6, 0, -6, -11, -15, -16, -15, -11, -6, 0, 6, 11, 15];
const SIN16: [i32; 16] = [0, 6, 11, 15, 16, 15, 11, 6, 0, -6, -11, -15, -16, -15, -11, -6];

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

    /// Integer Bresenham line helper for ropes, timbers, rays, and tracers.
    fn line(&mut self, mut x0: i32, mut y0: i32, x1: i32, y1: i32, color: u8) {
        let dx = (x1 - x0).abs();
        let sx = if x0 < x1 { 1 } else { -1 };
        let dy = -(y1 - y0).abs();
        let sy = if y0 < y1 { 1 } else { -1 };
        let mut err = dx + dy;
        loop {
            self.set(x0, y0, color);
            if x0 == x1 && y0 == y1 {
                break;
            }
            let e2 = err * 2;
            if e2 >= dy {
                if x0 == x1 {
                    break;
                }
                err += dy;
                x0 += sx;
            }
            if e2 <= dx {
                if y0 == y1 {
                    break;
                }
                err += dx;
                y0 += sy;
            }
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

    /// Elliptical dithered reflection pool projected onto snow/ground.
    fn dither_pool(&mut self, cx: i32, cy: i32, rx: i32, ry: i32, color: u8, max_level: i32) {
        if rx <= 0 || ry <= 0 {
            return;
        }
        for dy in -ry..=ry {
            let y = cy + dy;
            if y < 0 || y >= HEIGHT as i32 {
                continue;
            }
            for dx in -rx..=rx {
                let x = cx + dx;
                if x < 0 || x >= WIDTH as i32 {
                    continue;
                }
                let nx = (dx * 16) / rx;
                let ny = (dy * 16) / ry;
                let d2 = nx * nx + ny * ny;
                if d2 <= 256 {
                    let level = ((256 - d2) * max_level) / 256;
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

/// Grounded 1px dark indigo/void contact shadow under actors, walls, and props.
#[inline]
fn draw_contact_shadow(c: &mut Canvas, cx: i32, y: i32, half_w: i32) {
    for dx in -half_w..=half_w {
        let col = if dx.abs() <= half_w / 2 { C_VOID } else { C_INDIGO };
        c.set(cx + dx, y, col);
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

    // Sweeping golden dawn rays behind the keep on victory.
    if victory {
        let cx = 80;
        let cy = 28;
        let phase = ((frame / 2) % 12) as i32;
        for y in 0..horizon_y {
            for x in 0..WIDTH as i32 {
                let dx = x - cx;
                let dy = (cy - y).abs().max(1);
                let ray_idx = (dx * 6) / (dy + 5);
                let sweep = (ray_idx + phase / 2) & 3;
                if sweep == 0 {
                    let d2 = dx * dx + (y - cy) * (y - cy);
                    if d2 < 86 * 86 {
                        let lvl = if d2 < 32 * 32 { 11 } else if d2 < 56 * 56 { 8 } else { 5 };
                        let col = if d2 < 24 * 24 {
                            C_WHITE
                        } else if d2 < 46 * 46 {
                            C_GOLD
                        } else {
                            C_ORANGE
                        };
                        c.set_dither(x, y, col, lvl);
                    }
                }
            }
        }
    }

    // Deterministic twinkling stars.
    let star_count = if victory { 16 } else { 56 };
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

/// Draw two-speed drifting layered ash/cloud wisps across the sky.
fn draw_cloud_wisps(
    c: &mut Canvas,
    frame: u32,
    horizon_y: i32,
    victory: bool,
    final_stand: bool,
    seed: u32,
) {
    // Layer 0: far slow wisps; Layer 1: slightly faster nearer wisps.
    for layer in 0..2 {
        let count = if layer == 0 { 6 } else { 5 };
        let speed_div = if layer == 0 { 4 } else { 2 };
        let shift = (frame / speed_div) as i32;
        let col = if victory {
            if layer == 0 { C_ORANGE } else { C_GOLD }
        } else if final_stand {
            if layer == 0 { C_PLUM } else { C_BLOOD }
        } else if layer == 0 {
            C_SLATE
        } else {
            C_STONE_DARK
        };
        for i in 0..count {
            let base_x = (hash(i, 401 + layer, seed) % (WIDTH as u32)) as i32;
            let cx = (base_x + shift) % (WIDTH as i32 + 36) - 18;
            let cy = 10 + (hash(i, 419 + layer, seed) % ((horizon_y - 26).max(8) as u32)) as i32;
            let half_w = 10 + (hash(i, 433 + layer, seed) % 12) as i32;
            for dx in -half_w..=half_w {
                let x = cx + dx;
                let edge = half_w - dx.abs();
                let lvl = (edge * 10) / half_w.max(1);
                c.set_dither(x, cy, col, lvl);
                if edge > half_w / 3 {
                    c.set_dither(x, cy - 1, col, lvl / 2);
                }
                if edge > (half_w * 2) / 3 && layer == 1 {
                    c.set_dither(x, cy + 1, col, lvl / 2);
                }
            }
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

/// Draw a distant ruined pre-fall tower silhouette on a ridge.
fn draw_ruined_tower(c: &mut Canvas, x: i32, base_y: i32, w: i32, h: i32, col: u8, rim: u8) {
    let top_y = base_y - h;
    c.fill_rect(x, top_y, w, h, col);
    // Jagged broken crown
    c.set(x, top_y - 1, col);
    c.set(x + w - 1, top_y - 2, col);
    c.set(x + w - 1, top_y - 1, col);
    // Slight directional rim light facing the central eclipse/core
    let rim_x = if x < 80 { x + w - 1 } else { x };
    c.vline(rim_x, top_y, base_y - 1, rim);
    // Hollow arched window slit
    if w >= 4 && h >= 8 {
        c.vline(x + w / 2, top_y + 3, top_y + 5, C_VOID);
    }
}

/// Draw multi-layer jagged mountains with Bayer atmospheric depth and ruined towers.
fn draw_mountains(c: &mut Canvas, base_y: i32, victory: bool, final_stand: bool, seed: u32) {
    // Layer 1: far misty peaks with atmospheric Bayer blend
    let mut far_h = 16i32;
    for x in 0..WIDTH as i32 {
        let step = hash(x / 4, 3, seed) % 5;
        match step {
            0 => far_h += 2,
            1 => far_h += 1,
            2 => far_h -= 1,
            3 => far_h -= 2,
            _ => {}
        }
        let max_h = if x > 56 && x < 104 { 21 } else { 29 };
        far_h = far_h.clamp(11, max_h);
        let ridge_y = base_y - far_h;
        let ridge_col = if victory {
            C_BLOOD
        } else if final_stand {
            C_PLUM
        } else if x > 114 {
            C_PLUM
        } else {
            C_SLATE
        };
        let body_col = if victory { C_BLOOD } else { C_INDIGO };
        for y in ridge_y..base_y {
            let depth = y - ridge_y;
            if depth == 0 {
                c.set_dither(x, y, ridge_col, 12);
            } else if depth < 4 {
                c.set_dither(x, y, body_col, 10 + depth);
            } else {
                c.set(x, y, body_col);
            }
        }
    }

    // Distant ruined pre-fall tower silhouettes perched along the far/mid ridges.
    let tower_col = if victory { C_BLOOD } else { C_INDIGO };
    let tower_rim = if victory { C_ORANGE } else { C_STONE_DARK };
    draw_ruined_tower(c, 16, base_y - 11, 5, 13, tower_col, tower_rim);
    draw_ruined_tower(c, 34, base_y - 13, 4, 9, tower_col, tower_rim);
    draw_ruined_tower(c, 124, base_y - 12, 5, 12, tower_col, if victory { C_ORANGE } else { C_PLUM });
    draw_ruined_tower(c, 141, base_y - 10, 6, 15, tower_col, if victory { C_GOLD } else { C_MAGENTA });

    // Layer 2: nearer craggy ridge with directional lighting & snow crest highlights
    let mut near_h = 8i32;
    let mut prev_h = 8i32;
    for x in 0..WIDTH as i32 {
        let step = hash(x / 3, 7, seed.wrapping_add(19)) % 5;
        match step {
            0 => near_h += 2,
            1 => near_h += 1,
            2 => near_h -= 1,
            3 => near_h -= 2,
            _ => {}
        }
        let max_h = if x > 55 && x < 105 { 12 } else { 18 };
        near_h = near_h.clamp(5, max_h);
        let ridge_y = base_y - near_h;
        let facing_core = if x < 80 { near_h <= prev_h } else { near_h >= prev_h };
        let rim = if victory {
            if facing_core { C_GOLD } else { C_ORANGE }
        } else if x > 114 {
            if facing_core { C_MAGENTA } else { C_PLUM }
        } else if facing_core {
            C_SILVER
        } else {
            C_STONE_DARK
        };
        c.set(x, ridge_y, rim);
        for y in (ridge_y + 1)..base_y {
            let depth = y - ridge_y;
            let col = if depth == 1 && !victory && facing_core && (x & 1 == 0) {
                C_STONE_MID
            } else if depth < 3 {
                if victory { C_BLOOD } else { C_SLATE }
            } else if victory {
                C_INDIGO
            } else {
                C_INDIGO
            };
            c.set(x, y, col);
        }
        prev_h = near_h;
    }
}

/// Draw the Shattered Eclipse Sun with orbiting broken corona debris shards.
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
        c.dither_halo(cx, cy, r, outer + 5, C_ORANGE);
        c.dither_halo(cx, cy, r, r + 5, C_GOLD);
    } else if final_stand {
        c.dither_halo(cx, cy, r, outer + 4, C_RED);
        c.dither_halo(cx, cy, r, r + 5, C_ORANGE);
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
        c.set(cx - 2, cy - r + 2, C_WHITE);
        c.set(cx - 1, cy - r + 2, C_WHITE);
        c.set(cx, cy - r + 2, C_GOLD);
    }

    // Slowly orbiting broken corona debris shards around the eclipse.
    let shard_hi = if defeated {
        C_PINK
    } else if victory {
        C_WHITE
    } else {
        C_GOLD
    };
    let shard_lo = if defeated { C_MAGENTA } else { C_ORANGE };
    let orbit_angles = [0u32, 3, 6, 9, 12, 14];
    for (i, &base_a) in orbit_angles.iter().enumerate() {
        let speed_div = if i & 1 == 0 { 5 } else { 3 };
        let a = ((base_a + (frame / speed_div)) & 15) as usize;
        let rx = r + 4 + (i as i32 % 3) * 2;
        let ry = r + 1 + (i as i32 % 2) * 2;
        let sx = cx + (COS16[a] * rx) / 16;
        let sy = cy + (SIN16[a] * ry) / 16;
        c.set(sx, sy, shard_hi);
        if i % 2 == 0 {
            c.set(sx + 1, sy, shard_lo);
            c.set(sx, sy + 1, shard_lo);
        } else {
            c.set(sx - 1, sy, shard_lo);
        }
    }
}

/// Draw a 6-frame organic flickering flame brazier with rising smoke puffs and ember trail.
fn draw_torch(c: &mut Canvas, x: i32, y: i32, frame: u32, lit: bool) {
    // Iron bowl & pedestal
    c.set(x - 1, y, C_STONE_MID);
    c.set(x, y, C_STONE_DARK);
    c.set(x + 1, y, C_STONE_MID);
    c.set(x, y + 1, C_STONE_DARK);
    if !lit {
        return;
    }
    let f = (frame + (x as u32)) % 6;
    c.dither_halo(x, y - 1, 1, 5 + (f & 1) as i32, C_BLOOD);

    // Base ember glow
    c.set(x, y - 1, C_ORANGE);
    c.set(x, y - 2, C_GOLD);

    // 6-frame organic tongue animation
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
            c.set(x + 1, y - 3, C_RED);
        }
        2 => {
            c.set(x - 1, y - 2, C_RED);
            c.set(x + 1, y - 1, C_ORANGE);
            c.set(x, y - 3, C_WHITE);
        }
        3 => {
            c.set(x - 1, y - 1, C_RED);
            c.set(x + 1, y - 1, C_RED);
            c.set(x, y - 3, C_ORANGE);
            c.set(x - 1, y - 3, C_BLOOD);
        }
        4 => {
            c.set(x - 1, y - 2, C_ORANGE);
            c.set(x + 1, y - 1, C_RED);
            c.set(x, y - 3, C_GOLD);
            c.set(x, y - 4, C_RED);
        }
        _ => {
            c.set(x - 1, y - 1, C_ORANGE);
            c.set(x + 1, y - 2, C_ORANGE);
            c.set(x, y - 3, C_WHITE);
            c.set(x + 1, y - 4, C_ORANGE);
        }
    }

    // Rising ember spark
    let ember_life = (frame + (x as u32 * 2)) % 8;
    if ember_life < 6 {
        let ex = x + if (ember_life + f) & 1 == 0 { 1 } else { -1 };
        let ey = y - 4 - ember_life as i32;
        c.set(ex, ey, if ember_life < 3 { C_GOLD } else { C_RED });
    }

    // Drifting smoke puff above the flame
    let smoke_life = (frame / 2 + (x as u32)) % 6;
    let sx = x + (smoke_life as i32 / 2);
    let sy = y - 5 - smoke_life as i32;
    c.set_dither(sx, sy, if smoke_life < 3 { C_STONE_DARK } else { C_SLATE }, 11);
    if smoke_life >= 2 {
        c.set_dither(sx + 1, sy, C_INDIGO, 8);
    }
}

/// Draw a flickering damage ember fire on a breached/damaged wall section.
fn draw_wall_fire(c: &mut Canvas, x: i32, y: i32, height: i32, frame: u32, seed: u32) {
    let f = (frame + seed) % 6;
    c.dither_halo(x, y - 1, 1, 4 + height, C_BLOOD);
    for dy in 0..height {
        let sway = if ((f as i32 + dy) % 3) == 0 {
            1
        } else if ((f as i32 + dy) % 3) == 1 {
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

/// Draw a multi-segment cloth-wave banner mounted at pole `(x, top_y)`.
fn draw_banner(
    c: &mut Canvas,
    x: i32,
    top_y: i32,
    pole_h: i32,
    frame: u32,
    color_a: u8,
    color_b: u8,
    tattered: bool,
) {
    c.vline(x, top_y, top_y + pole_h, C_STONE_MID);
    c.set(x, top_y - 1, C_GOLD);
    let len = 8;
    for dx in 1..=len {
        let wave_idx = ((frame / 2) + (x as u32) + (dx as u32 * 2)) & 15;
        let wy = top_y + (SIN16[wave_idx as usize] * (dx.min(6)) / 64);
        let crest = SIN16[wave_idx as usize] < -4;
        let col = if dx <= 3 {
            color_a
        } else if crest {
            C_WHITE
        } else {
            color_b
        };
        let col_bot = if dx <= 3 { color_a } else { color_b };
        if tattered && dx >= 6 && ((dx + frame as i32) & 1 == 0) {
            c.set(x + dx, wy, col_bot);
        } else {
            c.set(x + dx, wy, col);
            if dx <= 7 {
                c.set(x + dx, wy + 1, col_bot);
            }
            if dx <= 4 {
                c.set(x + dx, wy + 2, color_a);
            }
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
                } else if row_i % 3 == 1
                    && (px - x + offset) % 5 == 1
                    && (hash(px, py, 91) % 3 == 0)
                {
                    c.set(px, py, hi);
                }
            }
        }
    }
}

/// Draw a sloped stone buttress leaning against a bastion wall.
fn draw_buttress(c: &mut Canvas, x: i32, top_y: i32, base_y: i32, dir: i32, lit: u8, shade: u8) {
    let h = (base_y - top_y).max(1);
    for dy in 0..h {
        let w = 1 + (dy * 3) / h;
        let y = top_y + dy;
        for step in 0..w {
            let px = x + dir * step;
            let col = if step == 0 { lit } else { shade };
            c.set(px, y, col);
        }
    }
    // Snow cap on outer top step
    c.set(x, top_y - 1, C_SILVER);
    c.set(x + dir, top_y + 1, C_SILVER);
}

/// Draw an articulated farmer with walk cycle and 6-frame harvest hoe swing.
fn draw_farmer_sprite(c: &mut Canvas, x_base: i32, ground_y: i32, frame: u32, idx: u32) {
    let cycle = (frame + idx * 7) % 24;
    // Walk between dome (left) and crate (right)
    let walk_off = if cycle < 10 {
        (cycle as i32) / 3
    } else if cycle < 16 {
        3 // Working at crate/crop bed
    } else {
        ((24 - cycle) as i32) / 3
    };
    let x = x_base + walk_off;
    let harvest_f = (frame + idx * 3) % 6;
    let bending = cycle >= 10 && cycle < 16 && harvest_f >= 2 && harvest_f <= 4;
    let y = ground_y - 1;

    draw_contact_shadow(c, x, ground_y, 2);

    if bending {
        // Bent forward harvesting
        c.set(x + 1, y - 2, C_GOLD);
        c.set(x, y - 2, C_SILVER);
        c.set(x - 1, y - 1, C_GREEN);
        c.set(x, y - 1, C_CYAN);
        c.set(x - 1, y, C_STONE_MID);
        c.set(x, y, C_STONE_DARK);
        // Swinging hoe down into soil
        if harvest_f == 3 {
            c.line(x + 1, y - 1, x + 2, y, C_STONE_MID);
            c.set(x + 3, y, C_GOLD); // Harvest glint!
        } else {
            c.line(x + 1, y - 1, x + 2, y - 2, C_STONE_MID);
        }
    } else {
        let stride = ((frame / 2) + idx) & 1;
        let bob = if stride == 0 { 0 } else { -1 };
        // Straw hat
        c.set(x, y - 3 + bob, C_SILVER);
        c.set(x - 1, y - 3 + bob, C_GOLD);
        c.set(x + 1, y - 3 + bob, C_GOLD);
        // Emerald tunic
        c.set(x, y - 2 + bob, C_GREEN);
        c.set(x - 1, y - 1, C_GREEN);
        c.set(x, y - 1, C_CYAN);
        // Striding legs
        if stride == 0 {
            c.set(x, y, C_STONE_MID);
        } else {
            c.set(x - 1, y, C_STONE_MID);
            c.set(x + 1, y, C_STONE_DARK);
        }
        // Carried hoe over shoulder
        c.set(x + 1, y - 2 + bob, C_STONE_MID);
    }
}

/// Draw an articulated miner raising/striking pickaxe with spark burst.
fn draw_miner_sprite(c: &mut Canvas, x: i32, ground_y: i32, frame: u32, idx: u32) {
    let f = (frame + idx * 3) % 6;
    let y = ground_y - 1;
    draw_contact_shadow(c, x, ground_y, 2);

    // Helmet + glowing headlamp
    c.set(x, y - 3, C_SILVER);
    c.set(x - 1, y - 3, C_GOLD);
    // Work tunic
    c.set(x, y - 2, C_STONE_MID);
    c.set(x, y - 1, C_STONE_DARK);
    // Legs
    c.set(x - 1, y, C_SLATE);
    c.set(x + 1, y, C_SLATE);

    // Pickaxe swing cycle
    if f < 2 {
        // Raised overhead
        c.set(x + 1, y - 3, C_STONE_MID);
        c.set(x, y - 4, C_SILVER);
        c.set(x - 1, y - 4, C_SILVER);
    } else if f == 2 {
        // Mid-swing
        c.set(x - 1, y - 2, C_STONE_MID);
        c.set(x - 2, y - 3, C_SILVER);
    } else if f == 3 {
        // IMPACT! Spark burst in gold & void pink
        c.set(x - 1, y - 1, C_STONE_MID);
        c.set(x - 2, y - 1, C_SILVER);
        c.set(x - 2, y - 2, C_GOLD);
        c.set(x - 3, y - 1, C_PINK);
        c.set(x - 2, y, C_WHITE);
    } else {
        // Recovery
        c.set(x - 1, y - 1, C_STONE_MID);
        c.set(x - 2, y - 2, C_STONE_MID);
    }
}

/// Draw a glowing shard mine cart hauling pink crystals back and forth.
fn draw_shard_cart(c: &mut Canvas, x: i32, ground_y: i32, frame: u32) {
    draw_contact_shadow(c, x, ground_y, 3);
    // Iron body
    c.fill_rect(x - 2, ground_y - 3, 5, 2, C_STONE_DARK);
    c.hline(x - 2, x + 2, ground_y - 3, C_STONE_MID);
    // Glowing shard load
    c.set(x - 1, ground_y - 4, C_PINK);
    c.set(x, ground_y - 4, if (frame & 2) == 0 { C_WHITE } else { C_PINK });
    c.set(x + 1, ground_y - 4, C_MAGENTA);
    // Wheels (subtle spin highlight)
    let spin = (frame & 1) as i32;
    c.set(x - 1, ground_y - 1, if spin == 0 { C_SILVER } else { C_SLATE });
    c.set(x + 1, ground_y - 1, if spin == 1 { C_SILVER } else { C_SLATE });
}

/// Draw a soldier sprite on ramparts (patrol/shield wall) or charging outside the gate.
fn draw_soldier_sprite(
    c: &mut Canvas,
    x: i32,
    ground_y: i32,
    frame: u32,
    stance: u8,
    idx: u32,
    shimmer_x: i32,
) {
    let stride = ((frame / 2) + idx) & 1;
    let y = ground_y - 1;
    draw_contact_shadow(c, x, ground_y, 2);

    // Crested helmet
    c.set(x, y - 4, C_SILVER);
    c.set(x, y - 3, C_WHITE);
    if stance == 2 {
        c.set(x - 1, y - 4, C_RED);
    } else if stance == 1 {
        c.set(x - 1, y - 4, C_CYAN);
    } else {
        c.set(x - 1, y - 4, C_GOLD);
    }

    // Torso armor
    c.set(x, y - 2, C_STONE_MID);
    c.set(x, y - 1, C_STONE_DARK);

    // Legs
    if (stance == 2 || stance == 0) && stride == 1 {
        c.set(x - 1, y, C_STONE_MID);
        c.set(x + 1, y, C_STONE_MID);
    } else {
        c.set(x, y, C_STONE_MID);
    }

    // Shield / weapon by stance
    match stance {
        1 => {
            // MAN_THE_WALLS: locked cyan tower shield wall with sweeping shimmer glint.
            let glint = (x - shimmer_x).abs() <= 1;
            c.set(x + 1, y - 3, if glint { C_WHITE } else { C_CYAN });
            c.set(x + 1, y - 2, if glint { C_WHITE } else { C_CYAN });
            c.set(x + 1, y - 1, C_GREEN);
            c.vline(x - 1, y - 5, y - 1, C_SILVER);
        }
        2 => {
            // SALLY_FORTH: thrusting spear/sword charging right.
            let thrust = (frame + idx) & 1;
            c.set(x + 1, y - 2, C_ORANGE);
            c.set(x + 2, y - 2, C_SILVER);
            c.set(x + 2 + thrust as i32, y - 2, if thrust == 1 { C_WHITE } else { C_GOLD });
            c.set(x + 1, y - 3, C_RED);
        }
        _ => {
            // STANDARD: upright spear with waving pennant tip.
            c.vline(x + 1, y - 5, y - 1, C_STONE_MID);
            c.set(x + 1, y - 5, C_SILVER);
        }
    }
}

/// Draw the Commander Hero with gold crest, breathing bounce, billowing cape, and glowing blade.
fn draw_hero_sprite(c: &mut Canvas, x: i32, ground_y: i32, frame: u32, facing_right: bool) {
    let dir: i32 = if facing_right { 1 } else { -1 };
    let breath = if (frame / 4) & 1 == 0 { 0 } else { -1 };
    let y = ground_y - 1;
    let flutter = ((frame / 2) & 3) as i32;
    let cape_dx = -dir;

    draw_contact_shadow(c, x, ground_y, 3);

    // Multi-pixel billowing crimson/orange cape
    c.set(x + cape_dx, y - 4 + breath, C_RED);
    c.set(x + cape_dx, y - 3 + breath, C_RED);
    c.set(x + cape_dx * 2, y - 3 + (flutter & 1), C_ORANGE);
    c.set(x + cape_dx * 2, y - 2 + (flutter & 1), C_RED);
    c.set(x + cape_dx * 3, y - 2 + (if flutter == 2 { 1 } else { 0 }), C_ORANGE);
    c.set(x + cape_dx * 3, y - 1 - (if flutter == 1 { 1 } else { 0 }), C_BLOOD);
    if flutter == 3 {
        c.set(x + cape_dx * 4, y - 1, C_BLOOD);
    }

    // Gold crested helm
    c.set(x, y - 6 + breath, C_GOLD);
    c.set(x - dir, y - 6 + breath, C_ORANGE);
    c.set(x, y - 5 + breath, C_WHITE);
    // Bright armor
    c.set(x, y - 4 + breath, C_SILVER);
    c.set(x, y - 3 + breath, C_GOLD);
    c.set(x, y - 2, C_SILVER);
    // Legs
    c.set(x - 1, y, C_STONE_MID);
    c.set(x + 1, y, C_STONE_MID);
    c.set(x, y - 1, C_STONE_DARK);

    // Glowing Incendium blade with pulse
    let blade_hi = if (frame & 2) == 0 { C_WHITE } else { C_GOLD };
    c.set(x + dir, y - 3 + breath, C_GOLD);
    c.set(x + dir * 2, y - 4 + breath, C_ORANGE);
    c.set(x + dir * 2, y - 5 + breath, C_GOLD);
    c.set(x + dir * 2, y - 6 + breath, blade_hi);
    if (frame & 3) == 0 {
        c.set(x + dir * 3, y - 5 + breath, C_GOLD);
    }
}

/// Draw a kneeling resting silhouette beneath the glowing archway when hero is recovering.
fn draw_hero_kneeling(c: &mut Canvas, x: i32, ground_y: i32, frame: u32) {
    let breath = if (frame / 6) & 1 == 0 { 0 } else { 1 };
    let y = ground_y - 1;
    draw_contact_shadow(c, x, ground_y, 3);
    // Draped crimson cloak over kneeling figure
    c.set(x - 1, y - 2 + breath, C_BLOOD);
    c.set(x - 2, y - 1, C_BLOOD);
    c.set(x - 1, y - 1, C_RED);
    // Bowing gold-crested head
    c.set(x, y - 3 + breath, C_ORANGE);
    c.set(x + 1, y - 3 + breath, C_GOLD);
    c.set(x, y - 2 + breath, C_SILVER);
    // Grounded sword leaning beside hero
    c.vline(x + 2, y - 4, y, C_STONE_MID);
    c.set(x + 2, y - 4, C_GOLD);
}

/// Draw approaching Void Walkers (4-frame shambling gait) and hovering Rift Wraiths.
fn draw_void_demons(c: &mut Canvas, ground_y: i32, frame: u32, strength: u32, game_over: bool) {
    let walker_count = if game_over {
        6
    } else if strength == 0 {
        1
    } else {
        (strength / 2 + 1).min(6)
    };
    let creep = ((strength.min(18)) as i32) + if game_over { 12 } else { 0 };

    // Grounded Void Walkers / Shadow Hounds
    for i in 0..walker_count {
        let base_x = 155 - (i as i32 * 6) - creep / 2;
        let x = base_x.clamp(114, 156);
        let h = 6 + ((hash(i as i32, 17, 42) % 5) as i32);
        let gait = ((frame / 2) + i) & 3;
        let bob = if gait == 1 || gait == 3 { -1 } else { 0 };
        let top = ground_y - h + bob;

        draw_contact_shadow(c, x, ground_y, 3);
        c.dither_pool(x, ground_y + 1, 4, 1, C_PLUM, 10);

        // Hunched horned silhouette with trailing shadow pixels
        for dy in 0..(h - 1) {
            let w = if dy == 0 { 1 } else if dy < 3 { 2 } else { 3 };
            for dx in -w..=w {
                let col = if dx == -w || dy == 0 { C_PLUM } else { C_VOID };
                c.set(x + dx, top + dy, col);
            }
        }
        // Trailing shadow wisp behind right side
        if gait == 0 || gait == 2 {
            c.set(x + 3, top + 2, C_PLUM);
            c.set(x + 4, top + 3, C_VOID);
        }
        // Articulated 4-frame shambling legs
        let ly = ground_y - 1;
        match gait {
            0 => {
                c.set(x - 2, ly, C_VOID);
                c.set(x + 1, ly, C_PLUM);
            }
            1 => {
                c.set(x - 1, ly, C_VOID);
                c.set(x + 2, ly, C_PLUM);
            }
            2 => {
                c.set(x - 2, ly, C_PLUM);
                c.set(x + 2, ly, C_VOID);
            }
            _ => {
                c.set(x - 1, ly, C_PLUM);
                c.set(x + 1, ly, C_VOID);
            }
        }
        // Horns
        c.set(x - 2, top - 1, C_PLUM);
        c.set(x + 2, top - 1, C_PLUM);
        c.set(x - 2, top - 2, C_MAGENTA);

        // Pulsing glowing eyes
        let blink = ((frame + i * 3) % 14) == 0;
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

    // Hovering Rift Wraiths above the eastern horizon cracks
    let wraith_count = if game_over {
        3
    } else if strength >= 8 {
        2
    } else if strength >= 3 {
        1
    } else {
        0
    };
    for w in 0..wraith_count {
        let wx = 148 - (w as i32 * 14) + ((triangle_wave(frame + w * 5, 16)) as i32 - 4);
        let wy = 38 + (w as i32 * 6) + (SIN16[((frame / 2 + w * 4) & 15) as usize] / 8);
        c.dither_halo(wx, wy, 1, 5, C_PLUM);
        c.set(wx, wy - 2, C_MAGENTA);
        c.set(wx - 1, wy - 1, C_VOID);
        c.set(wx, wy - 1, C_VOID);
        c.set(wx + 1, wy - 1, C_VOID);
        c.set(wx - 1, wy, C_PINK); // Glowing eyes
        c.set(wx + 1, wy, C_PINK);
        c.set(wx, wy, C_VOID);
        // Swaying tail wisps
        let sway = if ((frame + w) & 2) == 0 { 1 } else { -1 };
        c.set(wx, wy + 1, C_PLUM);
        c.set(wx + sway, wy + 2, C_MAGENTA);
        c.set(wx - sway, wy + 3, C_PLUM);
    }
}

/// Draw crisp cyan/gold tracer bolts and impact spark bursts during active combat.
fn draw_combat_exchanges(
    c: &mut Canvas,
    frame: u32,
    ground_y: i32,
    stance: u8,
    final_stand: bool,
) {
    let bolts = if stance == 2 || final_stand { 3 } else { 2 };
    for b in 0..bolts {
        let period = 10u32;
        let t = (frame + b * 4) % period;
        let start_x = if stance == 2 { 114 } else { 104 };
        let start_y = if stance == 2 { ground_y - 4 } else { 44 + (b as i32) * 2 };
        let end_x = 142 - (b as i32 * 5);
        let end_y = ground_y - 4 - (b as i32 * 2);

        if t < 6 {
            let bx = start_x + ((end_x - start_x) * t as i32) / 6;
            let by = start_y + ((end_y - start_y) * t as i32) / 6;
            let col_head = if b == 0 { C_WHITE } else { C_GOLD };
            let col_tail = if stance == 1 { C_CYAN } else { C_ORANGE };
            c.set(bx, by, col_head);
            c.set(bx - 1, by, col_tail);
            if stance == 2 || final_stand {
                c.set(bx - 2, by, C_RED);
            }
        } else if t == 6 || t == 7 {
            // Impact spark burst!
            c.set(end_x, end_y, C_WHITE);
            c.set(end_x - 1, end_y - 1, C_GOLD);
            c.set(end_x + 1, end_y - 1, C_ORANGE);
            c.set(end_x - 1, end_y + 1, C_ORANGE);
            c.set(end_x + 1, end_y + 1, C_RED);
        }
    }
}

/// Draw two-speed diagonal wind-driven snow/ash, rising core sparks, and arcane motes.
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
    // Background slow diagonal snow/ash
    let bg_snow = if victory { 10 } else { 18 };
    for i in 0..bg_snow {
        let sx0 = hash(i, 101, seed) % (WIDTH as u32);
        let sy0 = hash(i, 107, seed) % (HEIGHT as u32 - 8);
        let x = ((sx0 + frame) % (WIDTH as u32)) as i32;
        let y = ((sy0 + frame / 2) % (HEIGHT as u32 - 8)) as i32;
        c.set(x, y, if victory { C_GOLD } else { C_STONE_MID });
    }

    // Foreground faster wind-driven snow/ash streaks
    let fg_snow = if victory { 8 } else { 16 };
    for i in 0..fg_snow {
        let sx0 = hash(i, 131, seed) % (WIDTH as u32);
        let sy0 = hash(i, 137, seed) % (HEIGHT as u32 - 6);
        let speed_x = 2 + (i as u32 & 1);
        let speed_y = 1 + (i as u32 & 1);
        let x = ((sx0 + frame * speed_x) % (WIDTH as u32)) as i32;
        let y = ((sy0 + frame * speed_y) % (HEIGHT as u32 - 6)) as i32;
        let col = if victory {
            C_GOLD
        } else if i % 3 == 0 {
            C_WHITE
        } else {
            C_SILVER
        };
        c.set(x, y, col);
        if i % 4 == 0 && !victory {
            c.set(x - 1, y - 1, C_SILVER);
        }
    }

    // Rising Incendium sparks around the core
    let spark_count = if defeated { 8 } else if victory { 22 } else { 18 };
    for i in 0..spark_count {
        let ox = (hash(i, 211, seed) % 26) as i32 - 13;
        let life = (frame + (hash(i, 223, seed) % 22)) % 22;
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

    // 1. Sky, stars, victory dawn rays, and drifting cloud/ash wisps.
    draw_sky_and_stars(&mut c, frame, ground_y, input.final_stand_active, input.victory, 0xA511);
    draw_cloud_wisps(&mut c, frame, ground_y, input.victory, input.final_stand_active, 0xC10D);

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

    // 3. Shattered Eclipse Sun centered above the keep with orbiting shards.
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

    // 4. Multi-layer jagged mountains & distant ruined pre-fall tower silhouettes.
    draw_mountains(&mut c, ground_y, input.victory, input.final_stand_active, 0x7777);

    // 5. Incendium Core background aura & Final Stand solar pillar.
    let core_x = 80;
    let core_y = 39;
    let pulse = triangle_wave(frame, 8) as i32;
    if defeated {
        c.dither_halo(core_x, core_y, 3, 12, C_BLOOD);
    } else if input.final_stand_active {
        c.dither_halo(core_x, core_y, 6, 28 + pulse, C_BLOOD);
        c.dither_halo(core_x, core_y, 4, 19 + pulse, C_ORANGE);
        c.dither_halo(core_x, core_y, 2, 12 + pulse, C_GOLD);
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
        // Ascending pulse ring along the solar pillar
        let ring_y = 40 - ((frame * 2) % 38) as i32;
        c.hline(core_x - 5, core_x + 5, ring_y, C_GOLD);
        c.hline(core_x - 3, core_x + 3, ring_y, C_WHITE);
    } else if input.victory {
        c.dither_halo(core_x, core_y, 7, 28 + pulse, C_ORANGE);
        c.dither_halo(core_x, core_y, 4, 18 + pulse, C_GOLD);
    } else {
        c.dither_halo(core_x, core_y, 5, 22 + pulse, C_BLOOD);
        c.dither_halo(core_x, core_y, 3, 14 + pulse, C_ORANGE);
        c.dither_halo(core_x, core_y, 2, 8 + (pulse / 2), C_GOLD);
    }

    // 6. Living Fortress Architecture: stepped ramparts, sloped buttresses, snow caps, keep.
    // Sloped outer stone buttresses
    draw_buttress(&mut c, 41, 52, ground_y, -1, C_SLATE, C_INDIGO);
    draw_buttress(&mut c, 118, 52, ground_y, 1, C_SLATE, C_INDIGO);

    // Left & right rampart walls (x: 49..66, x: 94..111, y: 50..66)
    draw_stone_rect(&mut c, 49, 50, 17, 16, C_STONE_DARK, C_SLATE, C_STONE_MID);
    draw_stone_rect(&mut c, 94, 50, 17, 16, C_STONE_DARK, C_SLATE, C_STONE_MID);
    // Rampart crenellations + crisp snow caps
    for x in (49..65).step_by(4) {
        c.fill_rect(x, 47, 2, 3, C_STONE_DARK);
        c.hline(x, x + 1, 47, C_WHITE);
    }
    for x in (95..111).step_by(4) {
        c.fill_rect(x, 47, 2, 3, C_STONE_DARK);
        c.hline(x, x + 1, 47, C_WHITE);
    }
    // Core-facing top highlight vs outer shadow
    c.hline(49, 65, 50, C_SILVER);
    c.hline(94, 110, 50, C_SILVER);
    c.vline(49, 51, 65, C_INDIGO);
    c.vline(110, 51, 65, C_INDIGO);

    // Corner watchtowers (left x: 42..51, right x: 109..118, y: 40..66)
    draw_stone_rect(&mut c, 42, 40, 9, 26, C_SLATE, C_INDIGO, C_STONE_DARK);
    draw_stone_rect(&mut c, 109, 40, 9, 26, C_SLATE, C_INDIGO, C_STONE_DARK);
    for bx in [42, 46, 49, 109, 113, 116] {
        c.fill_rect(bx, 37, 2, 3, C_STONE_DARK);
        c.hline(bx, bx + 1, 37, C_WHITE);
    }
    // Warm masonry rim highlights facing the Incendium Core vs cool outer shadows
    c.vline(50, 41, 65, C_STONE_MID);
    c.vline(109, 41, 65, C_STONE_MID);
    c.vline(42, 41, 65, C_INDIGO);
    c.vline(117, 41, 65, C_INDIGO);
    // Arrow slits
    c.vline(46, 45, 48, C_VOID);
    c.vline(113, 45, 48, C_VOID);
    c.vline(46, 55, 58, C_VOID);
    c.vline(113, 55, 58, C_VOID);

    // Central Keep (x: 64..96, y: 34..66)
    draw_stone_rect(&mut c, 64, 34, 32, 32, C_STONE_DARK, C_SLATE, C_STONE_MID);
    draw_stone_rect(&mut c, 60, 42, 5, 24, C_SLATE, C_INDIGO, C_STONE_DARK);
    draw_stone_rect(&mut c, 95, 42, 5, 24, C_SLATE, C_INDIGO, C_STONE_DARK);
    for x in (64..96).step_by(4) {
        if x >= 74 && x <= 84 {
            continue;
        }
        c.fill_rect(x, 31, 2, 3, C_STONE_DARK);
        c.hline(x, x + 1, 31, C_WHITE);
    }

    // Tall central Incendium spire cradling the glowing core crystal + orbiting rune sparks
    draw_stone_rect(&mut c, 73, 30, 3, 18, C_SLATE, C_INDIGO, C_STONE_MID);
    draw_stone_rect(&mut c, 84, 30, 3, 18, C_SLATE, C_INDIGO, C_STONE_MID);
    c.fill_rect(72, 28, 3, 2, C_STONE_MID);
    c.fill_rect(85, 28, 3, 2, C_STONE_MID);
    c.hline(72, 74, 28, C_SILVER);
    c.hline(85, 87, 28, C_SILVER);
    c.hline(73, 86, 47, C_STONE_MID);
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
        // 4 orbiting golden/orange rune sparks around the Incendium Core
        for i in 0..4u32 {
            let a = ((frame + i * 4) & 15) as usize;
            let rx = core_x + (COS16[a] * 6) / 16;
            let ry = core_y + (SIN16[a] * 4) / 16;
            c.set(rx, ry, if (i + frame) & 1 == 0 { C_WHITE } else { C_GOLD });
        }
    }

    // Animated cyan arcane glow inside research spire windows when scientists > 0
    let lab_lit = input.scientists > 0 && !defeated;
    for wx in [68, 89] {
        c.fill_rect(wx, 40, 3, 5, if lab_lit { C_CYAN } else { C_INDIGO });
        if lab_lit {
            let scan_y = 40 + ((frame + wx as u32) % 5) as i32;
            c.set(wx + 1, scan_y, C_WHITE);
            c.dither_halo(wx + 1, 42, 1, 6, C_GREEN);
        }
        c.hline(wx - 1, wx + 3, 45, C_STONE_MID);
    }

    // Arched Main Gate & Barred Iron Portcullis (x: 74..86, y: 54..66)
    c.fill_rect(74, 56, 12, 10, C_VOID);
    c.hline(75, 84, 55, C_VOID);
    c.hline(77, 82, 54, C_VOID);
    c.hline(76, 83, 53, C_STONE_MID);
    c.set(74, 54, C_STONE_MID);
    c.set(75, 54, C_STONE_MID);
    c.set(84, 54, C_STONE_MID);
    c.set(85, 54, C_STONE_MID);
    for gx in [76, 78, 80, 82, 84] {
        c.vline(gx, 56, 65, C_STONE_DARK);
    }
    for gy in [58, 61, 64] {
        c.hline(74, 85, gy, C_SLATE);
    }
    if !defeated {
        c.fill_rect(77, 57, 6, 4, if input.final_stand_active { C_ORANGE } else { C_BLOOD });
        c.set(79, 59, C_GOLD);
        c.set(80, 59, C_ORANGE);
    }

    // Multi-segment cloth-wave banners color-coded to stance
    let (ban_a, ban_b) = match input.stance {
        1 => (C_CYAN, C_GREEN),
        2 => (C_RED, C_ORANGE),
        _ => (C_GOLD, C_RED),
    };
    if !defeated {
        draw_banner(&mut c, 66, 22, 12, frame, ban_a, ban_b, false);
        draw_banner(&mut c, 94, 22, 12, frame + 3, ban_a, ban_b, false);
    } else {
        c.vline(66, 27, 34, C_STONE_DARK);
        c.set(67, 29, C_BLOOD);
    }

    // 6-frame organic flickering torch braziers with smoke puffs & rising embers
    let torches_lit = !defeated;
    draw_torch(&mut c, 46, 39, frame, torches_lit);
    draw_torch(&mut c, 113, 39, frame + 2, torches_lit);
    draw_torch(&mut c, 71, 56, frame + 1, torches_lit);
    draw_torch(&mut c, 89, 56, frame + 4, torches_lit);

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
        if defeated {
            c.fill_rect(101, 47, 7, 10, C_VOID);
            c.fill_rect(102, 57, 5, 3, C_INDIGO);
            draw_wall_fire(&mut c, 103, 56, 5, frame, 17);
            draw_wall_fire(&mut c, 54, 49, 4, frame + 2, 9);
            for i in 0..10 {
                let sx = 100 + ((i * 3) % 14) - ((frame / 3) as i32 % 4);
                let sy = 44 - ((frame + i as u32 * 4) % 24) as i32;
                c.set(sx, sy, if i & 1 == 0 { C_INDIGO } else { C_SLATE });
                c.set(sx + 1, sy, C_VOID);
            }
        }
    }

    // 8. Terraced Frozen Ground (y: 66..90) + contact shadows & light reflection pools.
    for y in ground_y..HEIGHT as i32 {
        for x in 0..WIDTH as i32 {
            let depth = y - ground_y;
            let col = if depth == 0 {
                if bayer(x, y) < 12 { C_SILVER } else { C_STONE_MID }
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

    // Wall base contact shadow
    c.hline(41, 118, ground_y, C_INDIGO);

    // Warm/arcane light reflection pools cast onto the snow
    if !defeated {
        let glow_p = (triangle_wave(frame, 8) & 1) as i32;
        c.dither_pool(80, ground_y + 1, 14 + glow_p, 2, C_ORANGE, 12);
        c.dither_pool(80, ground_y, 7, 1, C_GOLD, 14);
        c.dither_pool(46, ground_y + 1, 7, 1, C_ORANGE, 6);
        c.dither_pool(113, ground_y + 1, 7, 1, C_ORANGE, 6);
        if lab_lit {
            c.dither_pool(69, ground_y + 1, 5, 1, C_CYAN, 7);
            c.dither_pool(90, ground_y + 1, 5, 1, C_CYAN, 7);
        }
    }
    if input.farmers > 0 && !defeated {
        c.dither_pool(28, ground_y + 1, 12, 2, C_CYAN, 9);
    }
    if input.miners > 0 && !defeated {
        c.dither_pool(8, ground_y + 1, 7, 1, C_ORANGE, 9);
    }
    if !input.victory {
        c.dither_pool(138, ground_y + 2, 16, 2, C_PLUM, 12);
        if input.demon_strength_int >= 5 || defeated {
            c.dither_pool(142, ground_y + 1, 10, 1, C_MAGENTA, 8);
        }
    }

    // 9. Hydroponic Greenhouse Dome (left, cx=28, r=9) with glass ribs & swaying emerald plants.
    let dome_cx = 28;
    let dome_r = 9;
    let farms_active = input.farmers > 0 && !defeated;
    draw_contact_shadow(&mut c, dome_cx, ground_y, dome_r + 1);
    for dy in -dome_r..=0 {
        for dx in -dome_r..=dome_r {
            let d2 = dx * dx + dy * dy;
            if d2 <= dome_r * dome_r {
                let px = dome_cx + dx;
                let py = ground_y + dy;
                if d2 >= (dome_r - 1) * (dome_r - 1) {
                    c.set(px, py, if farms_active { C_CYAN } else { C_STONE_MID });
                } else if farms_active {
                    // Warm interior mist
                    c.set(px, py, if bayer(px, py) < 5 && dy >= -6 { C_GREEN } else { C_INDIGO });
                } else {
                    c.set(px, py, C_INDIGO);
                }
            }
        }
    }
    // Swaying glowing emerald plants inside
    if farms_active {
        let sway = if (frame / 3) & 1 == 0 { 0 } else { 1 };
        for px in [23, 26, 29, 32] {
            let ph = 3 + ((px + frame as i32) & 1);
            c.vline(px, ground_y - ph, ground_y - 1, C_GREEN);
            c.set(px + sway, ground_y - ph, C_CYAN);
            if px == 26 || px == 32 {
                c.set(px, ground_y - ph - 1, C_WHITE);
            }
        }
    }
    // Curved glass rib lines
    c.vline(dome_cx, ground_y - dome_r + 1, ground_y - 1, if farms_active { C_SILVER } else { C_STONE_DARK });
    c.line(dome_cx - 4, ground_y - dome_r + 2, dome_cx - 6, ground_y - 1, if farms_active { C_SILVER } else { C_STONE_DARK });
    c.line(dome_cx + 4, ground_y - dome_r + 2, dome_cx + 6, ground_y - 1, if farms_active { C_SILVER } else { C_STONE_DARK });
    if farms_active {
        c.dither_halo(dome_cx, ground_y - 3, 2, 10, C_GREEN);
    }

    // 10. Mining Outpost (far left): timber A-frame headframe, pulley rope, bucket, shard veins.
    draw_stone_rect(&mut c, 2, 57, 13, 9, C_SLATE, C_INDIGO, C_STONE_DARK);
    c.fill_rect(5, 60, 7, 6, C_VOID);
    c.hline(4, 12, 59, C_STONE_MID);
    c.vline(4, 59, 65, C_STONE_MID);
    c.vline(12, 59, 65, C_STONE_MID);

    // Timber A-frame headframe rising above the mine mouth
    let active_mine = input.miners > 0 && !defeated;
    c.line(3, 57, 8, 49, C_STONE_DARK);
    c.line(13, 57, 8, 49, C_STONE_DARK);
    c.hline(5, 11, 53, C_STONE_MID);
    c.set(8, 49, C_SILVER); // Pulley wheel

    // Pulsing pink shard crystal veins inside the tunnel
    let vein_hi = if active_mine && (frame / 3) & 1 == 0 { C_WHITE } else { C_PINK };
    c.set(6, 62, C_MAGENTA);
    c.set(6, 63, vein_hi);
    c.set(10, 61, C_MAGENTA);
    c.set(11, 62, vein_hi);
    if active_mine {
        // Animated descending/ascending pulley rope & ore bucket
        let bucket_y = 52 + triangle_wave(frame, 16) as i32;
        c.vline(8, 50, bucket_y, C_SILVER);
        c.fill_rect(7, bucket_y, 3, 2, C_STONE_MID);
        c.set(8, bucket_y, C_PINK); // Glowing shard ore inside bucket

        // Flickering warm lantern light
        let sway = if (frame / 3) & 1 == 0 { 0 } else { 1 };
        let lx = 5 + sway;
        let ly = 61;
        c.dither_halo(lx, ly, 1, 4, C_BLOOD);
        c.set(lx, ly, C_GOLD);
        c.set(lx, ly + 1, C_ORANGE);
    }

    // 11. Articulated Multi-Frame Characters (max 5 visible per role).
    let vis_farmers = input.farmers.min(5);
    for i in 0..vis_farmers {
        let fx = 19 + (i as i32) * 4;
        draw_farmer_sprite(&mut c, fx, ground_y, frame, i);
    }

    if active_mine {
        let vis_miners = input.miners.min(4);
        for i in 0..vis_miners {
            let mx = 7 + (i as i32) * 3;
            draw_miner_sprite(&mut c, mx, ground_y, frame, i);
        }
        // Hauling glowing shard cart back & forth toward the gate
        let cart_x = 16 + (triangle_wave(frame, 48) * 18 / 24) as i32;
        draw_shard_cart(&mut c, cart_x, ground_y, frame);
    }

    let vis_soldiers = input.soldiers.min(5);
    let shimmer_x = 50 + ((frame * 2) % 60) as i32;
    for i in 0..vis_soldiers {
        if input.stance == 2 {
            // SALLY_FORTH: charging/thrusting spears outside the east gate!
            let charge = ((frame / 2) % 6) as i32;
            let sx = 95 + (i as i32) * 5 + charge;
            draw_soldier_sprite(&mut c, sx, ground_y, frame, 2, i, shimmer_x);
        } else if input.stance == 1 {
            // MAN_THE_WALLS: locked shield wall with moving cyan shimmer glint.
            let sx = if i < 3 {
                52 + (i as i32) * 5
            } else {
                96 + ((i - 3) as i32) * 5
            };
            draw_soldier_sprite(&mut c, sx, 47, frame, 1, i, shimmer_x);
        } else {
            // STANDARD: animated marching patrol along the ramparts.
            let patrol = triangle_wave(frame + i * 3, 12) as i32 - 3;
            let sx = if i < 3 {
                52 + (i as i32) * 5 + patrol / 2
            } else {
                97 + ((i - 3) as i32) * 5 + patrol / 2
            };
            draw_soldier_sprite(&mut c, sx, 47, frame, 0, i, shimmer_x);
        }
    }

    if !defeated {
        if input.hero_ready {
            if input.stance == 2 {
                draw_hero_sprite(&mut c, 120, ground_y, frame, true);
            } else {
                draw_hero_sprite(&mut c, 80, 52, frame, true);
            }
        } else {
            // Recovering/injured: kneeling resting silhouette beneath the glowing archway!
            draw_hero_kneeling(&mut c, 80, ground_y, frame);
        }
    }

    if !input.victory {
        draw_void_demons(&mut c, ground_y, frame, input.demon_strength_int, defeated);
    }

    // Active combat exchanges when soldiers hold the line against strong Void presence.
    if input.soldiers > 0 && input.demon_strength_int >= 5 && !input.game_over && !input.victory {
        draw_combat_exchanges(&mut c, frame, ground_y, input.stance, input.final_stand_active);
    }

    // 12. Two-speed diagonal snow/ash, rising core embers, and arcane motes.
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

/// Render the dramatic full-bleed `160x90` animated title screen backdrop (v2).
pub fn render_menu(frame: u32, out_rgba: &mut [u8; FRAME_BYTES]) {
    let mut c = Canvas::new(C_VOID);
    let horizon_y: i32 = 62;

    // 1. Deep night-to-plum Bayer-dithered sky, stars & drifting cloud/ash wisps.
    draw_sky_and_stars(&mut c, frame, horizon_y, false, false, 0xCAFE);
    draw_cloud_wisps(&mut c, frame, horizon_y, false, false, 0xBEAD);

    // 2. Twin pulsing magenta Void Rifts framing the left and right horizon.
    draw_void_rift(&mut c, 18, 14, 28, 1, frame, 4, 0x1111);
    draw_void_rift(&mut c, 140, 10, 32, -1, frame + 4, 4, 0x2222);
    draw_void_rift(&mut c, 126, 22, 18, 1, frame + 2, 2, 0x3333);

    // 3. Towering Shattered Eclipse Sun with orbiting debris shards.
    draw_eclipse(&mut c, 80, 25, 15, frame, false, false, false);

    // 4. Multi-layer jagged mountains & distant ruined tower silhouettes.
    draw_mountains(&mut c, horizon_y + 4, false, false, 0x8888);

    // Slowly drifting valley mist layers behind the central rocky cliff.
    let mist_shift = (frame / 3) as i32;
    for y in (horizon_y - 4)..(horizon_y + 8) {
        for x in 0..WIDTH as i32 {
            let wave = (hash((x + mist_shift) / 8, y / 2, 0xD157) % 12) as i32;
            let lvl = if y < horizon_y { wave / 2 } else { wave };
            c.set_dither(x, y, if y < horizon_y + 2 { C_SLATE } else { C_INDIGO }, lvl);
        }
    }

    // Distant marching animated Void silhouettes along the valley ridge.
    for i in 0..5u32 {
        let vx = 148 - (((frame / 2) + i * 11) % 44) as i32;
        let vy = horizon_y + 3;
        let bob = if ((frame / 2) + i) & 1 == 0 { 0 } else { -1 };
        c.vline(vx, vy - 4 + bob, vy, C_VOID);
        c.set(vx, vy - 5 + bob, C_PLUM);
        c.set(vx - 1, vy - 3 + bob, C_PINK); // Glowing distant eye
    }
    for i in 0..4u32 {
        let vx = 12 + (((frame / 2) + i * 9) % 32) as i32;
        let vy = horizon_y + 3;
        let bob = if ((frame / 2) + i) & 1 == 0 { 0 } else { -1 };
        c.vline(vx, vy - 4 + bob, vy, C_VOID);
        c.set(vx, vy - 5 + bob, C_PLUM);
        c.set(vx + 1, vy - 3 + bob, C_MAGENTA);
    }

    // 5. Warm Incendium Core atmospheric glow behind the ruined Bastion heart.
    let core_x = 80;
    let core_y = 53;
    let pulse = triangle_wave(frame, 10) as i32;
    c.dither_halo(core_x, core_y, 6, 30 + pulse, C_BLOOD);
    c.dither_halo(core_x, core_y, 4, 20 + pulse, C_ORANGE);
    c.dither_halo(core_x, core_y, 2, 12 + pulse / 2, C_GOLD);

    // 6. Ruined Bastion silhouette perched on a layered rocky cliff.
    for y in 62..HEIGHT as i32 {
        let half_w = 24 + (y - 62) * 2;
        for x in (80 - half_w)..=(80 + half_w) {
            let jitter = (hash(x / 2, y / 2, 0xF00D) % 5) as i32 - 2;
            let dist = (x - 80).abs();
            if dist <= half_w + jitter {
                let col = if y == 62 && dist < 24 {
                    C_SILVER
                } else if y == 63 && dist < 26 {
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
    // Warm golden glow pool cast across the cliff ledge
    c.dither_pool(80, 64, 16, 3, C_ORANGE, 10);
    c.dither_pool(80, 63, 9, 2, C_GOLD, 12);

    // Ruined flanking bastion walls
    draw_stone_rect(&mut c, 48, 56, 18, 12, C_INDIGO, C_VOID, C_SLATE);
    draw_stone_rect(&mut c, 94, 56, 18, 12, C_INDIGO, C_VOID, C_SLATE);
    for &(bx, bh) in &[(48, 4), (53, 2), (59, 3), (95, 3), (101, 5), (107, 2)] {
        c.fill_rect(bx, 56 - bh, 3, bh, C_SLATE);
        c.hline(bx, bx + 2, 56 - bh, C_STONE_MID);
    }

    // Central tall ruined spire silhouette
    draw_stone_rect(&mut c, 65, 44, 30, 22, C_SLATE, C_INDIGO, C_STONE_DARK);
    draw_stone_rect(&mut c, 72, 36, 16, 12, C_SLATE, C_INDIGO, C_STONE_DARK);
    c.fill_rect(72, 33, 3, 3, C_STONE_DARK);
    c.fill_rect(85, 31, 3, 5, C_STONE_DARK);
    c.set(86, 30, C_WHITE);
    c.set(73, 32, C_SILVER);

    // Warm rim lighting around the glowing core chamber
    c.fill_rect(76, 46, 8, 13, C_VOID);
    let flick = (frame & 1) as i32;
    c.fill_rect(77, 48 + flick, 6, 9 - flick, C_ORANGE);
    c.fill_rect(78, 49 + flick, 4, 7 - flick, C_GOLD);
    c.fill_rect(79, 50, 2, 4, C_WHITE);
    c.vline(75, 46, 59, C_ORANGE);
    c.vline(84, 46, 59, C_ORANGE);

    // Tattered waving banner on the ruined left spire shoulder
    draw_banner(&mut c, 65, 36, 9, frame, C_RED, C_ORANGE, true);

    // Flickering 6-frame braziers with smoke puffs on the ruined walls
    draw_torch(&mut c, 54, 54, frame, true);
    draw_torch(&mut c, 106, 54, frame + 3, true);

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

    // 8. Drifting amber embers, two-speed wind-driven snow & cyan/pink arcane motes.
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
            miners: 4,
            soldiers: 5,
            scientists: 2,
            hero_ready: true,
            stance: 1,
            final_stand_active: false,
            final_stand_turns: 0,
            demon_strength_int: 10,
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

        // Menu across multiple animation frames
        for frame in [0, 2, 5, 9, 14] {
            render_menu(frame, &mut buf);
            assert_strict_palette(&buf, &format!("menu@{frame}"));
        }

        // Standard, hero recovering, sally forth, final stand, defeat, victory
        let states = [
            sample_scene(),
            SceneInput {
                hero_ready: false,
                stance: 0,
                ..sample_scene()
            },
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
            for f in [0u32, 3, 7] {
                render_fortress(state, i as u32 * 4 + f, &mut buf);
                assert_strict_palette(&buf, &format!("fortress_state_{i}@f{f}"));
            }
        }
    }

    #[test]
    fn animation_proof() {
        let input = sample_scene();
        let mut f0 = [0u8; FRAME_BYTES];
        let mut f3 = [0u8; FRAME_BYTES];
        let mut f7 = [0u8; FRAME_BYTES];

        render_fortress(&input, 0, &mut f0);
        render_fortress(&input, 3, &mut f3);
        render_fortress(&input, 7, &mut f7);
        assert_ne!(f0, f3, "render_fortress must animate between frame 0 and frame 3");
        assert_ne!(f3, f7, "render_fortress must animate between frame 3 and frame 7");

        // Verify hero_ready=false differs from hero_ready=true
        let mut injured = [0u8; FRAME_BYTES];
        render_fortress(&SceneInput { hero_ready: false, ..input }, 0, &mut injured);
        assert_ne!(f0, injured, "hero_ready=false kneeling silhouette must render differently");

        // Verify SALLY_FORTH, final_stand, victory produce distinct scenes
        let mut sally = [0u8; FRAME_BYTES];
        let mut final_stand = [0u8; FRAME_BYTES];
        let mut victory = [0u8; FRAME_BYTES];
        render_fortress(&SceneInput { stance: 2, ..input }, 0, &mut sally);
        render_fortress(&SceneInput { final_stand_active: true, ..input }, 0, &mut final_stand);
        render_fortress(&SceneInput { game_over: true, victory: true, ..input }, 0, &mut victory);
        assert_ne!(f0, sally);
        assert_ne!(f0, final_stand);
        assert_ne!(f0, victory);

        // Menu animation across multiple frames
        render_menu(0, &mut f0);
        render_menu(3, &mut f3);
        render_menu(7, &mut f7);
        assert_ne!(f0, f3, "render_menu must animate between frame 0 and frame 3");
        assert_ne!(f3, f7, "render_menu must animate between frame 3 and frame 7");
    }
}
