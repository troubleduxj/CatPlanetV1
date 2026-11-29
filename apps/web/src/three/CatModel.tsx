import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getPlanetData } from './planetData';
import { CAT_PRESETS } from '../data/presets';
import { resolveCatMorph } from '../lib/catMorph';
import type { CatMorphParams, PlanetConfig, PresetId } from '../types';
import type { CatPresetDef } from '../data/presets';

function resolvePattern(
  presetId: PresetId,
  coatPattern: CatMorphParams['coatPattern'],
): Exclude<CatMorphParams['coatPattern'], 'preset'> {
  if (coatPattern !== 'preset') return coatPattern;
  if (presetId === 'orange-tabby') return 'tabby';
  if (presetId === 'calico') return 'calico';
  if (presetId === 'ragdoll') return 'pointed';
  if (presetId === 'gray-white' || presetId === 'black-white') return 'bicolor';
  return 'solid';
}

function createCoatTexture(
  p: CatPresetDef,
  presetId: PresetId,
  furColor: string | undefined,
  morph: CatMorphParams,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const baseColor = new THREE.Color(p.body);
  if (furColor && /^#[0-9a-fA-F]{6}$/.test(furColor)) {
    baseColor.lerp(new THREE.Color(furColor), 0.72);
  }
  ctx.fillStyle = `#${baseColor.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  const pattern = resolvePattern(presetId, morph.coatPattern);
  const darkerStripe = `#${baseColor.clone().multiplyScalar(0.6).getHexString()}`;

  if (pattern === 'tabby') {
    ctx.fillStyle = p.patch && !furColor ? p.patch : darkerStripe;
    ctx.globalAlpha = 0.42;
    for (let y = 18; y < size; y += 28) {
      ctx.beginPath();
      ctx.ellipse(size * 0.5, y, size * 0.52, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.18;
    for (let y = 32; y < size; y += 56) {
      ctx.beginPath();
      ctx.ellipse(size * 0.5, y, size * 0.52, 4, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'calico') {
    const patch1 = p.patch ?? '#d47e3e';
    const patch2 = p.patch2 ?? '#37353c';
    const patches = [
      { x: 60, y: 66, rx: 48, ry: 36, c: patch1 },
      { x: 190, y: 90, rx: 44, ry: 40, c: patch2 },
      { x: 116, y: 186, rx: 52, ry: 38, c: patch1 },
      { x: 208, y: 198, rx: 38, ry: 30, c: patch2 },
      { x: 40, y: 176, rx: 34, ry: 28, c: patch1 },
    ];
    for (const pt of patches) {
      ctx.fillStyle = pt.c;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, pt.rx, pt.ry, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pattern === 'pointed') {
    const grad = ctx.createRadialGradient(size / 2, size * 0.55, 16, size / 2, size * 0.55, 118);
    grad.addColorStop(0, 'rgba(110, 90, 78, 0.36)');
    grad.addColorStop(0.65, 'rgba(140, 120, 105, 0.14)');
    grad.addColorStop(1, 'rgba(239, 232, 220, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else if (pattern === 'bicolor') {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(255,255,255,0.1)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(255,252,244,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0.1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  // micro-fur strokes scaled by fluffiness
  const strokeCount = morph.furFluff === 'long' ? 600 : morph.furFluff === 'plush' ? 460 : 320;
  const strokeLen = morph.furFluff === 'long' ? 8.5 : morph.furFluff === 'plush' ? 6 : 4.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1;
  for (let i = 0; i < strokeCount; i++) {
    const x = (i * 73) % size;
    const y = (i * 41) % size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2, y + strokeLen);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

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
      <group position={[-0.14, 0.2, 0.08]} rotation={[0.25, -0.2, 0.35]}>
        {[0, 1, 2, 3, 4].map((i) => {
          const a = (i / 5) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(a) * 0.042, 0, Math.sin(a) * 0.042]}>
              <sphereGeometry args={[0.026, 8, 6]} />
              <meshStandardMaterial color="#f6b6c8" roughness={0.7} />
            </mesh>
          );
        })}
        <mesh position={[0, 0.012, 0]}>
          <sphereGeometry args={[0.022, 8, 6]} />
          <meshStandardMaterial color="#f4c95d" roughness={0.5} />
        </mesh>
      </group>
    );
  }

  if (kind === 'beret') {
    return (
      <group position={[0.03, 0.22, -0.01]} rotation={[0.1, 0, -0.22]}>
        <mesh scale={[1.15, 0.38, 1.05]} castShadow>
          <sphereGeometry args={[0.16, 16, 10]} />
          <meshStandardMaterial color={accent} roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.07, 0]}>
          <cylinderGeometry args={[0.01, 0.012, 0.05, 6]} />
          <meshStandardMaterial color={accent} roughness={0.9} />
        </mesh>
      </group>
    );
  }

  if (kind === 'crown') {
    return (
      <group position={[0, 0.24, 0.02]}>
        <mesh>
          <cylinderGeometry args={[0.075, 0.068, 0.055, 12]} />
          <meshStandardMaterial color="#eab949" metalness={0.55} roughness={0.3} />
        </mesh>
        {[0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          return (
            <mesh key={i} position={[Math.cos(a) * 0.062, 0.045, Math.sin(a) * 0.062]}>
              <coneGeometry args={[0.022, 0.055, 5]} />
              <meshStandardMaterial color="#f2ca63" metalness={0.55} roughness={0.28} />
            </mesh>
          );
        })}
      </group>
    );
  }

  if (kind === 'leaf') {
    return (
      <group position={[0, 0.23, 0.02]}>
        <mesh position={[0, 0.035, 0]}>
          <cylinderGeometry args={[0.008, 0.01, 0.08, 6]} />
          <meshStandardMaterial color="#5f8f4e" roughness={0.8} />
        </mesh>
        <mesh position={[0.045, 0.075, 0]} rotation={[0, 0, -0.5]} scale={[1.6, 0.4, 0.9]}>
          <sphereGeometry args={[0.032, 8, 6]} />
          <meshStandardMaterial color="#7bb661" roughness={0.75} />
        </mesh>
        <mesh position={[-0.038, 0.068, 0.01]} rotation={[0.2, 0, 0.6]} scale={[1.3, 0.35, 0.8]}>
          <sphereGeometry args={[0.026, 8, 6]} />
          <meshStandardMaterial color="#6ca553" roughness={0.75} />
        </mesh>
      </group>
    );
  }

  // halo
  return (
    <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.135, 0.014, 10, 28]} />
      <meshStandardMaterial
        color="#ffe8a3"
        emissive="#ffd266"
        emissiveIntensity={1.25}
        roughness={0.2}
      />
    </mesh>
  );
}

function NeckAccessory({
  kind,
  color,
  hasBell,
}: {
  kind: CatMorphParams['neckAccessory'];
  color: string;
  hasBell: boolean;
}) {
  if (kind === 'none') return null;

  if (kind === 'collar') {
    return (
      <group position={[0, 0.43, 0.05]} rotation={[0.22, 0, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.17, 0.024, 10, 24]} />
          <meshStandardMaterial color={color} roughness={0.65} />
        </mesh>
        {hasBell && (
          <mesh position={[0, -0.025, 0.18]}>
            <sphereGeometry args={[0.036, 12, 10]} />
            <meshStandardMaterial color="#ecc156" metalness={0.7} roughness={0.25} />
          </mesh>
        )}
      </group>
    );
  }

  if (kind === 'scarf') {
    return (
      <group position={[0, 0.42, 0.05]} rotation={[0.2, 0, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.18, 0.045, 10, 24]} />
          <meshStandardMaterial color={color} roughness={0.95} />
        </mesh>
        <mesh position={[0.08, -0.1, 0.16]} rotation={[0.25, 0, -0.15]}>
          <boxGeometry args={[0.07, 0.18, 0.032]} />
          <meshStandardMaterial color={color} roughness={0.95} />
        </mesh>
      </group>
    );
  }

  // bowtie
  return (
    <group position={[0, 0.42, 0.21]}>
      <mesh position={[-0.048, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.042, 0.075, 4]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      <mesh position={[0.048, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <coneGeometry args={[0.042, 0.075, 4]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.024, 8, 6]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
    </group>
  );
}

function CatBody({
  presetId,
  furColor,
  morphInput,
  onPet,
}: {
  presetId: PresetId;
  furColor?: string;
  morphInput?: Partial<CatMorphParams>;
  onPet?: () => void;
}) {
  const p = CAT_PRESETS[presetId];
  const m = useMemo(() => resolveCatMorph(presetId, morphInput), [presetId, morphInput]);

  const tailRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const eyeLRef = useRef<THREE.Group>(null);
  const eyeRRef = useRef<THREE.Group>(null);
  const earLRef = useRef<THREE.Group>(null);
  const earRRef = useRef<THREE.Group>(null);
  const petTimeRef = useRef(-10);
  const clockTimeRef = useRef(0);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);

  const coatMap = useMemo(() => createCoatTexture(p, presetId, furColor, m), [p, presetId, furColor, m]);

  const furMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: coatMap,
        color: '#ffffff',
        roughness: m.furFluff === 'long' ? 0.92 : 0.84,
        metalness: 0,
        sheen: m.furFluff === 'long' ? 0.72 : 0.55,
        sheenRoughness: 0.65,
        sheenColor: new THREE.Color(p.belly ?? '#ffffff'),
      }),
    [coatMap, p.belly, m.furFluff],
  );

  const plainFur = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: furColor && /^#[0-9a-fA-F]{6}$/.test(furColor) ? furColor : p.body,
        roughness: 0.86,
        metalness: 0,
        sheen: 0.5,
        sheenRoughness: 0.7,
        sheenColor: new THREE.Color('#ffffff'),
      }),
    [p.body, furColor],
  );

  const bellyMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: p.belly ?? '#f6f3ec',
        roughness: 0.88,
        metalness: 0,
        sheen: 0.4,
        sheenRoughness: 0.7,
        sheenColor: new THREE.Color('#ffffff'),
      }),
    [p.belly],
  );

  const tailMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: coatMap,
        color:
          !furColor && (presetId === 'ragdoll' || presetId === 'orange-tabby')
            ? new THREE.Color(p.patch ?? p.body)
            : new THREE.Color('#ffffff'),
        roughness: 0.86,
        metalness: 0,
        sheen: 0.5,
        sheenRoughness: 0.65,
        sheenColor: new THREE.Color(p.belly ?? '#ffffff'),
      }),
    [coatMap, p, presetId, furColor],
  );

  const leftEyeMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: m.leftEyeColor,
        roughness: 0.16,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
      }),
    [m.leftEyeColor],
  );

  const rightEyeMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: m.rightEyeColor,
        roughness: 0.16,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
      }),
    [m.rightEyeColor],
  );

  const tailGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.1, 0.18, -0.06),
      new THREE.Vector3(0.07, 0.36, 0.02),
      new THREE.Vector3(-0.05, 0.5, 0.08),
    ]);
    const radius = m.tailStyle === 'fluffy' ? 0.074 : 0.048;
    return new THREE.TubeGeometry(curve, 12, radius, 8, false);
  }, [m.tailStyle]);

  useEffect(() => () => coatMap.dispose(), [coatMap]);
  useEffect(() => () => furMaterial.dispose(), [furMaterial]);
  useEffect(() => () => plainFur.dispose(), [plainFur]);
  useEffect(() => () => bellyMaterial.dispose(), [bellyMaterial]);
  useEffect(() => () => tailMaterial.dispose(), [tailMaterial]);
  useEffect(() => () => leftEyeMaterial.dispose(), [leftEyeMaterial]);
  useEffect(() => () => rightEyeMaterial.dispose(), [rightEyeMaterial]);
  useEffect(() => () => tailGeo.dispose(), [tailGeo]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    clockTimeRef.current = t;
    const petElapsed = t - petTimeRef.current;
    const petFactor = petElapsed >= 0 && petElapsed < 1.1 ? Math.sin((petElapsed / 1.1) * Math.PI) : 0;

    if (bodyRef.current) {
      const b = Math.sin(t * 2.1) * 0.018;
      const bounce = petFactor * Math.sin(petElapsed * 14) * 0.055;
      bodyRef.current.scale.set(
        m.chubbiness * (1 + b - bounce * 0.4),
        1 - b * 0.55 + bounce,
        m.chubbiness * (1 + b - bounce * 0.4),
      );
    }
    if (tailRef.current) {
      const wagSpeed = petFactor > 0 ? 5.2 : 1.3;
      const wagAmp = 0.3 + petFactor * 0.25;
      tailRef.current.rotation.y = Math.sin(t * wagSpeed) * wagAmp;
      tailRef.current.rotation.x = Math.sin(t * 0.9 + 1) * 0.12 - 0.08 + petFactor * 0.14;
    }
    if (headRef.current) {
      headRef.current.rotation.z = Math.sin(t * 0.6) * 0.05 + petFactor * 0.12;
      headRef.current.rotation.y = Math.sin(t * 0.35 + 2) * 0.14;
    }
    const twitch = Math.max(0, Math.sin(t * 3.1) - 0.94) * 12;
    if (earLRef.current) earLRef.current.rotation.x = -twitch * 0.06;
    if (earRRef.current) earRRef.current.rotation.x = twitch * 0.04;

    const phase = t % 4.3;
    const baseEyeY = m.eyeStyle === 'sleepy' ? 0.52 : m.eyeStyle === 'almond' ? 0.78 : 1;
    const blink = petFactor > 0.25 || phase < 0.14 ? 0.14 : baseEyeY;
    if (eyeLRef.current) eyeLRef.current.scale.y = blink;
    if (eyeRRef.current) eyeRRef.current.scale.y = blink;
  });

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    };
  }, []);

  const handlePointerDown = (e: { stopPropagation: () => void; clientX: number; clientY: number }) => {
    if (!onPet) return;
    e.stopPropagation();
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: { stopPropagation: () => void; clientX: number; clientY: number }) => {
    if (!onPet || !pointerDownRef.current) return;
    const dx = e.clientX - pointerDownRef.current.x;
    const dy = e.clientY - pointerDownRef.current.y;
    pointerDownRef.current = null;
    if (dx * dx + dy * dy <= 36) {
      e.stopPropagation();
      petTimeRef.current = clockTimeRef.current;
      onPet();
    }
  };

  const eyeScaleX = m.eyeStyle === 'almond' ? 1.2 : 1;

  return (
    <group
      onPointerDown={onPet ? handlePointerDown : undefined}
      onPointerUp={onPet ? handlePointerUp : undefined}
      onPointerOver={
        onPet
          ? (e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
            }
          : undefined
      }
      onPointerOut={
        onPet
          ? () => {
              document.body.style.cursor = '';
            }
          : undefined
      }
    >
      {/* body */}
      <group ref={bodyRef}>
        <mesh position={[0, 0.28, 0]} castShadow material={furMaterial}>
          <sphereGeometry args={[0.3, 24, 18]} />
        </mesh>
        {/* belly */}
        {p.belly && (
          <mesh position={[0, 0.26, 0.13]} scale={[0.72, 0.78, 0.55]} material={bellyMaterial}>
            <sphereGeometry args={[0.3, 20, 14]} />
          </mesh>
        )}
        {/* long-fur chest ruff */}
        {m.furFluff === 'long' && (
          <mesh position={[0, 0.39, 0.17]} scale={[1.15, 0.75, 0.85]} material={bellyMaterial}>
            <sphereGeometry args={[0.13, 14, 10]} />
          </mesh>
        )}
        {/* haunches */}
        {[-0.24, 0.24].map((x) => (
          <mesh key={x} position={[x, 0.16, -0.04]} scale={[0.75, 0.95, 1.05]} material={furMaterial}>
            <sphereGeometry args={[0.155, 14, 11]} />
          </mesh>
        ))}
      </group>

      {/* neck accessory */}
      <NeckAccessory kind={m.neckAccessory} color={m.collarColor} hasBell={m.hasBell} />

      {/* tail */}
      <group ref={tailRef} position={[0, 0.1, -0.26 * m.chubbiness]}>
        {m.tailStyle === 'bobtail' ? (
          <mesh position={[0, 0.05, -0.04]} castShadow material={tailMaterial}>
            <sphereGeometry args={[0.09, 12, 10]} />
          </mesh>
        ) : (
          <>
            <mesh geometry={tailGeo} castShadow material={tailMaterial} />
            {m.tailStyle === 'fluffy' && (
              <mesh position={[-0.05, 0.5, 0.08]} material={tailMaterial}>
                <sphereGeometry args={[0.082, 10, 8]} />
              </mesh>
            )}
          </>
        )}
      </group>

      {/* head */}
      <group ref={headRef} position={[0, 0.6, 0.07]}>
        <mesh castShadow material={furMaterial}>
          <sphereGeometry args={[0.23, 22, 16]} />
        </mesh>

        {/* ears */}
        {[
          { x: -0.13, tilt: 0.3, ref: earLRef },
          { x: 0.13, tilt: -0.3, ref: earRRef },
        ].map(({ x, tilt, ref }) => (
          <group
            key={x}
            position={[x, m.earStyle === 'folded' ? 0.16 : 0.19, m.earStyle === 'folded' ? 0.03 : -0.01]}
            rotation={[m.earStyle === 'folded' ? 0.95 : 0, 0, tilt]}
            scale={m.earScale}
            ref={ref}
          >
            {m.earStyle === 'rounded' ? (
              <mesh castShadow material={furMaterial} scale={[1, 0.85, 0.65]}>
                <sphereGeometry args={[0.078, 12, 10]} />
              </mesh>
            ) : (
              <>
                <mesh castShadow material={furMaterial}>
                  <coneGeometry args={[0.07, 0.17, 8]} />
                </mesh>
                <mesh position={[0, 0, 0.035]} scale={0.62}>
                  <coneGeometry args={[0.07, 0.17, 8]} />
                  <meshStandardMaterial
                    color={presetId === 'ragdoll' ? p.patch : p.earInner}
                    roughness={0.9}
                  />
                </mesh>
              </>
            )}
          </group>
        ))}

        {/* face markings */}
        {m.faceMarking === 'blaze' && (
          <mesh position={[0, 0.05, 0.215]} scale={[0.35, 0.9, 0.25]} material={bellyMaterial}>
            <sphereGeometry args={[0.09, 10, 8]} />
          </mesh>
        )}
        {m.faceMarking === 'forehead-m' &&
          [-0.04, 0, 0.04].map((x) => (
            <mesh key={x} position={[x, 0.125, 0.195]} rotation={[0.45, 0, 0]}>
              <boxGeometry args={[0.015, 0.06, 0.012]} />
              <meshStandardMaterial color={p.patch ?? '#6b4f3a'} roughness={0.9} />
            </mesh>
          ))}
        {m.faceMarking === 'beauty-mark' && (
          <mesh position={[0.105, -0.04, 0.205]}>
            <sphereGeometry args={[0.014, 8, 6]} />
            <meshStandardMaterial color="#3b2f2f" roughness={0.8} />
          </mesh>
        )}
        {m.faceMarking === 'cheeks-blush' &&
          [-0.125, 0.125].map((x) => (
            <mesh key={x} position={[x, -0.025, 0.185]} scale={[1.3, 0.7, 0.3]}>
              <sphereGeometry args={[0.032, 10, 8]} />
              <meshStandardMaterial color="#ee9ca7" transparent opacity={0.68} roughness={0.9} />
            </mesh>
          ))}

        {/* headwear */}
        <Headwear kind={m.headwear} accent={m.collarColor} />

        {/* muzzle */}
        <mesh position={[0, -0.06, 0.17]} scale={[1.15, 0.8, 0.7]} material={bellyMaterial}>
          <sphereGeometry args={[0.1, 14, 10]} />
        </mesh>

        {/* nose */}
        <mesh position={[0, -0.02, 0.245]} scale={[1, 0.8, 0.7]}>
          <sphereGeometry args={[0.026, 8, 6]} />
          <meshPhysicalMaterial color={m.noseColor} roughness={0.35} clearcoat={0.8} />
        </mesh>

        {/* eyes (independent left/right colors for heterochromia) */}
        {[
          { x: -0.092, ref: eyeLRef, mat: leftEyeMaterial },
          { x: 0.092, ref: eyeRRef, mat: rightEyeMaterial },
        ].map(({ x, ref, mat }) => (
          <group key={x} position={[x, 0.035, 0.185]} scale={[eyeScaleX, 1, 1]} ref={ref}>
            <mesh material={mat}>
              <sphereGeometry args={[0.033, 12, 9]} />
            </mesh>
            <mesh position={[0.012, 0.014, 0.022]}>
              <sphereGeometry args={[0.011, 6, 6]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
            {m.eyeStyle === 'starry' && (
              <mesh position={[-0.01, -0.008, 0.025]}>
                <sphereGeometry args={[0.007, 6, 6]} />
                <meshBasicMaterial color="#fff8d6" />
              </mesh>
            )}
          </group>
        ))}
      </group>

      {/* front paws */}
      {[-0.11, 0.11].map((x) => (
        <mesh
          key={x}
          position={[x * m.chubbiness, 0.05, 0.2 * m.chubbiness]}
          scale={[1, 0.8, 1.25]}
          material={m.pawSocks ? bellyMaterial : plainFur}
        >
          <sphereGeometry args={[0.065, 12, 9]} />
        </mesh>
      ))}
    </group>
  );
}

export function Cat({
  config,
  presetId,
  furColor,
  morph,
  onPet,
}: {
  config: PlanetConfig;
  presetId: PresetId;
  furColor?: string;
  morph?: Partial<CatMorphParams>;
  onPet?: () => void;
}) {
  const data = getPlanetData(config);
  return (
    <group position={data.cat.pos} quaternion={data.cat.quat}>
      <group scale={2.2}>
        <CatBody presetId={presetId} furColor={furColor} morphInput={morph} onPet={onPet} />
      </group>
    </group>
  );
}

/** Bare cat at unit scale, for turntable previews. */
export function CatCharacter({
  presetId,
  furColor,
  morph,
}: {
  presetId: PresetId;
  furColor?: string;
  morph?: Partial<CatMorphParams>;
}) {
  return <CatBody presetId={presetId} furColor={furColor} morphInput={morph} />;
}
