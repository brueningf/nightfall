import { useState, useEffect, useRef, useCallback } from 'react';
import './index.css';
import { Dashboard } from './components/Dashboard';
import { MainMenu } from './components/MainMenu';
import { InfoScreen } from './components/InfoScreen';
import { GameOverScreen } from './components/GameOverScreen';
import { VictoryScreen } from './components/VictoryScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { ScoresScreen } from './components/ScoresScreen';
import { createInitialState } from './engine/constants';
import type { AllocationPolicy, DefenseStance, Difficulty, GameState, TechId } from './engine/types';
import { processTurn, startResearch, banishDemons, igniteCore, normalizeAllocation } from './engine/engine';
import { audioController } from './engine/audio';
import { saveGame, loadGame, clearSave } from './engine/persistence';

type Screen = 'MENU' | 'GAME' | 'INFO' | 'GAMEOVER' | 'VICTORY' | 'SETTINGS' | 'SCORES';

function App() {
    const [screen, setScreen] = useState<Screen>('MENU');
    const [gameState, setGameState] = useState<GameState>(() => createInitialState('VETERAN'));
    const [isShaking, setIsShaking] = useState(false);

    const timeoutsRef = useRef<number[]>([]);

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
        return () => clearPendingTimeouts();
    }, [clearPendingTimeouts]);

    const handleNewGame = useCallback((difficulty: Difficulty) => {
        clearPendingTimeouts();
        const startState = createInitialState(difficulty);
        setGameState(startState);
        saveGame(startState);
        setScreen('GAME');
        audioController.playStart();
    }, [clearPendingTimeouts]);

    const handleContinue = useCallback(() => {
        clearPendingTimeouts();
        const saved = loadGame();
        if (saved) {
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
            const next = startResearch(prev, techId);
            if (next !== prev) saveGame(next);
            return next;
        });
    }, []);

    const handleBanish = useCallback(() => {
        setGameState(prev => {
            const next = banishDemons(prev);
            if (next !== prev) saveGame(next);
            return next;
        });
        audioController.playResearch();
    }, []);

    const handleIgnite = useCallback(() => {
        setGameState(prev => {
            const next = igniteCore(prev);
            if (next !== prev) saveGame(next);
            return next;
        });
        audioController.playStart();
        setScreen('GAME');
    }, []);

    const handleTurn = useCallback(() => {
        audioController.playTurnEnd();
        setGameState(prev => {
            const next = processTurn(prev, undefined, prev.stance);

            if (next.victory) {
                audioController.playStart();
                clearSave();
                scheduleTimeout(() => setScreen('VICTORY'), 2000);
            } else if (next.gameOver) {
                audioController.playDefeat();
                clearSave();
                scheduleTimeout(() => setScreen('GAMEOVER'), 2000);
            } else {
                saveGame(next);
            }

            if (next.wallHealth < prev.wallHealth) {
                scheduleTimeout(() => {
                    audioController.playAttack();
                    setIsShaking(true);
                    scheduleTimeout(() => setIsShaking(false), 500);
                }, 500);
            }
            return next;
        });
    }, [scheduleTimeout]);

    const handleAllocate = useCallback((newPolicy: AllocationPolicy) => {
        const normalized = normalizeAllocation(newPolicy);
        setGameState(prev => ({ ...prev, allocation: normalized }));
    }, []);

    const handleStance = useCallback((stance: DefenseStance) => {
        setGameState(prev => ({ ...prev, stance }));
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
        <div
            className={`flex flex-col h-full w-full bg-bg relative overflow-hidden md:max-w-[480px] md:mx-auto md:shadow-[0_0_40px_rgba(0,0,0,0.8)] md:border-x md:border-[#222] ${isShaking ? 'shake' : ''}`}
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
                    onMenu={handleReturnToMenu}
                />
            )}
        </div>
    );
}

export default App;
