import React, { useEffect, useRef } from 'react';
import type { GameState } from '../engine/types';
import { renderFortressFrame, renderMenuFrame } from '../engine/wasmBridge';

export const PIXEL_WIDTH = 160;
export const PIXEL_HEIGHT = 90;
const FRAME_INTERVAL_MS = 125; // Deterministic 8 FPS stepped pixel-art cadence
const VOID_R = 0x07;
const VOID_G = 0x07;
const VOID_B = 0x0c;

export interface PixelCanvasProps {
    mode: 'menu' | 'fortress';
    state?: GameState;
    className?: string;
}

function paintFallbackFrame(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = `rgb(${VOID_R}, ${VOID_G}, ${VOID_B})`;
    ctx.fillRect(0, 0, PIXEL_WIDTH, PIXEL_HEIGHT);
}

function drawFramePixels(ctx: CanvasRenderingContext2D, pixels: Uint8ClampedArray | null): void {
    if (!pixels || pixels.length !== PIXEL_WIDTH * PIXEL_HEIGHT * 4) {
        paintFallbackFrame(ctx);
        return;
    }

    const imageData = new ImageData(new Uint8ClampedArray(pixels), PIXEL_WIDTH, PIXEL_HEIGHT);
    ctx.imageSmoothingEnabled = false;
    ctx.putImageData(imageData, 0, 0);
}

export const PixelCanvas: React.FC<PixelCanvasProps> = ({ mode, state, className }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const stateRef = useRef<GameState | undefined>(state);
    const modeRef = useRef<'menu' | 'fortress'>(mode);
    const frameRef = useRef<number>(0);

    useEffect(() => {
        stateRef.current = state;
        modeRef.current = mode;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.imageSmoothingEnabled = false;
        try {
            const pixels =
                mode === 'menu'
                    ? renderMenuFrame(frameRef.current)
                    : state
                      ? renderFortressFrame(state, frameRef.current)
                      : null;
            drawFramePixels(ctx, pixels);
        } catch {
            paintFallbackFrame(ctx);
        }
    }, [mode, state]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.imageSmoothingEnabled = false;
        let rafId = 0;
        let lastTick = performance.now();

        const renderCurrent = (frame: number) => {
            try {
                const currentMode = modeRef.current;
                const currentState = stateRef.current;
                const pixels =
                    currentMode === 'menu'
                        ? renderMenuFrame(frame)
                        : currentState
                          ? renderFortressFrame(currentState, frame)
                          : null;
                drawFramePixels(ctx, pixels);
            } catch {
                paintFallbackFrame(ctx);
            }
        };

        renderCurrent(frameRef.current);

        const loop = (now: number) => {
            const elapsed = now - lastTick;
            if (elapsed >= FRAME_INTERVAL_MS) {
                const steps = Math.floor(elapsed / FRAME_INTERVAL_MS);
                lastTick += steps * FRAME_INTERVAL_MS;
                frameRef.current = (frameRef.current + steps) >>> 0;
                renderCurrent(frameRef.current);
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
