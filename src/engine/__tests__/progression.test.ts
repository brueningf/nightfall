import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../constants.ts';
import { assertGameStateInvariants } from '../invariants.ts';
import {
    applyCycleEventChoice,
    getBastionEra,
    getCommanderRank,
    getEventForTurn,
    getGateIdentity,
    getProactiveWarnings,
    reinforceWallsWithWood,
    REINFORCE_HULL_GAIN,
    REINFORCE_WOOD_COST,
} from '../progression.ts';

describe('Progression & Narrative System', () => {
    it('maps commander levels to evolution ranks', () => {
        assert.equal(getCommanderRank(1), 'WARDEN');
        assert.equal(getCommanderRank(2), 'WARDEN');
        assert.equal(getCommanderRank(3), 'CAPTAIN');
        assert.equal(getCommanderRank(5), 'HIGH MARSHAL');
        assert.equal(getCommanderRank(7), 'SUNBEARER');
    });

    it('derives bastion era deterministically from state', () => {
        const base = createInitialState('VETERAN');
        assert.equal(getBastionEra(base), 'I. THE FLICKER');
        assert.equal(getBastionEra({ ...base, turn: 12 }), 'II. THE RAMPARTS');
        assert.equal(getBastionEra({ ...base, turn: 26 }), 'III. THE SIEGE');
        assert.equal(
            getBastionEra({ ...base, finalStand: { active: true, turnsRemaining: 5 } }),
            'IV. THE IGNITION',
        );
        assert.equal(getBastionEra({ ...base, victory: true, gameOver: true }), 'V. FIRST DAWN');
    });

    it('triggers deterministic cycle dilemmas every 5 turns and preserves invariants', () => {
        assert.equal(getEventForTurn(1), null);
        const evt5 = getEventForTurn(5);
        assert.ok(evt5 !== null);

        const base = createInitialState('VETERAN');
        const afterA = applyCycleEventChoice(base, evt5, 'A');
        const afterB = applyCycleEventChoice(base, evt5, 'B');
        assertGameStateInvariants(afterA);
        assertGameStateInvariants(afterB);
        assert.notEqual(JSON.stringify(afterA), JSON.stringify(afterB));
    });

    it('reinforces walls using timber without exceeding maxWallHealth', () => {
        const damaged = {
            ...createInitialState('VETERAN'),
            wallHealth: 60,
            maxWallHealth: 100,
            resources: { food: 100, wood: REINFORCE_WOOD_COST, shards: 0 },
        };
        const after = reinforceWallsWithWood(damaged);
        assert.equal(after.wallHealth, 60 + REINFORCE_HULL_GAIN);
        assert.equal(after.resources.wood, 0);
        assertGameStateInvariants(after);
    });

    it('surfaces proactive death-spiral warnings and distinct gate identities', () => {
        const lowFood = {
            ...createInitialState('VETERAN'),
            resources: { food: 0, wood: 50, shards: 0 },
            wallHealth: 40,
            maxWallHealth: 100,
        };
        const warnings = getProactiveWarnings(lowFood, -5);
        assert.ok(warnings.some(w => w.id === 'FOOD'));
        assert.ok(warnings.some(w => w.id === 'HULL'));

        assert.equal(getGateIdentity('g1').role, 'EMBER SWARM');
        assert.equal(getGateIdentity('g2').role, 'VOID CORRUPTION');
    });
});
