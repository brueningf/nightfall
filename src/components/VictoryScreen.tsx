import React from 'react';
import { Icon } from '@iconify/react';

interface VictoryScreenProps {
    daysSurvived: number;
    onRestart: () => void;
}

export const VictoryScreen: React.FC<VictoryScreenProps> = ({ daysSurvived, onRestart }) => {
    return (
        <div
            className="h-full w-full flex flex-col items-center justify-center text-white text-center bg-cover bg-center relative overflow-y-auto p-5"
            style={{ backgroundImage: 'url(/scene_victory.jpg)' }}
        >
            <div
                className="absolute inset-0 z-0 pointer-events-none"
                style={{ background: 'linear-gradient(to bottom, rgba(255, 230, 150, 0.1), rgba(0,0,0,0.85))' }}
            />

            <div className="relative z-10 p-8 bg-black/70 rounded-xl border border-[#ffd700] flex flex-col items-center">
                <Icon icon="game-icons:sun" width={72} height={72} color="#ffd700" className="mb-4 drop-shadow-[0_0_10px_#ffd700]" />

                <h1 className="font-serif text-3xl text-[#ffd700] drop-shadow-[0_0_20px_rgba(255,215,0,0.5)] m-0 mb-3">
                    DAWN HAS COME
                </h1>

                <p className="text-sm max-w-[360px] mb-6 leading-relaxed text-[#eee]">
                    The Incendium Core is stabilized. Light floods the corridors, burning away the shadows.
                    The demons recoil and flee into the depths. The Long Night is over.
                </p>

                <div className="mb-6">
                    <p className="text-lg font-bold m-0">Survived: {daysSurvived} Cycles</p>
                </div>

                <button
                    type="button"
                    className="bg-[#1a332a] border border-[#2d5a45] text-[#4cd964] py-3 px-8 text-sm uppercase cursor-pointer font-bold hover:bg-[#2d5a45] hover:text-white transition-colors"
                    onClick={onRestart}
                >
                    RETURN TO MENU
                </button>
            </div>
        </div>
    );
};
