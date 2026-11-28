import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getPlanetData } from './planetData';
import { CAT_PRESETS } from '../data/presets';
import type { PlanetConfig, PresetId } from '../types';
import type { CatPresetDef } from '../data/presets';

/**
 * A hand-built procedural cat. Local space: +Y up from the surface, +Z = facing.
 * Idle animation: breathing, tail sway, head tilt, blinking — tasteful, subtle.
 * The coat uses a canvas-painted texture (stripes / patches / plush shading) on a
 * sheen-enabled physical material so the fur reads soft instead of plastic.
 */

function createCoatTexture(p: CatPresetDef, presetId: PresetId): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = p.body;
  ctx.fillRect(0, 0, size, size);

  if (presetId === 'orange-tabby' && p.patch) {
    // warm tabby rings (latitude bands wrap naturally around the sphere)
    ctx.fillStyle = p.patch;
    ctx.globalAlpha = 0.4;
    for (let y = 18; y < size; y += 30) {
      ctx.beginPath();
      ctx.ellipse(size * 0.5, y, size * 0.52, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.18;
    for (let y = 34; y < size; y += 60) {
      ctx.beginPath();
      ctx.ellipse(size * 0.5, y, size * 0.52, 4, 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (presetId === 'calico' && (p.patch || p.patch2)) {
    // organic ginger & charcoal patches
    const patches = [
      { x: 60, y: 66, rx: 48, ry: 36, c: p.patch! },
      { x: 190, y: 90, rx: 44, ry: 40, c: p.patch2! },
      { x: 116, y: 186, rx: 52, ry: 38, c: p.patch! },
      { x: 208, y: 198, rx: 38, ry: 30, c: p.patch2! },
      { x: 40, y: 176, rx: 34, ry: 28, c: p.patch! },
    ];
    for (const pt of patches) {
      ctx.fillStyle = pt.c;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, pt.rx, pt.ry, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (presetId === 'ragdoll' && p.patch) {
    // soft saddle shading across the back
    const grad = ctx.createRadialGradient(size / 2, size * 0.55, 16, size / 2, size * 0.55, 118);
    grad.addColorStop(0, 'rgba(120, 98, 84, 0.32)');
    grad.addColorStop(0.65, 'rgba(145, 125, 110, 0.13)');
    grad.addColorStop(1, 'rgba(239, 232, 220, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else if (presetId === 'gray-white' || presetId === 'black-white') {
    // plush depth shading
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(255,255,255,0.09)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else {
    // white fluffy — faint warm depth
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(255,252,244,0.35)');
    grad.addColorStop(1, 'rgba(190,180,165,0.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  // micro-fur strokes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % size;
    const y = (i * 41) % size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2, y + 6);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function CatBody({ presetId }: { presetId: PresetId }) {
  const p = CAT_PRESETS[presetId];
  const tailRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const eyeLRef = useRef<THREE.Group>(null);
  const eyeRRef = useRef<THREE.Group>(null);
  const earLRef = useRef<THREE.Group>(null);
  const earRRef = useRef<THREE.Group>(null);

  const coatMap = useMemo(() => createCoatTexture(p, presetId), [p, presetId]);

  /** soft velvety fur material with the painted coat */
  const furMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: coatMap,
        color: '#ffffff',
        roughness: 0.84,
        metalness: 0,
        sheen: 0.55,
        sheenRoughness: 0.65,
        sheenColor: new THREE.Color(p.belly ?? '#ffffff'),
      }),
    [coatMap, p.belly],
  );

  const plainFur = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: p.body,
        roughness: 0.86,
        metalness: 0,
        sheen: 0.5,
        sheenRoughness: 0.7,
        sheenColor: new THREE.Color('#ffffff'),
      }),
    [p.body],
  );

  const bellyMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: p.belly ?? p.body,
        roughness: 0.88,
        metalness: 0,
        sheen: 0.4,
        sheenRoughness: 0.7,
        sheenColor: new THREE.Color('#ffffff'),
      }),
    [p.belly, p.body],
  );

  const tailMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: coatMap,
        color:
          presetId === 'ragdoll' || presetId === 'orange-tabby'
            ? new THREE.Color(p.patch ?? p.body)
            : new THREE.Color('#ffffff'),
        roughness: 0.86,
        metalness: 0,
        sheen: 0.5,
        sheenRoughness: 0.65,
        sheenColor: new THREE.Color(p.belly ?? '#ffffff'),
      }),
    [coatMap, p, presetId],
  );

  const eyeMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: p.eye,
        roughness: 0.18,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
      }),
    [p.eye],
  );

  const tailGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.1, 0.18, -0.06),
      new THREE.Vector3(0.07, 0.36, 0.02),
      new THREE.Vector3(-0.05, 0.5, 0.08),
    ]);
    return new THREE.TubeGeometry(curve, 12, 0.048, 7, false);
  }, []);

  const pawColor = p.belly ?? p.body;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // breathing
    if (bodyRef.current) {
      const b = Math.sin(t * 2.1) * 0.018;
      bodyRef.current.scale.set(1 + b, 1 - b * 0.55, 1 + b);
    }
    // tail sway
    if (tailRef.current) {
      tailRef.current.rotation.y = Math.sin(t * 1.3) * 0.3;
      tailRef.current.rotation.x = Math.sin(t * 0.9 + 1) * 0.12 - 0.08;
    }
    // head: gentle tilt + occasional look-around
    if (headRef.current) {
      headRef.current.rotation.z = Math.sin(t * 0.6) * 0.05;
      headRef.current.rotation.y = Math.sin(t * 0.35 + 2) * 0.14;
    }
    // ear twitch
    const twitch = Math.max(0, Math.sin(t * 3.1) - 0.94) * 12;
    if (earLRef.current) earLRef.current.rotation.x = -twitch * 0.06;
    if (earRRef.current) earRRef.current.rotation.x = twitch * 0.04;
    // blink every ~4.3s
    const phase = t % 4.3;
    const blink = phase < 0.14 ? 0.12 : 1;
    if (eyeLRef.current) eyeLRef.current.scale.y = blink;
    if (eyeRRef.current) eyeRRef.current.scale.y = blink;
  });

  return (
    <group>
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
        {/* haunches */}
        {[-0.24, 0.24].map((x) => (
          <mesh key={x} position={[x, 0.16, -0.04]} scale={[0.75, 0.95, 1.05]} material={furMaterial}>
            <sphereGeometry args={[0.155, 14, 11]} />
          </mesh>
        ))}
      </group>

      {/* tail */}
      <group ref={tailRef} position={[0, 0.1, -0.26]}>
        <mesh geometry={tailGeo} castShadow material={tailMaterial} />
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
          <group key={x} position={[x, 0.19, -0.01]} rotation={[0, 0, tilt]} ref={ref}>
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
          </group>
        ))}
        {/* muzzle */}
        <mesh position={[0, -0.06, 0.17]} scale={[1.15, 0.8, 0.7]} material={bellyMaterial}>
          <sphereGeometry args={[0.1, 14, 10]} />
        </mesh>
        {/* nose */}
        <mesh position={[0, -0.02, 0.245]} scale={[1, 0.8, 0.7]}>
          <sphereGeometry args={[0.026, 8, 6]} />
          <meshPhysicalMaterial color={p.nose} roughness={0.35} clearcoat={0.8} />
        </mesh>
        {/* eyes */}
        {[
          { x: -0.092, ref: eyeLRef },
          { x: 0.092, ref: eyeRRef },
        ].map(({ x, ref }) => (
          <group key={x} position={[x, 0.035, 0.185]} ref={ref}>
            <mesh material={eyeMaterial}>
              <sphereGeometry args={[0.033, 12, 9]} />
            </mesh>
            <mesh position={[0.012, 0.014, 0.02]}>
              <sphereGeometry args={[0.011, 6, 6]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
          </group>
        ))}
      </group>

      {/* front paws */}
      {[-0.11, 0.11].map((x) => (
        <mesh
          key={x}
          position={[x, 0.05, 0.2]}
          scale={[1, 0.8, 1.25]}
          material={presetId === 'ragdoll' ? plainFur : bellyMaterial}
        >
          <sphereGeometry args={[0.065, 12, 9]} />
        </mesh>
      ))}
    </group>
  );
}

export function Cat({ config, presetId }: { config: PlanetConfig; presetId: PresetId }) {
  const data = getPlanetData(config);
  return (
    <group position={data.cat.pos} quaternion={data.cat.quat}>
      <group scale={2.2}>
        <CatBody presetId={presetId} />
      </group>
    </group>
  );
}

/** Bare cat at unit scale, for turntable previews. */
export function CatCharacter({ presetId }: { presetId: PresetId }) {
  return <CatBody presetId={presetId} />;
}
