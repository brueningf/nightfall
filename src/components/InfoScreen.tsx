import React, { useState } from 'react';
import { audioController } from '../engine/audio';
import { LORE_FRAGMENTS, getUnlockedLoreIds } from '../engine/progression';

interface InfoScreenProps {
    onBack: () => void;
}

export const InfoScreen: React.FC<InfoScreenProps> = ({ onBack }) => {
    const [tab, setTab] = useState<'STORY' | 'RULES'>('STORY');
    const unlockedIds = new Set(getUnlockedLoreIds());

    return (
        <div className="h-full w-full bg-[#07070c] text-[#e8eef5] flex flex-col">
            <header className="bg-[#141422] px-4 py-3 flex justify-between items-center border-b-2 border-[#3a3d56] shrink-0">
                <div className="flex items-center gap-2">
                    <span className="inline-block w-2.5 h-2.5 bg-[#33d6a6]" aria-hidden="true" />
                    <h2 className="text-[#e8eef5] m-0 text-base tracking-[0.2em] font-bold uppercase pixel-text-shadow">
                        ARCHIVES
                    </h2>
                </div>
                <button
                    type="button"
                    aria-label="Close archives"
                    className="pixel-btn w-8 h-8 flex items-center justify-center text-xs bg-[#232338] border-[#5a607a] text-[#8b9bb4] hover:bg-[#7a131c] hover:border-[#e03c28] hover:text-[#e8eef5]"
                    onClick={() => {
                        audioController.playClick();
                        onBack();
                    }}
                >
                    X
                </button>
            </header>

            <div className="grid grid-cols-2 border-b-2 border-[#3a3d56] shrink-0 bg-[#141422]">
                <button
                    type="button"
                    className={`py-2.5 text-xs font-bold uppercase tracking-[0.18em] border-r-2 border-[#3a3d56] rounded-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#ffd94a] ${
                        tab === 'STORY'
                            ? 'bg-[#232338] text-[#33d6a6] border-b-2 border-b-[#33d6a6]'
                            : 'bg-[#141422] text-[#8b9bb4] hover:bg-[#232338] hover:text-[#e8eef5]'
                    }`}
                    onClick={() => {
                        audioController.playClick();
                        setTab('STORY');
                    }}
                >
                    LORE ({unlockedIds.size}/{LORE_FRAGMENTS.length})
                </button>
                <button
                    type="button"
                    className={`py-2.5 text-xs font-bold uppercase tracking-[0.18em] rounded-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#ffd94a] ${
                        tab === 'RULES'
                            ? 'bg-[#232338] text-[#33d6a6] border-b-2 border-b-[#33d6a6]'
                            : 'bg-[#141422] text-[#8b9bb4] hover:bg-[#232338] hover:text-[#e8eef5]'
                    }`}
                    onClick={() => {
                        audioController.playClick();
                        setTab('RULES');
                    }}
                >
                    GUIDE
                </button>
            </div>

            <div className="p-4 overflow-y-auto leading-relaxed text-[#e8eef5] text-xs flex-1 custom-scrollbar">
                {tab === 'STORY' ? (
                    <div className="flex flex-col gap-3">
                        <div className="pixel-panel-dark p-3 flex flex-col items-center justify-center relative overflow-hidden">
                            <svg
                                width="160"
                                height="56"
                                viewBox="0 0 80 28"
                                className="w-full max-w-[320px] h-auto pixel-art"
                                shapeRendering="crispEdges"
                                aria-hidden="true"
                            >
                                <rect width="80" height="28" fill="#07070c" />
                                <rect x="0" y="16" width="80" height="12" fill="#141422" />
                                <rect x="0" y="21" width="80" height="7" fill="#2c1428" />
                                <rect x="8" y="4" width="1" height="1" fill="#e8eef5" />
                                <rect x="19" y="7" width="1" height="1" fill="#8b9bb4" />
                                <rect x="62" y="5" width="1" height="1" fill="#e8eef5" />
                                <rect x="70" y="9" width="1" height="1" fill="#cc33aa" />
                                <rect x="34" y="5" width="12" height="12" fill="#f48c25" />
                                <rect x="36" y="7" width="8" height="8" fill="#ffd94a" />
                                <rect x="39" y="4" width="2" height="5" fill="#07070c" />
                                <rect x="37" y="9" width="4" height="2" fill="#07070c" />
                                <rect x="40" y="11" width="3" height="6" fill="#07070c" />
                                <rect x="32" y="10" width="2" height="2" fill="#cc33aa" />
                                <rect x="47" y="6" width="2" height="2" fill="#7a1c4b" />
                                <rect x="28" y="19" width="24" height="9" fill="#07070c" />
                                <rect x="32" y="17" width="4" height="4" fill="#232338" />
                                <rect x="44" y="17" width="4" height="4" fill="#232338" />
                                <rect x="39" y="21" width="2" height="4" fill="#33d6a6" />
                            </svg>
                            <div className="mt-2 text-[10px] font-bold tracking-[0.2em] text-[#ffd94a] uppercase">
                                Year 60,057 // Shattered Sun Codex
                            </div>
                        </div>

                        <div className="flex flex-col gap-2">
                            {LORE_FRAGMENTS.map(frag => {
                                const unlocked = unlockedIds.has(frag.id);
                                return (
                                    <div
                                        key={frag.id}
                                        className={`p-3 border-2 rounded-none ${
                                            unlocked
                                                ? 'bg-[#141422] border-[#33d6a6]'
                                                : 'bg-[#07070c] border-[#232338] opacity-75'
                                        }`}
                                    >
                                        <div className="flex justify-between items-center mb-1">
                                            <span
                                                className={`text-[10px] font-bold uppercase tracking-[0.16em] ${
                                                    unlocked ? 'text-[#ffd94a]' : 'text-[#5a607a]'
                                                }`}
                                            >
                                                {frag.code} // {unlocked ? frag.title : 'ENCRYPTED'}
                                            </span>
                                            <span
                                                className={`text-[9px] font-bold uppercase px-1.5 py-0.5 border ${
                                                    unlocked
                                                        ? 'border-[#33d6a6] text-[#33d6a6]'
                                                        : 'border-[#3a3d56] text-[#5a607a]'
                                                }`}
                                            >
                                                {unlocked ? 'DECODED' : 'LOCKED'}
                                            </span>
                                        </div>
                                        <p className="m-0 text-[11px] leading-snug text-[#8b9bb4]">
                                            {unlocked ? frag.body : `Unlock: ${frag.unlockHint}`}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ) : (
                    <div className="space-y-2.5">
                        <div className="pixel-panel p-3">
                            <h3 className="text-xs text-[#ffd94a] font-bold uppercase tracking-[0.15em] mb-2 m-0">
                                Fortress Command Guide
                            </h3>
                            <ul className="space-y-2 list-none p-0 m-0 text-[#8b9bb4]">
                                <li className="border-l-2 border-[#33d6a6] pl-2.5">
                                    <strong className="text-[#33d6a6]">FOOD:</strong> Farmers use Shard Light to grow
                                    crops. Starvation kills.
                                </li>
                                <li className="border-l-2 border-[#e03c28] pl-2.5">
                                    <strong className="text-[#e03c28]">DEFENSE:</strong> Soldiers defend the gates.
                                    Walls take damage first.
                                </li>
                                <li className="border-l-2 border-[#f48c25] pl-2.5">
                                    <strong className="text-[#f48c25]">MINERS:</strong> Maintain fortress integrity
                                    (Repair) and harvest <strong className="text-[#cc33aa]">Shards</strong>.
                                </li>
                                <li className="border-l-2 border-[#33d6a6] pl-2.5">
                                    <strong className="text-[#e8eef5]">SCIENTISTS:</strong> Generate Knowledge to
                                    research ancient technologies.
                                </li>
                                <li className="border-l-2 border-[#cc33aa] pl-2.5">
                                    <strong className="text-[#cc33aa]">SHARDS:</strong> Stockpile these to{' '}
                                    <strong className="text-[#cc33aa]">PURGE</strong> demons or unlock Void tech.
                                </li>
                            </ul>
                        </div>

                        <div className="pixel-panel-dark p-3">
                            <h4 className="text-[11px] text-[#e8eef5] font-bold uppercase tracking-[0.15em] mb-2 m-0">
                                Combat Stances
                            </h4>
                            <div className="space-y-1.5 text-[11px]">
                                <div className="flex justify-between gap-2 border-b border-[#232338] pb-1">
                                    <span className="font-bold text-[#e8eef5]">STANDARD</span>
                                    <span className="text-[#8b9bb4]">Balanced output</span>
                                </div>
                                <div className="flex justify-between gap-2 border-b border-[#232338] pb-1">
                                    <span className="font-bold text-[#33d6a6]">FORTIFY</span>
                                    <span className="text-[#8b9bb4]">+50% Def, -50% Repair</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="font-bold text-[#e03c28]">SALLY</span>
                                    <span className="text-[#8b9bb4]">Max dmg, high risk</span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
