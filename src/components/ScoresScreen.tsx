import React from 'react';
import { audioController } from '../engine/audio';

interface ScoresScreenProps {
    onBack: () => void;
}

export const ScoresScreen: React.FC<ScoresScreenProps> = ({ onBack }) => {
    const scores = [
        { name: 'CMDR A.', days: 12, cause: 'Overrun' },
        { name: 'CMDR B.', days: 8, cause: 'Starvation' },
        { name: 'CMDR C.', days: 5, cause: 'Unknown' },
    ];

    return (
        <div className="h-full w-full bg-[#07070c] text-[#e8eef5] flex flex-col">
            <header className="bg-[#141422] px-4 py-3 flex justify-between items-center border-b-2 border-[#3a3d56] shrink-0">
                <div className="flex items-center gap-2">
                    <span className="inline-block w-2.5 h-2.5 bg-[#ffd94a]" aria-hidden="true" />
                    <h2 className="text-[#e8eef5] m-0 text-base tracking-[0.2em] font-bold uppercase pixel-text-shadow">
                        HALL OF HEROES
                    </h2>
                </div>
                <button
                    type="button"
                    aria-label="Close scores"
                    className="pixel-btn w-8 h-8 flex items-center justify-center text-xs bg-[#232338] border-[#5a607a] text-[#8b9bb4] hover:bg-[#7a131c] hover:border-[#e03c28] hover:text-[#e8eef5]"
                    onClick={() => {
                        audioController.playClick();
                        onBack();
                    }}
                >
                    X
                </button>
            </header>

            <div className="p-4 overflow-y-auto flex-1 custom-scrollbar">
                <div className="pixel-panel overflow-hidden">
                    <table className="w-full border-collapse text-xs">
                        <thead>
                            <tr className="bg-[#141422] border-b-2 border-[#3a3d56] text-left text-[10px] uppercase tracking-[0.16em] text-[#8b9bb4]">
                                <th className="p-2.5">#</th>
                                <th className="p-2.5">Commander</th>
                                <th className="p-2.5 text-right">SOL</th>
                                <th className="p-2.5 text-right">Fate</th>
                            </tr>
                        </thead>
                        <tbody>
                            {scores.map((score, i) => (
                                <tr
                                    key={score.name}
                                    className="border-b-2 border-[#141422] last:border-b-0 bg-[#232338]"
                                >
                                    <td
                                        className={`p-2.5 font-bold ${
                                            i === 0 ? 'text-[#ffd94a]' : i === 1 ? 'text-[#8b9bb4]' : 'text-[#f48c25]'
                                        }`}
                                    >
                                        {i + 1}
                                    </td>
                                    <td className="p-2.5 font-bold text-[#e8eef5]">{score.name}</td>
                                    <td className="p-2.5 text-right font-bold text-[#33d6a6]">{score.days}</td>
                                    <td className="p-2.5 text-right text-[#8b9bb4] uppercase text-[10px]">
                                        {score.cause}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p className="mt-4 text-[10px] text-[#5a607a] uppercase tracking-[0.14em] text-center">
                    Local Citadel Records // Sector 01
                </p>
            </div>
        </div>
    );
};
