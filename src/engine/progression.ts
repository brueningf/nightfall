import type { GameState, Tech, TechId } from './types.ts';
import { MAX_EVENT_LOG_LENGTH, MAX_POPULATION } from './types.ts';
import { HERO_MIGHT_PER_LEVEL, HERO_XP_PER_LEVEL_MULTIPLIER } from './constants.ts';
import { calculatePopulationBreakdown, normalizeAllocation } from './engine.ts';

export type CommanderRank = 'WARDEN' | 'CAPTAIN' | 'HIGH MARSHAL' | 'SUNBEARER';

export type HeroSpecialization = 'BULWARK' | 'VANGUARD' | 'ARCANIST';

export interface CycleEventChoice {
    readonly id: 'A' | 'B';
    readonly label: string;
    readonly effectText: string;
}

export interface CycleEvent {
    readonly id: string;
    readonly title: string;
    readonly description: string;
    readonly choices: readonly [CycleEventChoice, CycleEventChoice];
}

export interface WarningBadge {
    readonly id: string;
    readonly label: string;
    readonly color: 'red' | 'orange' | 'pink';
}

export interface ScoreEntry {
    readonly id: string;
    readonly days: number;
    readonly difficulty: string;
    readonly rank: CommanderRank;
    readonly fate: string;
    readonly victory: boolean;
}

export interface LoreFragment {
    readonly id: string;
    readonly code: string;
    readonly title: string;
    readonly unlockHint: string;
    readonly body: string;
}

export const REINFORCE_WOOD_COST = 25;
export const REINFORCE_HULL_GAIN = 15;

const SCORES_KEY = 'nightfall_scores_v1';
const LORE_KEY = 'nightfall_lore_v1';

export const LORE_FRAGMENTS: readonly LoreFragment[] = [
    {
        id: 'SOL_1',
        code: 'FRAG-01',
        title: 'The Last Sunset',
        unlockHint: 'Unlocked at campaign start',
        body: 'Solar array logs ceased at 14:09 UTC. It did not dim—it cracked like glass struck from outside the universe. Before dusk fell, the sky bled violet and the ice began to march.',
    },
    {
        id: 'FIRST_SORTIE',
        code: 'FRAG-02',
        title: 'Blood Beyond the Arch',
        unlockHint: 'Hold the line using SALLY FORTH',
        body: 'We opened the iron gate because waiting was a slower grave. Their shadows bleed cold ash that freezes on our blades. Yet they fear the gold fire carried from the Core.',
    },
    {
        id: 'FIRST_WOUND',
        code: 'FRAG-03',
        title: 'Cracks in the Armor',
        unlockHint: 'Survive a Commander wound',
        body: 'Commanders are not monuments of stone. When the western parapet splintered, I tasted frost and copper. The people watched me kneel—and still they lifted their spears.',
    },
    {
        id: 'GATE_AWAKENED',
        code: 'FRAG-04',
        title: 'The Cinder Choir',
        unlockHint: 'Witness a Hell Gate become ACTIVE',
        body: 'Fifty kilometers east, the ground hums a single low note through our boots. Our seismographs swear nothing living breathes there—yet the rift widens whenever we grow loud.',
    },
    {
        id: 'FINAL_STAND',
        code: 'FRAG-05',
        title: 'Protocol Zero',
        unlockHint: 'Initiate the Ignition Protocol',
        body: 'The ancients never intended the Incendium Core to be a furnace. It is a seed—a fragment of the sun caught before it died. Give it enough Shards, and it remembers how to burn.',
    },
    {
        id: 'VICTORY',
        code: 'FRAG-06',
        title: 'First Dawn',
        unlockHint: 'Complete the Final Stand and win',
        body: 'When the pillar pierced the eclipse, the violet fog tore open. For the first time in three centuries, frost melted on the ramparts without a torch. We held the line.',
    },
];

export const CYCLE_EVENTS: readonly CycleEvent[] = [
    {
        id: 'REFUGEES',
        title: 'WESTERN GATE REFUGEES',
        description: 'Frostbitten survivors hammer on the outer portcullis, begging for warmth.',
        choices: [
            { id: 'A', label: 'OPEN THE GATE', effectText: '+8 POP / -20 FOOD' },
            { id: 'B', label: 'SCAVENGE THEIR SLED', effectText: '+18 TIMBER / 0 POP' },
        ],
    },
    {
        id: 'DEEP_VEIN',
        title: 'WHISPER IN THE MINE',
        description: 'Miners struck a humming magenta vein vibrating beneath the bastion.',
        choices: [
            { id: 'A', label: 'HARVEST THE VEIN', effectText: '+65 SHARDS / +3 THREAT' },
            { id: 'B', label: 'SEAL WITH STONE', effectText: '-6 THREAT / +10 HULL' },
        ],
    },
    {
        id: 'CARAVAN',
        title: 'FROZEN SUPPLY CONVOY',
        description: 'Scouts spot a pre-fall crawler entombed in black ice beyond the trench.',
        choices: [
            { id: 'A', label: 'STRIP TIMBER & PLATE', effectText: '+35 TIMBER / +15 HULL' },
            { id: 'B', label: 'SALVAGE RATIONS', effectText: '+45 FOOD / +15 SHARDS' },
        ],
    },
    {
        id: 'CONDUITS',
        title: 'CRACKED CONDUITS',
        description: 'Steam pipes beneath the hydroponic dome hiss against the freezing dark.',
        choices: [
            { id: 'A', label: 'PATCH WITH TIMBER', effectText: '-20 TIMBER / +30 FOOD' },
            { id: 'B', label: 'STUDY LEAK ENERGY', effectText: '+35 TECH PROG' },
        ],
    },
    {
        id: 'VIGIL',
        title: 'THE LONG VIGIL',
        description: 'Morale falters as the eclipse hangs motionless above the keep spire.',
        choices: [
            { id: 'A', label: 'RALLY THE WATCH', effectText: '+40 CMDR XP' },
            { id: 'B', label: 'REINFORCE WALLS', effectText: '+20 HULL / +15 TIMBER' },
        ],
    },
    {
        id: 'BLUEPRINT',
        title: 'SUNKEN ARCHIVE VAULT',
        description: 'A collapsing shelf reveals intact brass cylinders stamped with solar seals.',
        choices: [
            { id: 'A', label: 'DECODE IN LAB', effectText: '+45 TECH PROG' },
            { id: 'B', label: 'BREAK FOR SHARDS', effectText: '+35 SHARDS / +10 MAX HULL' },
        ],
    },
];

export function getCommanderRank(level: number): CommanderRank {
    if (level >= 7) return 'SUNBEARER';
    if (level >= 5) return 'HIGH MARSHAL';
    if (level >= 3) return 'CAPTAIN';
    return 'WARDEN';
}

export function getBastionEra(state: GameState): string {
    if (state.victory) return 'V. FIRST DAWN';
    if (state.finalStand.active) return 'IV. THE IGNITION';
    const anyErupting = state.hellGates.some(g => g.status === 'ERUPTING');
    if (state.turn >= 26 || anyErupting) return 'III. THE SIEGE';
    const anyActive = state.hellGates.some(g => g.status === 'ACTIVE');
    if (state.turn >= 11 || anyActive) return 'II. THE RAMPARTS';
    return 'I. THE FLICKER';
}

export function getGateIdentity(gateId: string): { role: string; effect: string } {
    if (gateId === 'g1') {
        return { role: 'EMBER SWARM', effect: 'Heavy hull pressure (+dmg when active)' };
    }
    return { role: 'VOID CORRUPTION', effect: 'Research drain (-sci when active)' };
}

export function getEventForTurn(turn: number): CycleEvent | null {
    if (turn <= 0 || turn % 5 !== 0) return null;
    const idx = Math.floor(turn / 5 - 1) % CYCLE_EVENTS.length;
    return CYCLE_EVENTS[idx] ?? null;
}

export function applyCycleEventChoice(
    state: GameState,
    event: CycleEvent,
    choiceId: 'A' | 'B',
): GameState {
    let food = state.resources.food;
    let wood = state.resources.wood;
    let shards = state.resources.shards;
    let popTotal = state.population.total;
    let wallHealth = state.wallHealth;
    let maxWallHealth = state.maxWallHealth;
    let demonStrength = state.demonStrength;
    let heroLevel = state.hero.level;
    let heroMight = state.hero.might;
    let heroXp = state.hero.xp;
    let activeResearchId = state.activeResearchId;
    const techs = { ...state.techs } as Record<TechId, Tech>;
    const researchProgress = { ...state.researchProgress };
    let logEntry = '';

    const addTechProgress = (amount: number): string => {
        if (!activeResearchId) {
            return 'no active research';
        }
        const id = activeResearchId;
        const currentTech = techs[id];
        researchProgress[id] += amount;
        if (!currentTech.unlocked && researchProgress[id] >= currentTech.cost) {
            techs[id] = { ...currentTech, unlocked: true };
            activeResearchId = null;
            if (id === 'MASONRY' || id === 'OBSIDIAN_WALLS') {
                const prevMax = maxWallHealth;
                maxWallHealth = Math.round(prevMax * (id === 'MASONRY' ? 1.25 : 1.5));
                wallHealth = Math.min(maxWallHealth, wallHealth + (maxWallHealth - prevMax));
            }
            return `completed ${currentTech.name}!`;
        }
        return `+${amount} TECH PROGRESS`;
    };

    switch (event.id) {
        case 'REFUGEES':
            if (choiceId === 'A') {
                popTotal = Math.min(MAX_POPULATION, popTotal + 8);
                food = Math.max(0, food - 20);
                logEntry = 'EVENT: Opened the gate to refugees (+8 POP, -20 FOOD).';
            } else {
                wood += 18;
                logEntry = 'EVENT: Salvaged refugee sled timber (+18 TIMBER).';
            }
            break;
        case 'DEEP_VEIN':
            if (choiceId === 'A') {
                shards += 65;
                demonStrength += 3;
                logEntry = 'EVENT: Harvested humming vein (+65 SHARDS, +3 THREAT).';
            } else {
                demonStrength = Math.max(0, demonStrength - 6);
                wallHealth = Math.min(maxWallHealth, wallHealth + 10);
                logEntry = 'EVENT: Sealed deep vein (-6 THREAT, +10 HULL).';
            }
            break;
        case 'CARAVAN':
            if (choiceId === 'A') {
                wood += 35;
                wallHealth = Math.min(maxWallHealth, wallHealth + 15);
                logEntry = 'EVENT: Stripped frozen convoy (+35 TIMBER, +15 HULL).';
            } else {
                food += 45;
                shards += 15;
                logEntry = 'EVENT: Salvaged convoy rations (+45 FOOD, +15 SHARDS).';
            }
            break;
        case 'CONDUITS':
            if (choiceId === 'A') {
                if (wood >= 20) {
                    wood -= 20;
                    food += 30;
                    logEntry = 'EVENT: Patched dome conduits (-20 TIMBER, +30 FOOD).';
                } else {
                    food = Math.max(0, food - 10);
                    logEntry = 'EVENT: Insufficient timber to patch conduits (-10 FOOD).';
                }
            } else {
                const resMsg = addTechProgress(35);
                logEntry = `EVENT: Studied conduit surge (${resMsg}).`;
            }
            break;
        case 'VIGIL':
            if (choiceId === 'A') {
                heroXp += 40;
                let leveledUp = false;
                while (heroXp >= heroLevel * HERO_XP_PER_LEVEL_MULTIPLIER) {
                    heroXp -= heroLevel * HERO_XP_PER_LEVEL_MULTIPLIER;
                    heroLevel += 1;
                    heroMight += HERO_MIGHT_PER_LEVEL;
                    leveledUp = true;
                }
                logEntry = leveledUp
                    ? `EVENT: Commander rallied the watch (+40 XP · LEVEL ${heroLevel}!).`
                    : 'EVENT: Commander rallied the watch (+40 XP).';
            } else {
                wallHealth = Math.min(maxWallHealth, wallHealth + 20);
                wood += 15;
                logEntry = 'EVENT: Night shift reinforced the wall (+20 HULL, +15 TIMBER).';
            }
            break;
        case 'BLUEPRINT':
            if (choiceId === 'A') {
                const resMsg = addTechProgress(45);
                logEntry = `EVENT: Decoded solar blueprints (${resMsg}).`;
            } else {
                shards += 35;
                maxWallHealth += 10;
                wallHealth = Math.min(maxWallHealth, wallHealth + 10);
                logEntry = 'EVENT: Recovered vault alloys (+35 SHARDS, +10 MAX HULL).';
            }
            break;
    }

    const nextPop = calculatePopulationBreakdown(popTotal, normalizeAllocation(state.allocation));
    return {
        ...state,
        resources: { food, wood, shards },
        population: nextPop,
        wallHealth,
        maxWallHealth,
        demonStrength,
        hero: { ...state.hero, level: heroLevel, might: heroMight, xp: heroXp },
        activeResearchId,
        techs,
        researchProgress,
        eventLog: [logEntry, ...state.eventLog].slice(0, MAX_EVENT_LOG_LENGTH),
    };
}

export function reinforceWallsWithWood(state: GameState): GameState {
    if (state.gameOver || state.resources.wood < REINFORCE_WOOD_COST) return state;
    if (state.wallHealth >= state.maxWallHealth) return state;
    const nextWall = Math.min(state.maxWallHealth, state.wallHealth + REINFORCE_HULL_GAIN);
    const gained = nextWall - state.wallHealth;
    return {
        ...state,
        resources: {
            ...state.resources,
            wood: state.resources.wood - REINFORCE_WOOD_COST,
        },
        wallHealth: nextWall,
        eventLog: [
            `Reinforced ramparts with timber (-${REINFORCE_WOOD_COST}T, +${gained} HULL).`,
            ...state.eventLog,
        ].slice(0, MAX_EVENT_LOG_LENGTH),
    };
}

export function getProactiveWarnings(state: GameState, projectedNetFood: number): WarningBadge[] {
    const warnings: WarningBadge[] = [];
    if (!state.gameOver) {
        if (state.resources.food <= 0 || state.resources.food + projectedNetFood * 2 <= 0) {
            warnings.push({ id: 'FOOD', label: 'FOOD LOW', color: 'red' });
        }
        if (state.maxWallHealth > 0 && state.wallHealth < state.maxWallHealth * 0.5) {
            warnings.push({ id: 'HULL', label: 'HULL <50%', color: 'orange' });
        }
        if (state.hellGates.some(g => g.status === 'ERUPTING' || g.activity >= 75)) {
            warnings.push({ id: 'RIFT', label: 'RIFT SURGING', color: 'pink' });
        }
    }
    return warnings;
}

export function getRecordedScores(): ScoreEntry[] {
    try {
        if (typeof window === 'undefined') return [];
        const raw = window.localStorage.getItem(SCORES_KEY);
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.slice(0, 12) as ScoreEntry[];
    } catch {
        return [];
    }
}

export function recordRunScore(state: GameState): void {
    try {
        if (typeof window === 'undefined') return;
        const entry: ScoreEntry = {
            id: `${Date.now()}-${state.turn}`,
            days: state.turn,
            difficulty: state.difficulty,
            rank: getCommanderRank(state.hero.level),
            fate: state.victory
                ? 'First Dawn'
                : state.wallHealth <= 0
                  ? 'Walls Fallen'
                  : 'Starvation',
            victory: state.victory,
        };
        const existing = getRecordedScores();
        const next = [entry, ...existing]
            .sort((a, b) => (b.victory ? 1 : 0) - (a.victory ? 1 : 0) || b.days - a.days)
            .slice(0, 12);
        window.localStorage.setItem(SCORES_KEY, JSON.stringify(next));
    } catch {
        // Ignore storage errors
    }
}

export function getUnlockedLoreIds(): string[] {
    try {
        if (typeof window === 'undefined') return ['SOL_1'];
        const raw = window.localStorage.getItem(LORE_KEY);
        if (!raw) return ['SOL_1'];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return ['SOL_1'];
        const set = new Set<string>(['SOL_1', ...parsed.filter(x => typeof x === 'string')]);
        return Array.from(set);
    } catch {
        return ['SOL_1'];
    }
}

export function unlockLoreId(id: string): void {
    try {
        if (typeof window === 'undefined') return;
        const set = new Set<string>(getUnlockedLoreIds());
        if (set.has(id)) return;
        set.add(id);
        window.localStorage.setItem(LORE_KEY, JSON.stringify(Array.from(set)));
    } catch {
        // Ignore storage errors
    }
}

export function checkAndUnlockLoreForState(state: GameState): void {
    unlockLoreId('SOL_1');
    if (state.stance === 'SALLY_FORTH' && state.turn >= 2) {
        unlockLoreId('FIRST_SORTIE');
    }
    if (state.hero.status === 'RECOVERING') {
        unlockLoreId('FIRST_WOUND');
    }
    if (state.hellGates.some(g => g.status !== 'DORMANT')) {
        unlockLoreId('GATE_AWAKENED');
    }
    if (state.finalStand.active) {
        unlockLoreId('FINAL_STAND');
    }
    if (state.victory) {
        unlockLoreId('VICTORY');
    }
}
