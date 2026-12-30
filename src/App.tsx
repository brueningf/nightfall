import { useState, useEffect, useRef, useCallback } from 'react';
import './index.css';
import { Dashboard } from './components/Dashboard';
import { MainMenu } from './components/MainMenu';
import { InfoScreen } from './components/InfoScreen';
import { GameOverScreen } from './components/GameOverScreen';
import { VictoryScreen } from './components/VictoryScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { ScoresScreen } from './components/ScoresScreen';
import { CycleEventModal } from './components/CycleEventModal';
import { createInitialState } from './engine/constants';
import type { AllocationPolicy, DefenseStance, Difficulty, GameState, TechId } from './engine/types';
import { processTurn, startResearch, banishDemons, igniteCore, normalizeAllocation, calculatePopulationBreakdown } from './engine/engine';
import { audioController } from './engine/audio';
import { saveGame, loadGame, clearSave } from './engine/persistence';
import {
    applyCycleEventChoice,
    checkAndUnlockLoreForState,
    getEventForTurn,
    recordRunScore,
    reinforceWallsWithWood,
} from './engine/progression';
import type { CycleEvent } from './engine/progression';
import {
    initWasm,
    isWasmSimSynced,
    resetWasmSimSync,
    syncStateToWasm,
    wasmBanish,
    wasmIgnite,
    wasmInitGame,
    wasmProcessTurn,
    wasmSetAllocation,
    wasmSetStance,
    wasmStartResearch,
} from './engine/wasmBridge';

type Screen = 'MENU' | 'GAME' | 'INFO' | 'GAMEOVER' | 'VICTORY' | 'SETTINGS' | 'SCORES';

function App() {
    const [screen, setScreen] = useState<Screen>('MENU');
    const [gameState, setGameState] = useState<GameState>(() => createInitialState('VETERAN'));
    const [isShaking, setIsShaking] = useState(false);
    const [wasmReady, setWasmReady] = useState(false);
    const [pendingEvent, setPendingEvent] = useState<CycleEvent | null>(null);

    const timeoutsRef = useRef<number[]>([]);
    const gameStateRef = useRef<GameState>(gameState);
    gameStateRef.current = gameState;

    const clearPendingTimeouts = useCallback(() => {
        for (const id of timeoutsRef.current) {
            window.clearTimeout(id);
        }
        timeoutsRef.current = [];
    }, []);

    const scheduleTimeout = useCallback((fn: () => void, delayMs: number) => {
        const id = window.setTimeout(() => {
            timeoutsRef.current = timeoutsRef.current.filter(t => t !== id);
            fn();
        }, delayMs);
        timeoutsRef.current.push(id);
    }, []);

    useEffect(() => {
        let cancelled = false;
        initWasm().then(ready => {
            if (!cancelled && ready) {
                setWasmReady(true);
            }
        });
        return () => {
            cancelled = true;
            clearPendingTimeouts();
        };
    }, [clearPendingTimeouts]);

    const handleNewGame = useCallback((difficulty: Difficulty) => {
        clearPendingTimeouts();
        setPendingEvent(null);
        const wasmState = wasmReady ? wasmInitGame(difficulty) : null;
        const startState = wasmState ?? createInitialState(difficulty);
        setGameState(startState);
        checkAndUnlockLoreForState(startState);
        saveGame(startState);
        setScreen('GAME');
        audioController.playStart();
    }, [clearPendingTimeouts, wasmReady]);

    const handleContinue = useCallback(() => {
        clearPendingTimeouts();
        setPendingEvent(null);
        const saved = loadGame();
        if (saved) {
            if (!syncStateToWasm(saved)) {
                resetWasmSimSync();
            }
            setGameState(saved);
            setScreen('GAME');
            audioController.playStart();
        } else {
            console.warn('Save incompatible or corrupted, starting new game.');
            handleNewGame('VETERAN');
        }
    }, [clearPendingTimeouts, handleNewGame]);

    const handleResearch = useCallback((techId: TechId) => {
        setGameState(prev => {
            const next = (isWasmSimSynced() ? wasmStartResearch(prev, techId) : null)
                ?? startResearch(prev, techId);
            if (next !== prev) saveGame(next);
            return next;
        });
    }, []);

    const handleBanish = useCallback(() => {
        const prev = gameStateRef.current;
        const next = (isWasmSimSynced() ? wasmBanish(prev) : null)
            ?? banishDemons(prev);
        if (next === prev) return;
        gameStateRef.current = next;
        setGameState(next);
        saveGame(next);
        audioController.playResearch();
    }, []);

    const handleReinforce = useCallback(() => {
        const prev = gameStateRef.current;
        const next = reinforceWallsWithWood(prev);
        if (next === prev) return;
        gameStateRef.current = next;
        setGameState(next);
        syncStateToWasm(next);
        saveGame(next);
        audioController.playBuild();
    }, []);

    const handleIgnite = useCallback(() => {
        const prev = gameStateRef.current;
        const next = (isWasmSimSynced() ? wasmIgnite(prev) : null)
            ?? igniteCore(prev);
        if (next === prev) return;
        gameStateRef.current = next;
        setGameState(next);
        checkAndUnlockLoreForState(next);
        saveGame(next);
        audioController.playStart();
    }, []);

    const handleTurn = useCallback(() => {
        const prev = gameStateRef.current;
        if (prev.gameOver) return;
        audioController.playTurnEnd();

        const baseNext = (isWasmSimSynced() ? wasmProcessTurn(prev) : null)
            ?? processTurn(prev, undefined, prev.stance);

        // Miners also salvage Timber each turn to keep wood active as a fortification resource.
        const timberGain = prev.population.miners;
        const next: GameState =
            timberGain > 0
                ? {
                      ...baseNext,
                      resources: {
                          ...baseNext.resources,
                          wood: baseNext.resources.wood + timberGain,
                      },
                  }
                : baseNext;
        if (timberGain > 0) {
            syncStateToWasm(next);
        }

        gameStateRef.current = next;
        setGameState(next);
        checkAndUnlockLoreForState(next);

        if (next.victory) {
            audioController.playStart();
            recordRunScore(next);
            clearSave();
            setPendingEvent(null);
            scheduleTimeout(() => setScreen('VICTORY'), 2000);
        } else if (next.gameOver) {
            audioController.playDefeat();
            recordRunScore(next);
            clearSave();
            setPendingEvent(null);
            scheduleTimeout(() => setScreen('GAMEOVER'), 2000);
        } else {
            saveGame(next);
            if (!next.finalStand.active) {
                const evt = getEventForTurn(next.turn);
                if (evt) {
                    setPendingEvent(evt);
                }
            }
            if (next.wallHealth < prev.wallHealth) {
                scheduleTimeout(() => {
                    audioController.playAttack();
                    setIsShaking(true);
                    scheduleTimeout(() => setIsShaking(false), 500);
                }, 500);
            }
        }
    }, [scheduleTimeout]);

    const handleEventChoice = useCallback((choiceId: 'A' | 'B') => {
        if (!pendingEvent) return;
        const evt = pendingEvent;
        setPendingEvent(null);
        audioController.playClick();
        const prev = gameStateRef.current;
        const next = applyCycleEventChoice(prev, evt, choiceId);
        gameStateRef.current = next;
        setGameState(next);
        syncStateToWasm(next);
        saveGame(next);
    }, [pendingEvent]);

    const handleAllocate = useCallback((newPolicy: AllocationPolicy) => {
        const normalized = normalizeAllocation(newPolicy);
        const prev = gameStateRef.current;
        const wasmNext = isWasmSimSynced() ? wasmSetAllocation(prev, normalized) : null;
        const next = wasmNext ?? {
            ...prev,
            allocation: normalized,
            population: calculatePopulationBreakdown(prev.population.total, normalized),
        };
        gameStateRef.current = next;
        setGameState(next);
        saveGame(next);
    }, []);

    const handleStance = useCallback((stance: DefenseStance) => {
        const prev = gameStateRef.current;
        const wasmNext = isWasmSimSynced() ? wasmSetStance(prev, stance) : null;
        const next = wasmNext ?? { ...prev, stance };
        gameStateRef.current = next;
        setGameState(next);
        saveGame(next);
    }, []);

    const handleReturnToMenu = useCallback(() => {
        clearPendingTimeouts();
        setScreen('MENU');
    }, [clearPendingTimeouts]);

    useEffect(() => {
        switch (screen) {
            case 'MENU':
            case 'SETTINGS':
            case 'SCORES':
            case 'INFO':
                audioController.startMusic('MENU');
                break;
            case 'GAME':
                audioController.startMusic('GAME');
                break;
            case 'VICTORY':
                audioController.startMusic('VICTORY');
                break;
            case 'GAMEOVER':
                audioController.startMusic('DEFEAT');
                break;
        }
    }, [screen]);

    return (
        <div className="flex h-full w-full justify-center bg-[#07070c]">
            <div
                data-wasm-ready={wasmReady ? 'true' : 'false'}
                className={`flex flex-col h-full w-full bg-[#07070c] relative overflow-hidden md:max-w-[640px] md:border-x-2 md:border-[#3a3d56] md:shadow-[0_0_0_2px_#141422,0_0_0_4px_#07070c] ${isShaking ? 'shake' : ''}`}
            >
                {screen === 'MENU' && (
                    <MainMenu
                        onNewGame={handleNewGame}
                        onContinue={handleContinue}
                        onOpenInfo={() => setScreen('INFO')}
                        onOpenSettings={() => setScreen('SETTINGS')}
                        onOpenScores={() => setScreen('SCORES')}
                    />
                )}

                {screen === 'INFO' && <InfoScreen onBack={() => setScreen('MENU')} />}

                {screen === 'SETTINGS' && <SettingsScreen onBack={() => setScreen('MENU')} />}

                {screen === 'SCORES' && <ScoresScreen onBack={() => setScreen('MENU')} />}

                {screen === 'GAMEOVER' && (
                    <GameOverScreen
                        daysSurvived={gameState.turn}
                        reason={gameState.wallHealth <= 0 ? 'The Walls Have Fallen' : 'The Last Soul Has Faded'}
                        onRestart={handleReturnToMenu}
                    />
                )}

                {screen === 'VICTORY' && (
                    <VictoryScreen
                        daysSurvived={gameState.turn}
                        onRestart={handleReturnToMenu}
                    />
                )}

                {screen === 'GAME' && (
                    <Dashboard
                        state={gameState}
                        onAllocate={handleAllocate}
                        onNextTurn={handleTurn}
                        onSetStance={handleStance}
                        onResearch={handleResearch}
                        onIgnite={handleIgnite}
                        onBanish={handleBanish}
                        onReinforce={handleReinforce}
                        onMenu={handleReturnToMenu}
                    />
                )}

                {screen === 'GAME' && pendingEvent && (
                    <CycleEventModal
                        event={pendingEvent}
                        turn={gameState.turn}
                        wood={gameState.resources.wood}
                        onChoose={handleEventChoice}
                    />
                )}
            </div>
        </div>
    );
}

export default App;
