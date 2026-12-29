import React from 'react';
import type { GameState } from '../engine/types';
import { PixelCanvas } from './PixelCanvas';
import { VisualNotifications } from './VisualNotifications';

interface VisualFortressProps {
    state: GameState;
}

export const VisualFortress: React.FC<VisualFortressProps> = ({ state }) => {
    const isCritical = state.wallHealth < state.maxWallHealth * 0.35;

    return (
        <div
            className={`relative w-full aspect-[16/9] overflow-hidden bg-[#07070c] border-2 rounded-none shrink-0 shadow-[2px_2px_0_#07070c] ${
                isCritical ? 'border-[#e03c28]' : state.finalStand.active ? 'border-[#ffd94a]' : 'border-[#3a3d56]'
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

            {/* Notifications Overlay */}
            <VisualNotifications notifications={state.notifications} currentTurn={state.turn} />
        </div>
    );
};
