import type { ThemeId } from '../types';

/**
 * 100% procedural Web Audio API miniature ambient soundscape engine.
 * Zero external audio files — crafts gentle, warm, theme-specific atmospheres
 * with smooth gain ramps, feline purr synthesis, and clean disposal.
 */
export class PlanetSoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private timers: number[] = [];
  private isPlaying = false;
  private volume = 0.55;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private clearActiveThemeNodes(): void {
    for (const id of this.timers) {
      window.clearInterval(id);
      window.clearTimeout(id);
    }
    this.timers = [];
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
      } catch {
        // already stopped
      }
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeNodes = [];
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private playSoftNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    duration: number,
    peakGain: number,
    type: OscillatorType = 'sine',
  ): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  private buildThemeSoundscape(theme: ThemeId): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.clearActiveThemeNodes();

    const themeBus = ctx.createGain();
    themeBus.gain.setValueAtTime(1.0, ctx.currentTime);
    themeBus.connect(this.masterGain);
    this.activeNodes.push(themeBus);

    // Base continuous soft air / water bed using looping pink noise
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = this.createPinkNoiseBuffer(ctx, 5);
    noiseSource.loop = true;

    const filter = ctx.createBiquadFilter();
    const bedGain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();

    if (theme === 'ocean') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, ctx.currentTime);
      filter.Q.setValueAtTime(0.7, ctx.currentTime);
      bedGain.gain.setValueAtTime(0.32, ctx.currentTime);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.13, ctx.currentTime);
      lfoGain.gain.setValueAtTime(240, ctx.currentTime);
    } else if (theme === 'snow') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520, ctx.currentTime);
      filter.Q.setValueAtTime(1.4, ctx.currentTime);
      bedGain.gain.setValueAtTime(0.22, ctx.currentTime);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.09, ctx.currentTime);
      lfoGain.gain.setValueAtTime(160, ctx.currentTime);
    } else if (theme === 'galaxy') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, ctx.currentTime);
      bedGain.gain.setValueAtTime(0.14, ctx.currentTime);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.07, ctx.currentTime);
      lfoGain.gain.setValueAtTime(80, ctx.currentTime);
    } else {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(560, ctx.currentTime);
      filter.Q.setValueAtTime(0.6, ctx.currentTime);
      bedGain.gain.setValueAtTime(0.24, ctx.currentTime);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.16, ctx.currentTime);
      lfoGain.gain.setValueAtTime(190, ctx.currentTime);
    }

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    noiseSource.connect(filter);
    filter.connect(bedGain);
    bedGain.connect(themeBus);
    noiseSource.start();
    lfo.start();
    this.activeNodes.push(noiseSource, filter, bedGain, lfo, lfoGain);

    // Subtle warm harmonic drone pad tailored to theme
    const padFreqs =
      theme === 'galaxy'
        ? [130.81, 196.0, 293.66]
        : theme === 'sakura'
          ? [174.61, 261.63]
          : theme === 'dream'
            ? [146.83, 220.0, 293.66]
            : theme === 'ocean'
              ? [130.81, 196.0]
              : theme === 'snow'
                ? [110.0, 164.81]
                : [146.83, 220.0];

    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(620, ctx.currentTime);
    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(theme === 'galaxy' ? 0.055 : 0.032, ctx.currentTime);
    padFilter.connect(padGain);
    padGain.connect(themeBus);
    this.activeNodes.push(padFilter, padGain);

    for (const freq of padFreqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.connect(padFilter);
      osc.start();
      this.activeNodes.push(osc);
    }

    // Theme-specific delicate periodic details
    if (theme === 'sakura') {
      const scale = [587.33, 659.25, 783.99, 880.0, 1174.66];
      const timer = window.setInterval(() => {
        if (!this.isPlaying || !this.ctx || Math.random() > 0.58) return;
        const note = scale[Math.floor(Math.random() * scale.length)]!;
        this.playSoftNote(this.ctx, themeBus, note, 2.8, 0.045, 'sine');
        if (Math.random() > 0.65) {
          const t2 = window.setTimeout(() => {
            if (!this.isPlaying || !this.ctx) return;
            this.playSoftNote(this.ctx, themeBus, note * 1.5, 2.2, 0.022, 'sine');
          }, 220);
          this.timers.push(t2);
        }
      }, 2100);
      this.timers.push(timer);
    } else if (theme === 'snow') {
      const timer = window.setInterval(() => {
        if (!this.isPlaying || !this.ctx || Math.random() >= 0.7) return;
        const popBuf = this.ctx.createBuffer(1, 240, this.ctx.sampleRate);
        const d = popBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) {
          d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 38);
        }
        const src = this.ctx.createBufferSource();
        src.buffer = popBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1100 + Math.random() * 900, this.ctx.currentTime);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.08 + Math.random() * 0.08, this.ctx.currentTime);
        src.connect(bp);
        bp.connect(g);
        g.connect(themeBus);
        src.start();
      }, 650);
      this.timers.push(timer);
    } else if (theme === 'forest') {
      const scale = [392.0, 440.0, 523.25, 587.33, 659.25];
      const timer = window.setInterval(() => {
        if (!this.isPlaying || !this.ctx || Math.random() > 0.55) return;
        const note = scale[Math.floor(Math.random() * scale.length)]!;
        this.playSoftNote(this.ctx, themeBus, note, 3.0, 0.036, 'triangle');
      }, 2600);
      this.timers.push(timer);
    } else if (theme === 'galaxy') {
      const scale = [523.25, 659.25, 783.99, 987.77, 1174.66];
      const timer = window.setInterval(() => {
        if (!this.isPlaying || !this.ctx || Math.random() > 0.52) return;
        const note = scale[Math.floor(Math.random() * scale.length)]!;
        this.playSoftNote(this.ctx, themeBus, note, 3.6, 0.038, 'sine');
      }, 2400);
      this.timers.push(timer);
    } else if (theme === 'dream') {
      const scale = [440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
      const timer = window.setInterval(() => {
        if (!this.isPlaying || !this.ctx || Math.random() > 0.65) return;
        const baseIdx = Math.floor(Math.random() * (scale.length - 1));
        this.playSoftNote(this.ctx, themeBus, scale[baseIdx]!, 2.9, 0.04, 'sine');
        const t2 = window.setTimeout(() => {
          if (!this.isPlaying || !this.ctx) return;
          this.playSoftNote(this.ctx, themeBus, scale[baseIdx + 1]!, 2.6, 0.028, 'sine');
        }, 320);
        this.timers.push(t2);
      }, 2500);
      this.timers.push(timer);
    } else if (theme === 'ocean') {
      const scale = [392.0, 523.25, 587.33, 783.99];
      const timer = window.setInterval(() => {
        if (!this.isPlaying || !this.ctx || Math.random() > 0.48) return;
        const note = scale[Math.floor(Math.random() * scale.length)]!;
        this.playSoftNote(this.ctx, themeBus, note, 3.2, 0.032, 'sine');
      }, 3100);
      this.timers.push(timer);
    }
  }

  public start(theme: ThemeId): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.isPlaying = true;
    this.buildThemeSoundscape(theme);

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
    this.masterGain.gain.exponentialRampToValueAtTime(this.volume, now + 0.65);
  }

  public stop(): void {
    this.isPlaying = false;
    if (!this.ctx || !this.masterGain) {
      this.clearActiveThemeNodes();
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
    this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

    const cleanupId = window.setTimeout(() => {
      if (!this.isPlaying) {
        this.clearActiveThemeNodes();
      }
    }, 400);
    this.timers.push(cleanupId);
  }

  public setTheme(theme: ThemeId): void {
    if (this.isPlaying) {
      this.buildThemeSoundscape(theme);
    }
  }

  public setVolume(value: number): void {
    this.volume = Math.max(0.05, Math.min(1, value));
    if (this.ctx && this.masterGain && this.isPlaying) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  /**
   * Gentle 24 Hz feline purr played when petting the cat.
   * Works even when continuous ambient soundscape is muted (user click unlocks audio).
   */
  public playGentlePurr(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(160, now);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(24, now);
    lfoGain.gain.setValueAtTime(0.045, now);

    const peak = this.isPlaying ? 0.1 : 0.08;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.25);
    gain.gain.linearRampToValueAtTime(0.0001, now + 1.35);

    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 1.4);
    lfo.stop(now + 1.4);
  }

  public dispose(): void {
    this.isPlaying = false;
    this.clearActiveThemeNodes();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
