import React, { useEffect, useRef } from 'react';
import type { GameState } from '../engine/types';
import {
    SCENE_HEIGHT,
    SCENE_WIDTH,
    renderArchivesScene,
    renderBastionScene,
    renderCrewScene,
    renderForgeScene,
    renderGateScene,
    renderMenuScene,
    renderScannerScene,
} from '../engine/pixelScenes';
import type { SceneMode } from '../engine/pixelScenes';

export const PIXEL_WIDTH = SCENE_WIDTH;
export const PIXEL_HEIGHT = SCENE_HEIGHT;
const FRAME_INTERVAL_MS = 125; // Deterministic 8 FPS stepped pixel-art cadence
const VOID_R = 0x07;
const VOID_G = 0x07;
const VOID_B = 0x0c;

export interface PixelCanvasProps {
    mode: 'menu' | 'fortress';
    sceneMode?: SceneMode;
    state?: GameState;
    className?: string;
}

function paintFallbackFrame(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = `rgb(${VOID_R}, ${VOID_G}, ${VOID_B})`;
    ctx.fillRect(0, 0, PIXEL_WIDTH, PIXEL_HEIGHT);
}

function renderFrame(
    ctx: CanvasRenderingContext2D,
    mode: 'menu' | 'fortress',
    sceneMode: SceneMode,
    state: GameState | undefined,
    frame: number,
): void {
    ctx.imageSmoothingEnabled = false;
    if (mode === 'menu') {
        renderMenuScene(ctx, frame);
        return;
    }

    if (!state) {
        paintFallbackFrame(ctx);
        return;
    }

    switch (sceneMode) {
        case 'gate':
            renderGateScene(ctx, state, frame);
            return;
        case 'scanner':
            renderScannerScene(ctx, state, frame);
            return;
        case 'forge':
            renderForgeScene(ctx, state, frame);
            return;
        case 'archives':
            renderArchivesScene(ctx, frame);
            return;
        case 'crew':
            renderCrewScene(ctx, state, frame);
            return;
        case 'bastion':
        default:
            renderBastionScene(ctx, state, frame);
    }
}

export const PixelCanvas: React.FC<PixelCanvasProps> = ({
    mode,
    sceneMode = 'bastion',
    state,
    className,
}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const stateRef = useRef<GameState | undefined>(state);
    const modeRef = useRef<'menu' | 'fortress'>(mode);
    const sceneRef = useRef<SceneMode>(sceneMode);
    const frameRef = useRef<number>(0);

    useEffect(() => {
        stateRef.current = state;
        modeRef.current = mode;
        sceneRef.current = sceneMode;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        try {
            renderFrame(ctx, mode, sceneMode, state, frameRef.current);
        } catch {
            paintFallbackFrame(ctx);
        }
    }, [mode, sceneMode, state]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let rafId = 0;
        let lastTick = performance.now();

        const draw = (frame: number) => {
            try {
                renderFrame(ctx, modeRef.current, sceneRef.current, stateRef.current, frame);
            } catch {
                paintFallbackFrame(ctx);
            }
        };

        draw(frameRef.current);

        const loop = (now: number) => {
            const elapsed = now - lastTick;
            if (elapsed >= FRAME_INTERVAL_MS) {
                const steps = Math.floor(elapsed / FRAME_INTERVAL_MS);
                lastTick += steps * FRAME_INTERVAL_MS;
                frameRef.current = (frameRef.current + steps) >>> 0;
                draw(frameRef.current);
            }
            rafId = window.requestAnimationFrame(loop);
        };

        rafId = window.requestAnimationFrame(loop);
        return () => window.cancelAnimationFrame(rafId);
    }, []);

    return (
        <canvas
            ref={canvasRef}
            width={PIXEL_WIDTH}
            height={PIXEL_HEIGHT}
            className={className}
            style={{ imageRendering: 'pixelated' }}
        />
    );
};
