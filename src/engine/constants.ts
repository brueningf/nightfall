import type { Difficulty, GameState, HellGate, Tech, TechId } from './types.ts';

export const FOOD_CONSUMPTION_PER_PERSON = 1;
export const FARMING_YIELD = 5;
export const BUILD_YIELD = 5;
export const RESEARCH_YIELD = 5;
export const SHARD_YIELD = 0.5;
export const SOLDIER_BASE_DEFENSE = 2;

export const MAN_WALLS_DEFENSE_MOD = 1.5;
export const MAN_WALLS_REPAIR_MOD = 0.5;
export const SALLY_FORTH_DMG_MOD = 2.0;
export const SALLY_FORTH_CASUALTY_RATE = 0.08;

export const BANISH_COST = 100;
export const BANISH_THREAT_REDUCTION = 5;
export const BANISH_THREAT_PERCENT = 0.12;

export const IGNITION_SHARD_COST = 2000;
export const FINAL_STAND_TURNS = 10;
export const FINAL_STAND_INITIAL_THREAT_BOOST = 20;
export const FINAL_STAND_TURN_THREAT_BOOST = 5;

export const HERO_XP_PER_HOLD = 10;
export const HERO_XP_PER_LEVEL_MULTIPLIER = 100;
export const HERO_MIGHT_PER_LEVEL = 5;

export const BASE_NATALITY = 0.15;
export const SURPLUS_NATALITY_FACTOR = 0.05;
export const BASE_MORTALITY = 0.05;
export const STARVATION_DEATH_RATE = 0.1;

export const DIFFICULTY_GROWTH_RATES: Readonly<Record<Difficulty, number>> = {
    RECRUIT: 0.02,
    VETERAN: 0.05,
    LEGEND: 0.12,
};

export const TECH_CHAINS: readonly (readonly TechId[])[] = [
    ['CROP_ROTATION', 'HEAVY_PLOW'],
    ['MASONRY', 'OBSIDIAN_WALLS'],
    ['STEEL_WEAPONS', 'IRON_ARMOR'],
    ['ARCANE_STUDIES'],
    ['CORE_STABILIZATION'],
];

export const MAX_TECH_CHAINS = TECH_CHAINS.length;
export const MAX_TOTAL_TECHS = TECH_CHAINS.reduce((sum, chain) => sum + chain.length, 0);
export const MAX_TECH_TIER_PER_CHAIN = TECH_CHAINS.reduce((max, chain) => Math.max(max, chain.length), 0);

export const INITIAL_TECHS: Readonly<Record<TechId, Tech>> = {
    CROP_ROTATION: {
        id: 'CROP_ROTATION',
        name: 'Hydroponic Synthesis',
        description: '+25% Food Production (Tier 1)',
        cost: 50,
        unlocked: false,
    },
    MASONRY: {
        id: 'MASONRY',
        name: 'Ferrocrete Walls',
        description: '+25% Wall Repair/Max Health (Tier 1)',
        cost: 80,
        unlocked: false,
    },
    ARCANE_STUDIES: {
        id: 'ARCANE_STUDIES',
        name: 'Void Theory',
        description: '+25% Scientist Output / Improves Banishment (Tier 1)',
        cost: 150,
        unlocked: false,
    },
    STEEL_WEAPONS: {
        id: 'STEEL_WEAPONS',
        name: 'Plasma Rifles',
        description: '+25% Soldier Damage (Tier 1)',
        cost: 100,
        unlocked: false,
    },
    HEAVY_PLOW: {
        id: 'HEAVY_PLOW',
        name: 'Atmospheric Condensers',
        description: '+25% Food Production (Tier 2)',
        cost: 120,
        unlocked: false,
        prerequisite: 'CROP_ROTATION',
    },
    IRON_ARMOR: {
        id: 'IRON_ARMOR',
        name: 'Plasteel Plating',
        description: '+20% Defense (Tier 2)',
        cost: 120,
        unlocked: false,
        prerequisite: 'STEEL_WEAPONS',
    },
    OBSIDIAN_WALLS: {
        id: 'OBSIDIAN_WALLS',
        name: 'Obsidian Composites',
        description: '+50% Wall Health (Tier 2)',
        cost: 150,
        unlocked: false,
        prerequisite: 'MASONRY',
    },
    CORE_STABILIZATION: {
        id: 'CORE_STABILIZATION',
        name: 'The Ignition Protocol',
        description: 'Reignite the Incendium Core. Requires 2000 Shards. Starts THE FINAL STAND.',
        cost: 500,
        unlocked: false,
    },
};

export const INITIAL_HELL_GATES: readonly HellGate[] = [
    { id: 'g1', name: 'Gate of Cinders', distance: 50, activity: 10, status: 'DORMANT' },
    { id: 'g2', name: 'Abyssal Rift', distance: 120, activity: 0, status: 'DORMANT' },
];

export function createInitialResearchProgress(): Record<TechId, number> {
    return {
        CROP_ROTATION: 0,
        MASONRY: 0,
        STEEL_WEAPONS: 0,
        ARCANE_STUDIES: 0,
        HEAVY_PLOW: 0,
        IRON_ARMOR: 0,
        OBSIDIAN_WALLS: 0,
        CORE_STABILIZATION: 0,
    };
}

export function createInitialTechs(): Record<TechId, Tech> {
    return {
        CROP_ROTATION: { ...INITIAL_TECHS.CROP_ROTATION },
        MASONRY: { ...INITIAL_TECHS.MASONRY },
        ARCANE_STUDIES: { ...INITIAL_TECHS.ARCANE_STUDIES },
        STEEL_WEAPONS: { ...INITIAL_TECHS.STEEL_WEAPONS },
        HEAVY_PLOW: { ...INITIAL_TECHS.HEAVY_PLOW },
        IRON_ARMOR: { ...INITIAL_TECHS.IRON_ARMOR },
        OBSIDIAN_WALLS: { ...INITIAL_TECHS.OBSIDIAN_WALLS },
        CORE_STABILIZATION: { ...INITIAL_TECHS.CORE_STABILIZATION },
    };
}

export function createInitialState(difficulty: Difficulty = 'VETERAN'): GameState {
    return {
        turn: 1,
        stance: 'STANDARD',
        resources: {
            food: 100,
            wood: 50,
            shards: 0,
        },
        population: {
            total: 10,
            farmers: 4,
            miners: 2,
            soldiers: 2,
            scientists: 2,
        },
        allocation: {
            farmers: 40,
            miners: 20,
            soldiers: 20,
        },
        activeResearchId: null,
        researchProgress: createInitialResearchProgress(),
        hellGates: INITIAL_HELL_GATES.map(gate => ({ ...gate })),
        hero: {
            level: 1,
            xp: 0,
            might: 10,
            status: 'READY',
            cooldown: 0,
        },
        techs: createInitialTechs(),
        wallHealth: 100,
        maxWallHealth: 100,
        demonStrength: 5,
        scoutReport: 'Scouts report minimal activity.',
        eventLog: ['The Long Night has begun. Survive.', 'Welcome to NightFall.'],
        gameOver: false,
        victory: false,
        difficulty,
        finalStand: {
            active: false,
            turnsRemaining: 0,
        },
        notifications: [],
    };
}

export const INITIAL_STATE: GameState = createInitialState('VETERAN');
