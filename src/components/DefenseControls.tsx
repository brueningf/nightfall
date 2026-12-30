import React from 'react';
import type { DefenseStance, Hero } from '../engine/types';
import { HERO_XP_PER_LEVEL_MULTIPLIER } from '../engine/constants';
import { getCommanderRank } from '../engine/progression';
import { PixelIcon } from './PixelIcons';
import type { PixelIconName } from './PixelIcons';

interface DefenseControlsProps {
    currentStance: DefenseStance;
    hero: Hero;
    onSetStance: (stance: DefenseStance) => void;
}

const XP_SEGMENTS = 10;

interface StanceOption {
    stance: DefenseStance;
    label: string;
    hint: string;
    title: string;
    icon: PixelIconName;
    activeBg: string;
    activeBorder: string;
    activeText: string;
}

const STANCES: readonly StanceOption[] = [
    {
        stance: 'STANDARD',
        label: 'DEFEND',
        hint: '1.0× DEF',
        title: 'Standard Defense',
        icon: 'shield',
        activeBg: 'bg-[#1e6b4f]',
        activeBorder: 'border-[#33d6a6]',
        activeText: 'text-[#e8eef5]',
    },
    {
        stance: 'MAN_THE_WALLS',
        label: 'FORTIFY',
        hint: '1.5× DEF / ½ REP',
        title: 'Man the Walls (+Def, -Repair)',
        icon: 'fortify',
        activeBg: 'bg-[#232338]',
        activeBorder: 'border-[#ffd94a]',
        activeText: 'text-[#ffd94a]',
    },
    {
        stance: 'SALLY_FORTH',
        label: 'SALLY',
        hint: '2.0× DEF / -SOL',
        title: 'Sally Forth (2x Dmg, Risk Deaths)',
        icon: 'swords',
        activeBg: 'bg-[#7a131c]',
        activeBorder: 'border-[#e03c28]',
        activeText: 'text-[#e8eef5]',
    },
];

export const DefenseControls: React.FC<DefenseControlsProps> = ({ currentStance, hero, onSetStance }) => {
    const xpTarget = Math.max(1, hero.level * HERO_XP_PER_LEVEL_MULTIPLIER);
    const xpRatio = Math.max(0, Math.min(1, hero.xp / xpTarget));
    const filledSegments = Math.round(xpRatio * XP_SEGMENTS);
    const isReady = hero.status === 'READY';
    const rank = getCommanderRank(hero.level);

    return (
        <div className="flex flex-col gap-1.5 p-2 bg-[#141422] border-2 border-[#3a3d56] rounded-none shadow-[2px_2px_0_#07070c]">
            <div className="flex gap-1.5">
                {STANCES.map(({ stance, label, hint, title, icon, activeBg, activeBorder, activeText }) => {
                    const active = currentStance === stance;
                    return (
                        <button
                            key={stance}
                            type="button"
                            onClick={() => onSetStance(stance)}
                            title={title}
                            className={`flex-1 py-1.5 px-1 border-2 rounded-none cursor-pointer font-mono uppercase flex flex-col items-center justify-center gap-0.5 transition-colors ${
                                active
                                    ? `${activeBg} ${activeBorder} ${activeText} shadow-[2px_2px_0_#07070c]`
                                    : 'bg-[#07070c] border-[#3a3d56] text-[#8b9bb4] hover:border-[#5a607a] hover:text-[#e8eef5]'
                            }`}
                        >
                            <span className="text-[0.65rem] font-bold tracking-wider flex items-center gap-1 leading-none">
                                <PixelIcon name={icon} size={15} color="currentColor" />
                                <span>{label}</span>
                            </span>
                            <span
                                className={`text-[0.52rem] font-bold tracking-tight leading-none whitespace-nowrap ${
                                    active ? 'text-[#e8eef5]' : 'text-[#5a607a]'
                                }`}
                            >
                                {hint}
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className="flex items-center gap-2 bg-[#07070c] border-2 border-[#232338] px-2 py-1.5 font-mono text-[0.65rem]">
                <div className="px-1.5 py-0.5 bg-[#ffd94a] text-[#07070c] font-bold uppercase shrink-0 leading-none">
                    LVL {hero.level}
                </div>
                <span className="text-[#e8eef5] font-bold uppercase tracking-wider shrink-0">{rank}</span>

                <div
                    className="flex-1 flex gap-[2px] h-2 bg-[#141422] p-[1px] border border-[#3a3d56]"
                    title={`XP: ${Math.floor(hero.xp)} / ${xpTarget}`}
                >
                    {Array.from({ length: XP_SEGMENTS }, (_, idx) => (
                        <div
                            key={idx}
                            className={`flex-1 h-full ${idx < filledSegments ? 'bg-[#ffd94a]' : 'bg-[#232338]'}`}
                        />
                    ))}
                </div>

                {isReady ? (
                    <span className="font-bold uppercase shrink-0 text-[#33d6a6]">
                        MIGHT +{hero.might}
                    </span>
                ) : (
                    <span className="font-bold uppercase shrink-0 flex items-center gap-1 text-[0.6rem]">
                        <span className="text-[#e03c28]">WOUNDED ({hero.cooldown}T)</span>
                        <span className="text-[#f48c25]">MIGHT OFF</span>
                    </span>
                )}
            </div>
        </div>
    );
};
