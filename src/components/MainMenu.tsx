import React, { useState, useEffect } from 'react';
import { hasSaveGame } from '../engine/persistence';
import { DIFFICULTIES } from '../engine/types';
import type { Difficulty } from '../engine/types';
import { audioController } from '../engine/audio';
import { PixelCanvas } from './PixelCanvas';

interface BeforeInstallPromptEvent extends Event {
    readonly platforms: readonly string[];
    readonly userChoice: Promise<{ readonly outcome: 'accepted' | 'dismissed'; readonly platform: string }>;
    prompt(): Promise<void>;
}

interface MainMenuProps {
    onNewGame: (difficulty: Difficulty) => void;
    onContinue: () => void;
    onOpenInfo: () => void;
    onOpenSettings: () => void;
    onOpenScores: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
    onNewGame,
    onContinue,
    onOpenInfo,
    onOpenSettings,
    onOpenScores,
}) => {
    const canContinue = hasSaveGame();
    const [selectedDiff, setSelectedDiff] = useState<Difficulty>('VETERAN');
    const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

    useEffect(() => {
        const handler = (event: Event) => {
            event.preventDefault();
            setInstallPrompt(event as BeforeInstallPromptEvent);
        };
        window.addEventListener('beforeinstallprompt', handler);
        return () => window.removeEventListener('beforeinstallprompt', handler);
    }, []);

    const handleInstall = () => {
        if (!installPrompt) return;
        installPrompt
            .prompt()
            .then(() => installPrompt.userChoice)
            .catch(() => {
                // Prompt dismissal or browser cancellation is non-fatal.
            })
            .finally(() => {
                setInstallPrompt(null);
            });
    };

    return (
        <div className="relative flex flex-col justify-between items-center h-full w-full text-center overflow-y-auto bg-[#07070c] p-5 custom-scrollbar">
            {/* Live animated pixel-art background */}
            <PixelCanvas
                mode="menu"
                className="absolute inset-0 w-full h-full object-cover pixel-art pointer-events-none"
            />
            <div className="absolute inset-0 bg-[#07070c]/55 pointer-events-none" />
            <div className="absolute inset-0 pixel-scanlines pointer-events-none" />

            {/* Top spacer / badge */}
            <div className="relative z-10 w-full flex justify-between items-center">
                <span className="bg-[#141422] border-2 border-[#3a3d56] px-2 py-0.5 text-[10px] font-bold tracking-[0.15em] text-[#33d6a6]">
                    SYS:READY
                </span>
                <span className="bg-[#141422] border-2 border-[#3a3d56] px-2 py-0.5 text-[10px] font-bold tracking-[0.15em] text-[#ffd94a]">
                    16-COL
                </span>
            </div>

            {/* Center title + menu panel */}
            <div className="relative z-10 flex flex-col items-center w-full max-w-[300px] my-auto py-4">
                <div className="pixel-panel-dark px-5 py-3 mb-4 w-full border-[#5a607a]">
                    <div className="flex items-center justify-center gap-2 mb-1">
                        <span className="inline-block w-2 h-2 bg-[#ffd94a]" aria-hidden="true" />
                        <span className="inline-block w-2 h-2 bg-[#f48c25]" aria-hidden="true" />
                        <span className="inline-block w-2 h-2 bg-[#cc33aa]" aria-hidden="true" />
                    </div>
                    <h1 className="text-[clamp(1.7rem,8vw,2.35rem)] font-bold text-[#e8eef5] tracking-[0.22em] leading-none pixel-text-shadow m-0">
                        NIGHTFALL
                    </h1>
                    <p className="text-[#ffd94a] text-[10px] font-bold uppercase tracking-[0.24em] mt-2 m-0">
                        The Last Bastion
                    </p>
                </div>

                {installPrompt && (
                    <button
                        type="button"
                        onClick={handleInstall}
                        className="pixel-btn mb-3 py-1.5 px-3 text-[10px] bg-[#141422] border-[#33d6a6] text-[#33d6a6] flex items-center gap-2 hover:bg-[#1e6b4f] hover:text-[#e8eef5]"
                    >
                        <svg width="12" height="12" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
                            <rect x="3" y="1" width="2" height="4" fill="currentColor" />
                            <rect x="2" y="4" width="4" height="1" fill="currentColor" />
                            <rect x="3" y="5" width="2" height="1" fill="currentColor" />
                            <rect x="1" y="6" width="6" height="1" fill="currentColor" />
                        </svg>
                        INSTALL APP
                    </button>
                )}

                <div className="flex flex-col gap-2.5 w-full">
                    {canContinue && (
                        <button
                            type="button"
                            className="pixel-btn py-2.5 px-4 text-xs bg-[#232338] border-[#33d6a6] text-[#33d6a6] hover:bg-[#3a3d56] hover:text-[#e8eef5] flex items-center justify-center gap-2.5 w-full"
                            onClick={() => {
                                audioController.playClick();
                                onContinue();
                            }}
                        >
                            <svg width="10" height="10" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
                                <rect x="1" y="1" width="2" height="6" fill="currentColor" />
                                <rect x="3" y="2" width="2" height="4" fill="currentColor" />
                                <rect x="5" y="3" width="2" height="2" fill="currentColor" />
                            </svg>
                            CONTINUE
                        </button>
                    )}

                    <div className="pixel-panel p-2.5 w-full">
                        <div className="text-[#8b9bb4] text-[10px] font-bold mb-2 uppercase tracking-[0.18em]">
                            Difficulty
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                            {DIFFICULTIES.map(diff => {
                                const isSelected = selectedDiff === diff;
                                return (
                                    <button
                                        key={diff}
                                        type="button"
                                        aria-pressed={isSelected}
                                        className={`py-1.5 px-1 text-[10px] font-bold uppercase tracking-wider border-2 rounded-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#ffd94a] ${
                                            isSelected
                                                ? 'bg-[#33d6a6] text-[#07070c] border-[#e8eef5]'
                                                : 'bg-[#141422] text-[#8b9bb4] border-[#3a3d56] hover:bg-[#3a3d56] hover:text-[#e8eef5]'
                                        }`}
                                        onClick={() => {
                                            audioController.playClick();
                                            setSelectedDiff(diff);
                                        }}
                                    >
                                        {diff}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <button
                        type="button"
                        className="pixel-btn py-3 px-4 text-xs bg-[#1e6b4f] border-[#33d6a6] text-[#e8eef5] hover:bg-[#33d6a6] hover:text-[#07070c] flex items-center justify-center gap-2.5 w-full"
                        onClick={() => {
                            audioController.playClick();
                            onNewGame(selectedDiff);
                        }}
                    >
                        <svg width="12" height="12" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
                            <rect x="3" y="0" width="2" height="2" fill="currentColor" />
                            <rect x="2" y="2" width="4" height="3" fill="currentColor" />
                            <rect x="1" y="5" width="2" height="2" fill="currentColor" />
                            <rect x="5" y="5" width="2" height="2" fill="currentColor" />
                            <rect x="3" y="5" width="2" height="2" fill="#ffd94a" />
                        </svg>
                        NEW GAME
                    </button>

                    <div className="grid grid-cols-2 gap-2 w-full">
                        <button
                            type="button"
                            className="pixel-btn py-2 px-2 text-[10px] bg-[#232338] border-[#5a607a] text-[#e8eef5] hover:bg-[#3a3d56] hover:border-[#8b9bb4] flex items-center justify-center gap-2"
                            onClick={() => {
                                audioController.playClick();
                                onOpenInfo();
                            }}
                        >
                            <svg width="10" height="10" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
                                <rect x="1" y="1" width="6" height="6" fill="currentColor" />
                                <rect x="3" y="2" width="2" height="1" fill="#07070c" />
                                <rect x="3" y="4" width="2" height="2" fill="#07070c" />
                            </svg>
                            ARCHIVES
                        </button>

                        <button
                            type="button"
                            className="pixel-btn py-2 px-2 text-[10px] bg-[#232338] border-[#5a607a] text-[#ffd94a] hover:bg-[#3a3d56] hover:border-[#ffd94a] flex items-center justify-center gap-2"
                            onClick={() => {
                                audioController.playClick();
                                onOpenScores();
                            }}
                        >
                            <svg width="10" height="10" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
                                <rect x="2" y="1" width="4" height="3" fill="currentColor" />
                                <rect x="1" y="1" width="1" height="2" fill="currentColor" />
                                <rect x="6" y="1" width="1" height="2" fill="currentColor" />
                                <rect x="3" y="4" width="2" height="2" fill="currentColor" />
                                <rect x="2" y="6" width="4" height="1" fill="currentColor" />
                            </svg>
                            SCORES
                        </button>
                    </div>

                    <button
                        type="button"
                        className="pixel-btn py-2 px-2 text-[10px] bg-[#232338] border-[#5a607a] text-[#8b9bb4] hover:bg-[#3a3d56] hover:text-[#e8eef5] flex items-center justify-center gap-2 w-full"
                        onClick={() => {
                            audioController.playClick();
                            onOpenSettings();
                        }}
                    >
                        <svg width="10" height="10" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
                            <rect x="3" y="0" width="2" height="8" fill="currentColor" />
                            <rect x="0" y="3" width="8" height="2" fill="currentColor" />
                            <rect x="1" y="1" width="6" height="6" fill="currentColor" />
                            <rect x="3" y="3" width="2" height="2" fill="#232338" />
                        </svg>
                        SETTINGS
                    </button>
                </div>
            </div>

            {/* Footer badge */}
            <div className="relative z-10 w-full flex justify-end">
                <span className="bg-[#141422] border-2 border-[#3a3d56] px-2 py-0.5 text-[10px] font-bold tracking-[0.14em] text-[#8b9bb4]">
                    v1.0 WASM
                </span>
            </div>
        </div>
    );
};
