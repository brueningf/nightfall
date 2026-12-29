import React, { useState } from 'react';
import { BANISH_COST } from '../engine/constants';
import { calculateGrowth } from '../engine/engine';
import {
    REINFORCE_HULL_GAIN,
    REINFORCE_WOOD_COST,
    getBastionEra,
    getProactiveWarnings,
} from '../engine/progression';
import { TECH_IDS } from '../engine/types';
import type { GameState, AllocationPolicy, DefenseStance, TechId } from '../engine/types';
import { Allocation } from './Allocation';
import { EventLog } from './EventLog';
import { MapScreen } from './MapScreen';
import { VisualFortress } from './VisualFortress';
import { DefenseControls } from './DefenseControls';
import { ResearchScreen } from './ResearchScreen';
import { Icon } from '@iconify/react';

interface DashboardProps {
    state: GameState;
    onAllocate: (newPolicy: AllocationPolicy) => void;
    onNextTurn: () => void;
    onSetStance: (stance: DefenseStance) => void;
    onResearch: (techId: TechId) => void;
    onIgnite: () => void;
    onBanish: () => void;
    onReinforce: () => void;
    onMenu: () => void;
}

const HULL_SEGMENTS = 20;

const NavButton: React.FC<{ active: boolean; onClick: () => void; icon: string; label: string; badge?: boolean; badgeTitle?: string }> = ({
    active,
    onClick,
    icon,
    label,
    badge,
    badgeTitle,
}) => (
    <button
        type="button"
        onClick={onClick}
        title={badge ? badgeTitle : undefined}
        className={`relative flex-1 py-1.5 px-1 cursor-pointer font-mono font-bold uppercase text-[0.65rem] tracking-wider whitespace-nowrap flex justify-center items-center gap-1 rounded-none border-2 transition-colors ${
            active
                ? 'bg-[#232338] text-[#33d6a6] border-[#33d6a6] shadow-[2px_2px_0_#07070c]'
                : 'bg-[#141422] text-[#8b9bb4] border-[#3a3d56] hover:text-[#e8eef5] hover:border-[#5a607a]'
        }`}
    >
        <Icon icon={icon} className="text-sm shrink-0" />
        <span>{label}</span>
        {badge && (
            <span
                className="w-2.5 h-2.5 bg-[#ffd94a] text-[#07070c] border border-[#07070c] text-[0.55rem] leading-none font-bold flex items-center justify-center shrink-0"
                aria-label="Research available"
            >
                !
            </span>
        )}
    </button>
);

export const Dashboard: React.FC<DashboardProps> = ({
    state,
    onAllocate,
    onNextTurn,
    onSetStance,
    onResearch,
    onIgnite,
    onBanish,
    onReinforce,
    onMenu,
}) => {
    const [activeTab, setActiveTab] = useState<'GAME' | 'MAP' | 'LOG' | 'TECH'>('GAME');

    const hullRatio = state.maxWallHealth > 0 ? Math.max(0, Math.min(1, state.wallHealth / state.maxWallHealth)) : 0;
    const filledHullSegments = Math.round(hullRatio * HULL_SEGMENTS);
    const hullColor = hullRatio < 0.35 ? 'bg-[#e03c28]' : hullRatio < 0.65 ? 'bg-[#ffd94a]' : 'bg-[#33d6a6]';

    const hasArcaneStudies = state.techs.ARCANE_STUDIES.unlocked;
    const effectiveBanishCost = hasArcaneStudies ? Math.round(BANISH_COST * 0.8) : BANISH_COST;
    const banishEstimate = Math.max(5, Math.round(state.demonStrength * 0.12));

    const era = getBastionEra(state);
    const projectedGrowth = calculateGrowth(state);
    const warnings = getProactiveWarnings(state, projectedGrowth.surplus);
    const canReinforce =
        !state.gameOver &&
        state.resources.wood >= REINFORCE_WOOD_COST &&
        state.wallHealth < state.maxWallHealth;

    const hasAvailableTech = TECH_IDS.some((id) => {
        const tech = state.techs[id];
        if (tech.unlocked) return false;
        if (tech.prerequisite && !state.techs[tech.prerequisite].unlocked) return false;
        return true;
    });
    const showTechBadge = !state.gameOver && state.activeResearchId === null && state.population.scientists > 0 && hasAvailableTech;

    return (
        <div className="flex flex-col gap-2 flex-1 p-2 bg-[#07070c] min-h-0 font-mono">
            {/* Pixel Top Resource Header */}
            <header className="flex justify-between items-center bg-[#141422] border-2 border-[#3a3d56] rounded-none shadow-[2px_2px_0_#07070c] shrink-0 h-9 px-2 text-[0.7rem]">
                <div className="flex items-center gap-2 min-w-0">
                    <div className="font-bold text-[#ffd94a] tracking-wider whitespace-nowrap">
                        SOL {state.turn}
                    </div>
                    <div className="w-[2px] h-4 bg-[#3a3d56]" />
                    <div className="text-[#33d6a6] font-bold flex items-center gap-0.5 tabular-nums" title="Food">
                        <Icon icon="game-icons:wheat" className="text-sm" />
                        <span>{Math.floor(state.resources.food)}</span>
                    </div>
                    <div className="text-[#f48c25] font-bold flex items-center gap-0.5 tabular-nums" title="Timber (reinforce walls)">
                        <Icon icon="game-icons:wood-pile" className="text-sm" />
                        <span>{Math.floor(state.resources.wood)}</span>
                    </div>
                    <div className="text-[#cc33aa] font-bold flex items-center gap-0.5 tabular-nums" title="Shards">
                        <Icon icon="game-icons:crystal-shrine" className="text-sm" />
                        <span>{Math.floor(state.resources.shards)}</span>
                    </div>
                    <div className="text-[#e8eef5] font-bold flex items-center gap-0.5 tabular-nums" title="Population">
                        <Icon icon="game-icons:person" className="text-sm" />
                        <span>{Math.floor(state.population.total)}</span>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={onMenu}
                    aria-label="Return to main menu"
                    className="bg-[#232338] px-2 py-0.5 text-[0.65rem] text-[#e8eef5] border-2 border-[#5a607a] rounded-none font-bold uppercase cursor-pointer hover:bg-[#33d6a6] hover:text-[#07070c] hover:border-[#e8eef5] shadow-[2px_2px_0_#07070c]"
                >
                    <Icon icon="game-icons:exit-door" className="text-sm align-middle" />
                </button>
            </header>

            {/* Era & Proactive Warning Strip */}
            <div className="flex items-center justify-between gap-1.5 px-2 py-1 bg-[#141422] border border-[#232338] text-[0.58rem] font-bold uppercase tracking-wider shrink-0">
                <span className="text-[#8b9bb4] whitespace-nowrap">{era}</span>
                <div className="flex items-center gap-1 flex-wrap justify-end">
                    {warnings.map(w => (
                        <span
                            key={w.id}
                            className={`px-1 py-0.5 border leading-none ${
                                w.color === 'red'
                                    ? 'bg-[#7a131c] border-[#e03c28] text-[#e8eef5]'
                                    : w.color === 'pink'
                                      ? 'bg-[#2c1428] border-[#cc33aa] text-[#cc33aa]'
                                      : 'bg-[#232338] border-[#f48c25] text-[#f48c25]'
                            }`}
                        >
                            ! {w.label}
                        </span>
                    ))}
                </div>
            </div>

            {/* Pixel Tab Nav */}
            <nav className="flex gap-1.5 shrink-0">
                <NavButton
                    active={activeTab === 'GAME'}
                    onClick={() => setActiveTab('GAME')}
                    icon="game-icons:castle"
                    label="FORT"
                />
                <NavButton
                    active={activeTab === 'MAP'}
                    onClick={() => setActiveTab('MAP')}
                    icon="game-icons:radar-sweep"
                    label="SCAN"
                />
                <NavButton
                    active={activeTab === 'LOG'}
                    onClick={() => setActiveTab('LOG')}
                    icon="game-icons:notebook"
                    label="LOGS"
                />
                <NavButton
                    active={activeTab === 'TECH'}
                    onClick={() => setActiveTab('TECH')}
                    icon="game-icons:bookshelf"
                    label="TECH"
                    badge={showTechBadge}
                    badgeTitle="Scientists are idle — select research"
                />
            </nav>

            <div className="flex-1 flex flex-col overflow-hidden min-h-0">
                {activeTab === 'GAME' && (
                    <div className="overflow-y-auto pb-4 flex flex-col gap-2 custom-scrollbar">
                        <VisualFortress state={state} />

                        {/* Hull Integrity & Turn Action Panel */}
                        <div className="p-2 bg-[#141422] border-2 border-[#3a3d56] rounded-none shadow-[2px_2px_0_#07070c]">
                            <div className="mb-2">
                                <div className="flex justify-between items-center text-[0.65rem] font-bold uppercase mb-1">
                                    <span className="text-[#8b9bb4]">HULL INTEGRITY</span>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[#e8eef5] tabular-nums">
                                            {Math.floor(state.wallHealth)} / {state.maxWallHealth}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={onReinforce}
                                            disabled={!canReinforce}
                                            title={`Spend ${REINFORCE_WOOD_COST} Timber to repair +${REINFORCE_HULL_GAIN} Hull`}
                                            className="px-1.5 py-0.5 text-[0.55rem] font-bold uppercase border border-[#f48c25] bg-[#232338] text-[#f48c25] cursor-pointer hover:bg-[#f48c25] hover:text-[#07070c] disabled:opacity-40 disabled:cursor-not-allowed"
                                        >
                                            +{REINFORCE_HULL_GAIN} ({REINFORCE_WOOD_COST}T)
                                        </button>
                                    </div>
                                </div>
                                <div className="flex gap-[2px] h-2.5 bg-[#07070c] p-[2px] border-2 border-[#3a3d56]">
                                    {Array.from({ length: HULL_SEGMENTS }, (_, idx) => (
                                        <div
                                            key={idx}
                                            className={`flex-1 h-full ${idx < filledHullSegments ? hullColor : 'bg-[#232338]'}`}
                                        />
                                    ))}
                                </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1.5 border-t-2 border-[#232338]">
                                <button
                                    type="button"
                                    onClick={onNextTurn}
                                    disabled={state.gameOver}
                                    className="px-4 py-2.5 bg-[#33d6a6] text-[#07070c] border-2 border-[#e8eef5] rounded-none text-[0.8rem] font-bold cursor-pointer uppercase tracking-wider shrink-0 shadow-[2px_2px_0_#07070c] hover:bg-[#e8eef5] active:translate-x-[1px] active:translate-y-[1px] disabled:bg-[#232338] disabled:text-[#5a607a] disabled:border-[#3a3d56] disabled:cursor-not-allowed disabled:shadow-none"
                                >
                                    {state.gameOver ? 'SIGNAL LOST' : 'NEXT TURN'}
                                </button>

                                <div className="flex-1 text-right flex flex-col items-end min-w-0 gap-0.5">
                                    <div className="text-[0.68rem] font-bold uppercase text-[#e03c28] whitespace-nowrap">
                                        VOID THREAT: {state.demonStrength.toFixed(1)}
                                    </div>
                                    <div className="text-[#8b9bb4] text-[0.58rem] leading-tight break-words max-w-full">
                                        {state.scoutReport}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={onBanish}
                                        disabled={state.gameOver || state.resources.shards < effectiveBanishCost}
                                        className="bg-[#2c1428] border-2 border-[#cc33aa] text-[#cc33aa] rounded-none px-2 py-0.5 text-[0.62rem] cursor-pointer font-bold uppercase shadow-[2px_2px_0_#07070c] hover:bg-[#cc33aa] hover:text-[#07070c] disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none whitespace-nowrap"
                                        title={`Cost: ${effectiveBanishCost} Shards${hasArcaneStudies ? ' (Void Theory -20%)' : ''} · Est. -${banishEstimate} threat (min 5, 12%)`}
                                    >
                                        PURGE -{banishEstimate} ({effectiveBanishCost}S)
                                    </button>
                                </div>
                            </div>
                        </div>

                        <DefenseControls
                            currentStance={state.stance}
                            hero={state.hero}
                            onSetStance={onSetStance}
                        />

                        <Allocation
                            state={state}
                            allocation={state.allocation}
                            onAllocate={onAllocate}
                            isProcessing={state.gameOver}
                        />
                    </div>
                )}

                {activeTab === 'MAP' && <MapScreen state={state} />}

                {activeTab === 'LOG' && <EventLog logs={state.eventLog} />}

                {activeTab === 'TECH' && (
                    <ResearchScreen
                        state={state}
                        onBack={() => setActiveTab('GAME')}
                        onResearch={onResearch}
                        onIgnite={onIgnite}
                        embedded={true}
                    />
                )}
            </div>
        </div>
    );
};
