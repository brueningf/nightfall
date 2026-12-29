import {
    BANISH_COST,
    BANISH_THREAT_REDUCTION,
    BASE_MORTALITY,
    BASE_NATALITY,
    BUILD_YIELD,
    DIFFICULTY_GROWTH_RATES,
    FARMING_YIELD,
    FINAL_STAND_INITIAL_THREAT_BOOST,
    FINAL_STAND_TURNS,
    FINAL_STAND_TURN_THREAT_BOOST,
    FOOD_CONSUMPTION_PER_PERSON,
    HERO_MIGHT_PER_LEVEL,
    HERO_XP_PER_HOLD,
    HERO_XP_PER_LEVEL_MULTIPLIER,
    IGNITION_SHARD_COST,
    MAN_WALLS_DEFENSE_MOD,
    MAN_WALLS_REPAIR_MOD,
    RESEARCH_YIELD,
    SALLY_FORTH_CASUALTY_RATE,
    SALLY_FORTH_DMG_MOD,
    SHARD_YIELD,
    SOLDIER_BASE_DEFENSE,
    STARVATION_DEATH_RATE,
    SURPLUS_NATALITY_FACTOR,
} from './constants.ts';
import type {
    AllocationPolicy,
    DefenseStance,
    DefenseSummary,
    GameNotification,
    GameState,
    GrowthSummary,
    Population,
    ProductionSummary,
    TechId,
} from './types.ts';
import {
    MAX_EVENT_LOG_LENGTH,
    MAX_NOTIFICATIONS_LENGTH,
    MAX_POPULATION,
} from './types.ts';

function clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
}

function appendLog(existing: readonly string[], entries: readonly string[]): readonly string[] {
    if (entries.length === 0) return existing.slice(0, MAX_EVENT_LOG_LENGTH);
    return [...entries, ...existing].slice(0, MAX_EVENT_LOG_LENGTH);
}

function appendNotifications(
    existing: readonly GameNotification[],
    added: readonly GameNotification[],
): readonly GameNotification[] {
    if (added.length === 0) return existing.slice(-MAX_NOTIFICATIONS_LENGTH);
    return [...existing, ...added].slice(-MAX_NOTIFICATIONS_LENGTH);
}

/**
 * Guarantees allocation percentages are finite integers in [0, 100] summing to <= 100.
 */
export function normalizeAllocation(policy: AllocationPolicy): AllocationPolicy {
    const farmers = Math.floor(clamp(policy.farmers, 0, 100));
    const miners = Math.floor(clamp(policy.miners, 0, 100 - farmers));
    const soldiers = Math.floor(clamp(policy.soldiers, 0, 100 - farmers - miners));
    return { farmers, miners, soldiers };
}

/**
 * Computes exact integer role counts summing to floor(total).
 */
export function calculatePopulationBreakdown(total: number, policy: AllocationPolicy): Population {
    const safeTotal = clamp(total, 0, MAX_POPULATION);
    const floorTotal = Math.floor(safeTotal);
    const alloc = normalizeAllocation(policy);

    const farmers = Math.floor(floorTotal * (alloc.farmers / 100));
    const miners = Math.floor(floorTotal * (alloc.miners / 100));
    const soldiers = Math.floor(floorTotal * (alloc.soldiers / 100));
    const scientists = Math.max(0, floorTotal - (farmers + miners + soldiers));

    return {
        total: safeTotal,
        farmers,
        miners,
        soldiers,
        scientists,
    };
}

export function getFoodYieldPerFarmer(state: Pick<GameState, 'techs'>): number {
    let yieldPerFarmer = FARMING_YIELD;
    if (state.techs.CROP_ROTATION.unlocked) yieldPerFarmer *= 1.25;
    if (state.techs.HEAVY_PLOW.unlocked) yieldPerFarmer *= 1.25;
    return yieldPerFarmer;
}

export function getKnowledgeYieldPerScientist(state: Pick<GameState, 'techs'>): number {
    let yieldPerScientist = RESEARCH_YIELD;
    if (state.techs.ARCANE_STUDIES.unlocked) yieldPerScientist *= 1.25;
    return yieldPerScientist;
}

export function calculateProduction(state: GameState): ProductionSummary {
    const { farmers, scientists, miners } = state.population;

    const foodYield = getFoodYieldPerFarmer(state);

    let wallRepair = miners * BUILD_YIELD;
    if (state.techs.MASONRY.unlocked) wallRepair *= 1.25;
    if (state.techs.OBSIDIAN_WALLS.unlocked) wallRepair *= 1.5;
    if (state.stance === 'MAN_THE_WALLS') {
        wallRepair = Math.floor(wallRepair * MAN_WALLS_REPAIR_MOD);
    } else {
        wallRepair = Math.floor(wallRepair);
    }

    const scientistYield = getKnowledgeYieldPerScientist(state);

    return {
        food: Math.floor(farmers * foodYield),
        wallRepair,
        knowledge: scientists * scientistYield,
        shards: Math.floor(miners * SHARD_YIELD),
    };
}

export function calculateDefense(
    state: Pick<GameState, 'population' | 'techs' | 'hero' | 'stance'>,
): DefenseSummary {
    let soldierPower = state.population.soldiers * SOLDIER_BASE_DEFENSE;
    if (state.techs.STEEL_WEAPONS.unlocked) soldierPower *= 1.25;
    if (state.techs.IRON_ARMOR.unlocked) soldierPower *= 1.2;

    const heroBonus = state.hero.status === 'READY' ? state.hero.might : 0;
    let totalDefense = soldierPower + heroBonus;

    if (state.stance === 'MAN_THE_WALLS') {
        totalDefense = Math.floor(totalDefense * MAN_WALLS_DEFENSE_MOD);
    } else if (state.stance === 'SALLY_FORTH') {
        totalDefense = Math.floor(totalDefense * SALLY_FORTH_DMG_MOD);
    } else {
        totalDefense = Math.floor(totalDefense);
    }

    return {
        soldierPower: Math.floor(soldierPower),
        heroBonus,
        totalDefense,
    };
}

export function calculateGrowth(
    state: Pick<GameState, 'population' | 'techs' | 'resources'>,
): GrowthSummary {
    const foodProduced = Math.floor(state.population.farmers * getFoodYieldPerFarmer(state));
    const foodConsumed = state.population.total * FOOD_CONSUMPTION_PER_PERSON;
    const surplus = foodProduced - foodConsumed;

    const surplusPerCapita = surplus / (state.population.total || 1);
    const natality = BASE_NATALITY + Math.max(0, surplusPerCapita) * SURPLUS_NATALITY_FACTOR;
    const mortality = BASE_MORTALITY;

    let delta = surplus * natality - state.population.total * mortality;
    if (state.resources.food <= 0 && delta > 0) {
        delta = -state.population.total * STARVATION_DEATH_RATE;
    }

    return {
        foodProduced,
        foodConsumed,
        surplus,
        natality,
        mortality,
        delta,
    };
}

export function canStartResearch(state: GameState, techId: TechId): boolean {
    if (state.gameOver) return false;
    const tech = state.techs[techId];
    if (tech.unlocked) return false;
    if (tech.prerequisite && !state.techs[tech.prerequisite].unlocked) return false;
    return true;
}

export function startResearch(currentState: GameState, techId: TechId): GameState {
    if (!canStartResearch(currentState, techId)) {
        return currentState;
    }

    const tech = currentState.techs[techId];
    return {
        ...currentState,
        activeResearchId: techId,
        eventLog: appendLog(currentState.eventLog, [`Started research on ${tech.name}.`]),
    };
}

export function purchaseUpgrade(state: GameState, techId: TechId): GameState {
    return startResearch(state, techId);
}

export function banishDemons(currentState: GameState): GameState {
    if (currentState.gameOver) return currentState;
    if (currentState.resources.shards < BANISH_COST) return currentState;

    return {
        ...currentState,
        resources: {
            ...currentState.resources,
            shards: currentState.resources.shards - BANISH_COST,
        },
        demonStrength: Math.max(0, currentState.demonStrength - BANISH_THREAT_REDUCTION),
        eventLog: appendLog(currentState.eventLog, ['Banished the darkness using Shards! Threat reduced.']),
    };
}

export function igniteCore(currentState: GameState): GameState {
    if (currentState.gameOver) return currentState;
    if (!currentState.techs.CORE_STABILIZATION.unlocked) return currentState;
    if (currentState.resources.shards < IGNITION_SHARD_COST) return currentState;
    if (currentState.finalStand.active) return currentState;

    return {
        ...currentState,
        resources: {
            ...currentState.resources,
            shards: currentState.resources.shards - IGNITION_SHARD_COST,
        },
        finalStand: {
            active: true,
            turnsRemaining: FINAL_STAND_TURNS,
        },
        demonStrength: currentState.demonStrength + FINAL_STAND_INITIAL_THREAT_BOOST,
        eventLog: appendLog(currentState.eventLog, [
            'THE IGNITION PROTOCOL INITIATED!',
            'The Incendium Core is charging. The Void screams in anger.',
            `SURVIVE FOR ${FINAL_STAND_TURNS} CYCLES.`,
        ]),
    };
}

export function processTurn(
    currentState: GameState,
    newAllocation?: AllocationPolicy,
    newStance?: DefenseStance,
): GameState {
    if (currentState.gameOver) return currentState;

    const allocation = newAllocation
        ? normalizeAllocation(newAllocation)
        : normalizeAllocation(currentState.allocation);
    const stance: DefenseStance = newStance ?? currentState.stance;

    // A. Re-distribute population from normalized allocation policy
    let population = calculatePopulationBreakdown(currentState.population.total, allocation);

    const log: string[] = [];
    const newNotifications: GameNotification[] = [];

    // 1. Production Phase
    const productionState: GameState = {
        ...currentState,
        allocation,
        stance,
        population,
    };
    const production = calculateProduction(productionState);

    let food = currentState.resources.food + production.food;
    const shards = currentState.resources.shards + production.shards;

    // Research progress
    let activeResearchId: TechId | null = currentState.activeResearchId;
    const researchProgress: Record<TechId, number> = { ...currentState.researchProgress };
    const techs = { ...currentState.techs };

    if (activeResearchId !== null) {
        const currentTech = techs[activeResearchId];
        if (!currentTech.unlocked && (!currentTech.prerequisite || techs[currentTech.prerequisite].unlocked)) {
            const nextProgress = researchProgress[activeResearchId] + production.knowledge;
            researchProgress[activeResearchId] = nextProgress;

            if (nextProgress >= currentTech.cost) {
                techs[activeResearchId] = { ...currentTech, unlocked: true };
                const completedName = currentTech.name;
                const completedId = activeResearchId;
                activeResearchId = null;

                log.push(`RESEARCH COMPLETE: ${completedName}!`);
                newNotifications.push({
                    id: `res-${currentState.turn}-${completedId}`,
                    type: 'RESEARCH_COMPLETE',
                    title: 'RESEARCH COMPLETE',
                    message: `${completedName} has been unlocked.`,
                    turn: currentState.turn,
                });
            }
        } else {
            activeResearchId = null;
        }
    }

    let wallHealth = Math.min(currentState.maxWallHealth, currentState.wallHealth + production.wallRepair);

    // 2. Consumption Phase
    const foodConsumed = population.total * FOOD_CONSUMPTION_PER_PERSON;
    food = Math.max(0, food - foodConsumed);

    // 3. Demon Attack Phase
    const attackDamage = Math.floor(currentState.demonStrength);
    const defenseSummary = calculateDefense({
        population,
        techs,
        hero: currentState.hero,
        stance,
    });

    if (stance === 'SALLY_FORTH') {
        const sallyCasualties = Math.floor(population.soldiers * SALLY_FORTH_CASUALTY_RATE);
        if (sallyCasualties > 0) {
            population = calculatePopulationBreakdown(
                Math.max(0, population.total - sallyCasualties),
                allocation,
            );
            log.push(`Sally Forth cost ${sallyCasualties} soldiers!`);
        }
    }

    let hero = currentState.hero;
    const netDamage = Math.max(0, attackDamage - defenseSummary.totalDefense);
    if (netDamage > 0) {
        wallHealth = Math.max(0, wallHealth - netDamage);
        log.push(`Demons attacked! Walls took ${netDamage} damage.`);
        newNotifications.push({
            id: `att-${currentState.turn}`,
            type: 'ATTACK',
            title: 'UNDER ATTACK',
            message: `The walls took ${netDamage} damage from the void swarm.`,
            turn: currentState.turn,
        });
    } else {
        log.push('Defenders held the line!');
        let xp = hero.xp + HERO_XP_PER_HOLD;
        let level = hero.level;
        let might = hero.might;
        if (xp >= level * HERO_XP_PER_LEVEL_MULTIPLIER) {
            level += 1;
            might += HERO_MIGHT_PER_LEVEL;
            xp = 0;
            log.push(`Commander leveled up to ${level}!`);
        }
        hero = { ...hero, level, xp, might };
    }

    if (hero.cooldown > 0) {
        hero = { ...hero, cooldown: hero.cooldown - 1 };
    }

    // 4. Update Demon Strength (difficulty-scaled compound growth)
    const growthRate = DIFFICULTY_GROWTH_RATES[currentState.difficulty];
    const flatGrowth = 2 + currentState.turn * 0.5;
    let demonStrength = (currentState.demonStrength + flatGrowth) * (1 + growthRate);
    const reduction = Math.min(demonStrength * 0.1, population.scientists * 0.005);
    demonStrength = Math.max(0, demonStrength - reduction);

    // 5. Population Growth (using the same tech-adjusted yield as calculateProduction)
    const growth = calculateGrowth({
        population,
        techs,
        resources: { food, wood: currentState.resources.wood, shards },
    });

    const rawNextPop = clamp(population.total + growth.delta, 0, MAX_POPULATION);
    const nextPopTotal = rawNextPop < 1 ? 0 : rawNextPop;
    population = calculatePopulationBreakdown(nextPopTotal, allocation);

    if (growth.delta > 0.1) log.push(`Population grew by ${growth.delta.toFixed(1)}`);
    if (growth.delta < -0.1) log.push(`Population declined by ${Math.abs(growth.delta).toFixed(1)}`);

    // 6. Game Over / Victory Checks (evaluated AFTER all damage and starvation)
    let gameOver = false;
    let victory = false;

    if (wallHealth <= 0) {
        wallHealth = 0;
        log.push('The walls have fallen.');
        gameOver = true;
    }
    if (population.total <= 0) {
        population = calculatePopulationBreakdown(0, allocation);
        log.push('Everyone is dead.');
        gameOver = true;
    }

    // 7. Final Stand Logic
    let finalStand = currentState.finalStand;
    if (finalStand.active) {
        const turnsRemaining = Math.max(0, finalStand.turnsRemaining - 1);
        demonStrength += FINAL_STAND_TURN_THREAT_BOOST;
        finalStand = { active: true, turnsRemaining };

        if (turnsRemaining <= 0) {
            if (wallHealth > 0 && population.total > 0) {
                victory = true;
                gameOver = true;
                log.unshift(
                    'CORE IGNITION SUCCESSFUL!',
                    'The Incendium Core flares to life, bathing the world in holy fire.',
                    'The shadows burn away. You have reclaimed the dawn.',
                );
                newNotifications.push({
                    id: `vic-${currentState.turn}`,
                    type: 'VICTORY',
                    title: 'DAWN HAS COME',
                    message: 'The Incendium Core has been stabilized!',
                    turn: currentState.turn,
                });
            }
        } else {
            log.unshift(`CORE IGNITION: ${turnsRemaining} Cycles remaining...`);
        }
    }

    // 8. Update Intelligence
    const scoutMin = Math.floor(demonStrength * 0.9);
    const scoutMax = Math.ceil(demonStrength * 1.2);
    const scoutReport = `Scouts report ${scoutMin}-${scoutMax} demons gathering.`;
    log.push(scoutReport);

    return {
        ...currentState,
        turn: currentState.turn + 1,
        stance,
        allocation,
        resources: {
            food,
            wood: currentState.resources.wood,
            shards,
        },
        population,
        activeResearchId,
        researchProgress,
        techs,
        hero,
        wallHealth,
        demonStrength,
        scoutReport,
        eventLog: appendLog(currentState.eventLog, log),
        gameOver,
        victory,
        finalStand,
        notifications: appendNotifications(currentState.notifications, newNotifications),
    };
}
