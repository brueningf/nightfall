import { isValidGameState } from './invariants.ts';
import type { GameState } from './types.ts';

export const SAVE_KEY = 'nightfall_save_v1';

export interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            return window.localStorage;
        }
    } catch {
        // Storage access can throw in sandboxed iframes or strict privacy modes.
    }
    return null;
}

export function serializeGameState(state: GameState): string {
    return JSON.stringify(state);
}

export function deserializeGameState(serialized: string): GameState | null {
    try {
        const parsed: unknown = JSON.parse(serialized);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            const candidate = parsed as Record<string, unknown>;
            // Migrate legacy 'COMMANDER' saves cleanly to 'VETERAN' after reducing to 3 difficulties.
            if (candidate.difficulty === 'COMMANDER') {
                candidate.difficulty = 'VETERAN';
            }
        }
        if (!isValidGameState(parsed)) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

export function saveGame(state: GameState, storage: StorageLike | null = getDefaultStorage()): boolean {
    if (!storage) return false;
    try {
        storage.setItem(SAVE_KEY, serializeGameState(state));
        return true;
    } catch (err) {
        console.error('Failed to save game', err);
        return false;
    }
}

export function loadGame(storage: StorageLike | null = getDefaultStorage()): GameState | null {
    if (!storage) return null;
    try {
        const serialized = storage.getItem(SAVE_KEY);
        if (!serialized) return null;
        return deserializeGameState(serialized);
    } catch (err) {
        console.error('Failed to load game', err);
        return null;
    }
}

export function hasSaveGame(storage: StorageLike | null = getDefaultStorage()): boolean {
    if (!storage) return false;
    try {
        const serialized = storage.getItem(SAVE_KEY);
        if (!serialized) return false;
        const loaded = deserializeGameState(serialized);
        if (!loaded || loaded.gameOver) {
            return false;
        }
        return true;
    } catch {
        return false;
    }
}

export function clearSave(storage: StorageLike | null = getDefaultStorage()): void {
    if (!storage) return;
    try {
        storage.removeItem(SAVE_KEY);
    } catch (err) {
        console.error('Failed to clear save', err);
    }
}
