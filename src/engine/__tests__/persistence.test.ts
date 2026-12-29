import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../constants.ts';
import { processTurn } from '../engine.ts';
import {
    clearSave,
    deserializeGameState,
    hasSaveGame,
    loadGame,
    saveGame,
    SAVE_KEY,
    serializeGameState,
} from '../persistence.ts';
import type { StorageLike } from '../persistence.ts';

function createMemoryStorage(): StorageLike {
    const map = new Map<string, string>();
    return {
        getItem: key => map.get(key) ?? null,
        setItem: (key, value) => {
            map.set(key, value);
        },
        removeItem: key => {
            map.delete(key);
        },
    };
}

function createThrowingStorage(): StorageLike {
    return {
        getItem: () => {
            throw new Error('SecurityError: storage denied');
        },
        setItem: () => {
            throw new Error('QuotaExceededError: storage full');
        },
        removeItem: () => {
            throw new Error('SecurityError: storage denied');
        },
    };
}

describe('Persistence Proof Suite', () => {
    it('round-trips valid game states losslessly', () => {
        const storage = createMemoryStorage();
        let state = createInitialState('COMMANDER');
        state = processTurn(state, { farmers: 40, miners: 20, soldiers: 20 }, 'MAN_THE_WALLS');

        assert.equal(saveGame(state, storage), true);
        assert.equal(hasSaveGame(storage), true);

        const loaded = loadGame(storage);
        assert.deepEqual(loaded, state);

        clearSave(storage);
        assert.equal(hasSaveGame(storage), false);
        assert.equal(loadGame(storage), null);
    });

    it('rejects every class of corrupt or tampered payload without throwing', () => {
        const valid = createInitialState('VETERAN');
        const badPayloads: string[] = [
            '',
            'not-json',
            'null',
            '[]',
            '{}',
            '42',
            JSON.stringify({ ...valid, wallHealth: -5 }),
            JSON.stringify({ ...valid, wallHealth: 99999 }),
            JSON.stringify({ ...valid, turn: 0 }),
            JSON.stringify({ ...valid, allocation: { farmers: 60, miners: 60, soldiers: 0 } }),
            JSON.stringify({ ...valid, victory: true, gameOver: false }),
            JSON.stringify({ ...valid, stance: 'INVALID_STANCE' }),
            JSON.stringify({ ...valid, difficulty: 'IMPOSSIBLE' }),
            JSON.stringify({ ...valid, resources: { food: null, wood: 0, shards: 0 } }),
            JSON.stringify({ ...valid, eventLog: Array.from({ length: 50 }, () => 'spam') }),
        ];

        for (const payload of badPayloads) {
            assert.equal(deserializeGameState(payload), null, `Expected rejection for payload: ${payload.slice(0, 80)}`);
        }

        // Tampered serialized valid state with broken prereq
        const brokenPrereq = {
            ...valid,
            techs: {
                ...valid.techs,
                HEAVY_PLOW: { ...valid.techs.HEAVY_PLOW, unlocked: true },
            },
        };
        assert.equal(deserializeGameState(serializeGameState(brokenPrereq)), null);
    });

    it('never throws when storage itself fails (private mode / quota exceeded)', () => {
        const broken = createThrowingStorage();
        const state = createInitialState('VETERAN');

        assert.equal(saveGame(state, broken), false);
        assert.equal(loadGame(broken), null);
        assert.equal(hasSaveGame(broken), false);
        assert.doesNotThrow(() => clearSave(broken));
    });

    it('handles corrupted JSON stored directly under SAVE_KEY', () => {
        const storage = createMemoryStorage();
        storage.setItem(SAVE_KEY, '{corrupted');
        assert.equal(hasSaveGame(storage), true);
        assert.equal(loadGame(storage), null);
    });
});
