import React from 'react';
import { IGNITION_SHARD_COST, TECH_CHAINS } from '../engine/constants';
import { getKnowledgeYieldPerScientist } from '../engine/engine';
import type { GameState, TechId } from '../engine/types';
import { Icon } from '@iconify/react';

interface ResearchScreenProps {
    state: GameState;
    onBack: () => void;
    onResearch: (techId: TechId) => void;
    onIgnite: () => void;
    embedded?: boolean;
}

const PROGRESS_SEGMENTS = 12;

const TECH_ICONS: Readonly<Record<TechId, string>> = {
    CROP_ROTATION: 'game-icons:sprout',
    MASONRY: 'game-icons:brick-wall',
    STEEL_WEAPONS: 'game-icons:laser-blast',
    ARCANE_STUDIES: 'game-icons:black-book',
    HEAVY_PLOW: 'game-icons:cloud-download',
    IRON_ARMOR: 'game-icons:armor-vest',
    OBSIDIAN_WALLS: 'game-icons:stone-wall',
    CORE_STABILIZATION: 'game-icons:sun',
};

export const ResearchScreen: React.FC<ResearchScreenProps> = ({ state, onBack, onResearch, onIgnite, embedded }) => {
    const dailyOutput = state.population.scientists * getKnowledgeYieldPerScientist(state);

    return (
        <div
            className={`flex flex-col text-[#e8eef5] overflow-hidden min-h-0 font-mono ${
                embedded
                    ? 'flex-1 w-full bg-[#07070c] border-2 border-[#3a3d56] shadow-[2px_2px_0_#07070c]'
                    : 'h-full bg-[#07070c]'
            }`}
        >
            <header className="flex justify-between items-center shrink-0 bg-[#141422] border-b-2 border-[#3a3d56] px-2.5 py-1.5">
                <div className="flex items-center gap-2">
                    <Icon icon="game-icons:archive-research" className="text-[#33d6a6] text-lg shrink-0" />
                    <h2 className="text-[0.8rem] m-0 text-[#e8eef5] tracking-widest font-bold uppercase">
                        TECHNOLOGY
                    </h2>
                </div>
                {!embedded && (
                    <button
                        type="button"
                        onClick={onBack}
                        aria-label="Back to fortress"
                        className="px-2 py-0.5 bg-[#232338] border-2 border-[#3a3d56] text-[#e8eef5] text-[0.7rem] font-bold uppercase cursor-pointer hover:border-[#33d6a6] hover:text-[#33d6a6]"
                    >
                        <Icon icon="game-icons:exit-door" className="text-base align-middle" />
                    </button>
                )}
            </header>

            <div className="flex justify-between items-center shrink-0 bg-[#07070c] px-2.5 py-1.5 text-[0.65rem] border-b-2 border-[#232338] gap-2">
                <div className="flex items-center gap-1.5 text-[#8b9bb4]">
                    <Icon icon="game-icons:test-tubes" className="text-[#ffd94a]" />
                    <span className="uppercase">OUTPUT:</span>
                    <strong className="text-[#ffd94a]">{dailyOutput.toFixed(1)}/d</strong>
                </div>

                {state.activeResearchId ? (
                    <div className="flex items-center gap-1 text-[#33d6a6] truncate">
                        <span className="inline-block w-1.5 h-1.5 bg-[#33d6a6] shrink-0" />
                        <span className="truncate uppercase font-bold">
                            {state.techs[state.activeResearchId].name}
                        </span>
                    </div>
                ) : (
                    <span className="text-[#5a607a] uppercase">IDLE</span>
                )}
            </div>

            <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-2 custom-scrollbar">
                {TECH_CHAINS.map((chain, index) => {
                    const firstLocked = chain.find(id => !state.techs[id].unlocked);
                    const lastInChain = chain[chain.length - 1];
                    if (!lastInChain) return null;

                    const activeTechId: TechId = firstLocked ?? lastInChain;
                    const isFullyUpgraded = firstLocked === undefined;

                    const tech = state.techs[activeTechId];
                    const isActive = state.activeResearchId === tech.id;
                    const progress = state.researchProgress[tech.id];
                    const percent = tech.cost > 0 ? Math.min(100, (progress / tech.cost) * 100) : 100;
                    const filledSegments = Math.round((percent / 100) * PROGRESS_SEGMENTS);
                    const remaining = Math.max(0, tech.cost - progress);
                    const daysLeft = dailyOutput > 0 ? Math.ceil(remaining / dailyOutput) : '∞';

                    const isIgnition = tech.id === 'CORE_STABILIZATION';
                    const canIgnite =
                        isIgnition &&
                        tech.unlocked &&
                        state.resources.shards >= IGNITION_SHARD_COST &&
                        !state.finalStand.active;

                    let cardBg = 'bg-[#141422]';
                    let cardBorder = 'border-[#3a3d56]';
                    if (isIgnition) {
                        cardBorder = tech.unlocked ? 'border-[#ffd94a]' : 'border-[#7a1c4b]';
                    } else if (isFullyUpgraded) {
                        cardBg = 'bg-[#141422]';
                        cardBorder = 'border-[#1e6b4f]';
                    } else if (isActive) {
                        cardBg = 'bg-[#232338]';
                        cardBorder = 'border-[#33d6a6]';
                    }

                    const history = chain.filter(id => state.techs[id].unlocked && id !== activeTechId);

                    return (
                        <div
                            key={index}
                            className={`shrink-0 ${cardBg} border-2 ${cardBorder} rounded-none p-2 flex flex-col gap-1.5 shadow-[2px_2px_0_#07070c]`}
                        >
                            {history.length > 0 && (
                                <div className="flex flex-col gap-1 pb-1.5 border-b border-[#232338]">
                                    {history.map(histId => {
                                        const histTech = state.techs[histId];
                                        return (
                                            <div key={histId} className="flex gap-1.5 items-center text-[0.6rem]">
                                                <span className="px-1 bg-[#1e6b4f] text-[#33d6a6] font-bold uppercase">
                                                    OK
                                                </span>
                                                <span className="text-[#33d6a6] font-bold uppercase">
                                                    {histTech.name}:
                                                </span>
                                                <span className="text-[#8b9bb4] truncate">{histTech.description}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            <div className="flex gap-2 items-center min-h-[48px]">
                                <div
                                    className={`w-9 h-9 shrink-0 flex items-center justify-center border-2 bg-[#07070c] text-lg ${
                                        tech.unlocked
                                            ? isIgnition
                                                ? 'border-[#ffd94a] text-[#ffd94a]'
                                                : 'border-[#1e6b4f] text-[#33d6a6]'
                                            : isActive
                                              ? 'border-[#33d6a6] text-[#33d6a6]'
                                              : 'border-[#3a3d56] text-[#8b9bb4]'
                                    }`}
                                >
                                    <Icon icon={TECH_ICONS[tech.id]} />
                                </div>

                                <div className="flex-1 min-w-0 flex flex-col justify-center gap-0.5">
                                    <h3
                                        className={`m-0 text-[0.72rem] font-bold uppercase leading-tight truncate ${
                                            isIgnition && tech.unlocked
                                                ? 'text-[#ffd94a]'
                                                : tech.unlocked
                                                  ? 'text-[#33d6a6]'
                                                  : isActive
                                                    ? 'text-[#e8eef5]'
                                                    : 'text-[#e8eef5]'
                                        }`}
                                    >
                                        {tech.name}
                                    </h3>
                                    <p className="m-0 text-[0.6rem] text-[#8b9bb4] leading-tight">
                                        {tech.description}
                                    </p>

                                    {!tech.unlocked && (
                                        <div className="mt-1 flex items-center gap-1.5">
                                            <div className="flex-1 flex gap-[2px] h-2 bg-[#07070c] p-[1px] border border-[#3a3d56]">
                                                {Array.from({ length: PROGRESS_SEGMENTS }, (_, idx) => (
                                                    <div
                                                        key={idx}
                                                        className={`flex-1 h-full ${
                                                            idx < filledSegments
                                                                ? isActive
                                                                    ? 'bg-[#33d6a6]'
                                                                    : 'bg-[#5a607a]'
                                                                : 'bg-[#232338]'
                                                        }`}
                                                    />
                                                ))}
                                            </div>
                                            <span className="text-[0.6rem] font-bold text-[#8b9bb4] tabular-nums w-7 text-right">
                                                {Math.floor(percent)}%
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <div className="shrink-0 w-[84px] flex justify-end items-center">
                                    {isIgnition && tech.unlocked ? (
                                        <button
                                            type="button"
                                            onClick={onIgnite}
                                            disabled={!canIgnite}
                                            className="w-full py-1.5 px-1 bg-[#ffd94a] text-[#07070c] border-2 border-[#e8eef5] rounded-none font-mono font-bold cursor-pointer text-[0.68rem] uppercase flex flex-col items-center leading-tight shadow-[2px_2px_0_#07070c] hover:bg-[#e8eef5] disabled:bg-[#232338] disabled:text-[#5a607a] disabled:border-[#3a3d56] disabled:cursor-not-allowed disabled:shadow-none"
                                        >
                                            <span>{state.finalStand.active ? 'ACTIVE' : 'IGNITE'}</span>
                                            <span className="text-[0.55rem]">{IGNITION_SHARD_COST} SHD</span>
                                        </button>
                                    ) : tech.unlocked ? (
                                        <div className="px-1.5 py-1 bg-[#1e6b4f] border-2 border-[#33d6a6] text-[#e8eef5] text-[0.6rem] font-bold uppercase tracking-wider text-center w-full">
                                            MAX TIER
                                        </div>
                                    ) : isActive ? (
                                        <div className="px-1 py-1 bg-[#07070c] border-2 border-[#33d6a6] text-[#33d6a6] text-center w-full leading-tight">
                                            <div className="text-[0.65rem] font-bold">{daysLeft}D</div>
                                            <div className="text-[0.55rem] uppercase text-[#8b9bb4]">ACTIVE</div>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => onResearch(tech.id)}
                                            className="w-full bg-[#232338] text-[#33d6a6] border-2 border-[#33d6a6] rounded-none px-1.5 py-1 text-[0.65rem] cursor-pointer uppercase font-bold hover:bg-[#33d6a6] hover:text-[#07070c] shadow-[2px_2px_0_#07070c]"
                                        >
                                            START ({tech.cost})
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
