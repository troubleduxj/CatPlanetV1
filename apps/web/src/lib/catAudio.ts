/**
 * 100% procedural Web Audio feline sound synthesizer (zero external audio files!).
 * Crafts realistic dual-phase glottal-pulse 25Hz purring (inhale + exhale breath),
 * adorable tiny nose-boop sneezes, and playful tail-poke chirps.
 */

class FelineAudioSynthesizer {
  private ctx: AudioContext | null = null;
  private purrBuffer: AudioBuffer | null = null;
  private muted = false;
  private idleCloseTimer: number | null = null;
  private activePurrStop: (() => void) | null = null;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.activePurrStop) {
      this.activePurrStop();
      this.activePurrStop = null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx || (this.ctx.state as string) === 'closed') {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.purrBuffer = null;
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.scheduleIdleClose();
    return this.ctx;
  }

  private scheduleIdleClose(): void {
    if (typeof window === 'undefined') return;
    if (this.idleCloseTimer !== null) window.clearTimeout(this.idleCloseTimer);
    this.idleCloseTimer = window.setTimeout(() => {
      this.idleCloseTimer = null;
      if (this.ctx && !this.activePurrStop) {
        const c = this.ctx;
        this.ctx = null;
        this.purrBuffer = null;
        c.close().catch(() => {});
      }
    }, 25_000);
  }

  /**
   * Dual-phase glottal-pulse feline purr (~25.2Hz inhale / 27.6Hz exhale + soft breath air),
   * crossfaded into a warm organic loop.
   */
  private getPurrBuffer(ctx: AudioContext): AudioBuffer {
    if (this.purrBuffer) return this.purrBuffer;
    const sr = ctx.sampleRate;
    const cycleDur = 1.75;
    const len = Math.max(2048, Math.floor(sr * cycleDur * 2));
    const buf = ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);

    let phase = 0;
    let lp1 = 0;
    let lp2 = 0;
    let lp3 = 0;
    let hp = 0;
    let prevIn = 0;
    let jitter = 0;

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const cycPos = (t % cycleDur) / cycleDur;
      let env = 0.06;
      let isExhale = false;
      if (cycPos < 0.46) {
        env = Math.pow(Math.sin((cycPos / 0.46) * Math.PI), 0.65) * 0.86;
      } else if (cycPos >= 0.52 && cycPos < 0.95) {
        isExhale = true;
        env = Math.pow(Math.sin(((cycPos - 0.52) / 0.43) * Math.PI), 0.58);
      }

      jitter = jitter * 0.999 + (Math.random() * 2 - 1) * 0.04;
      phase += ((isExhale ? 27.4 : 25.0) + jitter * 1.2) / sr;
      if (phase >= 1) phase -= 1;

      let glottal = 0;
      if (phase < 0.38) {
        glottal = 0.5 * (1 - Math.cos(Math.PI * (phase / 0.38)));
      } else if (phase < 0.54) {
        glottal = Math.cos(0.5 * Math.PI * ((phase - 0.38) / 0.16));
      }
      const click =
        phase > 0.48 && phase < 0.62
          ? Math.sin(((phase - 0.48) / 0.14) * Math.PI) * 0.28
          : 0;
      const air =
        (Math.random() * 2 - 1) * (0.06 + 0.13 * glottal) * (isExhale ? 1.15 : 0.85);
      const raw = ((glottal - 0.28) * 1.12 + click + air) * env;

      lp1 += (raw - lp1) * 0.065;
      lp2 += (lp1 - lp2) * 0.11;
      lp3 += (raw - lp3) * 0.24;
      const shaped = lp2 * 1.55 + (lp3 - lp2) * 0.46;
      hp = 0.996 * (hp + shaped - prevIn);
      prevIn = shaped;
      out[i] = Math.max(-0.9, Math.min(0.9, hp * 2.2));
    }

    this.purrBuffer = buf;
    return buf;
  }

  public playPurr(tone: 'head' | 'chin' = 'head'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.activePurrStop) {
      this.activePurrStop();
      this.activePurrStop = null;
    }

    const now = ctx.currentTime;
    const dur = tone === 'chin' ? 2.1 : 1.7;
    const src = ctx.createBufferSource();
    src.buffer = this.getPurrBuffer(ctx);
    src.loop = true;
    src.playbackRate.setValueAtTime(tone === 'chin' ? 0.93 : 1.0, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(tone === 'chin' ? 1400 : 1950, now);
    filter.Q.setValueAtTime(0.7, now);

    const gain = ctx.createGain();
    const peak = tone === 'chin' ? 0.26 : 0.21;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.22);
    gain.gain.setValueAtTime(peak, now + dur - 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    const startOffset = Math.random() * 0.8;
    src.start(now, startOffset);
    src.stop(now + dur + 0.05);

    let stopped = false;
    const cleanup = () => {
      if (stopped) return;
      stopped = true;
      try {
        src.stop();
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // already stopped
      }
      if (this.activePurrStop === cleanup) this.activePurrStop = null;
    };
    this.activePurrStop = cleanup;
    src.onended = cleanup;
  }

  /** Tiny adorable soft puff-sneeze on nose boop! */
  public playBoopSneeze(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Short soft "achoo!" air puff
    const puffLen = Math.floor(ctx.sampleRate * 0.14);
    const nBuf = ctx.createBuffer(1, puffLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < puffLen; i++) {
      const p = i / puffLen;
      const env = Math.sin(p * Math.PI) * Math.pow(1 - p, 1.3);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800, now + 0.05);
    bp.frequency.exponentialRampToValueAtTime(1100, now + 0.18);
    bp.Q.setValueAtTime(1.6, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.18, now + 0.05);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    nSrc.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    nSrc.start(now + 0.05);

    // 2. Tiny cute squeak before the puff
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(860, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    oGain.gain.setValueAtTime(0.0001, now);
    oGain.gain.linearRampToValueAtTime(0.06, now + 0.015);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Playful surprised chirp (poke 1-2) or cute tiny indignant "mrrp!" (poke 3). */
  public playTailChirp(grumpy: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = grumpy ? 'triangle' : 'sine';
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(grumpy ? 1400 : 1800, now);

    if (grumpy) {
      // Short indignant rising-falling "mrrp!"
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.26);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.30);
    } else {
      // Surprised soft rising trill "prr?"
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(790, now + 0.14);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.18);
    }

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
  }
}

export const felineAudio = new FelineAudioSynthesizer();
