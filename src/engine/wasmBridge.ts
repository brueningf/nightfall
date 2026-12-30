import wasmUrl from '../wasm/nightfall_engine.wasm?url';
import { createInitialState } from './constants.ts';
import type {
    AllocationPolicy,
    DefenseStance,
    Difficulty,
    GameNotification,
    GameState,
    Tech,
    TechId,
} from './types.ts';
import {
    MAX_EVENT_LOG_LENGTH,
    MAX_NOTIFICATIONS_LENGTH,
    TECH_IDS,
} from './types.ts';

const SCALE = 1000;
export const FRAME_WIDTH = 160;
export const FRAME_HEIGHT = 90;
export const FRAME_BYTES = FRAME_WIDTH * FRAME_HEIGHT * 4;

interface NightfallWasmExports {
    memory: WebAssembly.Memory;

    // Pixel art framebuffer API
    nf_frame_ptr: () => number;
    nf_frame_len: () => number;
    nf_frame_width: () => number;
    nf_frame_height: () => number;
    nf_render_menu: (frame: number) => void;
    nf_render_fortress: (frame: number) => void;
    nf_render_fortress_params: (
        turn: number,
        wallHealth: number,
        maxWallHealth: number,
        farmers: number,
        miners: number,
        soldiers: number,
        scientists: number,
        heroReady: number,
        stance: number,
        finalStandActive: number,
        finalStandTurns: number,
        demonStrengthInt: number,
        gameOver: number,
        victory: number,
        frame: number,
    ) => void;

    // Simulation commands
    nf_init: (difficulty: number) => void;
    nf_set_allocation: (farmers: number, miners: number, soldiers: number) => void;
    nf_set_stance: (stance: number) => void;
    nf_start_research: (techId: number) => number;
    nf_banish: () => number;
    nf_ignite: () => number;
    nf_process_turn: () => number;
    nf_set_state_core: (
        turn: number,
        difficulty: number,
        stance: number,
        foodMilli: bigint,
        woodMilli: bigint,
        shardsMilli: bigint,
        popTotalMilli: bigint,
        allocFarmers: number,
        allocMiners: number,
        allocSoldiers: number,
        wallHealth: number,
        maxWallHealth: number,
        demonStrengthMilli: bigint,
        heroLevel: number,
        heroXp: number,
        heroMight: number,
        heroReady: number,
        heroCooldown: number,
        activeResearchId: number,
        techUnlockedMask: number,
        finalStandActive: number,
        finalStandTurns: number,
        gameOver: number,
        victory: number,
    ) => void;
    nf_set_tech_progress_milli: (techId: number, progressMilli: bigint) => void;

    // Scalar state getters
    nf_get_turn: () => number;
    nf_get_stance: () => number;
    nf_get_difficulty: () => number;
    nf_get_food_milli: () => bigint;
    nf_get_wood_milli: () => bigint;
    nf_get_shards_milli: () => bigint;
    nf_get_pop_total_milli: () => bigint;
    nf_get_pop_farmers: () => number;
    nf_get_pop_miners: () => number;
    nf_get_pop_soldiers: () => number;
    nf_get_pop_scientists: () => number;
    nf_get_alloc_farmers: () => number;
    nf_get_alloc_miners: () => number;
    nf_get_alloc_soldiers: () => number;
    nf_get_wall_health: () => number;
    nf_get_max_wall_health: () => number;
    nf_get_demon_strength_milli: () => bigint;
    nf_get_hero_level: () => number;
    nf_get_hero_xp: () => number;
    nf_get_hero_might: () => number;
    nf_get_hero_ready: () => number;
    nf_get_hero_cooldown?: () => number;
    nf_get_gate_activity?: (index: number) => number;
    nf_get_gate_status?: (index: number) => number;
    nf_get_active_research: () => number;
    nf_get_tech_unlocked_mask: () => number;
    nf_get_tech_progress_milli: (techId: number) => bigint;
    nf_get_final_stand_active: () => number;
    nf_get_final_stand_turns: () => number;
    nf_get_game_over: () => number;
    nf_get_victory: () => number;
    nf_get_invariants_ok: () => number;
    nf_get_banish_cost: () => number;

    // Calculated preview getters
    nf_get_calc_food_prod: () => bigint;
    nf_get_calc_knowledge_milli: () => bigint;
    nf_get_calc_wall_repair: () => bigint;
    nf_get_calc_shards: () => bigint;
    nf_get_calc_defense: () => bigint;
    nf_get_calc_soldier_power: () => bigint;
    nf_get_calc_growth_delta_milli: () => bigint;
}

let wasmExports: NightfallWasmExports | null = null;
let initPromise: Promise<boolean> | null = null;

const STANCE_TO_NUM: Record<DefenseStance, number> = {
    STANDARD: 0,
    MAN_THE_WALLS: 1,
    SALLY_FORTH: 2,
};

const NUM_TO_STANCE: readonly DefenseStance[] = ['STANDARD', 'MAN_THE_WALLS', 'SALLY_FORTH'];

const DIFFICULTY_TO_NUM: Record<Difficulty, number> = {
    RECRUIT: 0,
    VETERAN: 1,
    LEGEND: 3,
};

const NUM_TO_DIFFICULTY: Readonly<Record<number, Difficulty>> = {
    0: 'RECRUIT',
    1: 'VETERAN',
    2: 'VETERAN', // legacy COMMANDER slot maps cleanly to VETERAN
    3: 'LEGEND',
};

const NUM_TO_GATE_STATUS = ['DORMANT', 'ACTIVE', 'ERUPTING'] as const;

function techIdToIndex(techId: TechId): number {
    return TECH_IDS.indexOf(techId);
}

function indexToTechId(index: number): TechId | null {
    if (index < 0 || index >= TECH_IDS.length) return null;
    return TECH_IDS[index] ?? null;
}

function fromMilli(value: bigint | number): number {
    return Number(value) / SCALE;
}

function toMilli(value: number): bigint {
    if (!Number.isFinite(value)) return 0n;
    return BigInt(Math.round(value * SCALE));
}

function toUint32(value: number): number {
    if (!Number.isFinite(value) || value < 0) return 0;
    return Math.floor(value) >>> 0;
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

function readFramebufferCopy(exports: NightfallWasmExports): Uint8ClampedArray<ArrayBuffer> {
    const ptr = exports.nf_frame_ptr() >>> 0;
    const len = exports.nf_frame_len() >>> 0;
    const view = new Uint8ClampedArray(exports.memory.buffer, ptr, len);
    const copy = new Uint8ClampedArray(len);
    copy.set(view);
    return copy;
}

/**
 * Loads and instantiates the NightFall Rust/WASM module once.
 * Uses streaming instantiation with an ArrayBuffer fallback for MIME compatibility.
 */
export function initWasm(): Promise<boolean> {
    if (wasmExports) return Promise.resolve(true);
    if (initPromise) return initPromise;

    initPromise = (async () => {
        if (typeof window === 'undefined' || typeof WebAssembly === 'undefined') {
            return false;
        }
        try {
            let instance: WebAssembly.Instance;
            if (typeof WebAssembly.instantiateStreaming === 'function') {
                try {
                    const streaming = await WebAssembly.instantiateStreaming(fetch(wasmUrl), {});
                    instance = streaming.instance;
                } catch {
                    const response = await fetch(wasmUrl);
                    const bytes = await response.arrayBuffer();
                    const instantiated = await WebAssembly.instantiate(bytes, {});
                    instance = instantiated.instance;
                }
            } else {
                const response = await fetch(wasmUrl);
                const bytes = await response.arrayBuffer();
                const instantiated = await WebAssembly.instantiate(bytes, {});
                instance = instantiated.instance;
            }

            const exports = instance.exports as unknown as NightfallWasmExports;
            if (
                typeof exports.nf_render_menu !== 'function' ||
                typeof exports.nf_render_fortress_params !== 'function' ||
                typeof exports.nf_frame_ptr !== 'function' ||
                typeof exports.nf_frame_len !== 'function'
            ) {
                console.warn('NightFall WASM module missing expected pixel-art exports.');
                return false;
            }

            wasmExports = exports;
            return true;
        } catch (err) {
            console.warn('Failed to initialize NightFall WASM engine; using TS fallback.', err);
            initPromise = null;
            return false;
        }
    })();

    return initPromise;
}

export function isWasmReady(): boolean {
    return wasmExports !== null;
}

/**
 * Renders the 160x90 animated menu backdrop from the Rust/WASM pixel-art engine.
 * Returns a standalone copy of the RGBA framebuffer safe for ImageData.
 */
export function renderMenuFrame(frame: number): Uint8ClampedArray | null {
    const exports = wasmExports;
    if (!exports) return null;
    exports.nf_render_menu(frame >>> 0);
    return readFramebufferCopy(exports);
}

/**
 * Renders the 160x90 animated fortress view directly from the provided GameState.
 * Returns a standalone copy of the RGBA framebuffer safe for ImageData.
 */
export function renderFortressFrame(state: GameState, frame: number): Uint8ClampedArray | null {
    const exports = wasmExports;
    if (!exports) return null;
    exports.nf_render_fortress_params(
        toUint32(state.turn),
        toUint32(state.wallHealth),
        toUint32(state.maxWallHealth),
        toUint32(state.population.farmers),
        toUint32(state.population.miners),
        toUint32(state.population.soldiers),
        toUint32(state.population.scientists),
        state.hero.status === 'READY' ? 1 : 0,
        STANCE_TO_NUM[state.stance],
        state.finalStand.active ? 1 : 0,
        toUint32(state.finalStand.turnsRemaining),
        toUint32(state.demonStrength),
        state.gameOver ? 1 : 0,
        state.victory ? 1 : 0,
        frame >>> 0,
    );
    return readFramebufferCopy(exports);
}

/**
 * Reads a full GameState snapshot from the WASM simulation state, preserving
 * UI metadata (hellGates, scoutReport, eventLog, notifications) from `base`.
 */
function readStateFromWasm(
    exports: NightfallWasmExports,
    base: GameState,
    addedLog: readonly string[] = [],
    addedNotifications: readonly GameNotification[] = [],
    scoutReportOverride?: string,
    preserveGates = false,
): GameState {
    const stanceIdx = exports.nf_get_stance();
    const stance = NUM_TO_STANCE[stanceIdx] ?? base.stance;
    const diffIdx = exports.nf_get_difficulty();
    const difficulty = NUM_TO_DIFFICULTY[diffIdx] ?? base.difficulty;

    const unlockedMask = exports.nf_get_tech_unlocked_mask();
    const techs = { ...base.techs } as Record<TechId, Tech>;
    const researchProgress = { ...base.researchProgress } as Record<TechId, number>;

    for (let i = 0; i < TECH_IDS.length; i++) {
        const techId = TECH_IDS[i];
        if (!techId) continue;
        const unlocked = ((unlockedMask >>> i) & 1) === 1;
        const existing = base.techs[techId];
        techs[techId] = existing.unlocked === unlocked ? existing : { ...existing, unlocked };
        researchProgress[techId] = fromMilli(exports.nf_get_tech_progress_milli(i));
    }

    const activeResearchId = indexToTechId(exports.nf_get_active_research());
    const demonStrength = fromMilli(exports.nf_get_demon_strength_milli());

    return {
        ...base,
        turn: exports.nf_get_turn() >>> 0,
        stance,
        difficulty,
        resources: {
            food: fromMilli(exports.nf_get_food_milli()),
            wood: fromMilli(exports.nf_get_wood_milli()),
            shards: fromMilli(exports.nf_get_shards_milli()),
        },
        population: {
            total: fromMilli(exports.nf_get_pop_total_milli()),
            farmers: exports.nf_get_pop_farmers() >>> 0,
            miners: exports.nf_get_pop_miners() >>> 0,
            soldiers: exports.nf_get_pop_soldiers() >>> 0,
            scientists: exports.nf_get_pop_scientists() >>> 0,
        },
        allocation: {
            farmers: exports.nf_get_alloc_farmers() >>> 0,
            miners: exports.nf_get_alloc_miners() >>> 0,
            soldiers: exports.nf_get_alloc_soldiers() >>> 0,
        },
        activeResearchId,
        researchProgress,
        techs,
        wallHealth: exports.nf_get_wall_health() >>> 0,
        maxWallHealth: exports.nf_get_max_wall_health() >>> 0,
        demonStrength,
        hero: {
            ...base.hero,
            level: exports.nf_get_hero_level() >>> 0,
            xp: exports.nf_get_hero_xp() >>> 0,
            might: exports.nf_get_hero_might() >>> 0,
            status: exports.nf_get_hero_ready() ? 'READY' : 'RECOVERING',
            cooldown:
                typeof exports.nf_get_hero_cooldown === 'function'
                    ? exports.nf_get_hero_cooldown() >>> 0
                    : base.hero.cooldown,
        },
        hellGates: preserveGates
            ? base.hellGates
            : base.hellGates.map((gate, i) => {
                  if (
                      typeof exports.nf_get_gate_activity !== 'function' ||
                      typeof exports.nf_get_gate_status !== 'function'
                  ) {
                      return gate;
                  }
                  const statusIdx = exports.nf_get_gate_status(i);
                  const status = NUM_TO_GATE_STATUS[statusIdx] ?? gate.status;
                  const activity = exports.nf_get_gate_activity(i) >>> 0;
                  if (status === gate.status && activity === gate.activity) return gate;
                  return { ...gate, activity, status };
              }),
        finalStand: {
            active: exports.nf_get_final_stand_active() !== 0,
            turnsRemaining: exports.nf_get_final_stand_turns() >>> 0,
        },
        gameOver: exports.nf_get_game_over() !== 0,
        victory: exports.nf_get_victory() !== 0,
        scoutReport: scoutReportOverride ?? base.scoutReport,
        eventLog: addedLog.length > 0 ? appendLog(base.eventLog, addedLog) : base.eventLog,
        notifications:
            addedNotifications.length > 0
                ? appendNotifications(base.notifications, addedNotifications)
                : base.notifications,
    };
}

/**
 * Tracks whether the WASM simulation instance mirrors the active React gameState.
 * Loaded saves (from localStorage) are not yet mirrored until a new game starts or
 * the state is synced, in which case TS fallback keeps loaded saves accurate.
 */
let wasmSimSynced = false;

export function isWasmSimSynced(): boolean {
    return wasmExports !== null && wasmSimSynced;
}

export function resetWasmSimSync(): void {
    wasmSimSynced = false;
}

/**
 * Synchronizes an arbitrary TypeScript GameState (e.g., loaded from localStorage)
 * into the Rust/WASM simulation instance so subsequent turns run in WASM.
 */
export function syncStateToWasm(state: GameState): boolean {
    const exports = wasmExports;
    if (
        !exports ||
        typeof exports.nf_set_state_core !== 'function' ||
        typeof exports.nf_set_tech_progress_milli !== 'function'
    ) {
        return false;
    }

    let techUnlockedMask = 0;
    for (let i = 0; i < TECH_IDS.length; i++) {
        const techId = TECH_IDS[i];
        if (!techId) continue;
        if (state.techs[techId].unlocked) {
            techUnlockedMask |= 1 << i;
        }
    }

    const activeResearchId = state.activeResearchId ? techIdToIndex(state.activeResearchId) : -1;

    // IMPORTANT: nf_set_state_core replaces ENGINE_STATE with a fresh state (progress = 0),
    // so tech progress MUST be written AFTER nf_set_state_core.
    exports.nf_set_state_core(
        toUint32(state.turn),
        DIFFICULTY_TO_NUM[state.difficulty],
        STANCE_TO_NUM[state.stance],
        toMilli(state.resources.food),
        toMilli(state.resources.wood),
        toMilli(state.resources.shards),
        toMilli(state.population.total),
        Math.floor(state.allocation.farmers),
        Math.floor(state.allocation.miners),
        Math.floor(state.allocation.soldiers),
        toUint32(state.wallHealth),
        toUint32(state.maxWallHealth),
        toMilli(state.demonStrength),
        toUint32(state.hero.level),
        toUint32(state.hero.xp),
        toUint32(state.hero.might),
        state.hero.status === 'READY' ? 1 : 0,
        toUint32(state.hero.cooldown),
        activeResearchId,
        techUnlockedMask >>> 0,
        state.finalStand.active ? 1 : 0,
        toUint32(state.finalStand.turnsRemaining),
        state.gameOver ? 1 : 0,
        state.victory ? 1 : 0,
    );

    for (let i = 0; i < TECH_IDS.length; i++) {
        const techId = TECH_IDS[i];
        if (!techId) continue;
        exports.nf_set_tech_progress_milli(i, toMilli(state.researchProgress[techId]));
    }

    wasmSimSynced = true;
    return true;
}

export function wasmInitGame(difficulty: Difficulty): GameState | null {
    const exports = wasmExports;
    if (!exports) return null;
    exports.nf_init(DIFFICULTY_TO_NUM[difficulty]);
    wasmSimSynced = true;
    return readStateFromWasm(exports, createInitialState(difficulty));
}

export function wasmSetAllocation(prev: GameState, policy: AllocationPolicy): GameState | null {
    const exports = wasmExports;
    if (!exports || !wasmSimSynced) return null;
    exports.nf_set_allocation(
        Math.floor(policy.farmers),
        Math.floor(policy.miners),
        Math.floor(policy.soldiers),
    );
    return readStateFromWasm(exports, prev, [], [], undefined, true);
}

export function wasmSetStance(prev: GameState, stance: DefenseStance): GameState | null {
    const exports = wasmExports;
    if (!exports || !wasmSimSynced) return null;
    exports.nf_set_stance(STANCE_TO_NUM[stance]);
    return readStateFromWasm(exports, prev, [], [], undefined, true);
}

export function wasmStartResearch(prev: GameState, techId: TechId): GameState | null {
    const exports = wasmExports;
    if (!exports || !wasmSimSynced) return null;
    const idx = techIdToIndex(techId);
    if (idx < 0) return null;
    const ok = exports.nf_start_research(idx);
    if (!ok) return prev;
    return readStateFromWasm(exports, prev, [`Started research on ${prev.techs[techId].name}.`], [], undefined, true);
}

export function wasmBanish(prev: GameState): GameState | null {
    const exports = wasmExports;
    if (!exports || !wasmSimSynced) return null;
    const ok = exports.nf_banish();
    if (!ok) return prev;
    const nextThreat = fromMilli(exports.nf_get_demon_strength_milli());
    const delta = Math.max(0, prev.demonStrength - nextThreat);
    const formatted = Number.isInteger(delta) ? delta.toFixed(0) : delta.toFixed(1);
    return readStateFromWasm(
        exports,
        prev,
        [`Banished the darkness using Shards! Threat reduced by ${formatted}.`],
        [],
        undefined,
        true,
    );
}

export function wasmIgnite(prev: GameState): GameState | null {
    const exports = wasmExports;
    if (!exports || !wasmSimSynced) return null;
    const ok = exports.nf_ignite();
    if (!ok) return prev;
    const turns = exports.nf_get_final_stand_turns();
    return readStateFromWasm(
        exports,
        prev,
        [
            'THE IGNITION PROTOCOL INITIATED!',
            'The Incendium Core is charging. The Void screams in anger.',
            `SURVIVE FOR ${turns} CYCLES.`,
        ],
        [],
        undefined,
        true,
    );
}

export function wasmProcessTurn(prev: GameState): GameState | null {
    const exports = wasmExports;
    if (!exports || !wasmSimSynced) return null;
    const ok = exports.nf_process_turn();
    if (!ok) return prev;

    const next = readStateFromWasm(exports, prev);
    const log: string[] = [];
    const notifications: GameNotification[] = [];

    // Detect newly unlocked technologies
    for (const techId of TECH_IDS) {
        if (!prev.techs[techId].unlocked && next.techs[techId].unlocked) {
            const name = next.techs[techId].name;
            log.push(`RESEARCH COMPLETE: ${name}!`);
            notifications.push({
                id: `res-${prev.turn}-${techId}`,
                type: 'RESEARCH_COMPLETE',
                title: 'RESEARCH COMPLETE',
                message: `${name} has been unlocked.`,
                turn: prev.turn,
            });
        }
    }

    // Detect wall damage vs held line
    if (next.wallHealth < prev.wallHealth) {
        const dmg = prev.wallHealth - next.wallHealth;
        log.push(`Demons attacked! Walls took ${dmg} damage.`);
        notifications.push({
            id: `att-${prev.turn}`,
            type: 'ATTACK',
            title: 'UNDER ATTACK',
            message: `The walls took ${dmg} damage from the void swarm.`,
            turn: prev.turn,
        });
    } else {
        log.push('Defenders held the line!');
        if (next.hero.level > prev.hero.level) {
            log.push(`Commander leveled up to ${next.hero.level}!`);
        }
    }

    // Whole-number population delta (people cannot grow by floats)
    const wholePopDelta = Math.round(next.population.total - prev.population.total);
    if (wholePopDelta > 0) log.push(`Population grew by ${wholePopDelta}`);
    if (wholePopDelta < 0) log.push(`Population declined by ${Math.abs(wholePopDelta)}`);

    // Game over / Victory
    if (next.wallHealth <= 0) {
        log.push('The walls have fallen.');
    }
    if (next.population.total <= 0) {
        log.push('Everyone is dead.');
    }
    if (next.victory && !prev.victory) {
        log.unshift(
            'CORE IGNITION SUCCESSFUL!',
            'The Incendium Core flares to life, bathing the world in holy fire.',
            'The shadows burn away. You have reclaimed the dawn.',
        );
        notifications.push({
            id: `vic-${prev.turn}`,
            type: 'VICTORY',
            title: 'DAWN HAS COME',
            message: 'The Incendium Core has been stabilized!',
            turn: prev.turn,
        });
    } else if (next.finalStand.active && !next.gameOver) {
        log.unshift(`CORE IGNITION: ${next.finalStand.turnsRemaining} Cycles remaining...`);
    }

    const scoutMin = Math.floor(next.demonStrength * 0.9);
    const scoutMax = Math.ceil(next.demonStrength * 1.2);
    const scoutReport = `Scouts report ${scoutMin}-${scoutMax} demons gathering.`;
    log.push(scoutReport);

    return {
        ...next,
        scoutReport,
        eventLog: appendLog(prev.eventLog, log),
        notifications: appendNotifications(prev.notifications, notifications),
    };
}

export function wasmCheckInvariants(): boolean | null {
    const exports = wasmExports;
    if (!exports || !wasmSimSynced) return null;
    return exports.nf_get_invariants_ok() === 1;
}
