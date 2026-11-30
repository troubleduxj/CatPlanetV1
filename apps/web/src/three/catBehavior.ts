/**
 * Second-order damped spring physics + feline life vignette & zone-interaction
 * state machine (pure TypeScript, zero DOM/Three dependencies for deterministic testing).
 */

export type CatHitZone = 'head' | 'chin' | 'nose' | 'tail' | 'body';

export type CatIdleKind =
  | 'tilt'
  | 'ear'
  | 'slowBlink'
  | 'look'
  | 'tail'
  | 'doze'
  | 'yawn'
  | 'stretch'
  | 'knead';

export interface CatIdleAct {
  kind: CatIdleKind;
  t0: number;
  dur: number;
  side: -1 | 1;
}

export type CatFxKind = 'heart' | 'sparkle' | 'sneeze' | 'anger' | 'zzz';

export interface CatFxBurst {
  kind: CatFxKind;
  count: number;
}

export interface CatFrameOutputs {
  // Body / spine
  bodyScaleX: number;
  bodyScaleY: number;
  bodyScaleZ: number;
  spinePitch: number;
  spineRoll: number;
  // Head
  headPitch: number;
  headYaw: number;
  headRoll: number;
  // Ears
  earLZ: number;
  earRZ: number;
  earPitch: number;
  // Tail
  tailYaw: number;
  tailPitch: number;
  tailRecoil: number;
  // Eyes (for analytical GPU eye shader)
  pupilX: number;
  pupilY: number;
  pupilCrossEye: number; // 0..1 inward cross-eye for nose boop
  pupilScale: number;
  blinkAmt: number; // 0 open .. 1 closed
  happyArcAmt: number; // 0..1 upward ^_^ smile eyes
  crossAmt: number; // 0..1 grumpy slanted eyelids
  curiousAmt: number; // 0..1 extra eye sparkle & wide pupils
  // Mouth & paws
  yawnAmt: number; // 0..1 open yawn mouth
  kneadPhase: number;
  kneadAmt: number;
  // Active FX flags
  showAngerMark: boolean;
  isSleeping: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function approach(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}

/**
 * Exact closed-form analytical damped harmonic oscillator (`0 < damping < 1`).
 * Unconditionally stable at ANY framerate (1 FPS to 1000 FPS) — guaranteed never
 * to explode, overshoot to 180°, or produce NaN/Infinity.
 */
export class Spring1D {
  public value: number;
  public velocity = 0;
  public readonly freq: number;
  public readonly damping: number;
  private readonly maxVel: number;

  constructor(initial = 0, freq = 4.0, damping = 0.68, maxVel = 6.0) {
    this.value = initial;
    this.freq = Math.max(0.1, freq);
    this.damping = clamp(damping, 0.25, 0.96);
    this.maxVel = maxVel;
  }

  public kick(impulse: number): void {
    if (!Number.isFinite(impulse)) return;
    this.velocity = clamp(this.velocity + impulse, -this.maxVel, this.maxVel);
  }

  public step(target: number, dt: number): number {
    const safeTarget = Number.isFinite(target) ? target : 0;
    const h = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    if (h <= 0) return this.value;

    const omega = this.freq * Math.PI * 2;
    const zeta = this.damping;
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omega * h);
    const cos = Math.cos(wd * h);
    const sin = Math.sin(wd * h);

    const x0 = this.value - safeTarget;
    const v0 = this.velocity;

    const nextVal = safeTarget + decay * (x0 * cos + ((v0 + zeta * omega * x0) / wd) * sin);
    const nextVel = decay * (v0 * cos - ((v0 * zeta * omega + x0 * omega * omega) / wd) * sin);

    this.value = Number.isFinite(nextVal) ? nextVal : safeTarget;
    this.velocity = Number.isFinite(nextVel) ? clamp(nextVel, -this.maxVel, this.maxVel) : 0;
    return this.value;
  }
}

export interface CatReactionResult {
  zone: CatHitZone;
  sound: 'purr-head' | 'purr-chin' | 'boop-sneeze' | 'tail-chirp' | 'tail-grumpy' | 'none';
  fx?: CatFxBurst;
  soothedAnger?: boolean;
}

/**
 * Complete behavioral brain for a single Cat Planet feline instance.
 * Combines 2nd-order spring dynamics, zone-specific reactions, personality-weighted
 * idle vignettes, and night-time sleepiness.
 */
export class CatBehaviorBrain {
  // Physics springs
  public readonly sSquash = new Spring1D(0, 2.5, 0.50);
  public readonly sPitch = new Spring1D(0, 2.6, 0.68);
  public readonly sYaw = new Spring1D(0, 2.8, 0.72);
  public readonly sRoll = new Spring1D(0, 2.4, 0.62);
  public readonly sSpinePitch = new Spring1D(0, 2.1, 0.74);
  public readonly sSpineRoll = new Spring1D(0, 2.0, 0.72);
  public readonly sEars = new Spring1D(0, 5.0, 0.38);
  public readonly sTailRecoil = new Spring1D(0, 6.8, 0.44);
  public readonly sGazeX = new Spring1D(0, 6.5, 0.88);
  public readonly sGazeY = new Spring1D(0, 6.5, 0.88);

  // Timers & state
  private elapsed = 0;
  private lastInteractAt = 0;
  private nextBlinkAt = 2.4;
  private blinkEndAt = -1;
  private nextIdleAt = 5.2;
  private idleAct: CatIdleAct | null = null;
  private dozeJoltFired = false;

  // Reaction windows
  private petUntil = -10;
  private chinUntil = -10;
  private boopStartAt = -10;
  private boopUntil = -10;
  private crossUntil = -10;
  private tailGlanceUntil = -10;
  private tailPokeTimes: number[] = [];
  private hadHeartyPet = false;
  private petEndedAt = -10;
  private lastZzzAt = -10;

  // Smoothed continuous envelopes
  private happyEnv = 0;
  private crossEnv = 0;
  private yawnEnv = 0;
  private dozeLidEnv = 0;
  private stretchEnv = 0;
  private kneadEnv = 0;
  private kneadPhase = 0;
  private asleep = false;

  // Personality traits
  private personalities: Set<string>;
  private rng: () => number;

  constructor(personalities: readonly string[] = [], rng: () => number = Math.random) {
    this.personalities = new Set(personalities.map((p) => p.toLowerCase()));
    this.rng = rng;
  }

  public setPersonalities(personalities: readonly string[] = []): void {
    this.personalities = new Set(personalities.map((p) => p.toLowerCase()));
  }

  public get isGrumpy(): boolean {
    return this.elapsed < this.crossUntil;
  }

  public get isBooped(): boolean {
    return this.elapsed < this.boopUntil;
  }

  public get isPetting(): boolean {
    return this.elapsed < this.petUntil || this.elapsed < this.chinUntil;
  }

  public get currentIdleKind(): CatIdleKind | null {
    return this.idleAct?.kind ?? null;
  }

  /** Trigger a zone-specific tap/pet reaction and return audio + particle directives. */
  public interact(zone: CatHitZone): CatReactionResult {
    const t = this.elapsed;
    this.lastInteractAt = t;
    this.asleep = false;
    this.idleAct = null;

    const wasGrumpy = t < this.crossUntil;

    if (zone === 'head') {
      this.crossUntil = -10;
      this.boopUntil = -10;
      this.petUntil = Math.max(this.petUntil, t + 1.65);
      this.hadHeartyPet = true;
      this.petEndedAt = this.petUntil;
      this.sSquash.kick(0.45);
      this.sRoll.kick((this.rng() < 0.5 ? -1 : 1) * 0.65);
      this.sEars.kick(-0.7);
      return {
        zone,
        sound: 'purr-head',
        fx: { kind: 'heart', count: wasGrumpy ? 4 : 3 },
        soothedAnger: wasGrumpy,
      };
    }

    if (zone === 'chin') {
      this.crossUntil = -10;
      this.boopUntil = -10;
      this.chinUntil = Math.max(this.chinUntil, t + 2.0);
      this.hadHeartyPet = true;
      this.petEndedAt = this.chinUntil;
      this.sPitch.kick(-0.75);
      this.sSquash.kick(0.35);
      this.sEars.kick(-0.6);
      return {
        zone,
        sound: 'purr-chin',
        fx: { kind: 'heart', count: 4 },
        soothedAnger: wasGrumpy,
      };
    }

    if (zone === 'nose') {
      this.crossUntil = -10;
      this.petUntil = -10;
      this.chinUntil = -10;
      this.boopStartAt = t;
      this.boopUntil = t + 1.65;
      this.sSquash.kick(-0.48);
      this.sPitch.kick(-0.72);
      this.sRoll.kick((this.rng() < 0.5 ? -1 : 1) * 0.55);
      this.sSpinePitch.kick(-0.32);
      this.sEars.kick(1.4);
      return {
        zone,
        sound: 'boop-sneeze',
        fx: { kind: 'sneeze', count: 2 },
      };
    }

    if (zone === 'tail') {
      this.petUntil = -10;
      this.chinUntil = -10;
      this.tailPokeTimes = this.tailPokeTimes.filter((ts) => t - ts < 6.5);
      this.tailPokeTimes.push(t);
      this.sTailRecoil.kick(3.4);
      this.tailGlanceUntil = t + 1.5;
      this.sSquash.kick(-0.32);
      this.sYaw.kick(1.1);
      this.sEars.kick(1.1);

      const threshold = this.personalities.has('mischievous') ? 2 : 3;
      if (this.tailPokeTimes.length >= threshold) {
        this.tailPokeTimes = [];
        this.crossUntil = t + 3.2;
        this.sPitch.kick(0.55);
        this.sEars.kick(-1.4);
        return {
          zone,
          sound: 'tail-grumpy',
          fx: { kind: 'anger', count: 1 },
        };
      }
      return {
        zone,
        sound: 'tail-chirp',
        fx: { kind: 'sparkle', count: 2 },
      };
    }

    // Body tap — soft mochi squish & affectionate blink
    this.petUntil = Math.max(this.petUntil, t + 1.05);
    this.sSquash.kick(0.55);
    this.sEars.kick(0.65);
    return {
      zone: 'body',
      sound: 'purr-head',
      fx: { kind: 'heart', count: 2 },
    };
  }

  /** Pick next personality-weighted autonomous feline life vignette. */
  private pickIdleVignette(idleSec: number): CatIdleAct {
    const t = this.elapsed;
    const isSleepy = this.personalities.has('sleepy') || this.personalities.has('calm');
    const isCurious =
      this.personalities.has('curious') ||
      this.personalities.has('playful') ||
      this.personalities.has('energetic');

    const pool: CatIdleKind[] =
      idleSec > 8.0
        ? [
            'tilt',
            'ear',
            'slowBlink',
            'look',
            'tail',
            'yawn',
            'stretch',
            'doze',
            ...(isSleepy ? (['doze', 'yawn', 'slowBlink'] as CatIdleKind[]) : []),
            ...(isCurious ? (['look', 'tilt', 'tail'] as CatIdleKind[]) : []),
          ]
        : ['tilt', 'ear', 'slowBlink', 'look', 'tail'];

    const kind = pool[Math.floor(this.rng() * pool.length)] ?? 'slowBlink';
    const durMap: Record<CatIdleKind, number> = {
      tilt: 2.0,
      ear: 0.5,
      slowBlink: 1.5,
      look: 2.2,
      tail: 1.2,
      doze: 3.6,
      yawn: 2.6,
      stretch: 2.8,
      knead: 3.6,
    };
    this.dozeJoltFired = false;
    return {
      kind,
      t0: t,
      dur: durMap[kind],
      side: this.rng() < 0.5 ? -1 : 1,
    };
  }

  /**
   * Advance physics springs and behavioral state by `dt` seconds.
   * Optionally returns a one-shot autonomous FX burst (e.g. night Zzz or stretch sparkle).
   */
  public step(
    dt: number,
    opts: {
      pointerX: number;
      pointerY: number;
      gazeFollow: boolean;
      isNight?: boolean;
      chubbiness: number;
    },
  ): { pose: CatFrameOutputs; autoFx?: CatFxBurst } {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
    this.elapsed += safeDt;
    const t = this.elapsed;
    const idleSec = t - this.lastInteractAt;
    let autoFx: CatFxBurst | undefined;

    const petActive = t < this.petUntil;
    const chinActive = t < this.chinUntil;
    const boopActive = t < this.boopUntil;
    const crossActive = t < this.crossUntil;
    const glanceActive = t < this.tailGlanceUntil;

    // Night-time cozy sleepiness after prolonged calm
    const sleepThreshold = this.personalities.has('sleepy') ? 14 : 22;
    if (
      opts.isNight &&
      idleSec > sleepThreshold &&
      !petActive &&
      !chinActive &&
      !boopActive &&
      !crossActive &&
      !this.idleAct
    ) {
      this.asleep = true;
    } else if (!opts.isNight && this.asleep) {
      this.asleep = false;
    }

    if (this.asleep && t - this.lastZzzAt > 2.4) {
      this.lastZzzAt = t;
      autoFx = { kind: 'zzz', count: 1 };
    }

    // Expire finished idle act
    if (this.idleAct && t > this.idleAct.t0 + this.idleAct.dur) {
      if (this.idleAct.kind === 'stretch') {
        autoFx = { kind: 'sparkle', count: 2 };
      }
      this.idleAct = null;
    }

    // Schedule next autonomous life vignette
    if (
      !this.idleAct &&
      !this.asleep &&
      !petActive &&
      !chinActive &&
      !boopActive &&
      !crossActive &&
      !glanceActive
    ) {
      if (this.hadHeartyPet && t > this.petEndedAt + 0.9 && t < this.petEndedAt + 5.5) {
        this.hadHeartyPet = false;
        this.kneadPhase = 0;
        this.idleAct = { kind: 'knead', t0: t, dur: 3.4, side: 1 };
        this.nextIdleAt = t + 5.4;
      } else if (t >= this.nextIdleAt && idleSec > 2.8) {
        this.idleAct = this.pickIdleVignette(idleSec);
        this.nextIdleAt = t + this.idleAct.dur + 2.8 + this.rng() * 3.8;
      }
    }

    // Compute vignette envelopes
    const act = this.idleAct;
    const actU = act ? clamp((t - act.t0) / act.dur, 0, 1) : 0;
    const actEnv = act ? smoothstep(0, 0.24, actU) * (1 - smoothstep(0.72, 1, actU)) : 0;

    let targetDozeLid = this.asleep ? 0.96 : 0;
    let dozeNod = this.asleep ? 0.22 : 0;
    let dozeRoll = 0;
    let targetYawn = 0;
    let targetStretch = 0;
    let targetKnead = 0;
    let slowBlinkLid = 0;
    let lookYaw = 0;
    let lookPitch = 0;
    let tiltRoll = 0;
    let earActTwitch = 0;
    let tailActFlick = 0;

    if (act) {
      switch (act.kind) {
        case 'tilt':
          tiltRoll = act.side * 0.22 * actEnv;
          lookPitch = -0.06 * actEnv;
          break;
        case 'ear':
          earActTwitch = Math.sin(actU * Math.PI * 2) * 0.28 * act.side;
          break;
        case 'slowBlink':
          slowBlinkLid = smoothstep(0.12, 0.42, actU) * (1 - smoothstep(0.62, 0.94, actU));
          break;
        case 'look':
          lookYaw = act.side * 0.34 * actEnv;
          lookPitch = -0.05 * actEnv;
          break;
        case 'tail':
          tailActFlick = Math.sin(actU * Math.PI * 4) * 0.42;
          break;
        case 'doze':
          if (actU < 0.56) {
            const p = actU / 0.56;
            const dip = p < 0.42 ? Math.sin((p / 0.42) * Math.PI) * 0.45 : smoothstep(0.35, 1.0, p);
            targetDozeLid = Math.min(0.88, 0.25 + dip * 0.65);
            dozeNod = dip * 0.24;
            dozeRoll = act.side * 0.14 * dip;
          } else {
            if (!this.dozeJoltFired) {
              this.dozeJoltFired = true;
              this.sSquash.kick(-0.55);
              this.sPitch.kick(-1.45);
              this.sEars.kick(2.3);
            }
            const post = (actU - 0.56) / 0.44;
            dozeNod = -0.10 * (1 - smoothstep(0, 0.35, post));
            dozeRoll = -act.side * 0.10 * Math.sin(Math.min(1, post / 0.55) * Math.PI);
          }
          break;
        case 'yawn':
          targetYawn = smoothstep(0.08, 0.34, actU) * (1 - smoothstep(0.66, 0.92, actU));
          if (actU > 0.80 && actU < 0.96) {
            dozeRoll = Math.sin((actU - 0.80) * 56) * 0.11 * (1 - (actU - 0.80) / 0.16);
          }
          break;
        case 'stretch':
          targetStretch = smoothstep(0.08, 0.30, actU) * (1 - smoothstep(0.72, 0.96, actU));
          break;
        case 'knead':
          targetKnead = smoothstep(0.0, 0.16, actU) * (1 - smoothstep(0.82, 1.0, actU));
          this.kneadPhase += safeDt * 4.6;
          break;
      }
    }

    this.dozeLidEnv += (targetDozeLid - this.dozeLidEnv) * approach(10, safeDt);
    this.yawnEnv += (targetYawn - this.yawnEnv) * approach(12, safeDt);
    this.stretchEnv += (targetStretch - this.stretchEnv) * approach(7.5, safeDt);
    this.kneadEnv += (targetKnead - this.kneadEnv) * approach(9, safeDt);

    const wantHappy =
      (petActive || chinActive || this.yawnEnv > 0.25 || this.kneadEnv > 0.25) &&
      !crossActive &&
      !boopActive &&
      !this.asleep;
    this.happyEnv += ((wantHappy ? 1 : 0) - this.happyEnv) * approach(boopActive ? 28 : 13, safeDt);
    this.crossEnv += ((crossActive ? 1 : 0) - this.crossEnv) * approach(10, safeDt);

    // Target head & spine poses driven through springs
    const gazeActive = opts.gazeFollow && !this.asleep && !boopActive;
    const rawGazeX = gazeActive ? clamp(opts.pointerX, -1, 1) : 0;
    const rawGazeY = gazeActive ? clamp(opts.pointerY, -1, 1) : 0;
    const gazeX = this.sGazeX.step(rawGazeX + lookYaw * 1.4, safeDt);
    const gazeY = this.sGazeY.step(rawGazeY - lookPitch * 1.2, safeDt);

    const targetYaw =
      (glanceActive ? 0.42 : 0) +
      lookYaw +
      (gazeActive ? gazeX * 0.22 : 0) +
      Math.sin(t * 0.42 + 1.1) * 0.05;

    const targetPitch =
      (chinActive ? -0.22 : 0) +
      (petActive ? -0.05 : 0) +
      (crossActive ? 0.14 : 0) +
      (this.yawnEnv * -0.18) +
      (this.stretchEnv * -0.12) +
      dozeNod +
      lookPitch +
      (gazeActive ? -gazeY * 0.12 : 0);

    const targetRoll =
      (petActive ? Math.sin(t * 4.5) * 0.14 + 0.06 : 0) +
      (chinActive ? Math.sin(t * 3.2) * 0.10 : 0) +
      (this.kneadEnv * Math.sin(this.kneadPhase) * 0.08) +
      tiltRoll +
      dozeRoll +
      Math.sin(t * 0.62) * 0.025;

    const targetSquash =
      (petActive ? 0.05 : 0) +
      (this.stretchEnv * -0.09) +
      (this.asleep ? 0.06 : 0);

    const targetSpinePitch =
      (chinActive ? -0.06 : 0) +
      (this.stretchEnv * 0.10) +
      (this.yawnEnv * -0.05) +
      (crossActive ? 0.05 : 0) +
      (this.asleep ? 0.07 : 0);

    const targetSpineRoll =
      targetRoll * 0.25 + this.kneadEnv * Math.sin(this.kneadPhase) * 0.05;

    const targetEars =
      (crossActive ? -0.34 : 0) +
      (petActive || chinActive ? -0.16 : 0) +
      (this.yawnEnv * -0.14) +
      (this.asleep ? -0.10 : 0);

    const squash = clamp(this.sSquash.step(targetSquash, safeDt), -0.18, 0.18);
    const headPitch = clamp(this.sPitch.step(targetPitch, safeDt), -0.34, 0.34);
    const headYaw = clamp(this.sYaw.step(targetYaw, safeDt), -0.52, 0.52);
    const headRoll = clamp(this.sRoll.step(targetRoll, safeDt), -0.30, 0.30);
    const spinePitch = clamp(this.sSpinePitch.step(targetSpinePitch, safeDt), -0.14, 0.14);
    const spineRoll = clamp(this.sSpineRoll.step(targetSpineRoll, safeDt), -0.12, 0.12);
    const earSpr = clamp(this.sEars.step(targetEars, safeDt), -0.40, 0.38);
    const tailRecoil = clamp(this.sTailRecoil.step(0, safeDt), -0.6, 0.8);

    // Natural randomized blink
    if (t >= this.nextBlinkAt) {
      this.blinkEndAt = t + 0.13;
      this.nextBlinkAt = t + 2.4 + this.rng() * 3.2;
    }
    const quickBlink = t < this.blinkEndAt ? 1.0 : 0.0;
    const blinkAmt = clamp(
      Math.max(quickBlink, slowBlinkLid, this.dozeLidEnv),
      0,
      1,
    );

    // Cross-eye curve during nose boop
    const boopElapsed = t - this.boopStartAt;
    const boopCrossEye =
      boopActive ? smoothstep(0.0, 0.12, boopElapsed) * (1 - smoothstep(0.95, 1.55, boopElapsed)) : 0;

    // Breathing + spring squash on body
    const breathFreq = this.asleep ? 1.15 : 1.95;
    const breathAmp = this.asleep ? 0.022 : 0.015;
    const breath = Math.sin(t * breathFreq) * breathAmp;
    const slimScale = opts.chubbiness < 0.96 ? 0.94 + (opts.chubbiness - 0.85) * 0.55 : 1.0;

    const bodyScaleX = slimScale * (1 + breath + squash * 0.55);
    const bodyScaleY = 1 - breath * 0.45 - squash * 0.72 + this.stretchEnv * 0.08;
    const bodyScaleZ = slimScale * (1 + breath + squash * 0.55);

    // Tail sway + stretch high arch + angry fast flick
    const wagSpeed = crossActive ? 7.2 : petActive || chinActive ? 4.4 : this.asleep ? 0.55 : 1.3;
    const wagAmp = crossActive ? 0.36 : petActive || chinActive ? 0.28 : this.asleep ? 0.06 : 0.20;
    const tailYaw = Math.sin(t * wagSpeed) * wagAmp + tailActFlick + tailRecoil * 0.35;
    const tailPitch =
      Math.sin(t * 0.9 + 1.0) * 0.06 +
      this.stretchEnv * 0.38 +
      (petActive || chinActive ? 0.16 : 0) -
      (this.asleep ? 0.18 : 0) -
      tailRecoil * 0.25;

    const curiousAmt =
      (act?.kind === 'tilt' || act?.kind === 'look' ? actEnv : 0) +
      (opts.isNight && !this.asleep ? 0.35 : 0);

    const pupilScale =
      1.0 +
      clamp(curiousAmt, 0, 1) * 0.18 +
      (boopActive ? -0.14 : 0) +
      (crossActive ? -0.18 : 0);

    return {
      pose: {
        bodyScaleX,
        bodyScaleY,
        bodyScaleZ,
        spinePitch,
        spineRoll,
        headPitch,
        headYaw,
        headRoll,
        earLZ: earSpr + (earActTwitch > 0 ? earActTwitch : 0),
        earRZ: -earSpr + (earActTwitch < 0 ? earActTwitch : 0),
        earPitch: crossActive ? -0.22 : petActive || chinActive ? -0.10 : 0,
        tailYaw,
        tailPitch,
        tailRecoil,
        pupilX: clamp(gazeX * 0.24, -0.26, 0.26),
        pupilY: clamp(gazeY * 0.18, -0.20, 0.20),
        pupilCrossEye: boopCrossEye,
        pupilScale,
        blinkAmt,
        happyArcAmt: this.happyEnv,
        crossAmt: this.crossEnv,
        curiousAmt: clamp(curiousAmt, 0, 1),
        yawnAmt: this.yawnEnv,
        kneadPhase: this.kneadPhase,
        kneadAmt: this.kneadEnv,
        showAngerMark: crossActive,
        isSleeping: this.asleep,
      },
      autoFx,
    };
  }
}
