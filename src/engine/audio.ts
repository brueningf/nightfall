export type MusicTrack = 'MENU' | 'GAME' | 'VICTORY' | 'DEFEAT';
export type AudioPack = 'CLASSIC' | 'SYNTH';

interface WebkitWindow extends Window {
    webkitAudioContext?: typeof AudioContext;
}

const MUSIC_FILES: Readonly<Record<MusicTrack, string>> = {
    MENU: '/game_music_main.mp3',
    GAME: '/game_music_1.mp3',
    VICTORY: '/game_music_calm.mp3',
    DEFEAT: '/game_music_calm.mp3',
};

function readStorage(key: string): string | null {
    try {
        return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
    } catch {
        return null;
    }
}

function writeStorage(key: string, value: string): void {
    try {
        if (typeof window !== 'undefined') {
            window.localStorage.setItem(key, value);
        }
    } catch {
        // Ignore storage quota or privacy-mode errors.
    }
}

function clampVolume(vol: number): number {
    if (!Number.isFinite(vol)) return 50;
    return Math.min(100, Math.max(0, Math.round(vol)));
}

/**
 * Dual-pack Audio Controller:
 * - CLASSIC (default): Original MP3 soundtrack + original SFX.
 * - SYNTH (preview): Procedural dark chiptune/synth soundtrack + crisp pixel SFX.
 */
class AudioController {
    private ctx: AudioContext | null = null;
    private masterGain: GainNode | null = null;
    private musicGain: GainNode | null = null;
    private sfxGain: GainNode | null = null;

    // Classic File-Based Track Management
    private currentAudio: HTMLAudioElement | null = null;
    private currentSource: MediaElementAudioSourceNode | null = null;
    private currentTrack: MusicTrack | null = null;

    // Synth Sequencer Management
    private synthInterval: number | null = null;
    private synthStep = 0;

    // Effects
    private delayNode: DelayNode | null = null;
    private feedbackNode: GainNode | null = null;

    // Settings
    public musicEnabled = true;
    public sfxEnabled = true;
    public volume = 50;
    public audioPack: AudioPack = 'CLASSIC';

    constructor() {
        this.loadSettings();

        if (typeof window === 'undefined') return;

        try {
            const audioWindow = window as WebkitWindow;
            const CtxClass = window.AudioContext ?? audioWindow.webkitAudioContext;
            if (!CtxClass) return;
            this.ctx = new CtxClass();
        } catch (err) {
            console.error('Web Audio API not supported', err);
            return;
        }

        // Master Chain
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.4;
        this.masterGain.connect(this.ctx.destination);

        // SFX Bus (with Delay)
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.4;
        this.sfxGain.connect(this.masterGain);

        // Music Bus (Clean)
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.3;
        this.musicGain.connect(this.masterGain);

        // Delay Chain
        this.delayNode = this.ctx.createDelay();
        this.delayNode.delayTime.value = 0.35;
        this.feedbackNode = this.ctx.createGain();
        this.feedbackNode.gain.value = 0.28;

        this.delayNode.connect(this.feedbackNode);
        this.feedbackNode.connect(this.delayNode);
        this.delayNode.connect(this.masterGain);

        this.applySettings();
    }

    private loadSettings(): void {
        const savedMusic = readStorage('nightfall_music');
        const savedSfx = readStorage('nightfall_sfx');
        const savedVol = readStorage('nightfall_volume');
        const savedPack = readStorage('nightfall_audio_pack');

        if (savedMusic !== null) this.musicEnabled = savedMusic === 'true';
        if (savedSfx !== null) this.sfxEnabled = savedSfx === 'true';
        if (savedVol !== null) {
            this.volume = clampVolume(Number.parseInt(savedVol, 10));
        }
        if (savedPack === 'CLASSIC' || savedPack === 'SYNTH') {
            this.audioPack = savedPack;
        }
    }

    public setAudioPack(pack: AudioPack): void {
        if (this.audioPack === pack) return;
        this.audioPack = pack;
        writeStorage('nightfall_audio_pack', pack);
        if (this.currentTrack) {
            const track = this.currentTrack;
            this.currentTrack = null;
            this.startMusic(track);
        }
    }

    public setMusicEnabled(enabled: boolean): void {
        this.musicEnabled = enabled;
        writeStorage('nightfall_music', String(enabled));
        this.applySettings();

        if (enabled) {
            if (this.currentTrack) {
                const track = this.currentTrack;
                this.currentTrack = null;
                this.startMusic(track);
            }
        } else {
            this.stopMusic();
        }
    }

    public setSfxEnabled(enabled: boolean): void {
        this.sfxEnabled = enabled;
        writeStorage('nightfall_sfx', String(enabled));
        this.applySettings();
    }

    public setVolume(vol: number): void {
        this.volume = clampVolume(vol);
        writeStorage('nightfall_volume', String(this.volume));
        this.applySettings();
    }

    private applySettings(): void {
        if (!this.masterGain || !this.musicGain || !this.sfxGain) return;

        const now = this.ctx?.currentTime ?? 0;
        this.masterGain.gain.setValueAtTime(this.volume / 100, now);
        this.musicGain.gain.setValueAtTime(this.musicEnabled ? 0.3 : 0, now);
        this.sfxGain.gain.setValueAtTime(this.sfxEnabled ? 0.4 : 0, now);
    }

    public resume(): void {
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx
                .resume()
                .then(() => {
                    if (this.currentTrack) {
                        if (this.audioPack === 'CLASSIC' && (!this.currentAudio || this.currentAudio.paused)) {
                            const track = this.currentTrack;
                            this.currentTrack = null;
                            this.startMusic(track);
                        } else if (this.audioPack === 'SYNTH' && this.synthInterval === null) {
                            const track = this.currentTrack;
                            this.currentTrack = null;
                            this.startMusic(track);
                        }
                    }
                })
                .catch(() => {
                    // Browser may still reject resume until a direct gesture.
                });
        }
    }

    private ensureContext(): void {
        this.resume();
    }

    private playOscillator(
        freq: number,
        type: OscillatorType,
        startTime: number,
        duration: number,
        vol: number,
        useDelay = false,
        dest: GainNode | null = this.sfxGain,
    ): void {
        if (!this.ctx || !dest) return;
        if (dest === this.sfxGain && !this.sfxEnabled) return;
        if (dest === this.musicGain && !this.musicEnabled) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, startTime);

        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(vol, startTime + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

        osc.connect(gain);
        gain.connect(dest);

        if (useDelay && this.delayNode) {
            const delaySend = this.ctx.createGain();
            delaySend.gain.value = dest === this.musicGain ? 0.25 : 0.4;
            gain.connect(delaySend);
            delaySend.connect(this.delayNode);
        }

        osc.start(startTime);
        osc.stop(startTime + duration + 0.02);
    }

    private playNoise(duration: number, vol: number, filterFreq = 600, dest: GainNode | null = this.sfxGain): void {
        if (!this.ctx || !dest) return;
        if (dest === this.sfxGain && !this.sfxEnabled) return;

        const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = filterFreq;

        gain.gain.setValueAtTime(vol, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        noise.start();
    }

    public playClick(packOverride?: AudioPack): void {
        this.resume();
        if (!this.ctx) return;
        const pack = packOverride ?? this.audioPack;
        if (pack === 'SYNTH') {
            const t = this.ctx.currentTime;
            this.playOscillator(660, 'square', t, 0.035, 0.11);
            this.playOscillator(880, 'square', t + 0.02, 0.025, 0.07);
            return;
        }
        this.playOscillator(1500, 'sine', this.ctx.currentTime, 0.05, 0.1);
    }

    public playTurnEnd(packOverride?: AudioPack): void {
        this.resume();
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const pack = packOverride ?? this.audioPack;
        if (pack === 'SYNTH') {
            // Bastion brass-like low fifth chime
            this.playOscillator(110, 'sawtooth', t, 0.45, 0.14, true);
            this.playOscillator(164.81, 'triangle', t + 0.06, 0.45, 0.16, true);
            this.playOscillator(220, 'square', t + 0.12, 0.25, 0.06, true);
            return;
        }
        this.playOscillator(329.63, 'triangle', t, 0.5, 0.1, true);
        this.playOscillator(493.88, 'triangle', t + 0.1, 0.5, 0.1, true);
    }

    public playAttack(packOverride?: AudioPack): void {
        this.ensureContext();
        if (!this.ctx) return;
        const pack = packOverride ?? this.audioPack;
        if (pack === 'SYNTH') {
            const t = this.ctx.currentTime;
            this.playNoise(0.35, 0.55, 900);
            this.playOscillator(92, 'sawtooth', t, 0.18, 0.35);
            this.playOscillator(46, 'square', t + 0.05, 0.35, 0.28);
            return;
        }
        this.playNoise(0.3, 0.6);
        this.playOscillator(55, 'sawtooth', this.ctx.currentTime, 0.4, 0.4);
    }

    public playBuild(packOverride?: AudioPack): void {
        this.ensureContext();
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const pack = packOverride ?? this.audioPack;
        if (pack === 'SYNTH') {
            this.playNoise(0.06, 0.25, 1800);
            this.playOscillator(196, 'square', t, 0.06, 0.18);
            this.playOscillator(293.66, 'square', t + 0.08, 0.09, 0.16);
            return;
        }
        this.playOscillator(220, 'square', t, 0.05, 0.2);
        this.playOscillator(220, 'square', t + 0.1, 0.05, 0.2);
    }

    public playResearch(packOverride?: AudioPack): void {
        this.ensureContext();
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const pack = packOverride ?? this.audioPack;
        if (pack === 'SYNTH') {
            const notes = [293.66, 349.23, 440, 587.33]; // D minor crystalline arpeggio
            notes.forEach((freq, i) => {
                this.playOscillator(freq, 'square', t + i * 0.075, 0.18, 0.09, true);
            });
            return;
        }
        const notes = [60, 64, 67, 72].map(n => 440 * Math.pow(2, (n - 69) / 12));
        notes.forEach((freq, i) => {
            this.playOscillator(freq, 'sine', t + i * 0.1, 0.3, 0.1, true);
        });
    }

    public playStart(packOverride?: AudioPack): void {
        this.ensureContext();
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const pack = packOverride ?? this.audioPack;
        if (pack === 'SYNTH') {
            this.playOscillator(73.42, 'sawtooth', t, 1.4, 0.2, true);
            this.playOscillator(146.83, 'triangle', t + 0.2, 1.2, 0.15, true);
            this.playOscillator(220, 'square', t + 0.4, 0.6, 0.06, true);
            return;
        }
        this.playOscillator(55, 'sawtooth', t, 3.0, 0.3, true);
        this.playOscillator(110, 'sine', t + 0.5, 2.0, 0.2, true);
    }

    public playDefeat(packOverride?: AudioPack): void {
        this.ensureContext();
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const pack = packOverride ?? this.audioPack;
        if (pack === 'SYNTH') {
            const notes = [196, 174.61, 146.83, 110];
            notes.forEach((freq, i) => {
                this.playOscillator(freq, 'triangle', t + i * 0.28, 0.65, 0.22, true);
            });
            return;
        }
        this.playOscillator(55, 'sawtooth', t, 3.0, 0.4);
        this.playOscillator(82.41, 'sawtooth', t + 0.1, 3.0, 0.3);
    }

    public stopMusic(): void {
        if (this.synthInterval !== null) {
            window.clearInterval(this.synthInterval);
            this.synthInterval = null;
        }
        if (this.currentSource) {
            try {
                this.currentSource.disconnect();
            } catch {
                // Already disconnected.
            }
            this.currentSource = null;
        }
        if (this.currentAudio) {
            this.currentAudio.pause();
            this.currentAudio.currentTime = 0;
            this.currentAudio = null;
        }
    }

    private startSynthLoop(track: MusicTrack): void {
        if (!this.ctx || !this.musicGain || !this.musicEnabled) return;
        if (this.ctx.state !== 'running') return;
        this.synthStep = 0;

        // D minor / dark sci-fantasy step patterns (frequencies in Hz)
        const patterns: Record<MusicTrack, { bpmMs: number; bass: number[]; arp: number[]; padWave: OscillatorType }> = {
            MENU: {
                bpmMs: 420,
                bass: [73.42, 0, 73.42, 0, 58.27, 0, 65.41, 0],
                arp: [293.66, 0, 349.23, 440, 0, 261.63, 0, 329.63],
                padWave: 'triangle',
            },
            GAME: {
                bpmMs: 280,
                bass: [73.42, 73.42, 0, 73.42, 58.27, 0, 65.41, 65.41, 55.0, 0, 73.42, 0, 65.41, 0, 55.0, 0],
                arp: [293.66, 0, 440, 0, 349.23, 0, 329.63, 293.66, 261.63, 0, 349.23, 0, 293.66, 220, 0, 0],
                padWave: 'square',
            },
            VICTORY: {
                bpmMs: 360,
                bass: [110, 0, 146.83, 0, 164.81, 0, 146.83, 0],
                arp: [440, 554.37, 659.25, 880, 659.25, 554.37, 440, 0],
                padWave: 'triangle',
            },
            DEFEAT: {
                bpmMs: 560,
                bass: [73.42, 0, 65.41, 0, 58.27, 0, 55.0, 0],
                arp: [293.66, 0, 261.63, 0, 233.08, 0, 220, 0],
                padWave: 'triangle',
            },
        };

        const p = patterns[track];
        const playStep = () => {
            if (!this.ctx || !this.musicGain || !this.musicEnabled) return;
            const now = this.ctx.currentTime;
            const bassFreq = p.bass[this.synthStep % p.bass.length] ?? 0;
            const arpFreq = p.arp[this.synthStep % p.arp.length] ?? 0;

            if (bassFreq > 0) {
                this.playOscillator(bassFreq, 'sawtooth', now, p.bpmMs / 1000 * 0.85, 0.12, false, this.musicGain);
            }
            if (arpFreq > 0) {
                this.playOscillator(arpFreq, p.padWave, now, p.bpmMs / 1000 * 0.65, 0.045, true, this.musicGain);
            }
            if (track === 'GAME' && this.synthStep % 4 === 2) {
                this.playNoise(0.04, 0.04, 1400, this.musicGain);
            }
            this.synthStep = (this.synthStep + 1) % 64;
        };

        playStep();
        this.synthInterval = window.setInterval(playStep, p.bpmMs);
    }

    public startMusic(track: MusicTrack): void {
        if (!this.musicEnabled) {
            this.currentTrack = track;
            return;
        }
        if (this.currentTrack === track) {
            if (this.audioPack === 'CLASSIC' && this.currentAudio && !this.currentAudio.paused) return;
            if (this.audioPack === 'SYNTH' && this.synthInterval !== null) return;
        }

        this.stopMusic();
        this.currentTrack = track;

        if (!this.ctx || !this.musicGain) return;

        if (this.audioPack === 'SYNTH') {
            this.startSynthLoop(track);
            return;
        }

        const filename = MUSIC_FILES[track];
        if (!filename) return;

        const audio = new Audio(filename);
        audio.loop = true;
        audio.volume = 1.0;
        this.currentAudio = audio;

        try {
            const source = this.ctx.createMediaElementSource(audio);
            source.connect(this.musicGain);
            this.currentSource = source;
        } catch {
            // Media element source creation can fail if unsupported.
        }

        audio.play().catch(() => {
            // Expected before first user interaction; handled by resume().
        });
    }

    public previewTrack(pack: AudioPack, track: MusicTrack): void {
        this.ensureContext();
        this.audioPack = pack;
        writeStorage('nightfall_audio_pack', pack);
        this.musicEnabled = true;
        writeStorage('nightfall_music', 'true');
        this.applySettings();
        this.currentTrack = null;
        this.startMusic(track);
    }
}

export const audioController = new AudioController();
