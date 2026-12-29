import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../constants.ts';
import { banishDemons, igniteCore, processTurn, startResearch } from '../engine.ts';
import { assertGameStateInvariants } from '../invariants.ts';
import { DIFFICULTIES, TECH_IDS } from '../types.ts';
import type { AllocationPolicy, DefenseStance, GameState } from '../types.ts';

/**
 * Deterministic PRNG (Mulberry32) so proof failures are 100% reproducible.
 */
function createRng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function deepFreeze<T>(obj: T): T {
    if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
        Object.freeze(obj);
        for (const value of Object.values(obj as Record<string, unknown>)) {
            deepFreeze(value);
        }
    }
    return obj;
}

const STANCES: readonly DefenseStance[] = ['STANDARD', 'MAN_THE_WALLS', 'SALLY_FORTH'];

describe('System Architecture Proofs', () => {
    it('PROOF 1: Invariants hold across 1,000 randomized multi-turn campaigns (all difficulties)', () => {
        const rng = createRng(0xdeadbeef);
        let totalTurnsSimulated = 0;

        for (let campaign = 0; campaign < 1000; campaign++) {
            const difficulty = DIFFICULTIES[campaign % DIFFICULTIES.length]!;
            let state: GameState = createInitialState(difficulty);
            assertGameStateInvariants(state);

            const maxTurns = 60;
            for (let turn = 0; turn < maxTurns && !state.gameOver; turn++) {
                const actionRoll = rng();
                if (actionRoll < 0.25) {
                    const techId = TECH_IDS[Math.floor(rng() * TECH_IDS.length)]!;
                    state = startResearch(state, techId);
                } else if (actionRoll < 0.4) {
                    state = banishDemons(state);
                } else if (actionRoll < 0.45) {
                    state = igniteCore(state);
                }

                // Mix valid and adversarial allocations
                const alloc: AllocationPolicy =
                    rng() < 0.15
                        ? {
                              farmers: (rng() - 0.2) * 150,
                              miners: (rng() - 0.2) * 150,
                              soldiers: (rng() - 0.2) * 150,
                          }
                        : {
                              farmers: Math.floor(rng() * 101),
                              miners: Math.floor(rng() * 101),
                              soldiers: Math.floor(rng() * 101),
                          };

                const stance = STANCES[Math.floor(rng() * STANCES.length)]!;
                state = processTurn(state, alloc, stance);
                assertGameStateInvariants(state);
                totalTurnsSimulated += 1;
            }
        }

        assert.ok(totalTurnsSimulated > 5000, `Expected >5000 simulated turns, got ${totalTurnsSimulated}`);
    });

    it('PROOF 2: Deep immutability — engine functions never mutate input state', () => {
        const rng = createRng(1337);
        let state = deepFreeze(createInitialState('COMMANDER'));

        for (let i = 0; i < 20 && !state.gameOver; i++) {
            const techId = TECH_IDS[Math.floor(rng() * TECH_IDS.length)]!;
            state = deepFreeze(startResearch(state, techId));
            state = deepFreeze(banishDemons(state));
            state = deepFreeze(igniteCore(state));
            state = deepFreeze(
                processTurn(
                    state,
                    { farmers: 40, miners: 20, soldiers: 20 },
                    STANCES[i % STANCES.length]!,
                ),
            );
            assertGameStateInvariants(state);
        }
    });

    it('PROOF 3: Strict determinism — identical inputs always yield byte-identical states', () => {
        const runCampaign = (): string => {
            let state = createInitialState('VETERAN');
            state = startResearch(state, 'CROP_ROTATION');
            for (let i = 0; i < 25 && !state.gameOver; i++) {
                state = banishDemons(state);
                state = processTurn(
                    state,
                    { farmers: 35, miners: 25, soldiers: 20 },
                    STANCES[i % STANCES.length]!,
                );
            }
            return JSON.stringify(state);
        };

        const runA = runCampaign();
        const runB = runCampaign();
        assert.equal(runA, runB);
    });

    it('PROOF 4: Bounded memory — eventLog and notifications never grow unbounded', () => {
        let state = createInitialState('RECRUIT');
        state = {
            ...state,
            wallHealth: 100000,
            maxWallHealth: 100000,
            resources: { food: 100000, wood: 50, shards: 0 },
        };

        for (let i = 0; i < 150; i++) {
            state = processTurn(state, { farmers: 50, miners: 20, soldiers: 0 }, 'STANDARD');
            assertGameStateInvariants(state);
        }

        assert.ok(state.eventLog.length <= 10);
        assert.ok(state.notifications.length <= 20);
    });
});
