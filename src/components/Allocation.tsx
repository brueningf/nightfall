import React from 'react';
import type { AllocationPolicy, GameState } from '../engine/types';
import {
    calculateDefense,
    calculateGrowth,
    calculatePopulationBreakdown,
    calculateProduction,
} from '../engine/engine';
import { Icon } from '@iconify/react';

interface AllocationProps {
    state: GameState;
    allocation: AllocationPolicy;
    onAllocate: (newPolicy: AllocationPolicy) => void;
    isProcessing: boolean;
}

interface ControlRowProps {
    label: React.ReactNode;
    role: keyof AllocationPolicy;
    roleHint: string;
    percentage: number;
    onAdjust: (role: keyof AllocationPolicy, change: number) => void;
    isProcessing: boolean;
    canIncrease: boolean;
    stat: string;
    statColor: string;
    accentBorder: string;
    hintColor?: string;
}

const GROWTH_SEGMENTS = 12;

const ControlRow: React.FC<ControlRowProps> = ({
    label,
    role,
    roleHint,
    percentage,
    onAdjust,
    isProcessing,
    canIncrease,
    stat,
    statColor,
    accentBorder,
    hintColor = 'text-[#8b9bb4]',
}) => (
    <div
        className={`bg-[#07070c] p-1.5 border-2 ${accentBorder} rounded-none h-full flex flex-col justify-between gap-1`}
        title={`${roleHint} (${stat})`}
    >
        <div className="flex flex-col gap-0.5">
            <div className="flex justify-between items-center gap-1">
                <span className="text-[0.65rem] font-mono text-[#e8eef5] font-bold flex items-center gap-1 whitespace-nowrap uppercase leading-none">
                    {label}
                </span>
                <span className={`text-[0.6rem] font-mono font-bold leading-none ${statColor}`}>{stat}</span>
            </div>
            <span className={`text-[0.52rem] font-mono uppercase leading-none tracking-tight ${hintColor}`}>
                {roleHint}
            </span>
        </div>
        <div className="flex items-center justify-between gap-1 bg-[#141422] border border-[#232338] p-0.5 h-7">
            <button
                type="button"
                className="w-6 h-5 bg-[#7a131c] border-2 border-[#e03c28] rounded-none flex justify-center items-center cursor-pointer font-mono font-bold text-[#e8eef5] hover:bg-[#e03c28] hover:text-[#07070c] disabled:opacity-30 disabled:cursor-not-allowed text-xs leading-none"
                onClick={() => onAdjust(role, -5)}
                disabled={isProcessing || percentage <= 0}
                aria-label={`Decrease ${role}`}
            >
                -
            </button>

            <div className="flex-1 font-mono text-[#e8eef5] text-center text-sm font-bold leading-none tabular-nums">
                {percentage}%
            </div>

            <button
                type="button"
                className="w-6 h-5 bg-[#1e6b4f] border-2 border-[#33d6a6] rounded-none flex justify-center items-center cursor-pointer font-mono font-bold text-[#e8eef5] hover:bg-[#33d6a6] hover:text-[#07070c] disabled:opacity-30 disabled:cursor-not-allowed text-xs leading-none"
                onClick={() => onAdjust(role, 5)}
                disabled={isProcessing || !canIncrease}
                aria-label={`Increase ${role}`}
            >
                +
            </button>
        </div>
    </div>
);

export const Allocation: React.FC<AllocationProps> = ({ state, allocation, onAllocate, isProcessing }) => {
    const totalAllocated = allocation.farmers + allocation.miners + allocation.soldiers;
    const scientistPercentage = Math.max(0, 100 - totalAllocated);

    // Derive projected stats directly from engine functions (single source of truth).
    const projectedPopulation = calculatePopulationBreakdown(state.population.total, allocation);
    const projectedState: GameState = { ...state, allocation, population: projectedPopulation };
    const production = calculateProduction(projectedState);
    const growth = calculateGrowth(projectedState);
    const defense = calculateDefense(projectedState);

    const farmerStat = growth.delta >= 0 ? `+${growth.delta.toFixed(1)}/d` : `${growth.delta.toFixed(1)}/d`;
    const minerStat = `+${production.shards}`;
    const soldierStat = `${defense.soldierPower}`;
    const scientistStat = `+${Math.floor(production.knowledge)}`;

    // Growth preview bar segments centered on net food surplus/deficit
    const maxConsumed = Math.max(1, growth.foodConsumed);
    const foodRatio = Math.max(0, Math.min(1.5, growth.foodProduced / maxConsumed));
    const filledGrowthSegments = Math.max(0, Math.min(GROWTH_SEGMENTS, Math.round((foodRatio / 1.5) * GROWTH_SEGMENTS)));
    const growthHealthy = growth.delta >= 0;
    const foodWarning = growth.delta < 0 || state.resources.food <= 0;

    const handleChange = (role: keyof AllocationPolicy, change: number) => {
        const next = allocation[role] + change;
        if (next < 0) return;
        if (totalAllocated + change > 100) return;
        onAllocate({ ...allocation, [role]: next });
    };

    return (
        <div className="bg-[#141422] p-2 border-2 border-[#3a3d56] rounded-none shadow-[2px_2px_0_#07070c]">
            <div className="flex flex-col gap-1 pb-1.5 border-b-2 border-[#232338] mb-2">
                <div className="flex justify-between items-center font-mono">
                    <h3 className="text-[0.65rem] m-0 text-[#8b9bb4] font-bold tracking-widest uppercase">
                        CREW ASSIGNMENTS
                    </h3>
                    <span className="text-[0.6rem] text-[#5a607a] uppercase">
                        POP {Math.floor(state.population.total)}
                    </span>
                </div>

                {/* 4-role pixel bar */}
                <div className="h-2 w-full bg-[#07070c] border border-[#3a3d56] flex overflow-hidden">
                    <div style={{ width: `${allocation.farmers}%` }} className="bg-[#33d6a6]" title="Food" />
                    <div style={{ width: `${allocation.miners}%` }} className="bg-[#cc33aa]" title="Shards / Repair" />
                    <div style={{ width: `${allocation.soldiers}%` }} className="bg-[#e03c28]" title="Guard" />
                    <div style={{ width: `${scientistPercentage}%` }} className="bg-[#ffd94a]" title="Tech" />
                </div>

                {/* Growth preview segmented bar */}
                <div className="flex items-center gap-2 font-mono text-[0.6rem]">
                    <span className="text-[#8b9bb4] uppercase shrink-0">GROWTH</span>
                    <div className="flex-1 flex gap-[2px] h-1.5 bg-[#07070c] p-[1px] border border-[#232338]">
                        {Array.from({ length: GROWTH_SEGMENTS }, (_, idx) => (
                            <div
                                key={idx}
                                className={`flex-1 h-full ${
                                    idx < filledGrowthSegments
                                        ? growthHealthy
                                            ? 'bg-[#33d6a6]'
                                            : 'bg-[#e03c28]'
                                        : 'bg-[#232338]'
                                }`}
                            />
                        ))}
                    </div>
                    <span className={`font-bold shrink-0 tabular-nums ${growthHealthy ? 'text-[#33d6a6]' : 'text-[#e03c28]'}`}>
                        {farmerStat}
                    </span>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
                <ControlRow
                    label={
                        <>
                            <Icon icon="game-icons:wheat" color={foodWarning ? '#e03c28' : '#33d6a6'} className="text-sm shrink-0" />
                            <span className={foodWarning ? 'text-[#e03c28]' : ''}>FOOD</span>
                        </>
                    }
                    role="farmers"
                    roleHint={foodWarning ? '+food · low' : '+food'}
                    hintColor={foodWarning ? 'text-[#e03c28] font-bold' : 'text-[#8b9bb4]'}
                    percentage={allocation.farmers}
                    onAdjust={handleChange}
                    isProcessing={isProcessing}
                    canIncrease={totalAllocated < 100}
                    stat={farmerStat}
                    statColor={foodWarning ? 'text-[#e03c28]' : 'text-[#33d6a6]'}
                    accentBorder={foodWarning ? 'border-[#e03c28]' : 'border-[#1e6b4f]'}
                />
                <ControlRow
                    label={
                        <>
                            <Icon icon="game-icons:drill" color="#cc33aa" className="text-sm shrink-0" />
                            <span>SHARDS</span>
                        </>
                    }
                    role="miners"
                    roleHint="+shards / +repair"
                    percentage={allocation.miners}
                    onAdjust={handleChange}
                    isProcessing={isProcessing}
                    canIncrease={totalAllocated < 100}
                    stat={minerStat}
                    statColor="text-[#cc33aa]"
                    accentBorder="border-[#7a1c4b]"
                />
                <ControlRow
                    label={
                        <>
                            <Icon icon="game-icons:police-badge" color="#e03c28" className="text-sm shrink-0" />
                            <span>GUARD</span>
                        </>
                    }
                    role="soldiers"
                    roleHint="DEF"
                    percentage={allocation.soldiers}
                    onAdjust={handleChange}
                    isProcessing={isProcessing}
                    canIncrease={totalAllocated < 100}
                    stat={soldierStat}
                    statColor="text-[#e03c28]"
                    accentBorder="border-[#7a131c]"
                />

                {/* TECH card aligned identically to the 3 adjustable cards */}
                <div
                    className="bg-[#07070c] p-1.5 border-2 border-[#ffd94a] rounded-none h-full flex flex-col justify-between gap-1"
                    title={`+sci (${scientistStat})`}
                >
                    <div className="flex flex-col gap-0.5">
                        <div className="flex justify-between items-center gap-1">
                            <span className="text-[0.65rem] font-mono text-[#e8eef5] font-bold flex items-center gap-1 whitespace-nowrap uppercase leading-none">
                                <Icon icon="game-icons:microscope" color="#ffd94a" className="text-sm shrink-0" />
                                <span>TECH</span>
                            </span>
                            <span className="text-[0.6rem] font-mono font-bold text-[#ffd94a] leading-none">{scientistStat}</span>
                        </div>
                        <span className="text-[0.52rem] font-mono uppercase leading-none tracking-tight text-[#8b9bb4]">
                            +sci
                        </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 bg-[#141422] border border-[#232338] p-0.5 h-7">
                        <div className="w-6 h-5 flex items-center justify-center text-[0.55rem] font-mono font-bold text-[#5a607a]">
                            AUTO
                        </div>
                        <div className="flex-1 font-mono text-[#ffd94a] text-center text-sm font-bold leading-none tabular-nums">
                            {scientistPercentage}%
                        </div>
                        <div className="w-6 h-5" aria-hidden="true" />
                    </div>
                </div>
            </div>
        </div>
    );
};
