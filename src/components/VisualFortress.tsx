import React from 'react';
import type { GameState } from '../engine/types';
import type { SceneMode } from '../engine/pixelScenes';
import { PixelCanvas } from './PixelCanvas';
import { VisualNotifications } from './VisualNotifications';

interface VisualFortressProps {
    state: GameState;
    sceneMode?: SceneMode;
    showNotifications?: boolean;
}

export const VisualFortress: React.FC<VisualFortressProps> = ({
    state,
    sceneMode = 'bastion',
    showNotifications = true,
}) => {
    const isCritical = state.wallHealth < state.maxWallHealth * 0.35;
    const isSally = state.stance === 'SALLY_FORTH';
    const isFortified = state.stance === 'MAN_THE_WALLS';
    const isWounded = state.hero.status === 'RECOVERING';

    const effectiveScene: SceneMode =
        sceneMode === 'bastion' && isSally ? 'gate' : sceneMode;

    return (
        <div
            className={`relative w-full aspect-[16/9] overflow-hidden bg-[#07070c] border-y-2 md:border-2 rounded-none shrink-0 ${
                isCritical
                    ? 'border-[#e03c28]'
                    : state.victory || state.finalStand.active
                      ? 'border-[#ffd94a]'
                      : 'border-[#3a3d56]'
            }`}
        >
            <PixelCanvas
                mode="fortress"
                sceneMode={effectiveScene}
                state={state}
                className="w-full h-full object-cover block"
            />

            {/* Solid exact-palette corner badges (zero alpha blending) */}
            {state.finalStand.active && !state.gameOver && (
                <div className="absolute top-2 left-2 z-20 px-1.5 py-0.5 bg-[#07070c] border-2 border-[#ffd94a] text-[#ffd94a] font-mono text-[0.6rem] font-bold tracking-wider uppercase">
                    IGNITION · {state.finalStand.turnsRemaining} SOL
                </div>
            )}

            {effectiveScene === 'gate' && !state.gameOver && !state.finalStand.active && (
                <div className="absolute top-2 left-2 z-20 px-1.5 py-0.5 bg-[#2c1428] border-2 border-[#cc33aa] text-[#ffd94a] font-mono text-[0.58rem] font-bold tracking-wider uppercase">
                    {isSally ? 'SALLY · GATE APPROACH' : 'VOID GATE'}
                </div>
            )}

            {isCritical && !state.finalStand.active && !state.gameOver && (
                <div className="absolute top-2 right-2 z-20 px-1.5 py-0.5 bg-[#7a131c] border-2 border-[#e03c28] text-[#e8eef5] font-mono text-[0.58rem] font-bold tracking-wider uppercase">
                    BREACH
                </div>
            )}

            <div className="absolute bottom-1.5 left-2 z-20 flex gap-1 pointer-events-none">
                {state.victory && (
                    <span className="px-1.5 py-0.5 bg-[#07070c] border border-[#ffd94a] text-[#ffd94a] font-mono text-[0.54rem] font-bold uppercase leading-none">
                        VICTORY
                    </span>
                )}
                {!state.victory && isFortified && effectiveScene === 'bastion' && (
                    <span className="px-1.5 py-0.5 bg-[#07070c] border border-[#33d6a6] text-[#33d6a6] font-mono text-[0.54rem] font-bold uppercase leading-none">
                        FORTIFIED
                    </span>
                )}
                {isWounded && !state.victory && (
                    <span className="px-1.5 py-0.5 bg-[#07070c] border border-[#f48c25] text-[#f48c25] font-mono text-[0.54rem] font-bold uppercase leading-none">
                        WOUNDED ({state.hero.cooldown}T)
                    </span>
                )}
            </div>

            {showNotifications && (
                <VisualNotifications notifications={state.notifications} currentTurn={state.turn} />
            )}
        </div>
    );
};
