export interface Resources {
    readonly food: number;
    readonly wood: number;
    readonly shards: number;
}

export interface AllocationPolicy {
    readonly farmers: number; // 0-100 percentage
    readonly miners: number; // 0-100 percentage
    readonly soldiers: number; // 0-100 percentage
    // Scientists are the remainder (100 - sum)
}

export interface Population {
    readonly total: number;
    readonly farmers: number;
    readonly miners: number;
    readonly soldiers: number;
    readonly scientists: number;
}

export type Season = 'Spring' | 'Summer' | 'Autumn' | 'Winter';

export type HellGateStatus = 'DORMANT' | 'ACTIVE' | 'ERUPTING';

export interface HellGate {
    readonly id: string;
    readonly name: string;
    readonly distance: number; // km from fortress
    readonly activity: number; // 0-100% threat
    readonly status: HellGateStatus;
}

export type DefenseStance = 'STANDARD' | 'MAN_THE_WALLS' | 'SALLY_FORTH';

export type HeroStatus = 'READY' | 'RECOVERING';

export interface Hero {
    readonly level: number;
    readonly xp: number;
    readonly might: number; // Flat defense bonus
    readonly status: HeroStatus;
    readonly cooldown: number;
}

export const TECH_IDS = [
    'CROP_ROTATION',
    'MASONRY',
    'STEEL_WEAPONS',
    'ARCANE_STUDIES',
    'HEAVY_PLOW',
    'IRON_ARMOR',
    'OBSIDIAN_WALLS',
    'CORE_STABILIZATION',
] as const;

export type TechId = (typeof TECH_IDS)[number];

export interface Tech {
    readonly id: TechId;
    readonly name: string;
    readonly description: string;
    readonly cost: number;
    readonly unlocked: boolean;
    readonly prerequisite?: TechId;
}

export type NotificationType = 'RESEARCH_COMPLETE' | 'ATTACK' | 'VICTORY' | 'DEFEAT' | 'GENERIC';

export interface GameNotification {
    readonly id: string;
    readonly type: NotificationType;
    readonly title: string;
    readonly message: string;
    readonly turn: number;
}

export const DIFFICULTIES = ['RECRUIT', 'VETERAN', 'COMMANDER', 'LEGEND'] as const;

export type Difficulty = (typeof DIFFICULTIES)[number];

export interface FinalStandState {
    readonly active: boolean;
    readonly turnsRemaining: number;
}

export interface GameState {
    readonly turn: number;
    readonly stance: DefenseStance;
    readonly resources: Resources;
    readonly population: Population;
    readonly allocation: AllocationPolicy;
    readonly activeResearchId: TechId | null;
    readonly researchProgress: Readonly<Record<TechId, number>>;
    readonly hellGates: readonly HellGate[];
    readonly hero: Hero;
    readonly techs: Readonly<Record<TechId, Tech>>;
    readonly wallHealth: number;
    readonly maxWallHealth: number;
    readonly demonStrength: number;
    readonly scoutReport: string;
    readonly eventLog: readonly string[];
    readonly gameOver: boolean;
    readonly victory: boolean;
    readonly difficulty: Difficulty;
    readonly finalStand: FinalStandState;
    readonly notifications: readonly GameNotification[];
}

export interface ProductionSummary {
    readonly food: number;
    readonly knowledge: number;
    readonly wallRepair: number;
    readonly shards: number;
}

export interface DefenseSummary {
    readonly soldierPower: number;
    readonly heroBonus: number;
    readonly totalDefense: number;
}

export interface GrowthSummary {
    readonly foodProduced: number;
    readonly foodConsumed: number;
    readonly surplus: number;
    readonly natality: number;
    readonly mortality: number;
    readonly delta: number;
}

export interface InvariantViolation {
    readonly code: string;
    readonly message: string;
}

export const MAX_POPULATION = 1000;
export const MAX_EVENT_LOG_LENGTH = 10;
export const MAX_NOTIFICATIONS_LENGTH = 20;
