import React from 'react';
import type { GameState } from '../engine/types';
import { getGateIdentity } from '../engine/progression';
import { PixelCanvas } from './PixelCanvas';
import { PixelIcon } from './PixelIcons';

interface MapScreenProps {
    state: GameState;
    onInspectGate?: () => void;
}

export const MapScreen: React.FC<MapScreenProps> = ({ state, onInspectGate }) => {
    return (
        <div className="flex-1 w-full bg-[#07070c] relative overflow-hidden min-h-0 flex flex-col border-2 border-[#3a3d56] font-mono">
            {/* Compact Pixel-Art Radar Viewport */}
            <div className="relative w-full aspect-[16/9] border-b-2 border-[#3a3d56] shrink-0 bg-[#07070c]">
                <PixelCanvas
                    mode="fortress"
                    sceneMode="scanner"
                    state={state}
                    className="w-full h-full object-cover block"
                />
                <div className="absolute top-2 left-2 px-1.5 py-0.5 bg-[#07070c] border-2 border-[#33d6a6] text-[#33d6a6] text-[0.58rem] font-bold uppercase tracking-wider flex items-center gap-1">
                    <PixelIcon name="scan" size={12} color="#33d6a6" />
                    SECTOR SCAN
                </div>
                <div className="absolute top-2 right-2 px-1.5 py-0.5 bg-[#07070c] border-2 border-[#e03c28] text-[#e03c28] text-[0.58rem] font-bold uppercase">
                    THREAT {state.demonStrength.toFixed(1)}
                </div>
            </div>

            {/* Gate Telemetry Cards */}
            <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1.5 custom-scrollbar">
                {state.hellGates.map(gate => {
                    const isActive = gate.status !== 'DORMANT';
                    const identity = getGateIdentity(gate.id);
                    return (
                        <div
                            key={gate.id}
                            className={`flex items-center justify-between gap-2 p-2 bg-[#141422] border-2 ${
                                isActive ? 'border-[#e03c28]' : 'border-[#3a3d56]'
                            }`}
                        >
                            <div className="flex items-center gap-2 min-w-0">
                                <PixelIcon
                                    name="gate"
                                    size={24}
                                    color={isActive ? '#e03c28' : '#5a607a'}
                                />
                                <div className="flex flex-col min-w-0">
                                    <span
                                        className={`text-[0.68rem] font-bold uppercase truncate ${
                                            isActive ? 'text-[#e03c28]' : 'text-[#e8eef5]'
                                        }`}
                                    >
                                        {gate.name}
                                    </span>
                                    <span className="text-[0.55rem] text-[#8b9bb4] uppercase">
                                        {gate.distance}KM · {gate.status}
                                        {isActive ? ` · ACT ${gate.activity}%` : ''}
                                    </span>
                                    <span className="text-[0.5rem] text-[#cc33aa] uppercase">
                                        {identity.role}
                                    </span>
                                </div>
                            </div>

                            {onInspectGate && (
                                <button
                                    type="button"
                                    onClick={onInspectGate}
                                    className="px-2 py-1 bg-[#2c1428] border border-[#cc33aa] text-[#ffd94a] text-[0.58rem] font-bold uppercase cursor-pointer hover:bg-[#cc33aa] hover:text-[#07070c] shrink-0"
                                >
                                    VIEW GATE
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
