import React, { useState } from 'react';
import { audioController } from '../engine/audio';
import type { AudioPack, MusicTrack } from '../engine/audio';
import { PixelIcon } from './PixelIcons';

interface SettingsScreenProps {
    onBack: () => void;
}

const TRACKS: readonly { id: MusicTrack; label: string }[] = [
    { id: 'MENU', label: 'MENU' },
    { id: 'GAME', label: 'GAME' },
    { id: 'VICTORY', label: 'WIN' },
    { id: 'DEFEAT', label: 'FALL' },
];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onBack }) => {
    const [volume, setVolume] = useState(audioController.volume);
    const [music, setMusic] = useState(audioController.musicEnabled);
    const [sfx, setSfx] = useState(audioController.sfxEnabled);
    const [pack, setPack] = useState<AudioPack>(audioController.audioPack);

    const handlePackChange = (next: AudioPack) => {
        setPack(next);
        audioController.setAudioPack(next);
        audioController.playClick(next);
    };

    const handlePreviewMusic = (track: MusicTrack) => {
        if (!music) {
            setMusic(true);
            audioController.setMusicEnabled(true);
        }
        audioController.previewTrack(pack, track);
    };

    return (
        <div className="h-full w-full bg-[#07070c] text-[#e8eef5] flex flex-col font-mono">
            <header className="bg-[#141422] px-3 py-2 flex justify-between items-center border-b-2 border-[#3a3d56] shrink-0">
                <div className="flex items-center gap-2">
                    <PixelIcon name="sound" size={14} color="#33d6a6" />
                    <h2 className="text-[#e8eef5] m-0 text-sm tracking-[0.2em] font-bold uppercase pixel-text-shadow">
                        SETTINGS
                    </h2>
                </div>
                <button
                    type="button"
                    aria-label="Close settings"
                    className="pixel-btn w-7 h-7 flex items-center justify-center text-xs bg-[#232338] border-[#5a607a] text-[#8b9bb4] hover:bg-[#7a131c] hover:border-[#e03c28] hover:text-[#e8eef5]"
                    onClick={() => {
                        audioController.playClick();
                        onBack();
                    }}
                >
                    X
                </button>
            </header>

            <div className="p-3 text-xs flex-1 overflow-y-auto custom-scrollbar space-y-2.5">
                {/* Audio Pack Switcher (Classic default vs Synth preview) */}
                <div className="pixel-panel p-3 space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="font-bold text-[#e8eef5] uppercase tracking-[0.12em] flex items-center gap-1.5 text-[0.7rem]">
                            <PixelIcon name="music" size={12} color="#ffd94a" />
                            Audio Bank
                        </span>
                        <span className="text-[0.58rem] text-[#8b9bb4] uppercase">
                            {pack === 'CLASSIC' ? 'DEFAULT MP3' : 'NEW SYNTH'}
                        </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                        <button
                            type="button"
                            onClick={() => handlePackChange('CLASSIC')}
                            className={`py-2 px-2 border-2 text-[0.65rem] font-bold uppercase tracking-wider cursor-pointer ${
                                pack === 'CLASSIC'
                                    ? 'bg-[#33d6a6] text-[#07070c] border-[#e8eef5]'
                                    : 'bg-[#141422] text-[#8b9bb4] border-[#3a3d56] hover:text-[#e8eef5]'
                            }`}
                        >
                            Classic (Default)
                        </button>
                        <button
                            type="button"
                            onClick={() => handlePackChange('SYNTH')}
                            className={`py-2 px-2 border-2 text-[0.65rem] font-bold uppercase tracking-wider cursor-pointer ${
                                pack === 'SYNTH'
                                    ? 'bg-[#ffd94a] text-[#07070c] border-[#e8eef5]'
                                    : 'bg-[#141422] text-[#8b9bb4] border-[#3a3d56] hover:text-[#e8eef5]'
                            }`}
                        >
                            Synth (Preview)
                        </button>
                    </div>

                    <div className="pt-1 border-t border-[#232338] space-y-1.5">
                        <div className="text-[0.58rem] text-[#8b9bb4] uppercase tracking-wider">
                            Audition Music ({pack}):
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                            {TRACKS.map(t => (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => handlePreviewMusic(t.id)}
                                    className="py-1 px-1 bg-[#07070c] border border-[#3a3d56] text-[0.6rem] text-[#e8eef5] font-bold uppercase cursor-pointer hover:border-[#33d6a6] hover:text-[#33d6a6]"
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        <div className="text-[0.58rem] text-[#8b9bb4] uppercase tracking-wider pt-1">
                            Audition SFX ({pack}):
                        </div>
                        <div className="grid grid-cols-5 gap-1">
                            <button
                                type="button"
                                onClick={() => audioController.playClick(pack)}
                                className="py-1 bg-[#07070c] border border-[#3a3d56] text-[0.55rem] text-[#e8eef5] font-bold uppercase cursor-pointer hover:border-[#ffd94a]"
                            >
                                CLK
                            </button>
                            <button
                                type="button"
                                onClick={() => audioController.playTurnEnd(pack)}
                                className="py-1 bg-[#07070c] border border-[#3a3d56] text-[0.55rem] text-[#e8eef5] font-bold uppercase cursor-pointer hover:border-[#ffd94a]"
                            >
                                TRN
                            </button>
                            <button
                                type="button"
                                onClick={() => audioController.playBuild(pack)}
                                className="py-1 bg-[#07070c] border border-[#3a3d56] text-[0.55rem] text-[#e8eef5] font-bold uppercase cursor-pointer hover:border-[#ffd94a]"
                            >
                                BLD
                            </button>
                            <button
                                type="button"
                                onClick={() => audioController.playResearch(pack)}
                                className="py-1 bg-[#07070c] border border-[#3a3d56] text-[0.55rem] text-[#e8eef5] font-bold uppercase cursor-pointer hover:border-[#ffd94a]"
                            >
                                TEC
                            </button>
                            <button
                                type="button"
                                onClick={() => audioController.playAttack(pack)}
                                className="py-1 bg-[#07070c] border border-[#3a3d56] text-[0.55rem] text-[#e03c28] font-bold uppercase cursor-pointer hover:border-[#e03c28]"
                            >
                                HIT
                            </button>
                        </div>
                    </div>
                </div>

                {/* Master Volume */}
                <div className="pixel-panel p-3">
                    <div className="flex justify-between items-center mb-2">
                        <label htmlFor="master-volume" className="font-bold text-[#e8eef5] uppercase tracking-[0.12em] text-[0.7rem]">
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

                {/* Toggles */}
                <div className="pixel-panel p-3 space-y-2.5">
                    <label
                        htmlFor="check-music"
                        className="flex items-center justify-between gap-3 cursor-pointer select-none"
                    >
                        <span className="font-bold uppercase tracking-[0.12em] text-[#e8eef5] text-[0.7rem]">Ambient Music</span>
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

                    <div className="border-t border-[#232338]" />

                    <label
                        htmlFor="check-sfx"
                        className="flex items-center justify-between gap-3 cursor-pointer select-none"
                    >
                        <span className="font-bold uppercase tracking-[0.12em] text-[#e8eef5] text-[0.7rem]">Sound Effects</span>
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

                <div className="pixel-panel-dark p-2.5 text-[#8b9bb4] text-[0.58rem] uppercase tracking-[0.1em] leading-relaxed">
                    Classic MP3 tracks remain the default. Switch to Synth above to preview the new procedural dark-synth bank before committing.
                </div>
            </div>
        </div>
    );
};
