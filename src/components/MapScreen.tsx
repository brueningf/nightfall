import React from 'react';
import type { GameState } from '../engine/types';
import { getGateIdentity } from '../engine/progression';

interface MapScreenProps {
    state: GameState;
}

const PixelTowerIcon: React.FC = () => (
    <svg
        width="32"
        height="32"
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        aria-hidden="true"
    >
        <rect x="6" y="1" width="4" height="2" fill="#ffd94a" />
        <rect x="5" y="3" width="6" height="2" fill="#e8eef5" />
        <rect x="6" y="5" width="4" height="6" fill="#8b9bb4" />
        <rect x="7" y="6" width="2" height="2" fill="#33d6a6" />
        <rect x="3" y="10" width="2" height="5" fill="#5a607a" />
        <rect x="11" y="10" width="2" height="5" fill="#5a607a" />
        <rect x="4" y="11" width="8" height="4" fill="#3a3d56" />
        <rect x="7" y="12" width="2" height="3" fill="#07070c" />
    </svg>
);

const PixelPortalIcon: React.FC<{ active: boolean }> = ({ active }) => {
    const outer = active ? '#e03c28' : '#3a3d56';
    const mid = active ? '#cc33aa' : '#232338';
    const core = active ? '#ffd94a' : '#5a607a';
    return (
        <svg
            width="24"
            height="24"
            viewBox="0 0 12 12"
            shapeRendering="crispEdges"
            aria-hidden="true"
        >
            <rect x="4" y="0" width="4" height="1" fill={outer} />
            <rect x="2" y="1" width="2" height="1" fill={outer} />
            <rect x="8" y="1" width="2" height="1" fill={outer} />
            <rect x="1" y="2" width="1" height="8" fill={outer} />
            <rect x="10" y="2" width="1" height="8" fill={outer} />
            <rect x="2" y="10" width="2" height="1" fill={outer} />
            <rect x="8" y="10" width="2" height="1" fill={outer} />
            <rect x="4" y="11" width="4" height="1" fill={outer} />
            <rect x="3" y="2" width="6" height="8" fill={mid} />
            <rect x="4" y="4" width="4" height="4" fill="#07070c" />
            <rect x="5" y="5" width="2" height="2" fill={core} />
        </svg>
    );
};

export const MapScreen: React.FC<MapScreenProps> = ({ state }) => {
    return (
        <div className="flex-1 w-full bg-[#07070c] relative overflow-hidden min-h-0 flex flex-col border-2 border-[#3a3d56] rounded-none shadow-[2px_2px_0_#07070c] font-mono">
            {/* Top Telemetry Header */}
            <div className="flex justify-between items-center px-2.5 py-1.5 bg-[#141422] border-b-2 border-[#3a3d56] z-20 shrink-0 text-[0.65rem]">
                <div className="flex items-center gap-1.5 text-[#33d6a6] font-bold uppercase tracking-widest">
                    <span className="inline-block w-2 h-2 bg-[#33d6a6]" />
                    SECTOR SCAN
                </div>
                <div className="text-[#e03c28] font-bold uppercase">
                    THREAT: {state.demonStrength.toFixed(1)}
                </div>
            </div>

            {/* Tactical Grid Viewport */}
            <div className="flex-1 relative overflow-hidden min-h-0 flex items-center justify-center">
                {/* Crisp Pixel Tactical Grid */}
                <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                        backgroundImage:
                            'linear-gradient(to right, #232338 1px, transparent 1px), linear-gradient(to bottom, #232338 1px, transparent 1px)',
                        backgroundSize: '24px 24px',
                    }}
                />

                {/* Stepped Distance Lines */}
                {[25, 50, 75].map(pct => (
                    <div
                        key={pct}
                        className="absolute left-0 right-0 border-t border-dashed border-[#3a3d56] pointer-events-none flex justify-end px-1.5"
                        style={{ bottom: `${pct}%` }}
                    >
                        <span className="text-[0.55rem] text-[#5a607a] -mt-2 bg-[#07070c] px-1">
                            {Math.round(((pct - 15) / 75) * 1000)}KM
                        </span>
                    </div>
                ))}

                {/* Stepped Pixel Scan Bar */}
                <div
                    className="absolute left-0 right-0 h-2 bg-[#33d6a6]/20 border-b-2 border-[#33d6a6] pointer-events-none z-10"
                    style={{
                        animation: 'nfPixelScan 3s steps(16, end) infinite',
                    }}
                />

                {/* Map Coordinate Container */}
                <div className="relative w-full h-full max-w-[420px] max-h-[420px]">
                    {/* Base Alpha Fortress */}
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center z-20">
                        <div className="p-1 bg-[#141422] border-2 border-[#33d6a6] shadow-[2px_2px_0_#07070c]">
                            <PixelTowerIcon />
                        </div>
                        <div className="text-[0.6rem] text-[#07070c] font-bold mt-1 bg-[#33d6a6] px-1.5 py-0.5 uppercase tracking-wider">
                            BASE ALPHA
                        </div>
                    </div>

                    {/* Hell Gates */}
                    {state.hellGates.map((gate, idx) => {
                        const maxDist = 1000;
                        const normalizedDist = Math.max(0, Math.min(maxDist, gate.distance));
                        const bottomPos = 24 + (normalizedDist / maxDist) * 60 + (idx % 2) * 14;
                        const leftPos = idx % 2 === 0 ? 72 : 28;
                        const isActive = gate.status !== 'DORMANT';
                        const identity = getGateIdentity(gate.id);

                        return (
                            <div
                                key={gate.id}
                                className="absolute flex flex-col items-center z-20"
                                style={{
                                    bottom: `${bottomPos}%`,
                                    left: `${leftPos}%`,
                                    transform: 'translateX(-50%)',
                                }}
                                title={identity.effect}
                            >
                                <div
                                    className={`p-0.5 bg-[#07070c] border-2 shadow-[2px_2px_0_#07070c] ${
                                        isActive ? 'border-[#e03c28]' : 'border-[#3a3d56]'
                                    }`}
                                >
                                    <PixelPortalIcon active={isActive} />
                                </div>
                                <div className="flex flex-col items-center bg-[#141422] px-1.5 py-0.5 border border-[#3a3d56] mt-0.5 shadow-[2px_2px_0_#07070c]">
                                    <span
                                        className={`text-[0.58rem] font-bold whitespace-nowrap uppercase ${
                                            isActive ? 'text-[#e03c28]' : 'text-[#8b9bb4]'
                                        }`}
                                    >
                                        {gate.name}
                                    </span>
                                    <span className="text-[0.48rem] font-bold uppercase text-[#cc33aa] leading-none mt-0.5">
                                        {identity.role}
                                    </span>
                                    <span className="text-[0.52rem] text-[#8b9bb4] leading-none mt-0.5">
                                        {gate.distance}KM · {gate.status}
                                    </span>
                                    {isActive && (
                                        <span className="text-[0.52rem] text-[#ffd94a] font-bold leading-none mt-0.5">
                                            ACT {gate.activity}%
                                        </span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            <style>{`
                @keyframes nfPixelScan {
                    0% { top: 0%; }
                    100% { top: 96%; }
                }
            `}</style>
        </div>
    );
};
