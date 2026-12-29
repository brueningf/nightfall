type MusicTrack = 'MENU' | 'GAME' | 'VICTORY' | 'DEFEAT';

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
 * Enhanced Audio Controller with File-Based Music & Generative SFX.
 */
class AudioController {
    private ctx: AudioContext | null = null;
    private masterGain: GainNode | null = null;
    private musicGain: GainNode | null = null;
    private sfxGain: GainNode | null = null;

    // Track Management
    private currentAudio: HTMLAudioElement | null = null;
    private currentSource: MediaElementAudioSourceNode | null = null;
    private currentTrack: MusicTrack | null = null;

    // Effects
    private delayNode: DelayNode | null = null;
    private feedbackNode: GainNode | null = null;

    // Settings
    public musicEnabled = true;
    public sfxEnabled = true;
    public volume = 50;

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

        // Delay Chain (Dub Effect for SFX)
        this.delayNode = this.ctx.createDelay();
        this.delayNode.delayTime.value = 0.4;
        this.feedbackNode = this.ctx.createGain();
        this.feedbackNode.gain.value = 0.3;

        this.delayNode.connect(this.feedbackNode);
        this.feedbackNode.connect(this.delayNode);
        this.delayNode.connect(this.masterGain);

        this.applySettings();
    }

    private loadSettings(): void {
        const savedMusic = readStorage('nightfall_music');
        const savedSfx = readStorage('nightfall_sfx');
        const savedVol = readStorage('nightfall_volume');

        if (savedMusic !== null) this.musicEnabled = savedMusic === 'true';
        if (savedSfx !== null) this.sfxEnabled = savedSfx === 'true';
        if (savedVol !== null) {
            const parsed = Number.parseInt(savedVol, 10);
            this.volume = clampVolume(parsed);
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
                    if (this.currentTrack && (!this.currentAudio || this.currentAudio.paused)) {
                        const track = this.currentTrack;
                        this.currentTrack = null;
                        this.startMusic(track);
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
    ): void {
        if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, startTime);

        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(vol, startTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

        osc.connect(gain);
        gain.connect(this.sfxGain);

        if (useDelay && this.delayNode) {
            const delaySend = this.ctx.createGain();
            delaySend.gain.value = 0.4;
            gain.connect(delaySend);
            delaySend.connect(this.delayNode);
        }

        osc.start(startTime);
        osc.stop(startTime + duration);
    }

    private playNoise(duration: number, vol: number): void {
        if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;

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
        filter.frequency.value = 600;

        gain.gain.setValueAtTime(vol, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        noise.start();
    }

    public playClick(): void {
        this.resume();
        if (!this.ctx) return;
        this.playOscillator(1500, 'sine', this.ctx.currentTime, 0.05, 0.1);
    }

    public playTurnEnd(): void {
        this.resume();
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        this.playOscillator(329.63, 'triangle', t, 0.5, 0.1, true);
        this.playOscillator(493.88, 'triangle', t + 0.1, 0.5, 0.1, true);
    }

    public playAttack(): void {
        this.ensureContext();
        if (!this.ctx) return;
        this.playNoise(0.3, 0.6);
        this.playOscillator(55, 'sawtooth', this.ctx.currentTime, 0.4, 0.4);
    }

    public playBuild(): void {
        this.ensureContext();
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        this.playOscillator(220, 'square', t, 0.05, 0.2);
        this.playOscillator(220, 'square', t + 0.1, 0.05, 0.2);
    }

    public playResearch(): void {
        this.ensureContext();
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const notes = [60, 64, 67, 72].map(n => 440 * Math.pow(2, (n - 69) / 12));
        notes.forEach((freq, i) => {
            this.playOscillator(freq, 'sine', t + i * 0.1, 0.3, 0.1, true);
        });
    }

    public playStart(): void {
        this.ensureContext();
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        this.playOscillator(55, 'sawtooth', t, 3.0, 0.3, true);
        this.playOscillator(110, 'sine', t + 0.5, 2.0, 0.2, true);
    }

    public playDefeat(): void {
        this.ensureContext();
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        this.playOscillator(55, 'sawtooth', t, 3.0, 0.4);
        this.playOscillator(82.41, 'sawtooth', t + 0.1, 3.0, 0.3);
    }

    public stopMusic(): void {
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

    public startMusic(track: MusicTrack): void {
        if (!this.musicEnabled) {
            this.currentTrack = track;
            return;
        }
        if (this.currentTrack === track && this.currentAudio && !this.currentAudio.paused) return;

        this.stopMusic();
        this.currentTrack = track;

        const filename = MUSIC_FILES[track];
        if (!filename || !this.ctx || !this.musicGain) return;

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
}

export const audioController = new AudioController();
