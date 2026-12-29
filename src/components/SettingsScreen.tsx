import React, { useState } from 'react';
import { audioController } from '../engine/audio';

interface SettingsScreenProps {
    onBack: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onBack }) => {
    const [volume, setVolume] = useState(audioController.volume);
    const [music, setMusic] = useState(audioController.musicEnabled);
    const [sfx, setSfx] = useState(audioController.sfxEnabled);

    return (
        <div className="h-full w-full bg-[#07070c] text-[#e8eef5] flex flex-col">
            <header className="bg-[#141422] px-4 py-3 flex justify-between items-center border-b-2 border-[#3a3d56] shrink-0">
                <div className="flex items-center gap-2">
                    <span className="inline-block w-2.5 h-2.5 bg-[#8b9bb4]" aria-hidden="true" />
                    <h2 className="text-[#e8eef5] m-0 text-base tracking-[0.2em] font-bold uppercase pixel-text-shadow">
                        SETTINGS
                    </h2>
                </div>
                <button
                    type="button"
                    aria-label="Close settings"
                    className="pixel-btn w-8 h-8 flex items-center justify-center text-xs bg-[#232338] border-[#5a607a] text-[#8b9bb4] hover:bg-[#7a131c] hover:border-[#e03c28] hover:text-[#e8eef5]"
                    onClick={() => {
                        audioController.playClick();
                        onBack();
                    }}
                >
                    X
                </button>
            </header>

            <div className="p-4 text-xs flex-1 overflow-y-auto custom-scrollbar space-y-3">
                <div className="pixel-panel p-4">
                    <div className="flex justify-between items-center mb-3">
                        <label htmlFor="master-volume" className="font-bold text-[#e8eef5] uppercase tracking-[0.14em]">
                            Master Volume
                        </label>
                        <span className="bg-[#141422] border-2 border-[#3a3d56] px-2 py-0.5 font-bold text-[#33d6a6]">
                            {volume}%
                        </span>
                    </div>
                    <input
                        id="master-volume"
                        type="range"
                        min="0"
                        max="100"
                        value={volume}
                        onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            setVolume(val);
                            audioController.setVolume(val);
                        }}
                        className="pixel-range"
                    />
                </div>

                <div className="pixel-panel p-4 space-y-3">
                    <label
                        htmlFor="check-music"
                        className="flex items-center justify-between gap-3 cursor-pointer select-none"
                    >
                        <span className="font-bold uppercase tracking-[0.14em] text-[#e8eef5]">Ambient Music</span>
                        <input
                            type="checkbox"
                            checked={music}
                            onChange={(e) => {
                                setMusic(e.target.checked);
                                audioController.setMusicEnabled(e.target.checked);
                            }}
                            id="check-music"
                            className="pixel-checkbox"
                        />
                    </label>

                    <div className="border-t-2 border-[#141422]" />

                    <label
                        htmlFor="check-sfx"
                        className="flex items-center justify-between gap-3 cursor-pointer select-none"
                    >
                        <span className="font-bold uppercase tracking-[0.14em] text-[#e8eef5]">Sound Effects</span>
                        <input
                            type="checkbox"
                            checked={sfx}
                            onChange={(e) => {
                                setSfx(e.target.checked);
                                audioController.setSfxEnabled(e.target.checked);
                            }}
                            id="check-sfx"
                            className="pixel-checkbox"
                        />
                    </label>
                </div>

                <div className="pixel-panel-dark p-3 text-[#8b9bb4] text-[10px] uppercase tracking-[0.12em]">
                    NOTE: Audio synth runs locally in browser Web Audio API.
                </div>
            </div>
        </div>
    );
};
