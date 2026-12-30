import React, { useState } from 'react';
import { BANISH_COST } from '../engine/constants';
import { calculateDefense, calculateGrowth } from '../engine/engine';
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
import { PixelCanvas } from './PixelCanvas';
import { PixelIcon } from './PixelIcons';
import type { PixelIconName } from './PixelIcons';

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

type ViewTab = 'BASTION' | 'CREW' | 'SCAN' | 'FORGE' | 'LOGS';

const HULL_SEGMENTS = 16;

const NavButton: React.FC<{
    active: boolean;
    onClick: () => void;
    icon: PixelIconName;
    label: string;
    badge?: boolean;
}> = ({ active, onClick, icon, label, badge }) => (
    <button
        type="button"
        onClick={onClick}
        className={`relative flex-1 py-1.5 px-0.5 cursor-pointer font-mono font-bold uppercase text-[0.58rem] tracking-wider flex flex-col justify-center items-center gap-0.5 border-2 transition-colors ${
            active
                ? 'bg-[#232338] text-[#33d6a6] border-[#33d6a6]'
                : 'bg-[#141422] text-[#8b9bb4] border-[#3a3d56] hover:text-[#e8eef5] hover:border-[#5a607a]'
        }`}
    >
        <PixelIcon name={icon} size={24} color={active ? '#33d6a6' : '#8b9bb4'} />
        <span className="leading-none">{label}</span>
        {badge && (
            <span className="absolute top-0.5 right-0.5 w-2 h-2 bg-[#ffd94a] border border-[#07070c]" />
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
    const [activeTab, setActiveTab] = useState<ViewTab>('BASTION');
    const [showGateScene, setShowGateScene] = useState(false);

    const hullRatio = state.maxWallHealth > 0 ? Math.max(0, Math.min(1, state.wallHealth / state.maxWallHealth)) : 0;
    const filledHullSegments = Math.round(hullRatio * HULL_SEGMENTS);
    const hullColor = hullRatio < 0.35 ? 'bg-[#e03c28]' : hullRatio < 0.65 ? 'bg-[#ffd94a]' : 'bg-[#33d6a6]';

    const hasArcaneStudies = state.techs.ARCANE_STUDIES.unlocked;
    const effectiveBanishCost = hasArcaneStudies ? Math.round(BANISH_COST * 0.8) : BANISH_COST;
    const rawBanishEstimate = Math.max(5, Math.round(state.demonStrength * 0.12));
    const banishEstimate = Math.min(Math.ceil(state.demonStrength), rawBanishEstimate);

    const era = getBastionEra(state);
    const projectedGrowth = calculateGrowth(state);
    const defense = calculateDefense(state);
    const canHold = defense.totalDefense >= state.demonStrength;
    const warnings = getProactiveWarnings(state, projectedGrowth.surplus);
    const canReinforce =
        !state.gameOver &&
        state.resources.wood >= REINFORCE_WOOD_COST &&
        state.wallHealth < state.maxWallHealth;

    const hasAvailableTech = TECH_IDS.some(id => {
        const tech = state.techs[id];
        if (tech.unlocked) return false;
        if (tech.prerequisite && !state.techs[tech.prerequisite].unlocked) return false;
        return true;
    });
    const showTechBadge = !state.gameOver && state.activeResearchId === null && state.population.scientists > 0 && hasAvailableTech;

    return (
        <div className="flex flex-col flex-1 bg-[#07070c] min-h-0 font-mono">
            {/* Compact Top Resource Header with vertical dividers */}
            <header className="flex justify-between items-center gap-1 bg-[#141422] border-b-2 border-[#3a3d56] shrink-0 h-9 px-2 text-[0.62rem] sm:text-[0.66rem]">
                <div className="flex items-center gap-1 sm:gap-2 min-w-0 overflow-hidden">
                    <span className="font-bold text-[#ffd94a] tracking-wider whitespace-nowrap">
                        SOL {state.turn}
                    </span>
                    <span className="hidden sm:inline-block w-[2px] h-4 bg-[#3a3d56] shrink-0" aria-hidden="true" />
                    <span className="text-[#33d6a6] font-bold flex items-center gap-0.5 sm:gap-1 tabular-nums whitespace-nowrap" title="Food">
                        <PixelIcon name="wheat" size={16} color="#33d6a6" />
                        {Math.floor(state.resources.food)}
                    </span>
                    <span className="hidden sm:inline-block w-[2px] h-4 bg-[#3a3d56] shrink-0" aria-hidden="true" />
                    <span className="text-[#f48c25] font-bold flex items-center gap-0.5 sm:gap-1 tabular-nums whitespace-nowrap" title="Timber">
                        <PixelIcon name="wood" size={16} color="#f48c25" />
                        {Math.floor(state.resources.wood)}
                    </span>
                    <span className="hidden sm:inline-block w-[2px] h-4 bg-[#3a3d56] shrink-0" aria-hidden="true" />
                    <span className="text-[#cc33aa] font-bold flex items-center gap-0.5 sm:gap-1 tabular-nums whitespace-nowrap" title="Shards">
                        <PixelIcon name="shard" size={16} color="#cc33aa" />
                        {Math.floor(state.resources.shards)}
                    </span>
                    <span className="hidden sm:inline-block w-[2px] h-4 bg-[#3a3d56] shrink-0" aria-hidden="true" />
                    <span className="text-[#e8eef5] font-bold flex items-center gap-0.5 sm:gap-1 tabular-nums whitespace-nowrap" title="Population">
                        <PixelIcon name="pop" size={16} color="#e8eef5" />
                        {Math.floor(state.population.total)}
                    </span>
                </div>

                <button
                    type="button"
                    onClick={onMenu}
                    aria-label="Return to main menu"
                    className="bg-[#232338] px-1.5 py-0.5 border border-[#5a607a] cursor-pointer hover:bg-[#33d6a6] hover:text-[#07070c] shrink-0"
                >
                    <PixelIcon name="exit" size={15} color="#e8eef5" />
                </button>
            </header>

            {/* Main View Content */}
            <div className="flex-1 flex flex-col overflow-hidden min-h-0">
                {activeTab === 'BASTION' && (
                    <div className="flex-1 flex flex-col overflow-y-auto custom-scrollbar">
                        {/* Large Edge-to-Edge Pixel Viewport */}
                        <div className="relative">
                            <VisualFortress
                                state={state}
                                sceneMode={showGateScene ? 'gate' : 'bastion'}
                            />
                            <button
                                type="button"
                                onClick={() => setShowGateScene(v => !v)}
                                className="absolute top-2 right-2 z-20 px-1.5 py-0.5 bg-[#07070c] border-2 border-[#5a607a] text-[#e8eef5] text-[0.54rem] font-bold uppercase cursor-pointer hover:border-[#cc33aa] hover:text-[#ffd94a] flex items-center gap-1"
                                title="Toggle Bastion / Gate View"
                            >
                                <PixelIcon name={showGateScene ? 'bastion' : 'gate'} size={13} color={showGateScene ? '#33d6a6' : '#cc33aa'} />
                                {showGateScene ? 'BASTION' : 'GATE'}
                            </button>
                        </div>

                        {/* Minimal Era & Warning Strip */}
                        <div className="flex items-center justify-between gap-1 px-2 py-1 bg-[#141422] border-b border-[#232338] text-[0.55rem] font-bold uppercase tracking-wider shrink-0">
                            <span className="text-[#8b9bb4] truncate">{era}</span>
                            <div className="flex items-center gap-1">
                                {warnings.map(w => (
                                    <span
                                        key={w.id}
                                        className={`px-1 py-[1px] border leading-none ${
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

                        {/* Minimal Action Focus Panel: Hull + Next Turn + Threat */}
                        <div className="p-2.5 flex flex-col gap-2">
                            {/* Hull Bar */}
                            <div className="flex items-center gap-2">
                                <span className="text-[0.58rem] font-bold text-[#8b9bb4] uppercase w-9">HULL</span>
                                <div className="flex-1 flex gap-[2px] h-2 bg-[#07070c] p-[1px] border border-[#3a3d56]">
                                    {Array.from({ length: HULL_SEGMENTS }, (_, idx) => (
                                        <div
                                            key={idx}
                                            className={`flex-1 h-full ${idx < filledHullSegments ? hullColor : 'bg-[#232338]'}`}
                                        />
                                    ))}
                                </div>
                                <span className="text-[0.6rem] font-bold text-[#e8eef5] tabular-nums w-12 text-right">
                                    {Math.floor(state.wallHealth)}/{state.maxWallHealth}
                                </span>
                                <button
                                    type="button"
                                    onClick={onReinforce}
                                    disabled={!canReinforce}
                                    title={`+${REINFORCE_HULL_GAIN} Hull (${REINFORCE_WOOD_COST} Timber)`}
                                    className="px-1.5 py-0.5 text-[0.52rem] font-bold border border-[#f48c25] bg-[#141422] text-[#f48c25] cursor-pointer hover:bg-[#f48c25] hover:text-[#07070c] disabled:opacity-35 disabled:cursor-not-allowed"
                                >
                                    +{REINFORCE_HULL_GAIN}
                                </button>
                            </div>

                            {/* Primary NEXT TURN Row */}
                            <div className="flex items-center justify-between gap-2 bg-[#141422] border-2 border-[#3a3d56] p-2">
                                <button
                                    type="button"
                                    onClick={onNextTurn}
                                    disabled={state.gameOver}
                                    className="px-5 py-3 bg-[#33d6a6] text-[#07070c] border-2 border-[#e8eef5] text-[0.82rem] font-bold cursor-pointer uppercase tracking-wider shrink-0 shadow-[2px_2px_0_#07070c] hover:bg-[#e8eef5] active:translate-x-[1px] active:translate-y-[1px] disabled:bg-[#232338] disabled:text-[#5a607a] disabled:border-[#3a3d56] disabled:cursor-not-allowed"
                                >
                                    {state.gameOver ? 'SIGNAL LOST' : 'NEXT TURN'}
                                </button>

                                <div className="flex-1 text-right flex flex-col items-end min-w-0 gap-1">
                                    <div className="flex items-center gap-2.5 text-[0.66rem] font-bold uppercase tabular-nums">
                                        <span
                                            className={`flex items-center gap-1 ${canHold ? 'text-[#33d6a6]' : 'text-[#f48c25]'}`}
                                            title="Total Defense (Soldiers + Commander)"
                                        >
                                            <PixelIcon name="shield" size={13} color={canHold ? '#33d6a6' : '#f48c25'} />
                                            DEF {Math.floor(defense.totalDefense)}
                                        </span>
                                        <span className="w-[2px] h-3 bg-[#3a3d56]" aria-hidden="true" />
                                        <span className="flex items-center gap-1 text-[#e03c28]" title="Void Threat">
                                            <PixelIcon name="skull" size={13} color="#e03c28" />
                                            {state.demonStrength.toFixed(1)}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={onBanish}
                                        disabled={state.gameOver || state.resources.shards < effectiveBanishCost}
                                        className="bg-[#2c1428] border border-[#cc33aa] text-[#cc33aa] px-2 py-0.5 text-[0.58rem] cursor-pointer font-bold uppercase hover:bg-[#cc33aa] hover:text-[#07070c] disabled:opacity-35 disabled:cursor-not-allowed"
                                    >
                                        PURGE -{banishEstimate} ({effectiveBanishCost}S)
                                    </button>
                                </div>
                            </div>

                            {/* Compact Latest Log Line */}
                            <div className="text-[0.6rem] text-[#8b9bb4] bg-[#141422] border border-[#232338] px-2 py-1.5 truncate">
                                <span className="text-[#33d6a6] mr-1">&gt;</span>
                                {state.scoutReport}
                            </div>

                            {/* Quick Stance Control */}
                            <DefenseControls
                                currentStance={state.stance}
                                hero={state.hero}
                                onSetStance={onSetStance}
                            />
                        </div>
                    </div>
                )}

                {activeTab === 'CREW' && (
                    <div className="flex-1 flex flex-col overflow-y-auto custom-scrollbar">
                        <div className="relative w-full aspect-[16/9] border-b-2 border-[#3a3d56] shrink-0 bg-[#07070c]">
                            <PixelCanvas
                                mode="fortress"
                                sceneMode="crew"
                                state={state}
                                className="w-full h-full object-cover block"
                            />
                            <div className="absolute top-2 left-2 px-1.5 py-0.5 bg-[#07070c] border-2 border-[#ffd94a] text-[#ffd94a] text-[0.56rem] font-bold uppercase">
                                COURTYARD · {Math.floor(state.population.total)} CREW
                            </div>
                        </div>
                        <div className="p-2">
                            <Allocation
                                state={state}
                                allocation={state.allocation}
                                onAllocate={onAllocate}
                                isProcessing={state.gameOver}
                            />
                        </div>
                    </div>
                )}

                {activeTab === 'SCAN' && (
                    <div className="flex-1 flex flex-col p-2 min-h-0">
                        <MapScreen
                            state={state}
                            onInspectGate={() => {
                                setShowGateScene(true);
                                setActiveTab('BASTION');
                            }}
                        />
                    </div>
                )}

                {activeTab === 'FORGE' && (
                    <div className="flex-1 flex flex-col overflow-hidden min-h-0">
                        <div className="relative w-full aspect-[16/9] border-b-2 border-[#3a3d56] shrink-0 bg-[#07070c]">
                            <PixelCanvas
                                mode="fortress"
                                sceneMode="forge"
                                state={state}
                                className="w-full h-full object-cover block"
                            />
                            <div className="absolute top-2 left-2 px-1.5 py-0.5 bg-[#07070c] border-2 border-[#33d6a6] text-[#33d6a6] text-[0.56rem] font-bold uppercase">
                                INCENDIUM CORE
                            </div>
                        </div>
                        <div className="flex-1 flex flex-col min-h-0">
                            <ResearchScreen
                                state={state}
                                onBack={() => setActiveTab('BASTION')}
                                onResearch={onResearch}
                                onIgnite={onIgnite}
                                embedded={true}
                            />
                        </div>
                    </div>
                )}

                {activeTab === 'LOGS' && (
                    <div className="flex-1 flex flex-col overflow-hidden min-h-0">
                        <div className="relative w-full aspect-[16/9] border-b-2 border-[#3a3d56] shrink-0 bg-[#07070c]">
                            <PixelCanvas
                                mode="fortress"
                                sceneMode="archives"
                                state={state}
                                className="w-full h-full object-cover block"
                            />
                            <div className="absolute top-2 left-2 px-1.5 py-0.5 bg-[#07070c] border-2 border-[#ffd94a] text-[#ffd94a] text-[0.56rem] font-bold uppercase">
                                BASTION ARCHIVES
                            </div>
                        </div>
                        <div className="flex-1 flex flex-col min-h-0">
                            <EventLog logs={state.eventLog} embedded={true} />
                        </div>
                    </div>
                )}
            </div>

            {/* Bottom Pixel View Switcher */}
            <nav className="flex gap-1 p-1.5 bg-[#07070c] border-t-2 border-[#3a3d56] shrink-0">
                <NavButton
                    active={activeTab === 'BASTION'}
                    onClick={() => setActiveTab('BASTION')}
                    icon="bastion"
                    label="BASTION"
                />
                <NavButton
                    active={activeTab === 'CREW'}
                    onClick={() => setActiveTab('CREW')}
                    icon="crew"
                    label="CREW"
                />
                <NavButton
                    active={activeTab === 'SCAN'}
                    onClick={() => setActiveTab('SCAN')}
                    icon="scan"
                    label="SCAN"
                />
                <NavButton
                    active={activeTab === 'FORGE'}
                    onClick={() => setActiveTab('FORGE')}
                    icon="tech"
                    label="FORGE"
                    badge={showTechBadge}
                />
                <NavButton
                    active={activeTab === 'LOGS'}
                    onClick={() => setActiveTab('LOGS')}
                    icon="log"
                    label="LOGS"
                />
            </nav>
        </div>
    );
};
