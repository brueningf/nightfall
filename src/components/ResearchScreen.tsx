import React from 'react';
import { IGNITION_SHARD_COST, MAX_TOTAL_TECHS, TECH_CHAINS } from '../engine/constants';
import { getKnowledgeYieldPerScientist } from '../engine/engine';
import { TECH_IDS } from '../engine/types';
import type { GameState, TechId } from '../engine/types';
import { PixelIcon } from './PixelIcons';
import type { PixelIconName } from './PixelIcons';

interface ResearchScreenProps {
    state: GameState;
    onBack: () => void;
    onResearch: (techId: TechId) => void;
    onIgnite: () => void;
    embedded?: boolean;
}

const PROGRESS_SEGMENTS = 12;

const TECH_ICONS: Readonly<Record<TechId, PixelIconName>> = {
    CROP_ROTATION: 'wheat',
    MASONRY: 'wall',
    STEEL_WEAPONS: 'rifle',
    ARCANE_STUDIES: 'book',
    HEAVY_PLOW: 'cloud',
    IRON_ARMOR: 'armor',
    OBSIDIAN_WALLS: 'obsidian',
    CORE_STABILIZATION: 'sun',
};

export const ResearchScreen: React.FC<ResearchScreenProps> = ({ state, onBack, onResearch, onIgnite, embedded }) => {
    const dailyOutput = state.population.scientists * getKnowledgeYieldPerScientist(state);
    const totalUnlocked = TECH_IDS.filter(id => state.techs[id].unlocked).length;

    return (
        <div
            className={`flex flex-col text-[#e8eef5] overflow-hidden min-h-0 font-mono ${
                embedded ? 'flex-1 w-full bg-[#07070c]' : 'h-full bg-[#07070c]'
            }`}
        >
            <header className="flex justify-between items-center shrink-0 bg-[#141422] border-b-2 border-[#3a3d56] px-2.5 py-1.5">
                <div className="flex items-center gap-2">
                    <PixelIcon name="tech" size={16} color="#33d6a6" />
                    <h2 className="text-[0.8rem] m-0 text-[#e8eef5] tracking-widest font-bold uppercase">
                        TECHNOLOGY
                    </h2>
                    <span className="px-1.5 py-0.5 bg-[#07070c] border border-[#3a3d56] text-[0.58rem] font-bold text-[#ffd94a] tabular-nums">
                        {totalUnlocked}/{MAX_TOTAL_TECHS}
                    </span>
                </div>
                {!embedded && (
                    <button
                        type="button"
                        onClick={onBack}
                        aria-label="Back to fortress"
                        className="px-2 py-0.5 bg-[#232338] border-2 border-[#3a3d56] text-[#e8eef5] text-[0.7rem] font-bold uppercase cursor-pointer hover:border-[#33d6a6] hover:text-[#33d6a6]"
                    >
                        <PixelIcon name="exit" size={14} color="currentColor" />
                    </button>
                )}
            </header>

            <div className="flex justify-between items-center shrink-0 bg-[#07070c] px-2.5 py-1.5 text-[0.65rem] border-b-2 border-[#232338] gap-2">
                <div className="flex items-center gap-1.5 text-[#8b9bb4]">
                    <PixelIcon name="tech" size={15} color="#ffd94a" />
                    <span className="uppercase">OUTPUT:</span>
                    <strong className={dailyOutput > 0 ? 'text-[#ffd94a]' : 'text-[#e03c28]'}>
                        {dailyOutput > 0 ? `${dailyOutput.toFixed(1)}/d` : '0 (NO SCI)'}
                    </strong>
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
                    const firstLockedIdx = chain.findIndex(id => !state.techs[id].unlocked);
                    const lastInChain = chain[chain.length - 1];
                    if (!lastInChain) return null;

                    const isFullyUpgraded = firstLockedIdx === -1;
                    const activeTechId: TechId = isFullyUpgraded ? lastInChain : chain[firstLockedIdx]!;
                    const unlockedInChain = chain.filter(id => state.techs[id].unlocked).length;
                    const maxTierInChain = chain.length;
                    const displayTier = isFullyUpgraded ? maxTierInChain : firstLockedIdx + 1;

                    const tech = state.techs[activeTechId];
                    const isActive = state.activeResearchId === tech.id;
                    const progress = state.researchProgress[tech.id];
                    const percent = tech.cost > 0 ? Math.min(100, (progress / tech.cost) * 100) : 100;
                    const filledSegments = Math.round((percent / 100) * PROGRESS_SEGMENTS);
                    const remaining = Math.max(0, tech.cost - progress);
                    const turnsLeft = dailyOutput > 0 ? Math.ceil(remaining / dailyOutput) : null;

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
                        cardBorder = 'border-[#1e6b4f]';
                    } else if (isActive) {
                        cardBg = 'bg-[#232338]';
                        cardBorder = 'border-[#33d6a6]';
                    } else if (unlockedInChain > 0) {
                        cardBorder = 'border-[#ffd94a]';
                    }

                    const history = chain.filter(id => state.techs[id].unlocked && id !== activeTechId);
                    const nextLockedPreview =
                        !isFullyUpgraded && firstLockedIdx + 1 < chain.length
                            ? state.techs[chain[firstLockedIdx + 1]!]
                            : null;

                    return (
                        <div
                            key={index}
                            className={`shrink-0 ${cardBg} border-2 ${cardBorder} rounded-none p-2 flex flex-col gap-1.5 shadow-[2px_2px_0_#07070c]`}
                        >
                            {/* Tier Header Strip with discrete pips */}
                            <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#232338] text-[0.55rem] font-bold uppercase tracking-wider">
                                <div className="flex items-center gap-1.5">
                                    <span
                                        className={`px-1 py-[1px] border leading-none ${
                                            isFullyUpgraded
                                                ? 'bg-[#1e6b4f] border-[#33d6a6] text-[#e8eef5]'
                                                : unlockedInChain > 0
                                                  ? 'bg-[#232338] border-[#ffd94a] text-[#ffd94a]'
                                                  : 'bg-[#07070c] border-[#3a3d56] text-[#8b9bb4]'
                                        }`}
                                    >
                                        {isFullyUpgraded ? `MAX T${maxTierInChain}` : `T${displayTier}/${maxTierInChain}`}
                                    </span>
                                    <div className="flex items-center gap-1" aria-label={`Tier ${unlockedInChain} of ${maxTierInChain}`}>
                                        {chain.map((id, ti) => (
                                            <span
                                                key={id}
                                                className={`inline-block w-3 h-2 border ${
                                                    state.techs[id].unlocked
                                                        ? 'bg-[#33d6a6] border-[#e8eef5]'
                                                        : id === activeTechId && isActive
                                                          ? 'bg-[#ffd94a] border-[#e8eef5]'
                                                          : 'bg-[#07070c] border-[#3a3d56]'
                                                }`}
                                                title={`Tier ${ti + 1}: ${state.techs[id].name}`}
                                            />
                                        ))}
                                    </div>
                                </div>
                                {history.length > 0 && (
                                    <span className="text-[#33d6a6] truncate">
                                        {`T${history.length} DONE`}
                                    </span>
                                )}
                            </div>

                            <div className="flex gap-2 items-center min-h-[48px]">
                                <div
                                    className={`w-10 h-10 shrink-0 flex items-center justify-center border-2 bg-[#07070c] ${
                                        tech.unlocked
                                            ? isIgnition
                                                ? 'border-[#ffd94a] text-[#ffd94a]'
                                                : 'border-[#1e6b4f] text-[#33d6a6]'
                                            : isActive
                                              ? 'border-[#33d6a6] text-[#33d6a6]'
                                              : 'border-[#3a3d56] text-[#8b9bb4]'
                                    }`}
                                >
                                    <PixelIcon name={TECH_ICONS[tech.id]} size={24} color="currentColor" />
                                </div>

                                <div className="flex-1 min-w-0 flex flex-col justify-center gap-0.5">
                                    <h3
                                        className={`m-0 text-[0.72rem] font-bold uppercase leading-tight truncate ${
                                            isIgnition && tech.unlocked
                                                ? 'text-[#ffd94a]'
                                                : tech.unlocked
                                                  ? 'text-[#33d6a6]'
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
                                            <span className="text-[0.58rem] font-bold text-[#8b9bb4] tabular-nums w-12 text-right">
                                                {Math.floor(progress)}/{tech.cost}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <div className="shrink-0 w-[86px] flex justify-end items-center">
                                    {isIgnition && tech.unlocked ? (
                                        <button
                                            type="button"
                                            onClick={onIgnite}
                                            disabled={!canIgnite}
                                            className="w-full py-1.5 px-1 bg-[#ffd94a] text-[#07070c] border-2 border-[#e8eef5] rounded-none font-mono font-bold cursor-pointer text-[0.66rem] uppercase flex flex-col items-center leading-tight shadow-[2px_2px_0_#07070c] hover:bg-[#e8eef5] disabled:bg-[#232338] disabled:text-[#5a607a] disabled:border-[#3a3d56] disabled:cursor-not-allowed disabled:shadow-none"
                                        >
                                            <span>{state.finalStand.active ? 'ACTIVE' : 'IGNITE'}</span>
                                            <span className="text-[0.52rem]">{IGNITION_SHARD_COST} SHD</span>
                                        </button>
                                    ) : tech.unlocked ? (
                                        <div className="px-1.5 py-1 bg-[#1e6b4f] border-2 border-[#33d6a6] text-[#e8eef5] text-[0.6rem] font-bold uppercase tracking-wider text-center w-full">
                                            MAX TIER
                                        </div>
                                    ) : isActive ? (
                                        <div className="px-1 py-1 bg-[#07070c] border-2 border-[#33d6a6] text-[#33d6a6] text-center w-full leading-tight">
                                            <div className="text-[0.65rem] font-bold tabular-nums">
                                                {turnsLeft !== null ? `${turnsLeft}T` : 'NO SCI'}
                                            </div>
                                            <div className="text-[0.5rem] uppercase text-[#8b9bb4]">ACTIVE</div>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => onResearch(tech.id)}
                                            className="w-full bg-[#232338] text-[#33d6a6] border-2 border-[#33d6a6] rounded-none px-1.5 py-1 text-[0.62rem] cursor-pointer uppercase font-bold hover:bg-[#33d6a6] hover:text-[#07070c] shadow-[2px_2px_0_#07070c]"
                                        >
                                            {unlockedInChain > 0 ? `START T${displayTier}` : `START`}
                                        </button>
                                    )}
                                </div>
                            </div>

                            {nextLockedPreview && (
                                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#232338] text-[0.54rem] text-[#5a607a] uppercase">
                                    <span>NEXT T{displayTier + 1}: {nextLockedPreview.name}</span>
                                    <span>{nextLockedPreview.cost} SCI</span>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
