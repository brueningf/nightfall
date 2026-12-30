import {
    DIFFICULTIES,
    MAX_EVENT_LOG_LENGTH,
    MAX_NOTIFICATIONS_LENGTH,
    MAX_POPULATION,
    TECH_IDS,
} from './types.ts';
import type {
    DefenseStance,
    Difficulty,
    GameState,
    HellGateStatus,
    HeroStatus,
    InvariantViolation,
    NotificationType,
    TechId,
} from './types.ts';

const VALID_STANCES: readonly DefenseStance[] = ['STANDARD', 'MAN_THE_WALLS', 'SALLY_FORTH'];
const VALID_HERO_STATUSES: readonly HeroStatus[] = ['READY', 'RECOVERING'];
const VALID_GATE_STATUSES: readonly HellGateStatus[] = ['DORMANT', 'ACTIVE', 'ERUPTING'];
const VALID_NOTIFICATION_TYPES: readonly NotificationType[] = [
    'RESEARCH_COMPLETE',
    'ATTACK',
    'VICTORY',
    'DEFEAT',
    'GENERIC',
];

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTechId(value: unknown): value is TechId {
    return typeof value === 'string' && (TECH_IDS as readonly string[]).includes(value);
}

function isDifficulty(value: unknown): value is Difficulty {
    return typeof value === 'string' && (DIFFICULTIES as readonly string[]).includes(value);
}

function isDefenseStance(value: unknown): value is DefenseStance {
    return typeof value === 'string' && (VALID_STANCES as readonly string[]).includes(value);
}

/**
 * Checks all mathematical and domain invariants of a GameState.
 * Returns an empty array if and only if the state satisfies every invariant.
 */
export function validateGameStateInvariants(state: GameState): InvariantViolation[] {
    const v: InvariantViolation[] = [];

    if (!Number.isInteger(state.turn) || state.turn < 1) {
        v.push({ code: 'INVALID_TURN', message: `turn must be an integer >= 1, got ${state.turn}` });
    }

    if (!isDefenseStance(state.stance)) {
        v.push({ code: 'INVALID_STANCE', message: `invalid stance: ${String(state.stance)}` });
    }

    if (!isDifficulty(state.difficulty)) {
        v.push({ code: 'INVALID_DIFFICULTY', message: `invalid difficulty: ${String(state.difficulty)}` });
    }

    // Resources
    for (const key of ['food', 'wood', 'shards'] as const) {
        const val = state.resources[key];
        if (!isFiniteNumber(val) || val < 0) {
            v.push({ code: 'INVALID_RESOURCE', message: `resources.${key} must be finite >= 0, got ${val}` });
        }
    }

    // Allocation
    const { farmers: af, miners: am, soldiers: as } = state.allocation;
    for (const [k, val] of [
        ['farmers', af],
        ['miners', am],
        ['soldiers', as],
    ] as const) {
        if (!Number.isInteger(val) || val < 0 || val > 100) {
            v.push({ code: 'INVALID_ALLOCATION_BOUND', message: `allocation.${k} must be an integer in [0, 100], got ${val}` });
        }
    }
    if (af + am + as > 100) {
        v.push({ code: 'INVALID_ALLOCATION_SUM', message: `allocation sum must be <= 100, got ${af + am + as}` });
    }

    // Population
    const { total, farmers, miners, soldiers, scientists } = state.population;
    if (!isFiniteNumber(total) || total < 0 || total > MAX_POPULATION) {
        v.push({ code: 'INVALID_POP_TOTAL', message: `population.total must be in [0, ${MAX_POPULATION}], got ${total}` });
    }
    for (const [k, val] of [
        ['farmers', farmers],
        ['miners', miners],
        ['soldiers', soldiers],
        ['scientists', scientists],
    ] as const) {
        if (!Number.isInteger(val) || val < 0) {
            v.push({ code: 'INVALID_POP_ROLE', message: `population.${k} must be an integer >= 0, got ${val}` });
        }
    }
    if (farmers + miners + soldiers + scientists !== Math.floor(total)) {
        v.push({
            code: 'POP_SUM_MISMATCH',
            message: `role counts sum (${farmers + miners + soldiers + scientists}) must equal floor(total) (${Math.floor(total)})`,
        });
    }

    // Wall & Threat
    if (!isFiniteNumber(state.maxWallHealth) || state.maxWallHealth <= 0) {
        v.push({ code: 'INVALID_MAX_WALL', message: `maxWallHealth must be > 0, got ${state.maxWallHealth}` });
    }
    if (!isFiniteNumber(state.wallHealth) || state.wallHealth < 0 || state.wallHealth > state.maxWallHealth) {
        v.push({
            code: 'INVALID_WALL_HEALTH',
            message: `wallHealth must be in [0, ${state.maxWallHealth}], got ${state.wallHealth}`,
        });
    }
    if (!isFiniteNumber(state.demonStrength) || state.demonStrength < 0) {
        v.push({ code: 'INVALID_DEMON_STRENGTH', message: `demonStrength must be finite >= 0, got ${state.demonStrength}` });
    }

    // Hero
    if (!Number.isInteger(state.hero.level) || state.hero.level < 1) {
        v.push({ code: 'INVALID_HERO_LEVEL', message: `hero.level must be integer >= 1, got ${state.hero.level}` });
    }
    if (!isFiniteNumber(state.hero.xp) || state.hero.xp < 0) {
        v.push({ code: 'INVALID_HERO_XP', message: `hero.xp must be finite >= 0, got ${state.hero.xp}` });
    }
    if (!isFiniteNumber(state.hero.might) || state.hero.might < 0) {
        v.push({ code: 'INVALID_HERO_MIGHT', message: `hero.might must be finite >= 0, got ${state.hero.might}` });
    }
    if (!Number.isInteger(state.hero.cooldown) || state.hero.cooldown < 0) {
        v.push({ code: 'INVALID_HERO_COOLDOWN', message: `hero.cooldown must be integer >= 0, got ${state.hero.cooldown}` });
    }

    // Techs & research
    if (state.activeResearchId !== null) {
        if (!isTechId(state.activeResearchId)) {
            v.push({ code: 'INVALID_ACTIVE_RESEARCH', message: `unknown activeResearchId: ${String(state.activeResearchId)}` });
        } else {
            const activeTech = state.techs[state.activeResearchId];
            if (activeTech.unlocked) {
                v.push({ code: 'ACTIVE_TECH_ALREADY_UNLOCKED', message: `active research ${activeTech.id} is already unlocked` });
            }
            if (activeTech.prerequisite && !state.techs[activeTech.prerequisite].unlocked) {
                v.push({
                    code: 'ACTIVE_TECH_PREREQ_LOCKED',
                    message: `active research ${activeTech.id} requires ${activeTech.prerequisite}`,
                });
            }
        }
    }

    for (const id of TECH_IDS) {
        const progress = state.researchProgress[id];
        if (!isFiniteNumber(progress) || progress < 0) {
            v.push({ code: 'INVALID_RESEARCH_PROGRESS', message: `researchProgress.${id} must be finite >= 0, got ${progress}` });
        }
        const tech = state.techs[id];
        if (tech.unlocked && tech.prerequisite && !state.techs[tech.prerequisite].unlocked) {
            v.push({
                code: 'TECH_PREREQ_VIOLATION',
                message: `tech ${id} unlocked without prerequisite ${tech.prerequisite}`,
            });
        }
    }

    // End states
    if (state.victory && !state.gameOver) {
        v.push({ code: 'VICTORY_WITHOUT_GAME_OVER', message: 'victory cannot be true while gameOver is false' });
    }

    // Hell gates
    for (let i = 0; i < state.hellGates.length; i++) {
        const gate = state.hellGates[i]!;
        if (!isFiniteNumber(gate.activity) || gate.activity < 0 || gate.activity > 100) {
            v.push({
                code: 'INVALID_GATE_ACTIVITY',
                message: `hellGates[${i}].activity must be in [0, 100], got ${gate.activity}`,
            });
        }
    }

    // Hell gates
    for (let i = 0; i < state.hellGates.length; i++) {
        const gate = state.hellGates[i]!;
        if (!isFiniteNumber(gate.activity) || gate.activity < 0 || gate.activity > 100) {
            v.push({
                code: 'INVALID_GATE_ACTIVITY',
                message: `hellGates[${i}].activity must be in [0, 100], got ${gate.activity}`,
            });
        }
    }

    // Final stand
    if (!Number.isInteger(state.finalStand.turnsRemaining) || state.finalStand.turnsRemaining < 0) {
        v.push({
            code: 'INVALID_FINAL_STAND_TURNS',
            message: `finalStand.turnsRemaining must be integer >= 0, got ${state.finalStand.turnsRemaining}`,
        });
    }

    // Bounded logs/notifications
    if (state.eventLog.length > MAX_EVENT_LOG_LENGTH) {
        v.push({
            code: 'EVENT_LOG_UNBOUNDED',
            message: `eventLog length (${state.eventLog.length}) exceeds max (${MAX_EVENT_LOG_LENGTH})`,
        });
    }
    if (state.notifications.length > MAX_NOTIFICATIONS_LENGTH) {
        v.push({
            code: 'NOTIFICATIONS_UNBOUNDED',
            message: `notifications length (${state.notifications.length}) exceeds max (${MAX_NOTIFICATIONS_LENGTH})`,
        });
    }

    return v;
}

/**
 * Throws an Error listing every violated invariant if the state is invalid.
 */
export function assertGameStateInvariants(state: GameState): void {
    const violations = validateGameStateInvariants(state);
    if (violations.length > 0) {
        const details = violations.map(v => `[${v.code}] ${v.message}`).join('; ');
        throw new Error(`GameState invariant violation(s): ${details}`);
    }
}

/**
 * Runtime type guard for deserialized/untrusted data (e.g., localStorage saves).
 * Verifies exact shape first, then verifies all domain invariants.
 */
export function isValidGameState(value: unknown): value is GameState {
    if (!isRecord(value)) return false;

    if (!isFiniteNumber(value.turn)) return false;
    if (!isDefenseStance(value.stance)) return false;
    if (!isDifficulty(value.difficulty)) return false;
    if (typeof value.gameOver !== 'boolean') return false;
    if (typeof value.victory !== 'boolean') return false;
    if (typeof value.scoutReport !== 'string') return false;
    if (!isFiniteNumber(value.wallHealth) || !isFiniteNumber(value.maxWallHealth)) return false;
    if (!isFiniteNumber(value.demonStrength)) return false;

    // Resources
    if (!isRecord(value.resources)) return false;
    if (!isFiniteNumber(value.resources.food) || !isFiniteNumber(value.resources.wood) || !isFiniteNumber(value.resources.shards)) {
        return false;
    }

    // Allocation
    if (!isRecord(value.allocation)) return false;
    if (
        !isFiniteNumber(value.allocation.farmers) ||
        !isFiniteNumber(value.allocation.miners) ||
        !isFiniteNumber(value.allocation.soldiers)
    ) {
        return false;
    }

    // Population
    if (!isRecord(value.population)) return false;
    if (
        !isFiniteNumber(value.population.total) ||
        !isFiniteNumber(value.population.farmers) ||
        !isFiniteNumber(value.population.miners) ||
        !isFiniteNumber(value.population.soldiers) ||
        !isFiniteNumber(value.population.scientists)
    ) {
        return false;
    }

    // Active research
    if (value.activeResearchId !== null && !isTechId(value.activeResearchId)) return false;

    // Research progress
    if (!isRecord(value.researchProgress)) return false;
    for (const id of TECH_IDS) {
        if (!isFiniteNumber(value.researchProgress[id])) return false;
    }

    // Techs
    if (!isRecord(value.techs)) return false;
    for (const id of TECH_IDS) {
        const tech = value.techs[id];
        if (!isRecord(tech)) return false;
        if (tech.id !== id) return false;
        if (typeof tech.name !== 'string' || typeof tech.description !== 'string') return false;
        if (!isFiniteNumber(tech.cost) || tech.cost < 0) return false;
        if (typeof tech.unlocked !== 'boolean') return false;
        if (tech.prerequisite !== undefined && !isTechId(tech.prerequisite)) return false;
    }

    // Hero
    if (!isRecord(value.hero)) return false;
    if (
        !isFiniteNumber(value.hero.level) ||
        !isFiniteNumber(value.hero.xp) ||
        !isFiniteNumber(value.hero.might) ||
        !isFiniteNumber(value.hero.cooldown)
    ) {
        return false;
    }
    if (typeof value.hero.status !== 'string' || !(VALID_HERO_STATUSES as readonly string[]).includes(value.hero.status)) {
        return false;
    }

    // HellGates
    if (!Array.isArray(value.hellGates)) return false;
    for (const gate of value.hellGates) {
        if (!isRecord(gate)) return false;
        if (typeof gate.id !== 'string' || typeof gate.name !== 'string') return false;
        if (!isFiniteNumber(gate.distance) || !isFiniteNumber(gate.activity)) return false;
        if (typeof gate.status !== 'string' || !(VALID_GATE_STATUSES as readonly string[]).includes(gate.status)) {
            return false;
        }
    }

    // Final stand
    if (!isRecord(value.finalStand)) return false;
    if (typeof value.finalStand.active !== 'boolean' || !isFiniteNumber(value.finalStand.turnsRemaining)) {
        return false;
    }

    // Event log
    if (!Array.isArray(value.eventLog) || !value.eventLog.every(entry => typeof entry === 'string')) {
        return false;
    }

    // Notifications
    if (!Array.isArray(value.notifications)) return false;
    for (const n of value.notifications) {
        if (!isRecord(n)) return false;
        if (typeof n.id !== 'string' || typeof n.title !== 'string' || typeof n.message !== 'string') return false;
        if (!isFiniteNumber(n.turn)) return false;
        if (typeof n.type !== 'string' || !(VALID_NOTIFICATION_TYPES as readonly string[]).includes(n.type)) {
            return false;
        }
    }

    return validateGameStateInvariants(value as unknown as GameState).length === 0;
}
