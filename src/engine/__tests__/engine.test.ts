import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    BANISH_COST,
    BANISH_THREAT_REDUCTION,
    FINAL_STAND_INITIAL_THREAT_BOOST,
    FINAL_STAND_TURNS,
    IGNITION_SHARD_COST,
    createInitialState,
} from '../constants.ts';
import {
    banishDemons,
    calculateDefense,
    calculateGrowth,
    calculatePopulationBreakdown,
    calculateProduction,
    igniteCore,
    normalizeAllocation,
    processTurn,
    startResearch,
} from '../engine.ts';
import { assertGameStateInvariants } from '../invariants.ts';
import type { GameState } from '../types.ts';

describe('Engine Unit Tests', () => {
    it('creates valid initial state for every difficulty', () => {
        for (const diff of ['RECRUIT', 'VETERAN', 'COMMANDER', 'LEGEND'] as const) {
            const state = createInitialState(diff);
            assert.equal(state.difficulty, diff);
            assert.equal(state.turn, 1);
            assert.equal(state.gameOver, false);
            assert.equal(state.victory, false);
            assertGameStateInvariants(state);
        }
    });

    it('normalizes adversarial allocation inputs cleanly', () => {
        assert.deepEqual(
            normalizeAllocation({ farmers: -10, miners: 200, soldiers: 50 }),
            { farmers: 0, miners: 100, soldiers: 0 },
        );
        assert.deepEqual(
            normalizeAllocation({ farmers: Number.NaN, miners: Number.POSITIVE_INFINITY, soldiers: 35.9 }),
            { farmers: 0, miners: 0, soldiers: 35 },
        );
        assert.deepEqual(
            normalizeAllocation({ farmers: 60, miners: 60, soldiers: 60 }),
            { farmers: 60, miners: 40, soldiers: 0 },
        );
    });

    it('conserves exact integer population breakdown', () => {
        const pop = calculatePopulationBreakdown(17.9, { farmers: 33, miners: 33, soldiers: 34 });
        assert.equal(pop.farmers + pop.miners + pop.soldiers + pop.scientists, 17);
    });

    it('enforces tech prerequisites on startResearch', () => {
        const state = createInitialState('VETERAN');
        // HEAVY_PLOW requires CROP_ROTATION
        const blocked = startResearch(state, 'HEAVY_PLOW');
        assert.equal(blocked, state);
        assert.equal(blocked.activeResearchId, null);

        // CROP_ROTATION has no prerequisite
        const started = startResearch(state, 'CROP_ROTATION');
        assert.equal(started.activeResearchId, 'CROP_ROTATION');
        assertGameStateInvariants(started);
    });

    it('completes research and applies food tech bonus to BOTH production and growth', () => {
        let state = createInitialState('RECRUIT');
        state = {
            ...state,
            allocation: { farmers: 0, miners: 0, soldiers: 0 },
            population: calculatePopulationBreakdown(10, { farmers: 0, miners: 0, soldiers: 0 }),
        };
        state = startResearch(state, 'CROP_ROTATION');
        // 10 scientists * 5 = 50 knowledge -> completes CROP_ROTATION (cost 50) in 1 turn
        state = processTurn(state);
        assert.equal(state.techs.CROP_ROTATION.unlocked, true);
        assert.equal(state.activeResearchId, null);
        assertGameStateInvariants(state);

        // Verify calculateGrowth includes CROP_ROTATION (+25%)
        const baseState: GameState = {
            ...state,
            population: calculatePopulationBreakdown(100, { farmers: 50, miners: 0, soldiers: 50 }),
            resources: { food: 100, wood: 50, shards: 0 },
            techs: {
                ...state.techs,
                CROP_ROTATION: { ...state.techs.CROP_ROTATION, unlocked: false },
                HEAVY_PLOW: { ...state.techs.HEAVY_PLOW, unlocked: false },
            },
        };
        const boostedState: GameState = {
            ...baseState,
            techs: {
                ...baseState.techs,
                CROP_ROTATION: { ...baseState.techs.CROP_ROTATION, unlocked: true },
            },
        };

        const baseProd = calculateProduction(baseState);
        const boostedProd = calculateProduction(boostedState);
        const baseGrowth = calculateGrowth(baseState);
        const boostedGrowth = calculateGrowth(boostedState);

        assert.ok(boostedProd.food > baseProd.food);
        assert.equal(baseGrowth.foodProduced, baseProd.food);
        assert.equal(boostedGrowth.foodProduced, boostedProd.food);
        assert.ok(boostedGrowth.delta > baseGrowth.delta);
    });

    it('applies defense stance modifiers and hero bonus accurately', () => {
        const base = createInitialState('VETERAN');
        const pop = calculatePopulationBreakdown(20, { farmers: 0, miners: 0, soldiers: 50 });
        const std = calculateDefense({ ...base, population: pop, stance: 'STANDARD' });
        const wall = calculateDefense({ ...base, population: pop, stance: 'MAN_THE_WALLS' });
        const sally = calculateDefense({ ...base, population: pop, stance: 'SALLY_FORTH' });

        assert.equal(std.totalDefense, std.soldierPower + std.heroBonus);
        assert.equal(wall.totalDefense, Math.floor(std.totalDefense * 1.5));
        assert.equal(sally.totalDefense, Math.floor(std.totalDefense * 2.0));
    });

    it('banishes demons only when affordable and not game over', () => {
        const poor = createInitialState('VETERAN');
        assert.equal(banishDemons(poor), poor);

        const rich: GameState = {
            ...poor,
            resources: { ...poor.resources, shards: BANISH_COST + 10 },
            demonStrength: 5,
        };
        const after = banishDemons(rich);
        assert.equal(after.resources.shards, 10);
        assert.equal(after.demonStrength, 5 - BANISH_THREAT_REDUCTION);
        assertGameStateInvariants(after);

        const ended = banishDemons({ ...rich, gameOver: true });
        assert.equal(ended.resources.shards, rich.resources.shards);
    });

    it('activates Final Stand only when CORE_STABILIZATION unlocked and 2000 shards held', () => {
        const base = createInitialState('VETERAN');
        assert.equal(igniteCore(base), base);

        const ready: GameState = {
            ...base,
            resources: { ...base.resources, shards: IGNITION_SHARD_COST },
            techs: {
                ...base.techs,
                CORE_STABILIZATION: { ...base.techs.CORE_STABILIZATION, unlocked: true },
            },
        };
        const ignited = igniteCore(ready);
        assert.equal(ignited.finalStand.active, true);
        assert.equal(ignited.finalStand.turnsRemaining, FINAL_STAND_TURNS);
        assert.equal(ignited.resources.shards, 0);
        assert.equal(ignited.demonStrength, base.demonStrength + FINAL_STAND_INITIAL_THREAT_BOOST);
        assertGameStateInvariants(ignited);

        // Cannot ignite twice
        assert.equal(igniteCore(ignited), ignited);
    });

    it('reaches victory after surviving Final Stand turns', () => {
        let state: GameState = {
            ...createInitialState('RECRUIT'),
            wallHealth: 10000,
            maxWallHealth: 10000,
            resources: { food: 100000, wood: 50, shards: IGNITION_SHARD_COST },
            population: calculatePopulationBreakdown(100, { farmers: 50, miners: 0, soldiers: 50 }),
            allocation: { farmers: 50, miners: 0, soldiers: 50 },
            techs: {
                ...createInitialState('RECRUIT').techs,
                CORE_STABILIZATION: {
                    ...createInitialState('RECRUIT').techs.CORE_STABILIZATION,
                    unlocked: true,
                },
            },
        };
        state = igniteCore(state);

        for (let i = 0; i < FINAL_STAND_TURNS; i++) {
            assert.equal(state.gameOver, false);
            state = processTurn(state);
            assertGameStateInvariants(state);
        }

        assert.equal(state.victory, true);
        assert.equal(state.gameOver, true);
    });

    it('triggers gameOver immediately when walls fall', () => {
        const doomed: GameState = {
            ...createInitialState('LEGEND'),
            wallHealth: 1,
            demonStrength: 500,
        };
        const next = processTurn(doomed);
        assert.equal(next.wallHealth, 0);
        assert.equal(next.gameOver, true);
        assert.equal(next.victory, false);
        assertGameStateInvariants(next);

        // Subsequent turns are pure no-ops
        assert.equal(processTurn(next), next);
    });

    it('triggers gameOver on the same turn starvation kills the last person', () => {
        const starving: GameState = {
            ...createInitialState('RECRUIT'),
            resources: { food: 0, wood: 0, shards: 0 },
            population: calculatePopulationBreakdown(0.05, { farmers: 0, miners: 0, soldiers: 0 }),
            allocation: { farmers: 0, miners: 0, soldiers: 0 },
            demonStrength: 0,
        };
        const next = processTurn(starving);
        assert.equal(next.population.total, 0);
        assert.equal(next.gameOver, true);
        assertGameStateInvariants(next);
    });

    it('levels up the commander hero when holding the line', () => {
        const state: GameState = {
            ...createInitialState('RECRUIT'),
            demonStrength: 0,
            hero: { level: 1, xp: 90, might: 10, status: 'READY', cooldown: 0 },
        };
        const next = processTurn(state);
        assert.equal(next.hero.level, 2);
        assert.equal(next.hero.might, 15);
        assert.equal(next.hero.xp, 0);
        assertGameStateInvariants(next);
    });
});
