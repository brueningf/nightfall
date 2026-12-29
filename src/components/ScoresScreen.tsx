import React from 'react';
import { audioController } from '../engine/audio';
import { getRecordedScores } from '../engine/progression';

interface ScoresScreenProps {
    onBack: () => void;
}

export const ScoresScreen: React.FC<ScoresScreenProps> = ({ onBack }) => {
    const scores = getRecordedScores();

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
                    {scores.length === 0 ? (
                        <div className="p-6 text-center bg-[#232338] text-xs text-[#8b9bb4] uppercase tracking-wider">
                            No completed runs recorded yet.
                            <div className="mt-2 text-[10px] text-[#5a607a]">
                                Survive or fall in battle to etch your legacy.
                            </div>
                        </div>
                    ) : (
                        <table className="w-full border-collapse text-xs">
                            <thead>
                                <tr className="bg-[#141422] border-b-2 border-[#3a3d56] text-left text-[10px] uppercase tracking-[0.16em] text-[#8b9bb4]">
                                    <th className="p-2">#</th>
                                    <th className="p-2">Rank</th>
                                    <th className="p-2">Diff</th>
                                    <th className="p-2 text-right">SOL</th>
                                    <th className="p-2 text-right">Fate</th>
                                </tr>
                            </thead>
                            <tbody>
                                {scores.map((score, i) => (
                                    <tr
                                        key={score.id}
                                        className="border-b-2 border-[#141422] last:border-b-0 bg-[#232338]"
                                    >
                                        <td
                                            className={`p-2 font-bold ${
                                                i === 0 ? 'text-[#ffd94a]' : i === 1 ? 'text-[#8b9bb4]' : 'text-[#f48c25]'
                                            }`}
                                        >
                                            {i + 1}
                                        </td>
                                        <td className="p-2 font-bold text-[#e8eef5] text-[10px]">{score.rank}</td>
                                        <td className="p-2 text-[#8b9bb4] text-[10px]">{score.difficulty}</td>
                                        <td className="p-2 text-right font-bold text-[#33d6a6]">{score.days}</td>
                                        <td
                                            className={`p-2 text-right uppercase text-[10px] font-bold ${
                                                score.victory ? 'text-[#ffd94a]' : 'text-[#e03c28]'
                                            }`}
                                        >
                                            {score.fate}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
                <p className="mt-4 text-[10px] text-[#5a607a] uppercase tracking-[0.14em] text-center">
                    Local Citadel Records // Persistent Archive
                </p>
            </div>
        </div>
    );
};
