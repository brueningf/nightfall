import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInitialState } from '../constants.ts';
import {
    NIGHTFALL_PALETTE,
    SCENE_HEIGHT,
    SCENE_WIDTH,
    renderArchivesScene,
    renderBastionScene,
    renderCrewScene,
    renderForgeScene,
    renderGateScene,
    renderMenuScene,
    renderScannerScene,
} from '../pixelScenes.ts';
import type { GameState } from '../types.ts';

interface DrawCall {
    x: number;
    y: number;
    w: number;
    h: number;
    color: string;
}

function createMockCtx(): { ctx: CanvasRenderingContext2D; calls: DrawCall[] } {
    const calls: DrawCall[] = [];
    let currentColor = '';
    const ctx = {
        get fillStyle() {
            return currentColor;
        },
        set fillStyle(val: string) {
            currentColor = val;
        },
        fillRect(x: number, y: number, w: number, h: number) {
            calls.push({ x, y, w, h, color: currentColor });
        },
    } as unknown as CanvasRenderingContext2D;
    return { ctx, calls };
}

const SCENES: readonly { name: string; render: (ctx: CanvasRenderingContext2D, state: GameState, frame: number) => void }[] = [
    { name: 'menu', render: (ctx, _s, f) => renderMenuScene(ctx, f) },
    { name: 'bastion', render: renderBastionScene },
    { name: 'crew', render: renderCrewScene },
    { name: 'scanner', render: renderScannerScene },
    { name: 'gate', render: renderGateScene },
    { name: 'forge', render: renderForgeScene },
    { name: 'archives', render: (ctx, _s, f) => renderArchivesScene(ctx, f) },
];

describe('Pixel Scene Quality & Mopan Rules', () => {
    const sampleState: GameState = {
        ...createInitialState('VETERAN'),
        demonStrength: 18,
        wallHealth: 60,
        hellGates: [
            { id: 'g1', name: 'Gate of Cinders', distance: 50, activity: 65, status: 'ACTIVE' },
            { id: 'g2', name: 'Abyssal Rift', distance: 120, activity: 30, status: 'ERUPTING' },
        ],
    };

    for (const scene of SCENES) {
        it(`${scene.name}: uses only exact 16-color palette and integer 320x180 coords`, () => {
            const { ctx, calls } = createMockCtx();
            scene.render(ctx, sampleState, 3);
            assert.ok(calls.length > 0, `${scene.name} must draw pixels`);

            for (const c of calls) {
                assert.ok(
                    NIGHTFALL_PALETTE.has(c.color),
                    `${scene.name} used off-palette color: ${c.color}`,
                );
                assert.ok(Number.isInteger(c.x), `non-integer x=${c.x}`);
                assert.ok(Number.isInteger(c.y), `non-integer y=${c.y}`);
                assert.ok(Number.isInteger(c.w) && c.w > 0, `invalid w=${c.w}`);
                assert.ok(Number.isInteger(c.h) && c.h > 0, `invalid h=${c.h}`);
                assert.ok(c.x >= 0 && c.x + c.w <= SCENE_WIDTH, `x out of bounds: ${c.x}+${c.w}`);
                assert.ok(c.y >= 0 && c.y + c.h <= SCENE_HEIGHT, `y out of bounds: ${c.y}+${c.h}`);
            }
        });

        it(`${scene.name}: is deterministic and animated across frames`, () => {
            const a = createMockCtx();
            const b = createMockCtx();
            const c = createMockCtx();
            scene.render(a.ctx, sampleState, 0);
            scene.render(b.ctx, sampleState, 0);
            scene.render(c.ctx, sampleState, 5);

            assert.deepEqual(a.calls, b.calls, `${scene.name} frame 0 must be byte-identical`);
            assert.notDeepEqual(a.calls, c.calls, `${scene.name} must animate between frame 0 and 5`);
        });
    }
});
