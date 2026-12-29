import React from 'react';
import { audioController } from '../engine/audio';

interface VictoryScreenProps {
    daysSurvived: number;
    onRestart: () => void;
}

export const VictoryScreen: React.FC<VictoryScreenProps> = ({ daysSurvived, onRestart }) => {
    return (
        <div className="h-full w-full flex flex-col items-center justify-center bg-[#07070c] text-[#e8eef5] text-center relative overflow-y-auto p-5">
            <div className="absolute inset-0 pixel-scanlines pointer-events-none" />

            <div className="relative z-10 pixel-panel bg-[#141422] border-[#ffd94a] p-6 w-full max-w-[320px] flex flex-col items-center">
                <span className="bg-[#232338] border-2 border-[#f48c25] text-[#ffd94a] text-[10px] font-bold uppercase tracking-[0.2em] px-2.5 py-0.5 mb-3">
                    VICTORY
                </span>

                <svg
                    width="64"
                    height="64"
                    viewBox="0 0 16 16"
                    className="mb-3 pixel-art pixel-pulse"
                    shapeRendering="crispEdges"
                    aria-hidden="true"
                >
                    {/* Sun rays */}
                    <rect x="7" y="0" width="2" height="3" fill="#ffd94a" />
                    <rect x="7" y="13" width="2" height="3" fill="#f48c25" />
                    <rect x="0" y="7" width="3" height="2" fill="#f48c25" />
                    <rect x="13" y="7" width="3" height="2" fill="#f48c25" />
                    <rect x="2" y="2" width="2" height="2" fill="#ffd94a" />
                    <rect x="12" y="2" width="2" height="2" fill="#ffd94a" />
                    <rect x="2" y="12" width="2" height="2" fill="#f48c25" />
                    <rect x="12" y="12" width="2" height="2" fill="#f48c25" />
                    {/* Core disc */}
                    <rect x="5" y="4" width="6" height="8" fill="#f48c25" />
                    <rect x="4" y="5" width="8" height="6" fill="#f48c25" />
                    <rect x="5" y="5" width="6" height="6" fill="#ffd94a" />
                    <rect x="6" y="6" width="4" height="4" fill="#e8eef5" />
                </svg>

                <h1 className="text-2xl font-bold text-[#ffd94a] tracking-[0.16em] uppercase pixel-text-shadow m-0 mb-3">
                    DAWN HAS COME
                </h1>

                <p className="text-xs max-w-[300px] mb-5 leading-relaxed text-[#8b9bb4] m-0">
                    The Incendium Core is stabilized. Light floods the corridors, burning away the shadows. The demons
                    recoil into the depths. The Long Night is over.
                </p>

                <div className="pixel-panel-dark border-[#f48c25] px-4 py-3 w-full mb-5 flex justify-between items-center text-xs">
                    <span className="text-[#8b9bb4] uppercase tracking-[0.14em] font-bold">Survived</span>
                    <span className="font-bold text-[#ffd94a] text-base">{daysSurvived} Cycles</span>
                </div>

                <button
                    type="button"
                    className="pixel-btn w-full bg-[#1e6b4f] border-[#33d6a6] text-[#e8eef5] py-3 px-6 text-xs hover:bg-[#33d6a6] hover:text-[#07070c]"
                    onClick={() => {
                        audioController.playClick();
                        onRestart();
                    }}
                >
                    RETURN TO MENU
                </button>
            </div>
        </div>
    );
};
