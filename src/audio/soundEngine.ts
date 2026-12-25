import type { GamePhase } from '../game/types';

// Japanese Yo-scale pentatonic (D major pentatonic feel: bright New Year festival mood)
const YO_SCALE = [587.33, 659.25, 783.99, 880.0, 987.77, 1174.66, 1318.51];

const FALLBACK_MELODY = [293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99];
const FALLBACK_NORMAL = [5, -1, 3, 4, 5, -1, 3, -1, 2, -1, 3, 4, 5, 6, 5, -1];
const FALLBACK_FEVER = [5, 6, 7, 5, 6, 5, 3, 5, 4, 5, 6, 7, 6, 5, 4, 3];

export type BgmTrackKey = 'title' | 'play' | 'fever';

const BGM_URLS: Record<BgmTrackKey, string> = {
  title: './audio/bgm_title.mp3',
  play: './audio/bgm_play.mp3',
  fever: './audio/bgm_fever.mp3',
};

const BGM_TARGET_GAIN: Record<BgmTrackKey, number> = {
  title: 0.34,
  play: 0.42,
  fever: 0.48,
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterBgmGain: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private muted = false;

  // ACE Music v1 Flash decoded BGM buffers
  private rawBgmCache = new Map<BgmTrackKey, ArrayBuffer>();
  private decodedBgm = new Map<BgmTrackKey, AudioBuffer>();
  private loadStarted = false;
  private activeTrackKey: BgmTrackKey | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeTrackGain: GainNode | null = null;
  private currentPhase: GamePhase = 'title';
  private currentBpm = 98;
  private lastPlaybackRate = 1.0;

  // Lightweight fallback procedural BGM (only used if ACE MP3 hasn't decoded yet / fails)
  private fallbackTimerId: number | null = null;
  private nextFallbackTime = 0;
  private fallbackStep = 0;

  constructor() {
    try {
      const saved = window.localStorage.getItem('hitsuzi_mochi_2027_muted');
      this.muted = saved === '1';
    } catch {
      this.muted = false;
    }
    this.prefetchRawBgm();
  }

  private prefetchRawBgm(): void {
    if (this.loadStarted) return;
    this.loadStarted = true;
    const fetchOne = (key: BgmTrackKey) => {
      void fetch(BGM_URLS[key])
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => {
          if (!buf) return;
          this.rawBgmCache.set(key, buf);
          if (this.ctx) {
            void this.decodeTrack(key);
          }
        })
        .catch(() => {
          // Graceful fallback to procedural synth if offline/missing
        });
    };
    // Prioritize Title BGM immediately; defer Play & Fever slightly so first paint is instant
    fetchOne('title');
    window.setTimeout(() => {
      fetchOne('play');
      fetchOne('fever');
    }, 380);
  }

  setTabHidden(hidden: boolean): void {
    if (!this.ctx) return;
    if (hidden) {
      if (this.ctx.state === 'running') void this.ctx.suspend();
    } else if (!this.muted) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    }
  }

  private async decodeTrack(key: BgmTrackKey): Promise<void> {
    if (!this.ctx || this.decodedBgm.has(key)) return;
    const raw = this.rawBgmCache.get(key);
    if (!raw) return;
    try {
      const copy = raw.slice(0);
      const buffer = await this.ctx.decodeAudioData(copy);
      this.decodedBgm.set(key, buffer);
      // Re-sync music immediately if this track matches the current phase
      this.syncMusic(this.currentPhase, this.currentBpm);
    } catch {
      // Leave undecoded so fallback handles cleanly
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      window.localStorage.setItem('hitsuzi_mochi_2027_muted', this.muted ? '1' : '0');
    } catch {
      // Ignore storage failures
    }
    if (this.masterBgmGain && this.ctx) {
      this.masterBgmGain.gain.setTargetAtTime(this.muted ? 0 : 1.0, this.ctx.currentTime, 0.04);
    }
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : 0.92, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.duckGain = this.ctx.createGain();
      this.duckGain.gain.value = 1.0;

      this.masterBgmGain = this.ctx.createGain();
      this.masterBgmGain.gain.value = this.muted ? 0 : 1.0;
      this.duckGain.connect(this.masterBgmGain);
      this.masterBgmGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.muted ? 0 : 0.92;
      this.sfxGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);

      (Object.keys(BGM_URLS) as BgmTrackKey[]).forEach((k) => {
        void this.decodeTrack(k);
      });
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.syncMusic(this.currentPhase, this.currentBpm);
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 0.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  getLoadedTrackNames(): BgmTrackKey[] {
    return Array.from(this.decodedBgm.keys());
  }

  private duckBgm(depth = 0.42, holdSec = 0.25): void {
    if (!this.ctx || !this.duckGain) return;
    const t = this.ctx.currentTime;
    this.duckGain.gain.cancelScheduledValues(t);
    this.duckGain.gain.setTargetAtTime(depth, t, 0.03);
    this.duckGain.gain.setTargetAtTime(1.0, t + holdSec, 0.16);
  }

  syncMusic(phase: GamePhase, bpm: number): void {
    this.currentPhase = phase;
    this.currentBpm = bpm;

    if (!this.ctx || !this.duckGain || this.ctx.state !== 'running') {
      return;
    }

    const desiredKey: BgmTrackKey =
      phase === 'fever' ? 'fever' : phase === 'playing' ? 'play' : 'title';

    const targetRate =
      desiredKey === 'play'
        ? Math.max(0.86, Math.min(1.24, bpm / 124))
        : desiredKey === 'fever'
          ? 1.0
          : 1.0;

    const desiredGain = phase === 'countdown' ? 0.12 : BGM_TARGET_GAIN[desiredKey];

    // If ACE Music buffer is ready for this track, play real looped audio!
    const buffer = this.decodedBgm.get(desiredKey);
    if (buffer) {
      this.stopFallbackBgm();
      if (this.activeTrackKey !== desiredKey) {
        this.crossfadeToTrack(desiredKey, buffer, desiredGain, targetRate);
      } else {
        if (this.activeTrackGain) {
          this.activeTrackGain.gain.setTargetAtTime(desiredGain, this.ctx.currentTime, 0.18);
        }
        if (this.activeSource && Math.abs(this.lastPlaybackRate - targetRate) > 0.01) {
          this.lastPlaybackRate = targetRate;
          this.activeSource.playbackRate.setTargetAtTime(targetRate, this.ctx.currentTime, 0.25);
        }
      }
      return;
    }

    // Fallback procedural loop while MP3 loads/decodes
    if (phase === 'playing' || phase === 'fever') {
      this.startFallbackBgm();
    } else {
      this.stopFallbackBgm();
    }
  }

  private crossfadeToTrack(
    key: BgmTrackKey,
    buffer: AudioBuffer,
    targetGain: number,
    playbackRate: number,
  ): void {
    if (!this.ctx || !this.duckGain) return;
    const t = this.ctx.currentTime;

    // Smoothly fade out old track
    if (this.activeSource && this.activeTrackGain) {
      const oldSrc = this.activeSource;
      const oldGain = this.activeTrackGain;
      oldGain.gain.cancelScheduledValues(t);
      oldGain.gain.setValueAtTime(oldGain.gain.value, t);
      oldGain.gain.linearRampToValueAtTime(0.0001, t + 0.26);
      window.setTimeout(() => {
        try {
          oldSrc.stop();
          oldSrc.disconnect();
          oldGain.disconnect();
        } catch {
          // Already stopped
        }
      }, 320);
    }

    // Start new seamlessly-looping ACE Music buffer
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.setValueAtTime(playbackRate, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(targetGain, t + 0.24);

    src.connect(gain);
    gain.connect(this.duckGain);
    src.start(t);

    this.activeTrackKey = key;
    this.activeSource = src;
    this.activeTrackGain = gain;
    this.lastPlaybackRate = playbackRate;
  }

  private startFallbackBgm(): void {
    if (!this.ctx || this.fallbackTimerId !== null) return;
    this.fallbackStep = 0;
    this.nextFallbackTime = this.ctx.currentTime + 0.05;
    this.fallbackTimerId = window.setInterval(() => this.scheduleFallbackBgm(), 50);
  }

  private stopFallbackBgm(): void {
    if (this.fallbackTimerId !== null) {
      window.clearInterval(this.fallbackTimerId);
      this.fallbackTimerId = null;
    }
  }

  private scheduleFallbackBgm(): void {
    if (!this.ctx || !this.duckGain || this.ctx.state !== 'running') return;
    const isFever = this.currentPhase === 'fever';
    const eighth = 60 / (isFever ? Math.max(this.currentBpm, 152) : this.currentBpm) / 2;
    while (this.nextFallbackTime < this.ctx.currentTime + 0.14) {
      const pattern = isFever ? FALLBACK_FEVER : FALLBACK_NORMAL;
      const idx = pattern[this.fallbackStep % pattern.length];
      if (idx >= 0) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(FALLBACK_MELODY[idx % FALLBACK_MELODY.length], this.nextFallbackTime);
        gain.gain.setValueAtTime(0.001, this.nextFallbackTime);
        gain.gain.exponentialRampToValueAtTime(0.11, this.nextFallbackTime + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, this.nextFallbackTime + 0.18);
        osc.connect(gain);
        gain.connect(this.duckGain);
        osc.start(this.nextFallbackTime);
        osc.stop(this.nextFallbackTime + 0.2);
      }
      this.nextFallbackTime += eighth;
      this.fallbackStep = (this.fallbackStep + 1) % 16;
    }
  }

  // ============ PUNCHY JAPANESE FOLEY SFX ============

  playPound(quality: 'perfect' | 'good' | 'fever', combo: number, isGolden: boolean): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;

    // 1. Deep cedar Usu thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(quality === 'fever' ? 185 : 156, t);
    thud.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    thudGain.gain.setValueAtTime(quality === 'good' ? 0.52 : 0.78, t);
    thudGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    thud.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thud.start(t);
    thud.stop(t + 0.17);

    // 2. Hollow wooden barrel resonance (adds crisp woody body above BGM!)
    const wood = this.ctx.createOscillator();
    const woodGain = this.ctx.createGain();
    wood.type = 'triangle';
    wood.frequency.setValueAtTime(305, t);
    wood.frequency.exponentialRampToValueAtTime(165, t + 0.065);
    woodGain.gain.setValueAtTime(0.32, t);
    woodGain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    wood.connect(woodGain);
    woodGain.connect(this.sfxGain);
    wood.start(t);
    wood.stop(t + 0.09);

    // 3. Squishy rice slap noise burst
    if (this.noiseBuffer) {
      const slap = this.ctx.createBufferSource();
      slap.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(980, t);
      filter.Q.value = 1.6;
      const slapGain = this.ctx.createGain();
      slapGain.gain.setValueAtTime(0.42, t);
      slapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      slap.connect(filter);
      filter.connect(slapGain);
      slapGain.connect(this.sfxGain);
      slap.start(t);
      slap.stop(t + 0.085);
    }

    // 4. Sparkling Yo-scale koto chime on perfect / fever / golden
    if (quality === 'perfect' || quality === 'fever' || isGolden) {
      const note = YO_SCALE[combo % YO_SCALE.length];
      this.playChime(note, t, isGolden ? 0.24 : 0.18, isGolden ? 0.22 : 0.16);
      if (isGolden) {
        this.playChime(note * 1.5, t + 0.032, 0.22, 0.15);
      }
    }
  }

  playTurn(quality: 'perfect' | 'good' | 'fever', combo: number, isGolden = false): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;

    // 1. Wet splash flip pop
    const pop = this.ctx.createOscillator();
    const popGain = this.ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(360, t);
    pop.frequency.exponentialRampToValueAtTime(640, t + 0.06);
    popGain.gain.setValueAtTime(0.32, t);
    popGain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    pop.connect(popGain);
    popGain.connect(this.sfxGain);
    pop.start(t);
    pop.stop(t + 0.085);

    // 2. Twin authentic 拍子木 (hyoshigi) wooden clack
    for (const freq of [1420, 2060]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = 12;
      gain.gain.setValueAtTime(0.36, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.065);
    }

    if (quality === 'perfect' || quality === 'fever' || isGolden) {
      const note = YO_SCALE[(combo + 1) % YO_SCALE.length];
      this.playChime(note, t + 0.015, 0.16, 0.14);
      if (isGolden) {
        this.playChime(note * 1.5, t + 0.045, 0.22, 0.15);
      }
    }
  }

  playMiss(type: 'bonk' | 'early' | 'late'): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;

    if (type === 'bonk') {
      // Hilarious dual-formant vibrato sheep bleat (めぇ〜っ！)
      const src = this.ctx.createOscillator();
      const vibrato = this.ctx.createOscillator();
      const vibratoGain = this.ctx.createGain();
      const f1 = this.ctx.createBiquadFilter();
      const f2 = this.ctx.createBiquadFilter();
      const g1 = this.ctx.createGain();
      const g2 = this.ctx.createGain();

      src.type = 'sawtooth';
      src.frequency.setValueAtTime(415, t);
      src.frequency.linearRampToValueAtTime(325, t + 0.3);

      vibrato.type = 'sine';
      vibrato.frequency.value = 16;
      vibratoGain.gain.value = 30;
      vibrato.connect(vibratoGain);
      vibratoGain.connect(src.frequency);

      f1.type = 'bandpass';
      f1.frequency.value = 740;
      f1.Q.value = 3.2;
      f2.type = 'bandpass';
      f2.frequency.value = 1680;
      f2.Q.value = 4.0;

      g1.gain.setValueAtTime(0.001, t);
      g1.gain.linearRampToValueAtTime(0.32, t + 0.02);
      g1.gain.exponentialRampToValueAtTime(0.001, t + 0.31);

      g2.gain.setValueAtTime(0.001, t);
      g2.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      src.connect(f1);
      src.connect(f2);
      f1.connect(g1);
      f2.connect(g2);
      g1.connect(this.sfxGain);
      g2.connect(this.sfxGain);

      vibrato.start(t);
      src.start(t);
      vibrato.stop(t + 0.32);
      src.stop(t + 0.32);

      this.duckBgm(0.55, 0.28);
    }

    const clunk = this.ctx.createOscillator();
    const clunkGain = this.ctx.createGain();
    clunk.type = 'triangle';
    clunk.frequency.setValueAtTime(type === 'bonk' ? 210 : 230, t);
    clunk.frequency.exponentialRampToValueAtTime(105, t + 0.13);
    clunkGain.gain.setValueAtTime(0.35, t);
    clunkGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    clunk.connect(clunkGain);
    clunkGain.connect(this.sfxGain);
    clunk.start(t);
    clunk.stop(t + 0.16);
  }

  playCountdown(step: number): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const isGo = step === 0;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isGo ? 880 : 520, t);
    osc.frequency.exponentialRampToValueAtTime(isGo ? 1174 : 420, t + 0.12);
    gain.gain.setValueAtTime(0.38, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (isGo ? 0.28 : 0.14));
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.3);
    if (isGo) {
      this.playChime(1174.66, t + 0.04, 0.36, 0.22);
    }
  }

  playFeverStart(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.duckBgm(0.32, 0.4);
    const t = this.ctx.currentTime;
    YO_SCALE.forEach((freq, i) => {
      this.playChime(freq, t + i * 0.04, 0.3, 0.22);
    });
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.36);
    gain.gain.setValueAtTime(0.75, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.42);
  }

  playFeverEnd(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.duckBgm(0.42, 0.3);
    const t = this.ctx.currentTime;
    this.playChime(587.33, t, 0.4, 0.2);
    this.playChime(880.0, t + 0.05, 0.4, 0.2);
    this.playChime(1174.66, t + 0.1, 0.5, 0.22);
  }

  playResultFanfare(rank: 'S' | 'A' | 'B' | 'C'): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.duckBgm(0.28, 0.65);
    const t = this.ctx.currentTime;
    const notes =
      rank === 'S'
        ? [587.33, 659.25, 783.99, 880, 1174.66, 1318.51]
        : rank === 'A'
          ? [587.33, 783.99, 880, 1174.66]
          : [587.33, 659.25, 783.99];
    notes.forEach((f, i) => {
      this.playChime(f, t + i * 0.09, 0.48, 0.22);
    });
  }

  playUiTap(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.playChime(783.99, this.ctx.currentTime, 0.08, 0.14);
  }

  private playChime(freq: number, time: number, duration: number, volume: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }
}
