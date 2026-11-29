import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mulberry32 } from '../lib/noise';
import { THEMES } from '../data/themes';
import { PLANET_RADIUS } from './planetData';
import type { PlanetConfig } from '../types';

/* soft round particle texture */
function makeDotTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ParticleSpec {
  count: number;
  color: string;
  size: number;
  opacity: number;
  blending?: THREE.Blending;
}

/** Ambient drifting particles (dust / stardust / bubbles / spores). */
function Drift({ spec, seed }: { spec: ParticleSpec; seed: number }) {
  const dot = useMemo(() => makeDotTexture(), []);
  useEffect(() => () => dot.dispose(), [dot]);
  const ref = useRef<THREE.Points>(null);

  const { positions, speeds } = useMemo(() => {
    const rng = mulberry32(seed);
    const n = spec.count;
    const positions = new Float32Array(n * 3);
    const speeds = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      // random point in shell around planet
      const dir = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
      const r = PLANET_RADIUS * (1.25 + rng() * 0.9);
      positions[i * 3] = dir.x * r;
      positions[i * 3 + 1] = dir.y * r;
      positions[i * 3 + 2] = dir.z * r;
      speeds[i] = 0.4 + rng() * 0.9;
    }
    return { positions, speeds };
  }, [spec.count, seed]);

  useFrame(({ clock }) => {
    const points = ref.current;
    if (!points) return;
    const attr = (points.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
    const t = clock.elapsedTime;
    for (let i = 0; i < spec.count; i++) {
      const i3 = i * 3;
      const x = positions[i3];
      const y = positions[i3 + 1];
      const z = positions[i3 + 2];
      const s = speeds[i];
      attr[i3] = x + Math.sin(t * 0.3 * s + i) * 0.9;
      attr[i3 + 1] = y + Math.sin(t * 0.22 * s + i * 1.7) * 0.9;
      attr[i3 + 2] = z + Math.cos(t * 0.26 * s + i * 0.7) * 0.9;
    }
    (points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    points.rotation.y = t * 0.008;
  });

  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry key={`${spec.count}-${seed}`}>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color={spec.color}
        size={spec.size}
        map={dot}
        transparent
        opacity={spec.opacity}
        depthWrite={false}
        blending={spec.blending ?? THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
}

/** Falling particles (petals / snow) — instanced quads drifting radially toward the planet. */
function Falling({
  kind,
  color,
  seed,
  count = 110,
}: {
  kind: 'petals' | 'snow';
  color: string;
  seed: number;
  count?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const rng = useMemo(() => mulberry32(seed), [seed]);

  const state = useMemo(() => {
    const arr: { dir: THREE.Vector3; r: number; speed: number; spin: number; spinAxis: THREE.Vector3; phase: number }[] = [];
    for (let i = 0; i < count; i++) {
      arr.push({
        dir: new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
        r: PLANET_RADIUS * (1.05 + rng() * 0.75),
        speed: 0.5 + rng() * 0.8,
        spin: 0.6 + rng() * 1.6,
        spinAxis: new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
        phase: rng() * Math.PI * 2,
      });
    }
    return arr;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, count]);

  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const scaleV = useMemo(() => new THREE.Vector3(), []);
  const posV = useMemo(() => new THREE.Vector3(), []);
  const perpV = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const p = state[i];
      const fall = ((t * p.speed + p.phase) % 6) / 6; // 0..1
      const r = PLANET_RADIUS * 1.8 - fall * PLANET_RADIUS * 0.9;
      const wobble = Math.sin(t * p.spin * 0.8 + p.phase) * 0.5;
      perpV.set(-p.dir.z, 0, p.dir.x).normalize();
      posV.copy(p.dir).multiplyScalar(r).addScaledVector(perpV, wobble);
      q.setFromAxisAngle(p.spinAxis, t * p.spin + p.phase);
      scaleV.setScalar(kind === 'petals' ? 1 : 0.5);
      m.compose(posV, q, scaleV);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <planeGeometry args={[0.16, kind === 'petals' ? 0.22 : 0.14]} />
      <meshStandardMaterial
        color={color}
        transparent
        opacity={kind === 'petals' ? 0.85 : 0.9}
        roughness={1}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </instancedMesh>
  );
}

/** Night moon */
function Moon() {
  return (
    <mesh position={[-28, 15, -25]}>
      <sphereGeometry args={[1.6, 24, 18]} />
      <meshStandardMaterial
        color="#e8ecf5"
        emissive="#c9d4e8"
        emissiveIntensity={0.55}
        roughness={1}
      />
    </mesh>
  );
}

/* ---------- theme backdrops ---------- */

function radialTexture(stops: [number, string][], size = 128): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function moonTexture(size = 256): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(246,244,235,1)');
  g.addColorStop(0.72, 'rgba(238,236,226,0.98)');
  g.addColorStop(0.87, 'rgba(226,226,232,0.92)');
  g.addColorStop(1, 'rgba(210,214,226,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // soft craters
  const rng = mulberry32(4242);
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const r = rng() * size * 0.3;
    const x = size / 2 + Math.cos(a) * r;
    const y = size / 2 + Math.sin(a) * r;
    const cr = size * (0.02 + rng() * 0.05);
    const cg = ctx.createRadialGradient(x, y, 0, x, y, cr);
    cg.addColorStop(0, 'rgba(190,192,200,0.4)');
    cg.addColorStop(1, 'rgba(190,192,200,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(x, y, cr, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function ringTexture(): THREE.Texture {
  const w = 256;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, 'rgba(210, 220, 250, 0)');
  grad.addColorStop(0.16, 'rgba(205, 218, 250, 0.32)');
  grad.addColorStop(0.32, 'rgba(242, 224, 195, 0.58)');
  grad.addColorStop(0.45, 'rgba(190, 206, 245, 0.16)');
  grad.addColorStop(0.62, 'rgba(230, 236, 255, 0.52)');
  grad.addColorStop(0.82, 'rgba(218, 202, 240, 0.25)');
  grad.addColorStop(1.0, 'rgba(210, 220, 250, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function auroraTexture(): THREE.Texture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  // vertical curtains of teal/green light
  const rng = mulberry32(8123);
  for (let i = 0; i < 26; i++) {
    const x = rng() * w;
    const width = 8 + rng() * 22;
    const g = ctx.createLinearGradient(0, h, 0, 0);
    const hue = 140 + rng() * 60;
    g.addColorStop(0, `hsla(${hue}, 70%, 60%, 0)`);
    g.addColorStop(0.45, `hsla(${hue}, 72%, 58%, ${0.16 + rng() * 0.2})`);
    g.addColorStop(1, `hsla(${hue + 20}, 80%, 68%, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - width / 2, 0, width, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const NEBULA_COLORS: Record<PlanetConfig['theme'], string[]> = {
  forest: ['#8fb8e8', '#e8c9a0'],
  ocean: ['#7fd0e8', '#b8a0e8'],
  sakura: ['#e8a0c0', '#a08fe8'],
  snow: ['#8fd0b8', '#a0b8e8'],
  galaxy: ['#9f8fe8', '#6fc0d9'],
  dream: ['#e8b8d9', '#c9a8e8'],
};

function Nebulae({ config }: { config: PlanetConfig }) {
  const colors = NEBULA_COLORS[config.theme];
  const items = useMemo(() => {
    const rng = mulberry32((config.seed % 7777) + 13);
    return colors.map((c, i) => ({
      tex: radialTexture([
        [0, `${c}66`],
        [0.4, `${c}2e`],
        [1, `${c}00`],
      ]),
      pos: [
        (rng() - 0.5) * 90,
        10 + rng() * 30,
        -(55 + rng() * 25) - i * 12,
      ] as [number, number, number],
      scale: 34 + rng() * 22,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.theme, config.seed]);

  useEffect(() => () => items.forEach((n) => n.tex.dispose()), [items]);

  return (
    <group>
      {items.map((n, i) => (
        <sprite key={i} position={n.pos} scale={[n.scale, n.scale * 0.62, 1]}>
          <spriteMaterial
            map={n.tex}
            transparent
            opacity={0.5}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      ))}
    </group>
  );
}

/** Saturn-style particle ring for the galaxy theme. */
function PlanetaryRing() {
  const ref = useRef<THREE.Mesh>(null);
  const tex = useMemo(() => ringTexture(), []);
  useEffect(() => () => tex.dispose(), [tex]);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.z += dt * 0.02;
  });
  return (
    <mesh ref={ref} rotation={[Math.PI * 0.3, 0.5, 0.22]}>
      <ringGeometry args={[12.6, 19.8, 96]} />
      <meshBasicMaterial
        map={tex}
        transparent
        opacity={0.5}
        side={THREE.DoubleSide}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}

/** Aurora curtains for the snow theme. */
function Aurora() {
  const ref = useRef<THREE.Group>(null);
  const tex = useMemo(() => auroraTexture(), []);
  useEffect(() => () => tex.dispose(), [tex]);
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.position.x = Math.sin(clock.elapsedTime * 0.14) * 3.5;
      ref.current.rotation.z = Math.sin(clock.elapsedTime * 0.1) * 0.05;
    }
  });
  return (
    <group ref={ref} position={[-8, 8, -26]}>
      <mesh>
        <planeGeometry args={[42, 18]} />
        <meshBasicMaterial
          map={tex}
          transparent
          opacity={0.72}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

/** Giant dreamy moon backdrop for the dream theme. */
function DreamMoon() {
  const tex = useMemo(() => moonTexture(), []);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <sprite position={[-20, 14, -30]} scale={[30, 30, 1]}>
      <spriteMaterial map={tex} transparent opacity={0.92} depthWrite={false} />
    </sprite>
  );
}

export function ThemeBackdrop({ config }: { config: PlanetConfig }) {
  return (
    <group>
      <Nebulae config={config} />
      {config.theme === 'galaxy' && <PlanetaryRing />}
      {config.theme === 'snow' && <Aurora />}
      {config.theme === 'dream' && <DreamMoon />}
    </group>
  );
}

/** Fireflies drifting just above the terrain at dusk / night. */
function GroundFireflies({ config, count = 46 }: { config: PlanetConfig; count?: number }) {
  const ref = useRef<THREE.Points>(null);
  const dot = useMemo(() => makeDotTexture(), []);
  useEffect(() => () => dot.dispose(), [dot]);
  const matRef = useRef<THREE.PointsMaterial>(null);

  const positions = useMemo(() => {
    const rng = mulberry32((config.seed % 9911) + 29);
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const dir = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
      const r = PLANET_RADIUS * (1.04 + rng() * 0.09);
      arr[i * 3] = dir.x * r;
      arr[i * 3 + 1] = dir.y * r;
      arr[i * 3 + 2] = dir.z * r;
    }
    return arr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.seed, count]);

  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = clock.elapsedTime * 0.012;
    if (matRef.current) {
      matRef.current.opacity = 0.5 + Math.sin(clock.elapsedTime * 2.4) * 0.28;
    }
  });

  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry key={`${count}-${config.seed}`}>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        ref={matRef}
        color="#ffe9a0"
        size={0.34}
        map={dot}
        transparent
        opacity={0.6}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
}

export function Atmosphere({
  config,
  stars,
  particleScale = 1,
}: {
  config: PlanetConfig;
  stars: number;
  particleScale?: number;
}) {
  const theme = THEMES[config.theme];
  const seed = config.seed % 100000;
  const scaled = (base: number) => Math.max(12, Math.round(base * particleScale));

  return (
    <group>
      {/* drei Stars handles cosmic backdrop */}
      {theme.particles === 'dust' && (
        <Drift spec={{ count: scaled(130), color: theme.particleColor, size: 0.22, opacity: 0.5 }} seed={seed} />
      )}
      {theme.particles === 'stardust' && (
        <Drift spec={{ count: scaled(180), color: theme.particleColor, size: 0.3, opacity: 0.75 }} seed={seed} />
      )}
      {theme.particles === 'spores' && (
        <Drift spec={{ count: scaled(140), color: theme.particleColor, size: 0.26, opacity: 0.55 }} seed={seed} />
      )}
      {theme.particles === 'bubbles' && (
        <Drift spec={{ count: scaled(110), color: theme.particleColor, size: 0.3, opacity: 0.4 }} seed={seed} />
      )}
      {theme.particles === 'petals' && (
        <Falling kind="petals" color={theme.particleColor} seed={seed} count={scaled(110)} />
      )}
      {theme.particles === 'snow' && (
        <Falling kind="snow" color={theme.particleColor} seed={seed} count={scaled(110)} />
      )}
      <ThemeBackdrop config={config} />
      {stars > 0.3 && <GroundFireflies config={config} count={scaled(46)} />}
      {stars > 0.5 && config.theme !== 'dream' && <Moon />}
    </group>
  );
}
