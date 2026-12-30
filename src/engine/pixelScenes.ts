import type { GameState } from './types';

export const SCENE_WIDTH = 320;
export const SCENE_HEIGHT = 180;

export type SceneMode = 'bastion' | 'crew' | 'scanner' | 'gate' | 'forge' | 'archives';

/** Exact 16-color NightFall palette matching rust/src/pixel_art.rs */
export const P = {
    VOID: '#07070c',
    INDIGO: '#141422',
    SLATE: '#232338',
    STONE_DARK: '#3a3d56',
    STONE_MID: '#5a607a',
    SILVER: '#8b9bb4',
    WHITE: '#e8eef5',
    PLUM: '#2c1428',
    MAGENTA: '#7a1c4b',
    PINK: '#cc33aa',
    BLOOD: '#7a131c',
    RED: '#e03c28',
    ORANGE: '#f48c25',
    GOLD: '#ffd94a',
    GREEN: '#1e6b4f',
    CYAN: '#33d6a6',
} as const;

export const NIGHTFALL_PALETTE: ReadonlySet<string> = new Set(Object.values(P));

const BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
];

/** Integer 64-step cosine/sine lookup tables scaled by 1024 (-1024..=1024). */
const COS64: readonly number[] = [
    1024, 1019, 1004, 980, 946, 903, 851, 791, 724, 650, 569, 483, 392, 297, 200, 100,
    0, -100, -200, -297, -392, -483, -569, -650, -724, -791, -851, -903, -946, -980, -1004, -1019,
    -1024, -1019, -1004, -980, -946, -903, -851, -791, -724, -650, -569, -483, -392, -297, -200, -100,
    0, 100, 200, 297, 392, 483, 569, 650, 724, 791, 851, 903, 946, 980, 1004, 1019,
];

const SIN64: readonly number[] = [
    0, 100, 200, 297, 392, 483, 569, 650, 724, 791, 851, 903, 946, 980, 1004, 1019,
    1024, 1019, 1004, 980, 946, 903, 851, 791, 724, 650, 569, 483, 392, 297, 200, 100,
    0, -100, -200, -297, -392, -483, -569, -650, -724, -791, -851, -903, -946, -980, -1004, -1019,
    -1024, -1019, -1004, -980, -946, -903, -851, -791, -724, -650, -569, -483, -392, -297, -200, -100,
];

function hash(x: number, y: number, seed: number): number {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
}

function triangleWave(t: number, period: number): number {
    const half = Math.floor(period / 2);
    if (half === 0) return 0;
    const m = t % period;
    return m < half ? m : period - m;
}

function intSqrt(n: number): number {
    if (n <= 0) return 0;
    let x = n;
    let y = (x + 1) >> 1;
    while (y < x) {
        x = y;
        y = (x + Math.floor(n / x)) >> 1;
    }
    return x;
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, w = 1, h = 1): void {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iw = Math.floor(w);
    const ih = Math.floor(h);
    if (iw <= 0 || ih <= 0) return;
    if (ix + iw <= 0 || iy + ih <= 0 || ix >= SCENE_WIDTH || iy >= SCENE_HEIGHT) return;
    const cx = ix < 0 ? 0 : ix;
    const cy = iy < 0 ? 0 : iy;
    const cw = ix + iw > SCENE_WIDTH ? SCENE_WIDTH - cx : ix + iw - cx;
    const ch = iy + ih > SCENE_HEIGHT ? SCENE_HEIGHT - cy : iy + ih - cy;
    ctx.fillStyle = color;
    ctx.fillRect(cx, cy, cw, ch);
}

function ditherBand(
    ctx: CanvasRenderingContext2D,
    y0: number,
    y1: number,
    top: string,
    bottom: string,
    x0 = 0,
    x1 = SCENE_WIDTH,
    step = 1,
): void {
    const iy0 = Math.floor(y0);
    const iy1 = Math.floor(y1);
    const span = Math.max(1, iy1 - iy0);
    for (let y = iy0; y < iy1; y += step) {
        const t = Math.floor(((y - iy0) * 16) / span);
        for (let x = Math.floor(x0); x < Math.floor(x1); x += step) {
            const threshold = BAYER4[y & 3]![x & 3]!;
            px(ctx, x, y, t > threshold ? bottom : top, step, step);
        }
    }
}

/**
 * Tiny integer pixel buffer that stamps a 1px VOID_BLACK outline around sprites
 * so every character and demon pops crisply off busy backgrounds.
 */
interface StampRect {
    rx: number;
    ry: number;
    w: number;
    h: number;
    color: string;
}

function flushOutlinedSprite(
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    rects: readonly StampRect[],
    facingRight: boolean,
    scale: number,
): void {
    const s = Math.max(1, Math.floor(scale));
    const ix = Math.floor(ox);
    const iy = Math.floor(oy);

    // 1. Dark 1px silhouette outline pass (4-neighbor)
    for (const r of rects) {
        const dx = facingRight ? r.rx : -(r.rx + r.w);
        const sx = ix + dx * s;
        const sy = iy + r.ry * s;
        const sw = r.w * s;
        const sh = r.h * s;
        px(ctx, sx - 1, sy, P.VOID, sw + 2, sh);
        px(ctx, sx, sy - 1, P.VOID, sw, sh + 2);
    }

    // 2. Interior color pass
    for (const r of rects) {
        const dx = facingRight ? r.rx : -(r.rx + r.w);
        px(ctx, ix + dx * s, iy + r.ry * s, r.color, r.w * s, r.h * s);
    }
}

type WorkerRole = 'farmer' | 'miner' | 'soldier' | 'scientist';

/**
 * Crisp outlined worker sprite with strict top-left key light and discrete
 * integer animation frames (4-frame walk, 3-frame action, 2-frame idle).
 */
function drawCharacter(
    ctx: CanvasRenderingContext2D,
    cx: number,
    feetY: number,
    role: WorkerRole,
    frame: number,
    walking: boolean,
    facingRight = true,
    scale = 1,
): void {
    const s = Math.max(1, Math.floor(scale));
    const ox = Math.floor(cx);
    const oy = Math.floor(feetY);
    const walkFrame = walking ? ((frame >> 1) & 3) : 0;
    const bob = walking ? (walkFrame === 1 || walkFrame === 3 ? -1 : 0) : ((frame >> 3) & 1 ? -1 : 0);
    const actionFrame = Math.floor(frame / 2) % 3; // 0=windup, 1=impact, 2=recover

    const leftLegX = walking ? (walkFrame === 1 ? -3 : walkFrame === 3 ? -1 : -2) : -2;
    const rightLegX = walking ? (walkFrame === 1 ? 1 : walkFrame === 3 ? 3 : 1) : 1;

    // Ground contact shadow
    px(ctx, ox - 4 * s, oy - s, P.VOID, 8 * s, s * 2);

    const rects: StampRect[] = [];
    const add = (rx: number, ry: number, color: string, w = 1, h = 1) => {
        rects.push({ rx, ry: ry + bob, w, h, color });
    };

    // Boots / Legs
    add(leftLegX, -3, P.STONE_DARK, 2, 3);
    add(rightLegX, -3, P.INDIGO, 2, 3);

    if (role === 'farmer') {
        add(-3, -8, P.GREEN, 6, 5);
        add(-3, -8, P.CYAN, 2, 3); // top-left highlight
        add(-3, -5, P.ORANGE, 6, 1); // belt
        add(-2, -12, P.WHITE, 4, 4);
        add(1, -11, P.SLATE, 1, 1);
        add(-4, -13, P.GOLD, 8, 1);
        add(-3, -14, P.ORANGE, 6, 1);
        add(-2, -15, P.GOLD, 4, 1);
        const toolY = actionFrame === 1 ? -8 : actionFrame === 0 ? -11 : -9;
        add(3, toolY, P.ORANGE, 1, 7);
        add(3, toolY - 1, P.CYAN, 3, 2);
    } else if (role === 'miner') {
        add(-3, -8, P.STONE_DARK, 6, 5);
        add(-3, -8, P.STONE_MID, 3, 4); // top-left lit shoulder
        add(-3, -5, P.INDIGO, 6, 1);
        add(-2, -12, P.WHITE, 4, 4);
        add(1, -11, P.VOID, 1, 1);
        add(-3, -14, P.ORANGE, 6, 2);
        add(2, -14, P.GOLD, 2, 1); // headlamp
        if (actionFrame === 1) {
            // Down-strike impact
            add(3, -8, P.ORANGE, 1, 4);
            add(4, -5, P.SILVER, 2, 3);
        } else if (actionFrame === 0) {
            // Overhead windup
            add(2, -15, P.ORANGE, 1, 7);
            add(0, -16, P.SILVER, 4, 1);
            add(3, -15, P.PINK, 1, 2);
        } else {
            // Mid recover
            add(3, -11, P.ORANGE, 1, 5);
            add(3, -12, P.SILVER, 3, 1);
        }
    } else if (role === 'soldier') {
        const capeWave = (frame >> 1) & 1;
        add(-5, -9, P.BLOOD, 2, 6 + capeWave);
        add(-4, -8, P.RED, 2, 5);
        add(-3, -9, P.STONE_MID, 6, 6);
        add(-3, -9, P.SILVER, 3, 2); // top-left armor sheen
        add(-3, -5, P.GOLD, 6, 1);
        add(-2, -13, P.STONE_MID, 5, 4);
        add(-2, -13, P.SILVER, 2, 2);
        add(0, -11, P.GOLD, 2, 1); // visor
        add(-1, -15, P.RED, 4, 2); // crest
        add(2, -8, P.STONE_DARK, 3, 5);
        add(3, -7, P.GOLD, 1, 3);
        add(4, -14, P.SILVER, 1, 11);
        add(4, -15, P.CYAN, 1, 2);
    } else {
        add(-3, -9, P.SLATE, 6, 6);
        add(-3, -9, P.STONE_MID, 2, 4); // top-left robe fold
        add(-3, -4, P.GOLD, 6, 1);
        add(-3, -13, P.SLATE, 6, 4);
        add(-2, -12, P.WHITE, 4, 3);
        add(0, -11, P.CYAN, 3, 1);
        add(-2, -14, P.STONE_MID, 4, 1);
        const orbY = -9 - ((frame >> 2) & 1);
        add(4, orbY, P.CYAN, 2, 2);
        add(4, orbY, P.WHITE, 1, 1);
    }

    flushOutlinedSprite(ctx, ox, oy, rects, facingRight, s);

    // Miner impact spark burst (drawn outside outline for bright emissive pop)
    if (role === 'miner' && actionFrame === 1) {
        const sx = facingRight ? ox + 6 * s : ox - 7 * s;
        const sy = oy - 5 * s;
        px(ctx, sx, sy, P.GOLD, 2 * s, s);
        px(ctx, sx + (facingRight ? 2 : -2) * s, sy - 2 * s, P.PINK, s, s);
    }
}

/**
 * Outlined horned Void Demon silhouette with 4-frame emerge lurch.
 */
function drawDemon(
    ctx: CanvasRenderingContext2D,
    cx: number,
    feetY: number,
    frame: number,
    scale: number,
    isElite = false,
): void {
    const s = Math.max(1, Math.floor(scale));
    const ox = Math.floor(cx);
    const oy = Math.floor(feetY);
    const lurch = frame & 3;
    const bob = lurch === 1 || lurch === 3 ? -1 : 0;
    const bodyCol = isElite ? P.BLOOD : P.PLUM;
    const trimCol = isElite ? P.RED : P.MAGENTA;
    const eyeCol = isElite ? P.GOLD : P.RED;

    px(ctx, ox - 5 * s, oy - s, P.VOID, 10 * s, 2 * s);

    const rects: StampRect[] = [];
    const add = (rx: number, ry: number, color: string, w = 1, h = 1) => {
        rects.push({ rx, ry: ry + bob, w, h, color });
    };

    if (isElite) {
        add(-10, -14, P.PLUM, 5, 4);
        add(-11, -15, P.MAGENTA, 3, 2);
        add(5, -14, P.PLUM, 5, 4);
        add(8, -15, P.MAGENTA, 3, 2);
    }

    const lOff = lurch & 1 ? -1 : 0;
    add(-3, -4, bodyCol, 2, 4);
    add(1 + lOff, -4, bodyCol, 2, 4);

    // Hunched torso with top-left magenta rim highlight
    add(-5, -11, bodyCol, 10, 7);
    add(-5, -11, trimCol, 5, 2);

    // Raised claws
    const armShift = lurch === 1 ? -1 : lurch === 3 ? 1 : 0;
    add(-7, -10 + armShift, bodyCol, 2, 5);
    add(-8, -6 + armShift, trimCol, 2, 2);
    add(5, -10 - armShift, bodyCol, 2, 5);
    add(6, -6 - armShift, trimCol, 2, 2);

    // Horned head
    add(-3, -14, bodyCol, 6, 4);
    add(-5, -17, P.STONE_DARK, 2, 3);
    add(-6, -18, trimCol, 2, 1);
    add(3, -17, P.STONE_DARK, 2, 3);
    add(4, -18, trimCol, 2, 1);

    // Eyes & maw
    add(-2, -13, eyeCol, 1, 1);
    add(1, -13, eyeCol, 1, 1);
    add(-1, -11, isElite ? P.ORANGE : P.PINK, 2, 1);

    flushOutlinedSprite(ctx, ox, oy, rects, true, s);
}

/** Shared native 320x180 sky + twinkling stars + shattered eclipse helper. */
function drawNightSkyAndEclipse(
    ctx: CanvasRenderingContext2D,
    frame: number,
    eclipseX: number,
    eclipseY: number,
    eclipseR: number,
    mode: 'normal' | 'finalStand' | 'victory',
): void {
    const horizon = 132;
    const bandA = mode === 'victory' ? P.INDIGO : P.VOID;
    const bandB = mode === 'finalStand' ? P.BLOOD : mode === 'victory' ? P.STONE_DARK : P.INDIGO;
    const bandC = mode === 'finalStand' ? P.MAGENTA : mode === 'victory' ? P.ORANGE : P.PLUM;

    px(ctx, 0, 0, bandA, SCENE_WIDTH, 28);
    ditherBand(ctx, 28, 76, bandA, bandB, 0, SCENE_WIDTH, 2);
    ditherBand(ctx, 76, horizon, bandB, bandC, 0, SCENE_WIDTH, 2);

    // Deterministic twinkling stars
    for (let i = 0; i < 42; i++) {
        const h = hash(i, 11, 7);
        const sx = h % SCENE_WIDTH;
        const sy = (h >> 9) % 86;
        const twinkle = ((frame >> 1) + i) % 9;
        if (twinkle === 0) continue;
        px(ctx, sx, sy, twinkle === 1 ? P.WHITE : P.SILVER, 1, 1);
    }

    // Shattered Eclipse Sun
    const breath = triangleWave(frame, 12);
    const haloR = eclipseR + 6 + Math.floor(breath / 2);
    for (let dy = -haloR; dy <= haloR; dy++) {
        for (let dx = -haloR; dx <= haloR; dx++) {
            const d2 = dx * dx + dy * dy;
            if (d2 <= eclipseR * eclipseR) {
                px(ctx, eclipseX + dx, eclipseY + dy, mode === 'victory' ? P.GOLD : P.VOID);
            } else if (d2 <= (eclipseR + 2) * (eclipseR + 2)) {
                px(ctx, eclipseX + dx, eclipseY + dy, mode === 'finalStand' ? P.RED : P.GOLD);
            } else if (d2 <= haloR * haloR) {
                if (BAYER4[(eclipseY + dy) & 3]![(eclipseX + dx) & 3]! < 6) {
                    px(ctx, eclipseX + dx, eclipseY + dy, mode === 'finalStand' ? P.MAGENTA : P.ORANGE);
                }
            }
        }
    }
    // Diagonal fracture crack across eclipse
    for (let k = -eclipseR + 2; k <= eclipseR - 2; k++) {
        px(ctx, eclipseX + k, eclipseY + Math.floor(k / 3), mode === 'victory' ? P.WHITE : P.GOLD, 1, 2);
    }
}

/**
 * Native 320x180 Menu backdrop — zero mixels!
 */
export function renderMenuScene(ctx: CanvasRenderingContext2D, frame: number): void {
    drawNightSkyAndEclipse(ctx, frame, 160, 52, 22, 'normal');

    // Twin horizon Void Rifts
    for (const rx of [42, 278]) {
        for (let i = 0; i < 6; i++) {
            const ry = 60 + i * 10;
            const offset = ((hash(i, rx, 3) % 9) - 4) + ((frame >> 2) & 1);
            px(ctx, rx + offset, ry, i % 2 === 0 ? P.PINK : P.MAGENTA, 2, 10);
        }
    }

    // Distant jagged mountains (top-left lit edge)
    for (let x = 0; x < SCENE_WIDTH; x += 2) {
        const peak = 104 + ((hash(x >> 4, 2, 19) % 28) - 12);
        px(ctx, x, peak, P.INDIGO, 2, 134 - peak);
        if (x % 16 < 6) px(ctx, x, peak, P.STONE_DARK, 2, 2);
    }

    // Ruined Bastion silhouette on cliff
    px(ctx, 118, 96, P.SLATE, 84, 38);
    px(ctx, 138, 78, P.STONE_DARK, 44, 56);
    px(ctx, 138, 78, P.STONE_MID, 2, 56); // left key light
    px(ctx, 118, 96, P.STONE_MID, 84, 2); // top key light
    // Core spire beacon
    const coreCol = (frame & 1) ? P.GOLD : P.ORANGE;
    px(ctx, 156, 86, coreCol, 8, 8);
    px(ctx, 158, 88, P.WHITE, 4, 4);

    // Terraced foreground ground
    px(ctx, 0, 132, P.SLATE, SCENE_WIDTH, 48);
    ditherBand(ctx, 132, 154, P.STONE_DARK, P.INDIGO, 0, SCENE_WIDTH, 2);
    ditherBand(ctx, 154, 180, P.INDIGO, P.VOID, 0, SCENE_WIDTH, 2);

    // Drifting snow & embers
    for (let i = 0; i < 24; i++) {
        const h = hash(i, 5, 31);
        const sx = (h + frame) % SCENE_WIDTH;
        const sy = ((h >> 7) + frame) % 176;
        px(ctx, sx, sy, i % 4 === 0 ? P.ORANGE : P.SILVER, 1, 1);
    }
}

/**
 * Native 320x180 Bastion scene — eliminates ALL 160x90/320x180 mixels!
 * Single integer grid, strict top-left key light, outlined workers.
 */
export function renderBastionScene(ctx: CanvasRenderingContext2D, state: GameState, frame: number): void {
    const mode = state.victory ? 'victory' : state.finalStand.active ? 'finalStand' : 'normal';
    const hullRatio = state.maxWallHealth > 0 ? Math.floor((state.wallHealth * 100) / state.maxWallHealth) : 0;
    const isDamaged = hullRatio < 70;
    const isCritical = hullRatio < 35;

    drawNightSkyAndEclipse(ctx, frame, 160, 44, 18, mode);

    // Eastern Void Rift cracks scaled by demonStrength
    const riftLines = Math.min(8, 2 + Math.floor(state.demonStrength / 6));
    for (let i = 0; i < riftLines; i++) {
        const rx = 266 + i * 7;
        const ry0 = 26 + (i % 3) * 14;
        const len = 34 + (i % 2) * 18;
        for (let k = 0; k < len; k += 4) {
            const j = ((hash(i, k, 13) % 5) - 2);
            px(ctx, rx + j, ry0 + k, ((frame + i + k) & 3) === 0 ? P.PINK : P.MAGENTA, 2, 4);
        }
    }

    // Distant mountain ridge
    for (let x = 0; x < SCENE_WIDTH; x += 4) {
        const mh = 104 + (hash(x >> 4, 4, 8) % 24);
        px(ctx, x, mh, P.INDIGO, 4, 132 - mh);
        px(ctx, x, mh, P.STONE_DARK, 2, 2);
    }

    // === CENTRAL BASTION (x: 84..236, y: 66..132) ===
    // Corner watchtowers
    for (const tx of [84, 218]) {
        px(ctx, tx, 80, P.STONE_DARK, 18, 52);
        px(ctx, tx, 80, P.STONE_MID, 3, 52); // left light
        px(ctx, tx, 80, P.STONE_MID, 18, 3); // top light
        // Crenellations
        for (let cx = 0; cx < 18; cx += 6) {
            px(ctx, tx + cx, 74, P.STONE_MID, 4, 6);
            px(ctx, tx + cx, 74, P.SILVER, 2, 2);
        }
        // Arrow slit & torch
        px(ctx, tx + 8, 92, P.VOID, 2, 10);
        const torchCol = (frame & 1) ? P.GOLD : P.ORANGE;
        px(ctx, tx + 8, 104 - (frame & 1), torchCol, 3, 4);
    }

    // Flanking ramparts
    px(ctx, 102, 98, P.STONE_DARK, 116, 34);
    px(ctx, 102, 98, P.STONE_MID, 116, 3);
    for (let cx = 104; cx < 216; cx += 10) {
        px(ctx, cx, 92, P.STONE_DARK, 6, 6);
        px(ctx, cx, 92, P.STONE_MID, 3, 2);
    }
    // Mortar lines
    for (let my = 108; my < 130; my += 8) {
        px(ctx, 102, my, P.SLATE, 116, 1);
    }

    // Central keep + Incendium Core spire
    px(ctx, 128, 66, P.STONE_DARK, 64, 66);
    px(ctx, 128, 66, P.STONE_MID, 4, 66);
    px(ctx, 128, 66, P.SILVER, 64, 2);
    // Keep battlements
    for (let cx = 128; cx < 192; cx += 8) {
        px(ctx, cx, 60, P.STONE_MID, 5, 6);
    }
    // Glowing Incendium Core beacon
    const pulse = triangleWave(frame, 8);
    px(ctx, 152, 72, P.ORANGE, 16, 16);
    px(ctx, 154, 74, P.GOLD, 12, 12);
    px(ctx, 156, 76, pulse > 2 ? P.WHITE : P.GOLD, 8, 8);

    // Research Lab cyan windows (lit when scientists > 0)
    const winCol = state.population.scientists > 0 ? ((frame & 2) ? P.CYAN : P.GREEN) : P.VOID;
    px(ctx, 136, 86, winCol, 8, 12);
    px(ctx, 176, 86, winCol, 8, 12);
    px(ctx, 136, 86, P.WHITE, 2, 3);
    px(ctx, 176, 86, P.WHITE, 2, 3);

    // Arched fortress gate + warm core spill
    px(ctx, 148, 108, P.VOID, 24, 24);
    px(ctx, 150, 106, P.VOID, 20, 2);
    px(ctx, 152, 114, P.BLOOD, 16, 18);
    px(ctx, 154, 116, P.ORANGE, 12, 16);
    px(ctx, 158, 120, P.GOLD, 4, 12);
    // Portcullis bars
    for (let bx = 152; bx <= 168; bx += 4) {
        px(ctx, bx, 108, P.STONE_DARK, 1, 24);
    }

    // Wall damage cracks & fires
    if (isDamaged) {
        const crackCount = isCritical ? 5 : 2;
        for (let i = 0; i < crackCount; i++) {
            const fx = 112 + i * 24;
            px(ctx, fx, 106, P.VOID, 2, 16);
            px(ctx, fx + 2, 114, P.VOID, 2, 10);
            px(ctx, fx - 1, 104 - (frame & 2), (frame + i) % 2 === 0 ? P.GOLD : P.RED, 4, 5);
        }
    }

    // === TERRACED GROUND (y: 132..180) ===
    px(ctx, 0, 132, P.STONE_DARK, SCENE_WIDTH, 3); // sunlit frost rim
    ditherBand(ctx, 135, 154, P.SLATE, P.INDIGO, 0, SCENE_WIDTH, 2);
    ditherBand(ctx, 154, 180, P.INDIGO, P.VOID, 0, SCENE_WIDTH, 2);

    // Hydroponic greenhouse dome (left)
    const domeLit = state.population.farmers > 0;
    px(ctx, 32, 120, P.STONE_DARK, 44, 18);
    px(ctx, 36, 112, domeLit ? P.GREEN : P.SLATE, 36, 10);
    px(ctx, 38, 114, domeLit ? P.CYAN : P.STONE_MID, 10, 4);
    for (let bx = 38; bx < 72; bx += 8) {
        px(ctx, bx, 118, P.STONE_DARK, 2, 18);
    }

    // Mine shaft & timber pile (right)
    px(ctx, 256, 118, P.STONE_DARK, 28, 18);
    px(ctx, 262, 122, P.VOID, 16, 14);
    if (state.population.miners > 0) {
        px(ctx, 268, 124 - (frame & 1), P.GOLD, 3, 3);
    }
    px(ctx, 288, 128, P.ORANGE, 18, 4);
    px(ctx, 290, 124, P.RED, 14, 4);

    // === OUTLINED ANIMATED WORKERS WITH GROUNDED PROPS (whole numbers only!) ===
    // Farmers tending visible crop rows & water trough on the left
    const farmers = Math.max(0, Math.min(3, Math.floor(state.population.farmers)));
    if (farmers > 0) {
        px(ctx, 18, 162, P.GREEN, 64, 5);
        px(ctx, 18, 162, P.CYAN, 64, 1);
        for (let r = 0; r < 6; r++) {
            const sway = (frame + r) % 4 < 2 ? 0 : 1;
            px(ctx, 22 + r * 10 + sway, 158, P.CYAN, 2, 4);
            px(ctx, 25 + r * 10 - sway, 159, P.GREEN, 2, 3);
        }
    }
    for (let i = 0; i < farmers; i++) {
        const baseX = 24 + i * 24;
        const drift = ((frame >> 2) + i * 2) % 8;
        drawCharacter(ctx, baseX + (drift < 4 ? drift : 8 - drift), 166, 'farmer', frame + i, true, drift < 4, 1);
    }

    // Miners striking glowing Shard Crystal clusters on the right ground
    const miners = Math.max(0, Math.min(2, Math.floor(state.population.miners)));
    for (let i = 0; i < miners; i++) {
        const mx = 248 + i * 26;
        const my = 166 - i * 4;
        // Shard node directly under pickaxe strike
        px(ctx, mx - 13, my - 4, P.STONE_DARK, 8, 5);
        px(ctx, mx - 12, my - 7, P.MAGENTA, 5, 5);
        px(ctx, mx - 11, my - 9, P.PINK, 3, 4);
        px(ctx, mx - 10, my - 10, (frame + i) % 3 === 0 ? P.WHITE : P.GOLD, 1, 2);
        drawCharacter(ctx, mx, my, 'miner', frame + i * 2, false, false, 1);
    }

    // Soldiers guarding parapet barricade posts
    const soldiers = Math.max(0, Math.min(3, Math.floor(state.population.soldiers)));
    for (let i = 0; i < soldiers; i++) {
        const sx = 112 + ((frame * 2 + i * 32) % 94);
        drawCharacter(ctx, sx, 98, 'soldier', frame + i, true, true, 1);
    }
    if (soldiers > 0) {
        px(ctx, 208, 92, P.STONE_MID, 4, 6);
        px(ctx, 209, 92, P.GOLD, 2, 2);
    }

    if (state.hero.status === 'READY') {
        drawCharacter(ctx, 160, 138, 'soldier', frame, false, true, 1);
    }

    // Scientists linked via pedestal console & animated data pulses to the Core
    const scientists = Math.max(0, Math.min(2, Math.floor(state.population.scientists)));
    if (scientists > 0) {
        px(ctx, 154, 152, P.STONE_DARK, 12, 12);
        px(ctx, 156, 154, P.VOID, 8, 6);
        px(ctx, 157, 155 + (frame & 1), P.CYAN, 6, 2);
    }
    for (let i = 0; i < scientists; i++) {
        const sx = 144 + i * 32;
        drawCharacter(ctx, sx, 164, 'scientist', frame + i, false, i === 0, 1);
        const moteY = 152 - ((frame * 2 + i * 6) % 24);
        px(ctx, sx + (i === 0 ? 6 : -6), moteY, i === 0 ? P.CYAN : P.GOLD, 2, 2);
    }

    // Looming Void Demons on the far right horizon
    if (state.demonStrength >= 8) {
        drawDemon(ctx, 296, 146, frame, 1, state.demonStrength >= 18);
    }

    // Drifting ash & embers
    for (let i = 0; i < 18; i++) {
        const h = hash(i, 7, 99);
        const ex = (h + frame * (1 + (i & 1))) % SCENE_WIDTH;
        const ey = ((h >> 8) + SCENE_HEIGHT - frame) % 136;
        if ((frame + i) % 3 !== 0) {
            px(ctx, ex, ey, state.finalStand.active ? P.GOLD : P.ORANGE, 1, 1);
        }
    }
}

/**
 * Hell Gate scenario: Void Demons emerging OUT of the rift with pure-integer
 * vortex math, depth fog dithering, lightning cracks, and outlined silhouettes.
 */
export function renderGateScene(ctx: CanvasRenderingContext2D, state: GameState, frame: number): void {
    const activeGate = state.hellGates.find(g => g.status === 'ERUPTING')
        ?? state.hellGates.find(g => g.status === 'ACTIVE')
        ?? state.hellGates[0];
    const activity = activeGate?.activity ?? 15;
    const isErupting = activeGate?.status === 'ERUPTING' || state.finalStand.active;
    const isSally = state.stance === 'SALLY_FORTH';

    // Sky
    px(ctx, 0, 0, P.VOID, SCENE_WIDTH, 34);
    ditherBand(ctx, 34, 82, P.VOID, P.PLUM, 0, SCENE_WIDTH, 2);
    ditherBand(ctx, 82, 126, P.PLUM, isErupting ? P.BLOOD : P.MAGENTA, 0, SCENE_WIDTH, 2);

    // Cracked sky lightning
    if (isErupting || frame % 18 < 2) {
        if (frame % 8 < 2) {
            for (let y = 10; y < 78; y += 4) {
                const x = 60 + ((hash(y, frame >> 1, 5) % 24) - 12);
                px(ctx, x, y, P.WHITE, 2, 4);
                px(ctx, x + 2, y + 2, P.PINK, 1, 3);
            }
        }
    }

    // Ground causeway + depth fog
    px(ctx, 0, 124, P.INDIGO, SCENE_WIDTH, 56);
    ditherBand(ctx, 124, 146, isErupting ? P.BLOOD : P.MAGENTA, P.INDIGO, 0, SCENE_WIDTH, 2);
    ditherBand(ctx, 146, 180, P.INDIGO, P.VOID, 0, SCENE_WIDTH, 2);
    for (let y = 124; y < 180; y++) {
        const spread = Math.floor(((y - 110) * 27) / 10);
        const left = 160 - spread;
        const right = 160 + spread;
        px(ctx, left, y, ((y + (frame >> 1)) % 8) < 2 ? P.STONE_DARK : P.SLATE, right - left, 1);
        px(ctx, left, y, P.STONE_MID, 2, 1);
        px(ctx, right - 2, y, P.STONE_MID, 2, 1);
    }

    // Obsidian ridges
    for (let x = 0; x < SCENE_WIDTH; x += 2) {
        const ridge = 110 + ((hash(x >> 3, 1, 44) % 18) - 9);
        if (x < 94 || x > 226) {
            px(ctx, x, ridge, P.VOID, 2, 128 - ridge);
        }
    }

    // Pure-integer swirling vortex inside the portal arch
    const cx = 160;
    const cy = 88;
    for (let dy = -40; dy <= 40; dy += 2) {
        for (let dx = -34; dx <= 34; dx += 2) {
            const distSq = Math.floor((dx * dx * 5) / 4) + dy * dy;
            if (distSq > 1380) continue;
            const ring = Math.floor(intSqrt(distSq) / 2) - (isErupting ? frame : (frame >> 1));
            const band = ((ring % 5) + 5) % 5;
            const col =
                distSq < 140
                    ? P.WHITE
                    : band === 0
                      ? P.GOLD
                      : band === 1
                        ? isErupting
                            ? P.RED
                            : P.PINK
                        : band === 2
                          ? P.MAGENTA
                          : P.PLUM;
            px(ctx, cx + dx, cy + dy, col, 2, 2);
        }
    }

    // Obsidian portal monolith arch (top-left lit)
    px(ctx, 110, 38, P.VOID, 18, 90);
    px(ctx, 192, 38, P.VOID, 18, 90);
    px(ctx, 110, 38, P.STONE_DARK, 3, 90);
    px(ctx, 102, 28, P.STONE_DARK, 116, 12);
    px(ctx, 102, 28, P.STONE_MID, 116, 3);
    px(ctx, 116, 18, P.STONE_MID, 88, 10);
    px(ctx, 130, 10, P.STONE_DARK, 60, 8);
    px(ctx, 130, 10, P.SILVER, 60, 2);
    for (let i = 0; i < 6; i++) {
        const ry = 48 + i * 13;
        const lit = ((frame + i) % 8) < (isErupting ? 6 : 3);
        const runeCol = lit ? (isErupting ? P.GOLD : P.PINK) : P.STONE_DARK;
        px(ctx, 116, ry, runeCol, 5, 6);
        px(ctx, 199, ry, runeCol, 5, 6);
    }

    // Braziers
    const brazierCol = (frame & 1) === 0 ? P.GOLD : P.ORANGE;
    for (const bx of [94, 218]) {
        px(ctx, bx, 120, P.STONE_MID, 8, 16);
        px(ctx, bx, 120, P.SILVER, 2, 16);
        px(ctx, bx - 1, 114, brazierCol, 10, 6);
        px(ctx, bx + 2, 108 - (frame & 2), P.RED, 4, 6);
    }

    // Demons marching OUT of the portal (integer step 0..31)
    const demonCount = Math.max(3, Math.min(6, 2 + Math.floor(state.demonStrength / 6)));
    const demons = Array.from({ length: demonCount }, (_, i) => {
        const step = (frame + Math.floor((i * 32) / demonCount)) & 31;
        const laneIdx = (i % 3) - 1;
        const lane = laneIdx * (18 + Math.floor((step * 48) / 32));
        return {
            i,
            step,
            x: 160 + lane,
            y: 126 + Math.floor((step * 46) / 32),
            scale: step < 14 ? 1 : 2,
            elite: i === 0 && (isErupting || state.demonStrength >= 12),
        };
    }).sort((a, b) => a.step - b.step);

    for (const d of demons) {
        drawDemon(ctx, d.x, d.y, frame + d.i * 2, d.scale, d.elite);
    }

    if (isSally) {
        drawCharacter(ctx, 56, 174, 'soldier', frame, false, true, 2);
        drawCharacter(ctx, 264, 174, 'soldier', frame + 1, false, false, 2);
    }

    const sparkCount = Math.min(36, 10 + Math.floor(activity / 3));
    for (let i = 0; i < sparkCount; i++) {
        const h = hash(i, 3, 17);
        const sx = (h + frame * 2) % SCENE_WIDTH;
        const sy = 128 - ((frame * 3 + (h >> 4)) % 116);
        px(ctx, sx, sy, i % 2 === 0 ? P.PINK : P.GOLD, 2, 2);
    }
}

/**
 * Pure-integer 320x180 tactical Scanner / Radar using COS64/SIN64 lookup tables.
 */
export function renderScannerScene(ctx: CanvasRenderingContext2D, state: GameState, frame: number): void {
    px(ctx, 0, 0, P.VOID, SCENE_WIDTH, SCENE_HEIGHT);

    for (let y = 0; y < SCENE_HEIGHT; y += 16) {
        px(ctx, 0, y, P.INDIGO, SCENE_WIDTH, 1);
    }
    for (let x = 0; x < SCENE_WIDTH; x += 16) {
        px(ctx, x, 0, P.INDIGO, 1, SCENE_HEIGHT);
    }

    const cx = 160;
    const cy = 96;

    // Integer concentric range rings
    for (const r of [28, 56, 84]) {
        for (let a = 0; a < 64; a += 2) {
            const rx = cx + Math.floor((COS64[a]! * r * 5) / 4096);
            const ry = cy + Math.floor((SIN64[a]! * r * 17) / 20480);
            px(ctx, rx, ry, P.GREEN, 2, 2);
        }
    }

    px(ctx, cx - 112, cy, P.SLATE, 224, 1);
    px(ctx, cx, cy - 76, P.SLATE, 1, 152);

    // Pure-integer rotating sweep beam
    const sweepIdx = frame & 63;
    for (let trail = 0; trail < 6; trail++) {
        const idx = (sweepIdx - trail + 64) & 63;
        const col = trail === 0 ? P.CYAN : trail < 3 ? P.GREEN : P.SLATE;
        for (let r = 4; r < 92; r += 3) {
            const bx = cx + Math.floor((COS64[idx]! * r * 5) / 4096);
            const by = cy + Math.floor((SIN64[idx]! * r * 17) / 20480);
            px(ctx, bx, by, col, 2, 2);
        }
    }

    // Base Alpha beacon
    px(ctx, cx - 5, cy - 5, P.CYAN, 10, 10);
    px(ctx, cx - 3, cy - 3, P.WHITE, 6, 6);
    px(ctx, cx - 1, cy - 1, P.GOLD, 2, 2);

    // Hell Gate blips
    state.hellGates.forEach((gate, i) => {
        const gx = i === 0 ? cx + 56 : cx - 68;
        const gy = i === 0 ? cy - 28 : cy - 44;
        const isActive = gate.status !== 'DORMANT';
        const pulse = ((frame + i * 4) & 7) < 4;
        if (isActive && pulse) {
            px(ctx, gx - 9, gy - 9, P.BLOOD, 18, 18);
            px(ctx, gx - 7, gy - 7, P.VOID, 14, 14);
        }
        px(ctx, gx - 4, gy - 4, isActive ? P.RED : P.STONE_MID, 9, 9);
        px(ctx, gx - 2, gy - 2, isActive ? P.GOLD : P.SILVER, 5, 5);
    });

    // Edge telemetry corner ticks
    px(ctx, 4, 4, P.CYAN, 16, 2);
    px(ctx, 4, 4, P.CYAN, 2, 16);
    px(ctx, SCENE_WIDTH - 20, 4, P.CYAN, 16, 2);
    px(ctx, SCENE_WIDTH - 6, 4, P.CYAN, 2, 16);
    px(ctx, 4, SCENE_HEIGHT - 6, P.CYAN, 16, 2);
    px(ctx, 4, SCENE_HEIGHT - 20, P.CYAN, 2, 16);
    px(ctx, SCENE_WIDTH - 20, SCENE_HEIGHT - 6, P.CYAN, 16, 2);
    px(ctx, SCENE_WIDTH - 6, SCENE_HEIGHT - 20, P.CYAN, 2, 16);
}

/**
 * Underground Incendium Core / Research Forge scenario at 320x180.
 */
export function renderForgeScene(ctx: CanvasRenderingContext2D, state: GameState, frame: number): void {
    px(ctx, 0, 0, P.VOID, SCENE_WIDTH, SCENE_HEIGHT);
    ditherBand(ctx, 0, 112, P.VOID, P.INDIGO, 0, SCENE_WIDTH, 2);
    px(ctx, 0, 112, P.SLATE, SCENE_WIDTH, 68);
    px(ctx, 0, 112, P.STONE_MID, SCENE_WIDTH, 3);

    const hasFoodTech = state.techs.CROP_ROTATION.unlocked;
    const hasHeavyPlow = state.techs.HEAVY_PLOW.unlocked;
    const hasMasonry = state.techs.MASONRY.unlocked;
    const hasObsidian = state.techs.OBSIDIAN_WALLS.unlocked;
    const hasWeapons = state.techs.STEEL_WEAPONS.unlocked;
    const hasArmor = state.techs.IRON_ARMOR.unlocked;
    const hasArcane = state.techs.ARCANE_STUDIES.unlocked;
    const hasIgnition = state.techs.CORE_STABILIZATION.unlocked;

    for (const x of [36, 68, 248, 280]) {
        px(ctx, x, 0, hasObsidian ? P.SLATE : P.STONE_DARK, hasMasonry ? 12 : 8, 116);
        px(ctx, x, 0, hasMasonry ? P.SILVER : P.STONE_MID, 2, 116);
        const pulseY = (frame * 5 + x) % 112;
        const conduitCol = hasArcane ? P.PINK : state.activeResearchId ? P.CYAN : P.GOLD;
        px(ctx, x + 2, pulseY, conduitCol, hasMasonry ? 6 : 4, 10);
    }

    // Extra side reactor relays unlocked by Food / Weapon / Arcane techs
    if (hasFoodTech) {
        px(ctx, 12, 70, P.GREEN, 14, 42);
        px(ctx, 15, 74, hasHeavyPlow ? P.CYAN : P.GREEN, 8, 34);
    }
    if (hasWeapons) {
        px(ctx, 294, 70, P.BLOOD, 14, 42);
        px(ctx, 297, 74, hasArmor ? P.GOLD : P.RED, 8, 34);
    }

    const cx = 160;
    const cy = 72;
    const coreColor = state.finalStand.active || hasIgnition ? P.WHITE : state.activeResearchId ? P.CYAN : P.GOLD;
    const outerColor = state.finalStand.active || hasIgnition ? P.GOLD : state.activeResearchId ? P.GREEN : P.ORANGE;
    const haloRadius = hasIgnition ? 1200 : 940;
    for (let dy = -38; dy <= 38; dy += 2) {
        for (let dx = -38; dx <= 38; dx += 2) {
            const d2 = dx * dx + dy * dy;
            if (d2 <= 250 + ((frame & 2) ? 40 : 0)) {
                px(ctx, cx + dx, cy + dy, coreColor, 2, 2);
            } else if (d2 <= 620) {
                if (((dx + dy + frame * 2) & 6) === 0) px(ctx, cx + dx, cy + dy, outerColor, 2, 2);
            } else if (d2 <= haloRadius && (dx + dy) % 8 === 0) {
                px(ctx, cx + dx, cy + dy, hasIgnition ? P.GOLD : hasArcane ? P.CYAN : P.STONE_MID, 2, 2);
            }
        }
    }

    // Data beams linking floor consoles to the Core when scientists are active
    px(ctx, 128, 108, hasObsidian ? P.SLATE : P.STONE_DARK, 64, 12);
    px(ctx, 128, 108, hasMasonry ? P.SILVER : P.STONE_MID, 64, 2);
    px(ctx, 112, 120, P.STONE_MID, 96, 8);
    px(ctx, 96, 128, P.INDIGO, 128, 24);

    const sciCount = Math.max(0, Math.min(4, Math.floor(state.population.scientists)));
    for (let i = 0; i < sciCount; i++) {
        const sx = 64 + i * 64 + ((frame >> 2) & 7);
        drawCharacter(ctx, sx, 162, 'scientist', frame + i, true, i < 2, 2);
        // Active data pulse rising toward the core
        const pulseStep = (frame * 3 + i * 11) % 36;
        px(ctx, sx + (sx < cx ? 8 : -8), 144 - pulseStep, hasArcane ? P.PINK : P.CYAN, 2, 4);
    }
}

/**
 * Candle-lit Bastion Archives / Terminal Log scenario at 320x180.
 */
export function renderArchivesScene(ctx: CanvasRenderingContext2D, frame: number): void {
    px(ctx, 0, 0, P.VOID, SCENE_WIDTH, SCENE_HEIGHT);
    px(ctx, 0, 0, P.INDIGO, SCENE_WIDTH, 120);

    for (let bx = 14; bx < 306; bx += 44) {
        if (bx > 110 && bx < 185) continue;
        px(ctx, bx, 18, P.VOID, 32, 96);
        px(ctx, bx, 18, P.STONE_DARK, 2, 96);
        for (let row = 0; row < 4; row++) {
            const ry = 26 + row * 20;
            px(ctx, bx + 2, ry + 12, P.STONE_DARK, 28, 2);
            for (let b = 0; b < 6; b++) {
                const col = [P.GREEN, P.BLOOD, P.ORANGE, P.STONE_MID, P.MAGENTA][(bx + row + b) % 5]!;
                px(ctx, bx + 3 + b * 4, ry + (b % 2) * 2, col, 3, 12 - (b % 2) * 2);
            }
        }
    }

    px(ctx, 126, 46, P.STONE_DARK, 68, 46);
    px(ctx, 126, 46, P.STONE_MID, 68, 2);
    px(ctx, 130, 50, P.VOID, 60, 38);
    for (let l = 0; l < 6; l++) {
        const lw = 14 + (hash(l, frame >> 2, 3) % 36);
        px(ctx, 134, 55 + l * 5, l === 0 ? P.GOLD : P.CYAN, lw, 2);
    }
    px(ctx, 104, 112, P.STONE_DARK, 112, 16);
    px(ctx, 0, 124, P.SLATE, SCENE_WIDTH, 56);
    px(ctx, 0, 124, P.STONE_DARK, SCENE_WIDTH, 2);

    for (const cx of [112, 204]) {
        px(ctx, cx, 98, P.WHITE, 4, 14);
        px(ctx, cx, 90 - (frame & 2), (frame & 1) === 0 ? P.GOLD : P.ORANGE, 4, 8);
    }

    drawCharacter(ctx, 84, 162, 'scientist', frame, false, true, 2);

    for (let i = 0; i < 16; i++) {
        const h = hash(i, 9, 12);
        const dx = (h + (frame >> 1)) % SCENE_WIDTH;
        const dy = ((h >> 6) + (frame >> 2)) % 124;
        px(ctx, dx, dy, P.SILVER, 2, 2);
    }
}

/**
 * Upgraded 4-bay Crew Courtyard with recessed dark walls, top-left lit floor,
 * animated ore cart, steam/droplets, waving banner, and crisp 2x outlined crew!
 */
export function renderCrewScene(ctx: CanvasRenderingContext2D, state: GameState, frame: number): void {
    px(ctx, 0, 0, P.VOID, SCENE_WIDTH, 32);
    ditherBand(ctx, 24, 52, P.VOID, P.INDIGO, 0, SCENE_WIDTH, 2);
    px(ctx, 0, 52, P.VOID, SCENE_WIDTH, 100);

    // Sunlit stone walkway floor (value separation against dark bay walls)
    px(ctx, 0, 152, P.STONE_DARK, SCENE_WIDTH, 28);
    px(ctx, 0, 152, P.SILVER, SCENE_WIDTH, 2);
    for (let fx = 0; fx < SCENE_WIDTH; fx += 20) {
        px(ctx, fx, 154, P.SLATE, 2, 26);
    }

    // === BAY 1: HYDROPONIC GREENHOUSE ===
    px(ctx, 4, 48, P.INDIGO, 74, 104);
    px(ctx, 4, 46, P.CYAN, 74, 3);
    for (const rx of [18, 40, 62]) {
        px(ctx, rx, 49, P.SLATE, 2, 102);
        px(ctx, rx - 4, 52, P.CYAN, 10, 2);
    }
    // Rising mist / watering droplets
    for (let d = 0; d < 4; d++) {
        const dx = 16 + d * 16;
        const dy = 114 - ((frame * 2 + d * 9) % 28);
        px(ctx, dx, dy, P.CYAN, 1, 2);
    }
    for (let p = 0; p < 5; p++) {
        const tx = 10 + p * 13;
        px(ctx, tx, 126, P.GREEN, 10, 12);
        px(ctx, tx, 126, P.CYAN, 10, 1);
        const sway = (frame + p) % 4 < 2 ? 0 : 1;
        const lush = state.techs.CROP_ROTATION.unlocked ? 12 : 8;
        px(ctx, tx + 2 + sway, 126 - lush, P.CYAN, 2, lush);
        px(ctx, tx + 6 - sway, 128 - lush, state.techs.HEAVY_PLOW.unlocked ? P.CYAN : P.GREEN, 2, lush - 2);
    }
    const farmerCount = Math.max(0, Math.min(2, Math.floor(state.population.farmers)));
    for (let i = 0; i < farmerCount; i++) {
        drawCharacter(ctx, 24 + i * 32 + ((frame >> 2) % 6), 152, 'farmer', frame + i, true, i === 0, 2);
    }

    // === BAY 2: SHARD QUARRY & TIMBER YARD ===
    px(ctx, 83, 48, P.PLUM, 74, 104);
    px(ctx, 83, 46, P.PINK, 74, 3);
    px(ctx, 86, 62, P.VOID, 32, 90);
    px(ctx, 90, 82, P.MAGENTA, 8, 18);
    px(ctx, 92, 76, P.PINK, 6, 12);
    px(ctx, 94, 72, P.WHITE, 2, 6);
    // Rail + moving ore cart
    px(ctx, 86, 148, P.STONE_MID, 68, 2);
    const cartX = 118 + triangleWave(frame, 36);
    px(ctx, cartX, 138, P.STONE_DARK, 16, 10);
    px(ctx, cartX, 138, P.SILVER, 16, 2);
    px(ctx, cartX + 3, 135, P.PINK, 4, 3);
    px(ctx, cartX + 9, 134, P.GOLD, 4, 4);
    px(ctx, cartX + 2, 148, P.STONE_MID, 3, 3);
    px(ctx, cartX + 11, 148, P.STONE_MID, 3, 3);
    const minerCount = Math.max(0, Math.min(2, Math.floor(state.population.miners)));
    for (let i = 0; i < minerCount; i++) {
        const mx = 114 + i * 26;
        // Glowing shard cluster right in front of each miner's pickaxe
        px(ctx, mx - 18, 144, P.STONE_DARK, 10, 8);
        px(ctx, mx - 16, 138, P.MAGENTA, 6, 8);
        px(ctx, mx - 15, 135, P.PINK, 4, 6);
        px(ctx, mx - 14, 133, (frame + i) % 3 === 0 ? P.WHITE : P.GOLD, 2, 3);
        drawCharacter(ctx, mx, 152, 'miner', frame + i * 2, false, false, 2);
    }

    // === BAY 3: RAMPART WATCH ===
    px(ctx, 162, 48, P.INDIGO, 74, 104);
    px(ctx, 162, 46, P.RED, 74, 3);
    for (let bx = 166; bx < 234; bx += 16) {
        px(ctx, bx, 60, state.techs.OBSIDIAN_WALLS.unlocked ? P.STONE_DARK : P.SLATE, 10, 12);
        px(ctx, bx, 60, state.techs.MASONRY.unlocked ? P.SILVER : P.STONE_DARK, 10, 2);
    }
    px(ctx, 198, 72, P.STONE_MID, 2, 42);
    const flagWave = (frame >> 1) & 1;
    px(ctx, 200, 74, P.GOLD, 16, 10);
    px(ctx, 214, 74 + flagWave * 2, P.RED, 4, 8);
    // Brazier + heat shimmer
    px(ctx, 174, 114, P.STONE_MID, 8, 12);
    px(ctx, 174, 106 - (frame & 2), (frame & 1) === 0 ? P.GOLD : P.ORANGE, 8, 8);
    px(ctx, 176, 98 - ((frame * 2) % 10), P.ORANGE, 2, 2);
    const soldierCount = Math.max(0, Math.min(2, Math.floor(state.population.soldiers)));
    for (let i = 0; i < soldierCount; i++) {
        drawCharacter(ctx, 186 + i * 28 + ((frame >> 2) % 6), 152, 'soldier', frame + i, true, true, 2);
    }

    // === BAY 4: CORE LAB ===
    px(ctx, 241, 48, P.INDIGO, 75, 104);
    px(ctx, 241, 46, P.GOLD, 75, 3);
    px(ctx, 250, 76, P.STONE_DARK, 22, 54);
    px(ctx, 250, 76, P.STONE_MID, 2, 54);
    px(ctx, 253, 80, P.GREEN, 16, 46);
    const bubbleY = 118 - ((frame * 3) % 34);
    px(ctx, 258, bubbleY, P.CYAN, 4, 4);
    px(ctx, 260, bubbleY + 1, P.WHITE, 2, 2);
    px(ctx, 282, 86, P.VOID, 26, 20);
    const scanY = 88 + ((frame * 2) % 16);
    px(ctx, 283, scanY, P.SLATE, 24, 2);
    px(ctx, 285, 90, P.CYAN, 16, 2);
    px(ctx, 285, 95, P.GOLD, 12, 2);
    px(ctx, 285, 100, P.CYAN, 20, 2);
    const sciCount = Math.max(0, Math.min(2, Math.floor(state.population.scientists)));
    for (let i = 0; i < sciCount; i++) {
        drawCharacter(ctx, 264 + i * 32, 152, 'scientist', frame + i, false, i === 0, 2);
    }

    // Pillars separating bays
    for (const pxCol of [0, 78, 157, 236, 316]) {
        px(ctx, pxCol, 44, P.STONE_DARK, 4, 110);
        px(ctx, pxCol, 44, P.STONE_MID, 1, 110);
    }
}
