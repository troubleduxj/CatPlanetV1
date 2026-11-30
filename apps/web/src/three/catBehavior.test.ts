import { describe, expect, it } from 'vitest';
import { CatBehaviorBrain, Spring1D } from './catBehavior';

describe('Spring1D', () => {
  it('converges smoothly to target and responds to impulse kicks', () => {
    const s = new Spring1D(0, 4.0, 0.7);
    s.kick(5.0);
    const first = s.step(0, 0.016);
    expect(first).toBeGreaterThan(0);

    let v = first;
    for (let i = 0; i < 180; i++) {
      v = s.step(1.0, 0.016);
    }
    expect(v).toBeCloseTo(1.0, 2);
  });
});

describe('CatBehaviorBrain', () => {
  it('escalates 3 rapid tail pokes into grumpy cross mode and soothes instantly on head pet', () => {
    const brain = new CatBehaviorBrain(['calm'], () => 0.5);

    const p1 = brain.interact('tail');
    expect(p1.sound).toBe('tail-chirp');
    expect(brain.isGrumpy).toBe(false);

    brain.step(0.5, { pointerX: 0, pointerY: 0, gazeFollow: true, chubbiness: 1 });
    const p2 = brain.interact('tail');
    expect(p2.sound).toBe('tail-chirp');
    expect(brain.isGrumpy).toBe(false);

    brain.step(0.5, { pointerX: 0, pointerY: 0, gazeFollow: true, chubbiness: 1 });
    const p3 = brain.interact('tail');
    expect(p3.sound).toBe('tail-grumpy');
    expect(p3.fx?.kind).toBe('anger');
    expect(brain.isGrumpy).toBe(true);

    const { pose: grumpyPose } = brain.step(0.25, {
      pointerX: 0,
      pointerY: 0,
      gazeFollow: true,
      chubbiness: 1,
    });
    expect(grumpyPose.showAngerMark).toBe(true);
    expect(grumpyPose.crossAmt).toBeGreaterThan(0.5);

    const soothe = brain.interact('head');
    expect(soothe.soothedAnger).toBe(true);
    expect(soothe.sound).toBe('purr-head');
    expect(brain.isGrumpy).toBe(false);
  });

  it('triggers cross-eyed nose boop sneeze and chin-scratch bliss', () => {
    const brain = new CatBehaviorBrain([], () => 0.4);
    const boop = brain.interact('nose');
    expect(boop.sound).toBe('boop-sneeze');
    expect(boop.fx?.kind).toBe('sneeze');
    expect(brain.isBooped).toBe(true);

    const { pose } = brain.step(0.2, {
      pointerX: 0,
      pointerY: 0,
      gazeFollow: true,
      chubbiness: 1,
    });
    expect(pose.pupilCrossEye).toBeGreaterThan(0.8);

    const chin = brain.interact('chin');
    expect(chin.sound).toBe('purr-chin');
    expect(brain.isBooped).toBe(false);
    expect(brain.isPetting).toBe(true);
  });

  it('triggers post-petting kneading and night-time sleep Zzz when idle', () => {
    const brain = new CatBehaviorBrain(['sleepy'], () => 0.5);
    brain.interact('head');

    // Step past petting end (1.65s) + 1s delay -> triggers knead
    let sawKnead = false;
    for (let i = 0; i < 120; i++) {
      brain.step(0.05, { pointerX: 0, pointerY: 0, gazeFollow: true, isNight: false, chubbiness: 1 });
      if (brain.currentIdleKind === 'knead') sawKnead = true;
    }
    expect(sawKnead).toBe(true);

    // Prolonged quiet night -> falls asleep and emits Zzz
    let sawSleep = false;
    let sawZzz = false;
    for (let i = 0; i < 400; i++) {
      const { pose, autoFx } = brain.step(0.08, {
        pointerX: 0,
        pointerY: 0,
        gazeFollow: true,
        isNight: true,
        chubbiness: 1,
      });
      if (pose.isSleeping) sawSleep = true;
      if (autoFx?.kind === 'zzz') sawZzz = true;
    }
    expect(sawSleep).toBe(true);
    expect(sawZzz).toBe(true);
  });

  it('remains unconditionally stable at 10 FPS (dt=0.1) under rapid repeated clicks with zero NaN or head-flip', () => {
    const brain = new CatBehaviorBrain(['playful'], () => 0.5);
    const zones = ['nose', 'head', 'chin', 'tail', 'body'] as const;

    for (let i = 0; i < 60; i++) {
      if (i % 2 === 0) brain.interact(zones[i % zones.length]!);
      const { pose } = brain.step(0.1, {
        pointerX: i % 2 === 0 ? 1 : -1,
        pointerY: 0.8,
        gazeFollow: true,
        isNight: false,
        chubbiness: 1.1,
      });
      expect(Number.isFinite(pose.headPitch)).toBe(true);
      expect(Number.isFinite(pose.headYaw)).toBe(true);
      expect(Number.isFinite(pose.headRoll)).toBe(true);
      expect(Number.isFinite(pose.bodyScaleY)).toBe(true);
      expect(Math.abs(pose.headPitch)).toBeLessThanOrEqual(0.35);
      expect(Math.abs(pose.headYaw)).toBeLessThanOrEqual(0.53);
      expect(Math.abs(pose.headRoll)).toBeLessThanOrEqual(0.31);
    }
  });
});
