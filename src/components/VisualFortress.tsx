import React from 'react';
import type { GameState } from '../engine/types';
import { PixelCanvas } from './PixelCanvas';
import { VisualNotifications } from './VisualNotifications';

interface VisualFortressProps {
    state: GameState;
}

export const VisualFortress: React.FC<VisualFortressProps> = ({ state }) => {
    const isCritical = state.wallHealth < state.maxWallHealth * 0.35;
    const isBreach = state.wallHealth < state.maxWallHealth * 0.5;
    const isSally = state.stance === 'SALLY_FORTH';
    const isFortified = state.stance === 'MAN_THE_WALLS';
    const isWounded = state.hero.status === 'RECOVERING';

    return (
        <div
            className={`relative w-full aspect-[16/9] overflow-hidden bg-[#07070c] border-2 rounded-none shrink-0 shadow-[2px_2px_0_#07070c] ${
                isCritical ? 'border-[#e03c28]' : state.victory || state.finalStand.active ? 'border-[#ffd94a]' : 'border-[#3a3d56]'
            }`}
        >
            <PixelCanvas
                mode="fortress"
                state={state}
                className="w-full h-full object-cover block"
            />

            {/* Minimal pixel status pill inside viewport */}
            {state.finalStand.active && !state.gameOver && (
                <div className="absolute top-1.5 left-1.5 z-20 px-1.5 py-0.5 bg-[#07070c]/95 border-2 border-[#ffd94a] text-[#ffd94a] font-mono text-[0.65rem] font-bold tracking-wider uppercase shadow-[2px_2px_0_#07070c]">
                    CORE IGNITION: {state.finalStand.turnsRemaining} SOL
                </div>
            )}

            {isCritical && !state.finalStand.active && !state.gameOver && (
                <div className="absolute top-1.5 left-1.5 z-20 px-1.5 py-0.5 bg-[#7a131c] border-2 border-[#e03c28] text-[#e8eef5] font-mono text-[0.65rem] font-bold tracking-wider uppercase shadow-[2px_2px_0_#07070c]">
                    HULL BREACH
                </div>
            )}

            {/* Bottom-left status badges */}
            <div className="absolute bottom-1 left-1 z-20 flex gap-1 pointer-events-none">
                {state.victory && (
                    <span className="px-1 py-[1px] bg-[#07070c] border border-[#ffd94a] text-[#ffd94a] font-mono text-[0.52rem] font-bold uppercase tracking-wider leading-none shadow-[1px_1px_0_#07070c]">
                        VICTORY
                    </span>
                )}
                {!state.victory && isSally && (
                    <span className="px-1 py-[1px] bg-[#07070c] border border-[#e03c28] text-[#e03c28] font-mono text-[0.52rem] font-bold uppercase tracking-wider leading-none shadow-[1px_1px_0_#07070c]">
                        SALLY OUT
                    </span>
                )}
                {!state.victory && isFortified && (
                    <span className="px-1 py-[1px] bg-[#07070c] border border-[#33d6a6] text-[#33d6a6] font-mono text-[0.52rem] font-bold uppercase tracking-wider leading-none shadow-[1px_1px_0_#07070c]">
                        FORTIFIED
                    </span>
                )}
            </div>

            {/* Bottom-right status badges */}
            <div className="absolute bottom-1 right-1 z-20 flex gap-1 pointer-events-none">
                {isWounded && !state.victory && (
                    <span className="px-1 py-[1px] bg-[#07070c] border border-[#f48c25] text-[#f48c25] font-mono text-[0.52rem] font-bold uppercase tracking-wider leading-none shadow-[1px_1px_0_#07070c]">
                        WOUNDED
                    </span>
                )}
                {isBreach && !state.victory && (
                    <span className="px-1 py-[1px] bg-[#07070c] border border-[#e03c28] text-[#e03c28] font-mono text-[0.52rem] font-bold uppercase tracking-wider leading-none shadow-[1px_1px_0_#07070c]">
                        BREACH
                    </span>
                )}
            </div>

            {/* Notifications Overlay */}
            <VisualNotifications notifications={state.notifications} currentTurn={state.turn} />
        </div>
    );
};
