import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createPortal, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { getPlanetData } from './planetData';
import {
  CatBehaviorBrain,
  type CatFxBurst,
  type CatFxKind,
  type CatHitZone,
} from './catBehavior';
import {
  applyDualTrackVelvetRim,
  createAnalyticalEyeMaterial,
  createBodyCoatTexture,
  createExportEyeTexture,
  createHeadCoatTexture,
  createNameTagTexture,
  getFeltBumpTexture,
  isDarkFurColor,
} from './catMaterials';
import { felineAudio } from '../lib/catAudio';
import { useGraphicsQuality } from './graphicsQuality';
import { CAT_PRESETS } from '../data/presets';
import { resolveCatMorph } from '../lib/catMorph';
import type { CatMorphParams, PlanetConfig, PresetId } from '../types';

const CAT_GLB_URL = '/models/cat-base.glb';
useGLTF.preload(CAT_GLB_URL);

/* ---------- helpers ---------- */

function setMorphInfluence(mesh: THREE.Mesh | undefined, name: string, value: number) {
  if (!mesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
  const idx = mesh.morphTargetDictionary[name];
  if (idx !== undefined) {
    mesh.morphTargetInfluences[idx] = value;
  }
}

/* ---------- figurine-style headwear (mounted at Socket_Headwear) ---------- */

function Headwear({
  kind,
  accent,
}: {
  kind: CatMorphParams['headwear'];
  accent: string;
}) {
  if (kind === 'none') return null;

  if (kind === 'flower') {
    return (
      <group position={[-0.12, -0.01, 0.06]} rotation={[0.22, -0.18, 0.36]}>
        {[0, 1, 2, 3, 4].map((i) => {
          const a = (i / 5) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(a) * 0.044, 0, Math.sin(a) * 0.044]} castShadow>
              <sphereGeometry args={[0.028, 12, 8]} />
              <meshStandardMaterial color="#f7b8cc" roughness={0.78} />
            </mesh>
          );
        })}
        <mesh position={[0, 0.014, 0]} castShadow>
          <sphereGeometry args={[0.024, 12, 8]} />
          <meshStandardMaterial color="#f6cc5c" roughness={0.55} />
        </mesh>
      </group>
    );
  }

  if (kind === 'beret') {
    return (
      <group position={[0.025, 0.018, -0.01]} rotation={[0.08, 0, -0.18]}>
        <mesh scale={[1.18, 0.42, 1.08]} castShadow>
          <sphereGeometry args={[0.165, 20, 14]} />
          <meshStandardMaterial color={accent} roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.075, 0]} castShadow>
          <capsuleGeometry args={[0.011, 0.032, 6, 8]} />
          <meshStandardMaterial color={accent} roughness={0.9} />
        </mesh>
      </group>
    );
  }

  if (kind === 'crown') {
    return (
      <group position={[0, 0.025, 0.015]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.078, 0.07, 0.056, 18]} />
          <meshStandardMaterial color="#ecc04d" metalness={0.52} roughness={0.32} />
        </mesh>
        {[0, 1, 2, 3, 4].map((i) => {
          const a = (i / 5) * Math.PI * 2;
          return (
            <group key={i} position={[Math.cos(a) * 0.066, 0.042, Math.sin(a) * 0.066]}>
              <mesh castShadow>
                <coneGeometry args={[0.022, 0.05, 8]} />
                <meshStandardMaterial color="#f4cf66" metalness={0.52} roughness={0.3} />
              </mesh>
              <mesh position={[0, 0.028, 0]}>
                <sphereGeometry args={[0.012, 8, 6]} />
                <meshStandardMaterial color="#fff1b8" metalness={0.4} roughness={0.25} />
              </mesh>
            </group>
          );
        })}
      </group>
    );
  }

  if (kind === 'leaf') {
    return (
      <group position={[0, 0.01, 0.015]}>
        <mesh position={[0, 0.038, 0]} castShadow>
          <capsuleGeometry args={[0.009, 0.065, 6, 8]} />
          <meshStandardMaterial color="#5f8f4e" roughness={0.82} />
        </mesh>
        <mesh position={[0.048, 0.082, 0]} rotation={[0, 0, -0.48]} scale={[1.65, 0.42, 0.92]} castShadow>
          <sphereGeometry args={[0.034, 12, 8]} />
          <meshStandardMaterial color="#7eb964" roughness={0.78} />
        </mesh>
        <mesh position={[-0.04, 0.072, 0.01]} rotation={[0.18, 0, 0.56]} scale={[1.35, 0.36, 0.82]} castShadow>
          <sphereGeometry args={[0.028, 12, 8]} />
          <meshStandardMaterial color="#6ea855" roughness={0.78} />
        </mesh>
      </group>
    );
  }

  return (
    <mesh position={[0, 0.135, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.145, 0.016, 12, 32]} />
      <meshStandardMaterial
        color="#ffeaa8"
        emissive="#ffd266"
        emissiveIntensity={1.2}
        roughness={0.22}
      />
    </mesh>
  );
}

/* ---------- 3D Engraved Champagne-Gold Fish Name Tag ---------- */

function FishNameTag({ catName, yOffset }: { catName: string; yOffset: number }) {
  const tex = useMemo(() => createNameTagTexture(catName), [catName]);
  useEffect(() => () => tex.dispose(), [tex]);

  return (
    <group position={[0, yOffset, 0.178]} rotation={[-0.12, 0, 0]}>
      {/* tiny top ring */}
      <mesh position={[0, 0.038, 0]}>
        <torusGeometry args={[0.011, 0.0032, 6, 12]} />
        <meshStandardMaterial color="#edc254" metalness={0.72} roughness={0.24} />
      </mesh>
      {/* cute fish-pill engraved plaque */}
      <mesh castShadow>
        <boxGeometry args={[0.124, 0.058, 0.014]} />
        <meshStandardMaterial color="#f0c75a" metalness={0.58} roughness={0.28} />
      </mesh>
      {/* front engraved label */}
      <mesh position={[0, 0, 0.0078]}>
        <planeGeometry args={[0.120, 0.054]} />
        <meshStandardMaterial map={tex} metalness={0.35} roughness={0.34} />
      </mesh>
      {/* little fish tail fins on right side */}
      <mesh position={[0.070, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.45]}>
        <coneGeometry args={[0.025, 0.032, 4]} />
        <meshStandardMaterial color="#e8bc4a" metalness={0.68} roughness={0.26} />
      </mesh>
    </group>
  );
}

/* ---------- figurine-style neck accessory (mounted at Socket_Neck) ---------- */

function NeckAccessory({
  kind,
  color,
  hasBell,
  catName,
}: {
  kind: CatMorphParams['neckAccessory'];
  color: string;
  hasBell: boolean;
  catName?: string;
}) {
  if (kind === 'none') return null;

  if (kind === 'collar') {
    const cleanName = catName?.trim();
    return (
      <group position={[0, 0, 0.008]} rotation={[0.16, 0, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.155, 0.024, 14, 30]} />
          <meshStandardMaterial color={color} roughness={0.74} />
        </mesh>
        {hasBell && (
          <group position={[0, -0.028, 0.168]}>
            <mesh castShadow>
              <sphereGeometry args={[0.034, 14, 12]} />
              <meshStandardMaterial color="#f0c85c" metalness={0.72} roughness={0.22} />
            </mesh>
            <mesh position={[0, -0.012, 0.030]}>
              <sphereGeometry args={[0.0085, 8, 6]} />
              <meshStandardMaterial color="#4e3818" roughness={0.6} />
            </mesh>
          </group>
        )}
        {cleanName && (
          <FishNameTag catName={cleanName} yOffset={hasBell ? -0.078 : -0.044} />
        )}
      </group>
    );
  }

  if (kind === 'scarf') {
    return (
      <group position={[0, -0.008, 0.01]} rotation={[0.14, 0, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.165, 0.044, 14, 30]} />
          <meshStandardMaterial color={color} roughness={0.94} />
        </mesh>
        <mesh position={[0.072, -0.095, 0.145]} rotation={[0.24, 0, -0.14]} castShadow>
          <capsuleGeometry args={[0.032, 0.12, 8, 12]} />
          <meshStandardMaterial color={color} roughness={0.94} />
        </mesh>
        <mesh position={[0.055, -0.012, 0.155]} castShadow>
          <sphereGeometry args={[0.042, 12, 10]} />
          <meshStandardMaterial color={color} roughness={0.94} />
        </mesh>
      </group>
    );
  }

  return (
    <group position={[0, -0.012, 0.168]}>
      <mesh position={[-0.046, 0, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[1, 1, 0.65]} castShadow>
        <coneGeometry args={[0.04, 0.072, 10]} />
        <meshStandardMaterial color={color} roughness={0.76} />
      </mesh>
      <mesh position={[0.046, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.65]} castShadow>
        <coneGeometry args={[0.04, 0.072, 10]} />
        <meshStandardMaterial color={color} roughness={0.76} />
      </mesh>
      <mesh castShadow>
        <sphereGeometry args={[0.024, 10, 8]} />
        <meshStandardMaterial color={color} roughness={0.68} />
      </mesh>
    </group>
  );
}

/* ---------- 3D Expressive Open Yawn Mouth (with cute pink tongue!) ---------- */

function YawnMouth({ yawnRef }: { yawnRef: React.MutableRefObject<number> }) {
  const groupRef = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    const amt = yawnRef.current;
    g.visible = amt > 0.04;
    if (g.visible) {
      g.scale.set(0.65 + amt * 0.45, Math.max(0.08, amt * 1.15), 1);
    }
  });
  return (
    <group ref={groupRef} position={[0, -0.062, 0.256]} visible={false}>
      {/* deep warm rose interior */}
      <mesh scale={[1, 1.18, 0.4]}>
        <sphereGeometry args={[0.036, 14, 10]} />
        <meshStandardMaterial color="#5c2230" roughness={0.85} />
      </mesh>
      {/* cute little curled pink tongue */}
      <mesh position={[0, -0.018, 0.012]} scale={[0.92, 0.65, 0.45]}>
        <sphereGeometry args={[0.026, 12, 8]} />
        <meshStandardMaterial color="#f58fa3" roughness={0.55} />
      </mesh>
    </group>
  );
}

/* ---------- Expressive FX Sprites (Hearts, Sparkles, Sneeze Puff, Anger 💢, Zzz) ---------- */

const fxTexCache = new Map<CatFxKind, THREE.CanvasTexture>();

function getFxTexture(kind: CatFxKind): THREE.CanvasTexture {
  const cached = fxTexCache.get(kind);
  if (cached) return cached;

  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  if (kind === 'heart') {
    ctx.save();
    ctx.translate(size / 2, size * 0.56);
    ctx.fillStyle = '#ff9eb5';
    ctx.shadowColor = 'rgba(255, 174, 196, 0.65)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.bezierCurveTo(-34, -2, -32, -30, -14, -30);
    ctx.bezierCurveTo(-4, -30, 0, -20, 0, -16);
    ctx.bezierCurveTo(0, -20, 4, -30, 14, -30);
    ctx.bezierCurveTo(32, -30, 34, -2, 0, 22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (kind === 'sparkle') {
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.fillStyle = '#ffe994';
    ctx.shadowColor = 'rgba(255, 226, 120, 0.7)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? 34 : 11;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (kind === 'sneeze') {
    const g = ctx.createRadialGradient(48, 48, 8, 48, 48, 36);
    g.addColorStop(0, 'rgba(248, 252, 255, 0.95)');
    g.addColorStop(0.65, 'rgba(224, 240, 255, 0.75)');
    g.addColorStop(1, 'rgba(224, 240, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(48, 48, 36, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'anger') {
    ctx.lineCap = 'round';
    const drawCross = () => {
      for (const [cx, cy, a0, a1] of [
        [20, 20, 0.1, 1.45],
        [76, 20, 1.7, 3.05],
        [76, 76, 3.25, 4.6],
        [20, 76, 4.82, 6.18],
      ]) {
        ctx.beginPath();
        ctx.arc(cx, cy, 22, a0, a1);
        ctx.stroke();
      }
    };
    ctx.strokeStyle = '#3a1a1a';
    ctx.lineWidth = 18;
    drawCross();
    ctx.strokeStyle = '#ff5a52';
    ctx.lineWidth = 10;
    drawCross();
  } else {
    // zzz
    ctx.font = '800 56px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(30, 36, 56, 0.72)';
    ctx.strokeText('Z', 48, 52);
    ctx.fillStyle = '#eef4ff';
    ctx.fillText('Z', 48, 52);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  fxTexCache.set(kind, tex);
  return tex;
}

interface ActiveFxSlot {
  active: boolean;
  kind: CatFxKind;
  t0: number;
  dur: number;
  x0: number;
  y0: number;
  z0: number;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
}

const FX_POOL_SIZE = 10;

function CatFxLayer({
  queueRef,
  angerVisibleRef,
}: {
  queueRef: React.MutableRefObject<CatFxBurst[]>;
  angerVisibleRef: React.MutableRefObject<boolean>;
}) {
  const spritesRef = useRef<(THREE.Sprite | null)[]>([]);
  const angerSpriteRef = useRef<THREE.Sprite>(null);
  const slotsRef = useRef<ActiveFxSlot[]>(
    Array.from({ length: FX_POOL_SIZE }, () => ({
      active: false,
      kind: 'heart' as CatFxKind,
      t0: -10,
      dur: 1.2,
      x0: 0,
      y0: 0,
      z0: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      baseScale: 0.13,
    })),
  );
  const nextSlotRef = useRef(0);
  const angerTex = useMemo(() => getFxTexture('anger'), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;

    // Drain newly queued bursts
    const q = queueRef.current;
    while (q.length > 0) {
      const burst = q.shift()!;
      if (burst.kind === 'anger') continue; // handled by dedicated pulsing anger badge
      for (let i = 0; i < burst.count; i++) {
        const slot = slotsRef.current[nextSlotRef.current % FX_POOL_SIZE]!;
        nextSlotRef.current += 1;
        slot.active = true;
        slot.kind = burst.kind;
        slot.t0 = t + i * 0.1;
        if (burst.kind === 'sneeze') {
          slot.dur = 0.92;
          slot.x0 = (i === 0 ? -0.045 : 0.045);
          slot.y0 = -0.23;
          slot.z0 = 0.29;
          slot.vx = (i === 0 ? -0.20 : 0.20);
          slot.vy = -0.02;
          slot.vz = 0.36;
          slot.baseScale = 0.17;
        } else if (burst.kind === 'zzz') {
          slot.dur = 2.2;
          slot.x0 = 0.16;
          slot.y0 = 0.06;
          slot.z0 = 0.06;
          slot.vx = 0.09;
          slot.vy = 0.24;
          slot.vz = 0.02;
          slot.baseScale = 0.12;
        } else if (burst.kind === 'sparkle') {
          slot.dur = 0.95;
          slot.x0 = (i % 2 === 0 ? -0.15 : 0.15);
          slot.y0 = 0.06;
          slot.z0 = 0.08;
          slot.vx = (i % 2 === 0 ? -0.10 : 0.10);
          slot.vy = 0.28;
          slot.vz = 0.05;
          slot.baseScale = 0.12;
        } else {
          // heart
          slot.dur = 1.25;
          slot.x0 = (i - (burst.count - 1) * 0.5) * 0.11;
          slot.y0 = 0.08;
          slot.z0 = 0.08;
          slot.vx = (Math.random() - 0.5) * 0.08;
          slot.vy = 0.30 + Math.random() * 0.08;
          slot.vz = 0.03;
          slot.baseScale = 0.12 + (i % 2) * 0.025;
        }
      }
    }

    // Step active pool sprites
    for (let i = 0; i < FX_POOL_SIZE; i++) {
      const sp = spritesRef.current[i];
      const slot = slotsRef.current[i]!;
      if (!sp) continue;
      if (!slot.active) {
        sp.visible = false;
        continue;
      }
      const local = t - slot.t0;
      if (local < 0) {
        sp.visible = false;
        continue;
      }
      if (local > slot.dur) {
        slot.active = false;
        sp.visible = false;
        continue;
      }
      const p = local / slot.dur;
      sp.visible = true;
      const mat = sp.material as THREE.SpriteMaterial;
      const tex = getFxTexture(slot.kind);
      if (mat.map !== tex) {
        mat.map = tex;
        mat.needsUpdate = true;
      }
      sp.position.set(
        slot.x0 + slot.vx * local + Math.sin(p * Math.PI * 2 + i) * 0.025,
        slot.y0 + slot.vy * local,
        slot.z0 + slot.vz * local,
      );
      const pop = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8;
      const s = slot.baseScale * (0.65 + 0.5 * Math.sin(Math.min(1, p * 2.4) * Math.PI * 0.5));
      sp.scale.set(s, s, 1);
      mat.opacity = Math.max(0, pop * 0.94);
    }

    // Dedicated pulsing anger cross mark 💢 near right temple when grumpy
    const angerSp = angerSpriteRef.current;
    if (angerSp) {
      angerSp.visible = angerVisibleRef.current;
      if (angerSp.visible) {
        const pulse = 0.13 + Math.sin(t * 14) * 0.02;
        angerSp.scale.set(pulse, pulse, 1);
      }
    }
  });

  return (
    <group>
      {Array.from({ length: FX_POOL_SIZE }).map((_, i) => (
        <sprite
          key={i}
          visible={false}
          ref={(el) => {
            spritesRef.current[i] = el;
          }}
        >
          <spriteMaterial transparent opacity={0} depthWrite={false} />
        </sprite>
      ))}
      <sprite ref={angerSpriteRef} position={[0.20, 0.06, 0.12]} visible={false}>
        <spriteMaterial map={angerTex} transparent opacity={0.95} depthWrite={false} />
      </sprite>
    </group>
  );
}

/* ---------- Quadruped Locomotion State (driven by CourtyardCat) ---------- */

export interface CatLocomotionState {
  /** 0 = seated figurine, 1 = standing/walking horizontal quadruped */
  walkBlend: number;
  /** distance-coupled 4-beat feline lateral gait cycle phase (radians) */
  walkPhase: number;
  /** 0..1 active stride amplitude (0 while pausing, 1 at full walk speed) */
  walkAmp: number;
  /** subtle head look-into-turn yaw (radians) */
  turnYaw: number;
}

/* ---------- main GLB-powered CatBody with full P0+P1 Soul Engine + Quadruped Gait ---------- */

function CatBody({
  presetId,
  furColor,
  morphInput,
  catName,
  personality,
  isNight = false,
  onPet,
  gazeFollow = true,
  enableAudio = true,
  locomotionRef,
}: {
  presetId: PresetId;
  furColor?: string;
  morphInput?: Partial<CatMorphParams>;
  catName?: string;
  personality?: string[];
  isNight?: boolean;
  onPet?: (zone?: CatHitZone) => void;
  gazeFollow?: boolean;
  enableAudio?: boolean;
  locomotionRef?: React.MutableRefObject<CatLocomotionState>;
}) {
  const p = CAT_PRESETS[presetId];
  const m = useMemo(() => resolveCatMorph(presetId, morphInput), [presetId, morphInput]);
  const quality = useGraphicsQuality();
  const pointer = useThree((s) => s.pointer);

  const gltf = useGLTF(CAT_GLB_URL);

  // Deep-clone scene graph per instance with isolated morphTargetInfluences arrays
  const { sceneClone, nodes } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const map: Record<string, THREE.Object3D> = {};
    clone.traverse((obj) => {
      if (obj.name) map[obj.name] = obj;
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.morphTargetInfluences) {
          mesh.morphTargetInfluences = [...mesh.morphTargetInfluences];
        }
      }
    });
    return { sceneClone: clone, nodes: map };
  }, [gltf.scene]);

  // Behavioral brain (persists smoothly across prop changes)
  const brainRef = useRef<CatBehaviorBrain | null>(null);
  if (!brainRef.current) {
    brainRef.current = new CatBehaviorBrain(personality);
  }
  useEffect(() => {
    brainRef.current?.setPersonalities(personality);
  }, [personality]);

  // Procedural warm clay / needle-felt textures
  const headMap = useMemo(
    () => createHeadCoatTexture(p, presetId, furColor, m),
    [p, presetId, furColor, m],
  );
  const bodyMap = useMemo(
    () => createBodyCoatTexture(p, presetId, furColor, m),
    [p, presetId, furColor, m],
  );
  const leftExportEyeMap = useMemo(
    () => createExportEyeTexture(m.leftEyeColor, m.eyeStyle),
    [m.leftEyeColor, m.eyeStyle],
  );
  const rightExportEyeMap = useMemo(
    () => createExportEyeTexture(m.rightEyeColor, m.eyeStyle),
    [m.rightEyeColor, m.eyeStyle],
  );

  const feltBump = useMemo(
    () => (quality.tier === 'low' ? null : getFeltBumpTexture()),
    [quality.tier],
  );

  const darkFur = useMemo(() => isDarkFurColor(p, furColor), [p, furColor]);

  // Dual-track matte felt body + analytical GPU live eyes (with GLTFExporter fallback!)
  const materials = useMemo(() => {
    const baseRoughness = m.furFluff === 'long' ? 0.93 : m.furFluff === 'plush' ? 0.90 : 0.86;
    const sheenVal = m.furFluff === 'long' ? 0.78 : m.furFluff === 'plush' ? 0.62 : 0.48;
    const rimHex = p.belly ?? '#fff5e6';
    const bumpScale = quality.tier === 'low' ? 0 : m.furFluff === 'long' ? 0.0085 : 0.006;

    const headFur = new THREE.MeshPhysicalMaterial({
      map: headMap,
      bumpMap: feltBump,
      bumpScale,
      vertexColors: true,
      color: '#ffffff',
      roughness: baseRoughness,
      metalness: 0,
      sheen: sheenVal,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(rimHex),
    });

    const bodyFur = new THREE.MeshPhysicalMaterial({
      map: bodyMap,
      bumpMap: feltBump,
      bumpScale,
      vertexColors: true,
      color: '#ffffff',
      roughness: baseRoughness,
      metalness: 0,
      sheen: sheenVal,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(rimHex),
    });

    const earOuterColor =
      !furColor && presetId === 'ragdoll'
        ? p.patch ?? p.body
        : furColor && /^#[0-9a-fA-F]{6}$/.test(furColor)
          ? furColor
          : p.body;

    const earOuter = new THREE.MeshPhysicalMaterial({
      bumpMap: feltBump,
      bumpScale,
      vertexColors: true,
      color: earOuterColor,
      roughness: baseRoughness,
      metalness: 0,
      sheen: sheenVal,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(rimHex),
    });

    const earInner = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: presetId === 'ragdoll' && !furColor ? (p.patch ?? p.earInner) : p.earInner,
      roughness: 0.92,
      metalness: 0,
    });

    const pawMat = new THREE.MeshPhysicalMaterial({
      bumpMap: feltBump,
      bumpScale: bumpScale * 0.85,
      vertexColors: true,
      color: m.pawSocks ? (p.belly ?? '#faf5ec') : earOuterColor,
      roughness: 0.88,
      metalness: 0,
      sheen: 0.45,
      sheenRoughness: 0.75,
      sheenColor: new THREE.Color('#fff9f0'),
    });

    const tailMat = new THREE.MeshPhysicalMaterial({
      map: bodyMap,
      bumpMap: feltBump,
      bumpScale,
      vertexColors: true,
      color: !furColor && presetId === 'ragdoll' ? new THREE.Color(p.patch ?? '#ffffff') : '#ffffff',
      roughness: baseRoughness,
      metalness: 0,
      sheen: sheenVal,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(rimHex),
    });

    if (quality.tier !== 'low') {
      const rimStrength = m.furFluff === 'long' ? 0.32 : 0.24;
      applyDualTrackVelvetRim(headFur, rimHex, rimStrength, darkFur);
      applyDualTrackVelvetRim(bodyFur, rimHex, rimStrength, darkFur);
      applyDualTrackVelvetRim(earOuter, rimHex, rimStrength, darkFur);
      applyDualTrackVelvetRim(tailMat, rimHex, rimStrength, darkFur);
    }

    // Analytical GPU live eye shaders (left = +1, right = -1)
    const lidHex = furColor && /^#[0-9a-fA-F]{6}$/.test(furColor) ? furColor : p.body;
    const leftEye = createAnalyticalEyeMaterial(m.leftEyeColor, m.eyeStyle, 1, lidHex);
    const rightEye = createAnalyticalEyeMaterial(m.rightEyeColor, m.eyeStyle, -1, lidHex);

    // GLTFExporter-compatible fallback eye materials
    const leftEyeExport = new THREE.MeshPhysicalMaterial({
      map: leftExportEyeMap,
      color: '#ffffff',
      roughness: 0.14,
      metalness: 0,
      clearcoat: 0.45,
    });
    const rightEyeExport = new THREE.MeshPhysicalMaterial({
      map: rightExportEyeMap,
      color: '#ffffff',
      roughness: 0.14,
      metalness: 0,
      clearcoat: 0.45,
    });

    const nose = new THREE.MeshPhysicalMaterial({
      color: m.noseColor,
      roughness: 0.26,
      metalness: 0,
      clearcoat: 0.85,
      clearcoatRoughness: 0.15,
    });

    const mouth = new THREE.MeshStandardMaterial({
      color: darkFur ? '#a59a92' : '#3f2a24',
      roughness: 0.78,
      metalness: 0,
    });

    return {
      headFur,
      bodyFur,
      earOuter,
      earInner,
      pawMat,
      tailMat,
      leftEye,
      rightEye,
      leftEyeExport,
      rightEyeExport,
      nose,
      mouth,
    };
  }, [
    headMap,
    bodyMap,
    leftExportEyeMap,
    rightExportEyeMap,
    feltBump,
    darkFur,
    p,
    presetId,
    furColor,
    m.furFluff,
    m.pawSocks,
    m.noseColor,
    m.leftEyeColor,
    m.rightEyeColor,
    m.eyeStyle,
    quality.tier,
  ]);

  useEffect(() => () => headMap.dispose(), [headMap]);
  useEffect(() => () => bodyMap.dispose(), [bodyMap]);
  useEffect(() => () => leftExportEyeMap.dispose(), [leftExportEyeMap]);
  useEffect(() => () => rightExportEyeMap.dispose(), [rightExportEyeMap]);
  useEffect(() => {
    return () => {
      Object.values(materials).forEach((mat) => mat.dispose());
    };
  }, [materials]);

  // Bind materials, morph targets, ear scale, and tail variant visibility
  useEffect(() => {
    const bindMat = (name: string, mat: THREE.Material, exportMat?: THREE.Material) => {
      const mesh = nodes[name] as THREE.Mesh | undefined;
      if (mesh && mesh.isMesh) {
        mesh.material = mat;
        if (exportMat) {
          mesh.userData.exportMaterial = exportMat;
        }
      }
    };

    bindMat('CatHead', materials.headFur);
    bindMat('CatBody', materials.bodyFur);
    for (const suf of ['FL', 'FR', 'BL', 'BR']) {
      bindMat(`Leg${suf}`, materials.bodyFur);
      bindMat(`Paw${suf}`, materials.pawMat);
    }
    bindMat('EarL', materials.earOuter);
    bindMat('EarR', materials.earOuter);
    bindMat('EarInnerL', materials.earInner);
    bindMat('EarInnerR', materials.earInner);
    bindMat('EyeL', materials.leftEye, materials.leftEyeExport);
    bindMat('EyeR', materials.rightEye, materials.rightEyeExport);
    bindMat('CatNose', materials.nose);
    bindMat('CatMouth', materials.mouth);
    bindMat('CatWhiskers', materials.mouth);
    bindMat('Tail_Curved', materials.tailMat);
    bindMat('Tail_Fluffy', materials.tailMat);
    bindMat('Tail_Bobtail', materials.tailMat);

    const chubbyInfluence = THREE.MathUtils.clamp((m.chubbiness - 0.92) / 0.30, 0, 1);
    const fluffInfluence = m.furFluff === 'long' ? 1 : m.furFluff === 'plush' ? 0.42 : 0;
    const earRounded = m.earStyle === 'rounded' ? 1 : 0;
    const earFolded = m.earStyle === 'folded' ? 1 : 0;

    setMorphInfluence(nodes['CatBody'] as THREE.Mesh, 'Chubby', chubbyInfluence);
    setMorphInfluence(nodes['CatBody'] as THREE.Mesh, 'FluffLong', fluffInfluence);
    for (const suf of ['FL', 'FR', 'BL', 'BR']) {
      setMorphInfluence(nodes[`Leg${suf}`] as THREE.Mesh, 'Chubby', chubbyInfluence);
      setMorphInfluence(nodes[`Paw${suf}`] as THREE.Mesh, 'Chubby', chubbyInfluence);
    }
    setMorphInfluence(nodes['CatHead'] as THREE.Mesh, 'Chubby', chubbyInfluence);
    setMorphInfluence(nodes['CatHead'] as THREE.Mesh, 'FluffLong', fluffInfluence);

    for (const earName of ['EarL', 'EarR', 'EarInnerL', 'EarInnerR']) {
      setMorphInfluence(nodes[earName] as THREE.Mesh, 'EarRounded', earRounded);
      setMorphInfluence(nodes[earName] as THREE.Mesh, 'EarFolded', earFolded);
    }

    if (nodes['EarPivotL']) nodes['EarPivotL'].scale.setScalar(m.earScale);
    if (nodes['EarPivotR']) nodes['EarPivotR'].scale.setScalar(m.earScale);

    if (nodes['Tail_Curved']) nodes['Tail_Curved'].visible = m.tailStyle === 'curved';
    if (nodes['Tail_Fluffy']) nodes['Tail_Fluffy'].visible = m.tailStyle === 'fluffy';
    if (nodes['Tail_Bobtail']) nodes['Tail_Bobtail'].visible = m.tailStyle === 'bobtail';
  }, [nodes, materials, m]);

  // Refs shared with sub-components (yawn mouth & FX layer)
  const rootRef = useRef<THREE.Group>(null);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const fxQueueRef = useRef<CatFxBurst[]>([]);
  const angerVisibleRef = useRef(false);
  const yawnAmtRef = useRef(0);

  // Store rest transforms (sitting pose) so physics springs and quadruped walk blend cleanly
  const rest = useMemo(() => {
    const getPos = (name: string) =>
      nodes[name] ? nodes[name].position.clone() : new THREE.Vector3();
    const getRot = (name: string) =>
      nodes[name] ? nodes[name].rotation.clone() : new THREE.Euler();
    const getScale = (name: string) =>
      nodes[name] ? nodes[name].scale.clone() : new THREE.Vector3(1, 1, 1);
    return {
      torsoPos: getPos('TorsoPivot'),
      torsoRot: getRot('TorsoPivot'),
      bodyPos: getPos('CatBody'),
      bodyRot: getRot('CatBody'),
      headPos: getPos('HeadPivot'),
      headRot: getRot('HeadPivot'),
      neckPos: getPos('Socket_Neck'),
      neckRot: getRot('Socket_Neck'),
      tailPos: getPos('TailPivot'),
      tailRot: getRot('TailPivot'),
      earL: getRot('EarPivotL'),
      earR: getRot('EarPivotR'),
      legFL: { pos: getPos('LegPivotFL'), rot: getRot('LegPivotFL'), scale: getScale('LegPivotFL') },
      legFR: { pos: getPos('LegPivotFR'), rot: getRot('LegPivotFR'), scale: getScale('LegPivotFR') },
      legBL: { pos: getPos('LegPivotBL'), rot: getRot('LegPivotBL'), scale: getScale('LegPivotBL') },
      legBR: { pos: getPos('LegPivotBR'), rot: getRot('LegPivotBR'), scale: getScale('LegPivotBR') },
    };
  }, [nodes]);

  useFrame((_, dt) => {
    const brain = brainRef.current;
    if (!brain) return;

    const { pose, autoFx } = brain.step(dt, {
      pointerX: pointer.x,
      pointerY: pointer.y,
      gazeFollow,
      isNight,
      chubbiness: m.chubbiness,
    });

    if (autoFx) fxQueueRef.current.push(autoFx);
    angerVisibleRef.current = pose.showAngerMark;
    yawnAmtRef.current = pose.yawnAmt;

    // Quadruped walking locomotion parameters (0 while sitting)
    const loco = locomotionRef?.current;
    const wb = loco ? THREE.MathUtils.clamp(loco.walkBlend, 0, 1) : 0;
    const phase = loco ? loco.walkPhase : 0;
    const wAmp = loco ? THREE.MathUtils.clamp(loco.walkAmp, 0, 1) * wb : 0;
    const turnYaw = loco ? loco.turnYaw * wb : 0;
    const pitch = 1.26 * wb; // ~72 deg smooth transition from sitting upright to horizontal feline spine

    // 1. TorsoPivot: smooth sit <-> stand/walk lift, pitch, and silky feline shoulder-hip slink
    const torsoObj = nodes['TorsoPivot'];
    if (torsoObj) {
      const glideBob = Math.sin(phase * 2) * 0.014 * wAmp;
      torsoObj.position.set(
        rest.torsoPos.x,
        rest.torsoPos.y + 0.105 * wb + glideBob,
        rest.torsoPos.z,
      );
      torsoObj.rotation.set(
        rest.torsoRot.x + pitch + pose.spinePitch * (1 - wb * 0.65),
        rest.torsoRot.y + Math.cos(phase) * 0.048 * wAmp,
        rest.torsoRot.z + pose.spineRoll * (1 - wb * 0.5) + Math.sin(phase) * 0.052 * wAmp,
      );
    }

    // 2. CatBody: breathing + gentle elongation into sleek quadruped feline torso
    const bodyObj = nodes['CatBody'];
    if (bodyObj) {
      bodyObj.position.set(rest.bodyPos.x, rest.bodyPos.y - 0.075 * wb, rest.bodyPos.z);
      bodyObj.scale.set(
        pose.bodyScaleX * THREE.MathUtils.lerp(1, 0.94, wb),
        pose.bodyScaleY * THREE.MathUtils.lerp(1, 1.38, wb),
        pose.bodyScaleZ * THREE.MathUtils.lerp(1, 0.94, wb),
      );
      bodyObj.rotation.copy(rest.bodyRot);
    }

    // 3. Articulated 4-Beat Feline Lateral Sequence Gait (BR -> FR -> BL -> FL)
    //    Swinging paw lifts cleanly off the ground during forward reach (cos > 0) and
    //    extends smoothly along the ground during stance pushback (cos <= 0).
    const stepLimb = (
      pivot: THREE.Object3D | undefined,
      base: { pos: THREE.Vector3; rot: THREE.Euler; scale: THREE.Vector3 },
      isFront: boolean,
      phaseOffset: number,
      kneadSign: number,
    ) => {
      if (!pivot) return;
      const lp = phase + phaseOffset;
      const swing = -Math.sin(lp) * (isFront ? 0.44 : 0.40) * wAmp;
      const lift = Math.max(0, Math.cos(lp)) * (isFront ? 0.15 : 0.14) * wAmp;

      if (isFront) {
        // Seated alternating "making biscuits" kneading when blissful
        const knead = pose.kneadAmt * (1 - wb);
        const kneadLift = knead * Math.max(0, Math.sin(pose.kneadPhase + kneadSign * Math.PI)) * 0.022;
        const kneadTilt = knead * Math.sin(pose.kneadPhase + kneadSign * Math.PI) * 0.14;

        pivot.position.set(
          base.pos.x,
          base.pos.y + 0.095 * wb + kneadLift,
          base.pos.z - 0.048 * wb,
        );
        pivot.rotation.set(
          base.rot.x - pitch + swing - kneadTilt,
          base.rot.y * (1 - wb),
          base.rot.z * (1 - wb),
        );
        pivot.scale.set(1, 1 - lift, 1);
      } else {
        // Smoothly unfurl tucked sitting hind legs into full walking hind legs
        pivot.position.set(
          base.pos.x,
          base.pos.y - 0.075 * wb,
          base.pos.z + 0.068 * wb,
        );
        pivot.rotation.set(
          THREE.MathUtils.lerp(base.rot.x, -pitch + swing, wb),
          THREE.MathUtils.lerp(base.rot.y, 0, wb),
          THREE.MathUtils.lerp(base.rot.z, 0, wb),
        );
        pivot.scale.set(
          THREE.MathUtils.lerp(base.scale.x, 1, wb),
          THREE.MathUtils.lerp(base.scale.y, 1 - lift, wb),
          THREE.MathUtils.lerp(base.scale.z, 1, wb),
        );
      }
    };

    stepLimb(nodes['LegPivotBR'], rest.legBR, false, 0.0, 0);
    stepLimb(nodes['LegPivotFR'], rest.legFR, true, Math.PI * 0.45, 0);
    stepLimb(nodes['LegPivotBL'], rest.legBL, false, Math.PI * 1.0, 0);
    stepLimb(nodes['LegPivotFL'], rest.legFL, true, Math.PI * 1.45, 1);

    // 4. Tail: rooted cleanly into rump, lifts into upright balance S-curve while walking
    const tailObj = nodes['TailPivot'];
    if (tailObj) {
      tailObj.position.set(
        rest.tailPos.x,
        rest.tailPos.y - 0.075 * wb,
        rest.tailPos.z + 0.078 * wb,
      );
      tailObj.rotation.set(
        rest.tailRot.x + pose.tailPitch * (1 - wb * 0.5) - (pitch - 0.24 * wb),
        rest.tailRot.y + pose.tailYaw * (1 - wb * 0.4) + Math.sin(phase + Math.PI * 0.5) * 0.30 * wAmp,
        rest.tailRot.z,
      );
    }

    // 5. Collar / Gold Fish Name Tag socket rides smoothly with neck
    const neckObj = nodes['Socket_Neck'];
    if (neckObj) {
      neckObj.position.set(
        rest.neckPos.x,
        rest.neckPos.y + 0.065 * wb,
        rest.neckPos.z - 0.045 * wb,
      );
      neckObj.rotation.set(rest.neckRot.x - 0.55 * wb, rest.neckRot.y, rest.neckRot.z);
    }

    // 6. Gyro-stabilized Head: stays level & alert in front of shoulders while walking
    const headObj = nodes['HeadPivot'];
    if (headObj) {
      headObj.position.set(
        rest.headPos.x,
        rest.headPos.y + 0.085 * wb,
        rest.headPos.z - 0.085 * wb,
      );
      headObj.rotation.set(
        rest.headRot.x + pose.headPitch * (1 - wb * 0.5) - (pitch - 0.04 * wb) + Math.sin(phase * 2) * 0.022 * wAmp,
        rest.headRot.y + pose.headYaw * (1 - wb * 0.6) + turnYaw,
        rest.headRot.z + pose.headRoll * (1 - wb * 0.5),
      );
    }

    // 7. Ears: spring bounce + airplane-ear relax/grump + single ear twitch
    const earL = nodes['EarPivotL'];
    const earR = nodes['EarPivotR'];
    if (earL) {
      earL.rotation.z = rest.earL.z + pose.earLZ;
      earL.rotation.x = rest.earL.x + pose.earPitch;
    }
    if (earR) {
      earR.rotation.z = rest.earR.z + pose.earRZ;
      earR.rotation.x = rest.earR.x + pose.earPitch;
    }

    // 6. Hide static ω mouth line while yawning wide
    if (nodes['CatMouth']) {
      nodes['CatMouth'].visible = pose.yawnAmt < 0.22;
    }

    // 7. Live analytical GPU eye shader uniforms (zero allocation!)
    const eyeScaleX = m.eyeStyle === 'almond' ? 1.08 : 1.0;
    if (nodes['EyePivotL']) nodes['EyePivotL'].scale.set(eyeScaleX, 1, 1);
    if (nodes['EyePivotR']) nodes['EyePivotR'].scale.set(eyeScaleX, 1, 1);

    const crossShift = pose.pupilCrossEye * 0.34;
    (materials.leftEye.uniforms.uPupilCenter.value as THREE.Vector2).set(
      pose.pupilX - crossShift,
      pose.pupilY - pose.pupilCrossEye * 0.12,
    );
    (materials.rightEye.uniforms.uPupilCenter.value as THREE.Vector2).set(
      pose.pupilX + crossShift,
      pose.pupilY - pose.pupilCrossEye * 0.12,
    );

    for (const eyeMat of [materials.leftEye, materials.rightEye]) {
      eyeMat.uniforms.uPupilScale.value = pose.pupilScale;
      eyeMat.uniforms.uBlink.value = pose.blinkAmt;
      eyeMat.uniforms.uHappyArc.value = pose.happyArcAmt;
      eyeMat.uniforms.uCross.value = pose.crossAmt;
      eyeMat.uniforms.uCurious.value = pose.curiousAmt;
    }
  });

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    };
  }, []);

  /** Determine exact feline hit zone from the raycasted mesh & local point. */
  const resolveHitZone = (e: ThreeEvent<PointerEvent>): CatHitZone => {
    const name = e.object?.name ?? '';
    if (name === 'CatNose') return 'nose';
    if (name.startsWith('Tail_')) return 'tail';
    if (name === 'CatMouth') return 'nose';
    if (name === 'CatWhiskers') return 'chin';
    if (name.startsWith('Ear')) return 'head';
    if (name === 'CatHead' || name === 'EyeL' || name === 'EyeR') {
      const headPivot = nodes['HeadPivot'];
      if (headPivot) {
        const local = headPivot.worldToLocal(e.point.clone());
        // Generous front-center nose/muzzle boop circle around (0, -0.028, +0.24)
        const dNose = Math.hypot(local.x, local.y + 0.028);
        if (dNose < 0.095 && local.z > 0.13) {
          return 'nose';
        }
        // Lower chin front -> chin scratch bliss!
        if (Math.abs(local.x) < 0.14 && local.y <= -0.07 && local.z > 0.05) {
          return 'chin';
        }
      }
      return 'head';
    }
    return 'body';
  };

  const interactive = Boolean(onPet);

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!interactive) return;
    e.stopPropagation();
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (!interactive || !pointerDownRef.current) return;
    const dx = e.clientX - pointerDownRef.current.x;
    const dy = e.clientY - pointerDownRef.current.y;
    pointerDownRef.current = null;
    if (dx * dx + dy * dy <= 36) {
      e.stopPropagation();
      const zone = resolveHitZone(e);
      const res = brainRef.current?.interact(zone);
      if (res) {
        if (res.fx) fxQueueRef.current.push(res.fx);
        if (enableAudio) {
          if (res.sound === 'purr-head') felineAudio.playPurr('head');
          else if (res.sound === 'purr-chin') felineAudio.playPurr('chin');
          else if (res.sound === 'boop-sneeze') felineAudio.playBoopSneeze();
          else if (res.sound === 'tail-chirp') felineAudio.playTailChirp(false);
          else if (res.sound === 'tail-grumpy') felineAudio.playTailChirp(true);
        }
      }
      onPet?.(zone);
    }
  };

  const headPivot = nodes['HeadPivot'];
  const headSocket = nodes['Socket_Headwear'];
  const neckSocket = nodes['Socket_Neck'];

  return (
    <group
      ref={rootRef}
      onPointerDown={interactive ? handlePointerDown : undefined}
      onPointerUp={interactive ? handlePointerUp : undefined}
      onPointerOver={
        interactive
          ? (e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
            }
          : undefined
      }
      onPointerOut={
        interactive
          ? () => {
              document.body.style.cursor = '';
            }
          : undefined
      }
    >
      <primitive object={sceneClone} />
      {headPivot && createPortal(<YawnMouth yawnRef={yawnAmtRef} />, headPivot)}
      {headSocket &&
        createPortal(
          <>
            <Headwear kind={m.headwear} accent={m.collarColor} />
            {quality.tier !== 'low' && (
              <CatFxLayer queueRef={fxQueueRef} angerVisibleRef={angerVisibleRef} />
            )}
          </>,
          headSocket,
        )}
      {neckSocket &&
        createPortal(
          <NeckAccessory
            kind={m.neckAccessory}
            color={m.collarColor}
            hasBell={m.hasBell}
            catName={catName}
          />,
          neckSocket,
        )}
    </group>
  );
}

export function Cat({
  config,
  presetId,
  furColor,
  morph,
  catName,
  personality,
  onPet,
}: {
  config: PlanetConfig;
  presetId: PresetId;
  furColor?: string;
  morph?: Partial<CatMorphParams>;
  catName?: string;
  personality?: string[];
  onPet?: (zone?: CatHitZone) => void;
}) {
  const data = getPlanetData(config);
  return (
    <group position={data.cat.pos} quaternion={data.cat.quat}>
      <group scale={1.68}>
        <CatBody
          presetId={presetId}
          furColor={furColor}
          morphInput={morph}
          catName={catName}
          personality={personality}
          isNight={config.timeOfDay === 'night'}
          onPet={onPet}
        />
      </group>
    </group>
  );
}

/** Bare cat at unit scale, for turntable previews and courtyard quadruped roaming. */
export function CatCharacter({
  presetId,
  furColor,
  morph,
  catName,
  personality,
  isNight = false,
  locomotionRef,
  onPet,
}: {
  presetId: PresetId;
  furColor?: string;
  morph?: Partial<CatMorphParams>;
  catName?: string;
  personality?: string[];
  isNight?: boolean;
  locomotionRef?: React.MutableRefObject<CatLocomotionState>;
  onPet?: (zone?: CatHitZone) => void;
}) {
  return (
    <CatBody
      presetId={presetId}
      furColor={furColor}
      morphInput={morph}
      catName={catName}
      personality={personality}
      isNight={isNight}
      locomotionRef={locomotionRef}
      onPet={onPet}
    />
  );
}
