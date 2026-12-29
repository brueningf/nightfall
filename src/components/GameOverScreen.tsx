import React from 'react';
import { audioController } from '../engine/audio';

interface GameOverScreenProps {
    daysSurvived: number;
    reason: string;
    onRestart: () => void;
}

export const GameOverScreen: React.FC<GameOverScreenProps> = ({ daysSurvived, reason, onRestart }) => {
    return (
        <div className="h-full w-full flex flex-col justify-center items-center bg-[#07070c] text-[#e03c28] overflow-y-auto p-5 relative">
            <div className="absolute inset-0 pixel-scanlines pointer-events-none" />
            <div className="relative z-10 pixel-panel bg-[#141422] border-[#e03c28] p-6 w-full max-w-[300px] flex flex-col items-center text-center">
                <span className="bg-[#7a131c] border-2 border-[#e03c28] text-[#e8eef5] text-[10px] font-bold uppercase tracking-[0.2em] px-2.5 py-0.5 mb-3">
                    CITADEL LOST
                </span>

                <h1 className="text-3xl mb-3 tracking-[0.22em] uppercase font-bold text-[#e03c28] pixel-text-shadow m-0">
                    FALLEN
                </h1>

                <svg
                    width="56"
                    height="56"
                    viewBox="0 0 14 14"
                    className="my-3 pixel-art"
                    shapeRendering="crispEdges"
                    aria-hidden="true"
                >
                    <rect x="4" y="1" width="6" height="1" fill="#e8eef5" />
                    <rect x="2" y="2" width="10" height="2" fill="#e8eef5" />
                    <rect x="1" y="4" width="12" height="5" fill="#e8eef5" />
                    <rect x="2" y="9" width="10" height="2" fill="#8b9bb4" />
                    <rect x="4" y="11" width="6" height="2" fill="#8b9bb4" />
                    {/* Eye sockets */}
                    <rect x="3" y="5" width="3" height="3" fill="#07070c" />
                    <rect x="8" y="5" width="3" height="3" fill="#07070c" />
                    <rect x="4" y="6" width="1" height="1" fill="#e03c28" />
                    <rect x="9" y="6" width="1" height="1" fill="#e03c28" />
                    {/* Nose & teeth */}
                    <rect x="6" y="8" width="2" height="1" fill="#07070c" />
                    <rect x="5" y="11" width="1" height="2" fill="#07070c" />
                    <rect x="8" y="11" width="1" height="2" fill="#07070c" />
                </svg>

                <p className="text-[#8b9bb4] text-xs mb-5 leading-relaxed m-0">{reason}</p>

                <div className="pixel-panel-dark bg-[#2c1428] border-[#7a1c4b] px-4 py-3 w-full mb-5">
                    <div className="flex justify-between items-center text-xs">
                        <span className="text-[#8b9bb4] uppercase tracking-[0.14em] font-bold">Cycles Survived</span>
                        <span className="font-bold text-[#ffd94a] text-base">{daysSurvived}</span>
                    </div>
                </div>

                <button
                    type="button"
                    className="pixel-btn w-full bg-[#7a131c] border-[#e03c28] text-[#e8eef5] py-3 px-6 text-xs hover:bg-[#e03c28] hover:text-[#07070c]"
                    onClick={() => {
                        audioController.playClick();
                        onRestart();
                    }}
                >
                    TRY AGAIN
                </button>
            </div>
        </div>
    );
};
