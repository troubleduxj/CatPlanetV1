import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getPlanetData } from './planetData';
import { getGlowHaloTexture } from './planetShaders';
import type { PlanetConfig } from '../types';

/**
 * Handmade warm-clay miniature diorama buildings.
 * Local +Y points away from the planet surface; every building sits on a solid
 * stone/wood foundation skirt extending to y = -0.14 so corners never float on curves.
 */

/* ---------- Zero-cost Additive Fake-Bloom Warm Halo ---------- */

function WarmGlowHalo({
  position,
  scale = 0.55,
  color = '#ffd58a',
  intensity,
  pulseSpeed = 2.2,
}: {
  position: [number, number, number];
  scale?: number;
  color?: string;
  intensity: number;
  pulseSpeed?: number;
}) {
  const ref = useRef<THREE.Sprite>(null);
  const tex = useMemo(() => getGlowHaloTexture(color), [color]);

  useFrame(({ clock }) => {
    const sp = ref.current;
    if (!sp) return;
    const pulse = 1 + Math.sin(clock.elapsedTime * pulseSpeed) * 0.08;
    sp.scale.set(scale * pulse, scale * pulse, 1);
    (sp.material as THREE.SpriteMaterial).opacity = Math.min(0.88, intensity * 0.72);
  });

  if (intensity <= 0.05) return null;

  return (
    <sprite ref={ref} position={position} renderOrder={4}>
      <spriteMaterial
        map={tex}
        transparent
        opacity={intensity * 0.7}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </sprite>
  );
}

/* ---------- Soft Drifting Chimney Smoke ---------- */

function ChimneySmoke({ night }: { night: number }) {
  const puffs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    puffs.current.forEach((m, i) => {
      if (!m) return;
      const phase = (t * 0.24 + i / 3) % 1;
      m.position.y = 0.10 + phase * 0.92;
      m.position.x = Math.sin(phase * 4.2 + i * 1.7) * 0.10;
      m.scale.setScalar(0.055 + phase * 0.17);
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.opacity = (0.42 - phase * 0.38) * (0.48 + night * 0.52);
    });
  });
  return (
    <group>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(el) => {
            puffs.current[i] = el;
          }}
        >
          <sphereGeometry args={[1, 10, 8]} />
          <meshStandardMaterial
            color="#f0ece4"
            transparent
            opacity={0.3}
            depthWrite={false}
            roughness={1}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ---------- Solid Diorama Stone Foundation Pad ---------- */

function StoneBase({ radius = 0.62, color = '#9c968d' }: { radius?: number; color?: string }) {
  return (
    <mesh position={[0, -0.04, 0]} receiveShadow castShadow>
      <cylinderGeometry args={[radius, radius * 1.08, 0.22, 16]} />
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  );
}

/* ---------- Framed Warm Glowing Window ---------- */

function FramedWindow({
  position,
  glow,
  size = 0.18,
  frameColor = '#6b4d38',
}: {
  position: [number, number, number];
  glow: number;
  size?: number;
  frameColor?: string;
}) {
  return (
    <group position={position}>
      {/* outer timber frame */}
      <mesh>
        <boxGeometry args={[size + 0.045, size + 0.045, 0.032]} />
        <meshStandardMaterial color={frameColor} roughness={0.86} />
      </mesh>
      {/* warm glowing glass pane */}
      <mesh position={[0, 0, 0.012]}>
        <boxGeometry args={[size, size, 0.016]} />
        <meshStandardMaterial
          color={glow > 0.1 ? '#ffebb8' : '#d5e4ee'}
          emissive="#ffc96e"
          emissiveIntensity={glow * 2.1 + 0.12}
          roughness={0.32}
        />
      </mesh>
      {/* cute cross mullions */}
      <mesh position={[0, 0, 0.022]}>
        <boxGeometry args={[size + 0.01, 0.016, 0.01]} />
        <meshStandardMaterial color={frameColor} roughness={0.86} />
      </mesh>
      <mesh position={[0, 0, 0.022]}>
        <boxGeometry args={[0.016, size + 0.01, 0.01]} />
        <meshStandardMaterial color={frameColor} roughness={0.86} />
      </mesh>
      {/* flower window sill */}
      <mesh position={[0, -size * 0.56, 0.032]}>
        <boxGeometry args={[size + 0.06, 0.03, 0.045]} />
        <meshStandardMaterial color={frameColor} roughness={0.9} />
      </mesh>
      <WarmGlowHalo position={[0, 0, 0.08]} scale={0.44} intensity={glow} />
    </group>
  );
}

function roofColorFor(theme: PlanetConfig['theme'], fallback: string): string {
  switch (theme) {
    case 'snow':
      return '#dce6f2';
    case 'sakura':
      return '#52475a';
    case 'dream':
      return '#8a6476';
    case 'ocean':
      return '#c46048';
    default:
      return fallback;
  }
}

/* ---------- 1. Warm Clay Cottage ---------- */

function Cottage({ glow, theme }: { glow: number; theme: PlanetConfig['theme'] }) {
  const roofCol = roofColorFor(theme, '#bd6348');
  return (
    <group scale={1.72}>
      <StoneBase radius={0.62} color="#9e978e" />
      {/* warm cream plaster walls */}
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.84, 0.50, 0.72]} />
        <meshStandardMaterial color={theme === 'ocean' ? '#f6f2e8' : '#efe3ce'} roughness={0.90} />
      </mesh>
      {/* corner wooden timber posts for cozy storybook detail */}
      {[
        [-0.41, 0.35],
        [0.41, 0.35],
        [-0.41, -0.35],
        [0.41, -0.35],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.28, z]} castShadow>
          <boxGeometry args={[0.055, 0.52, 0.055]} />
          <meshStandardMaterial color="#73533c" roughness={0.9} />
        </mesh>
      ))}
      {/* thick clay overhanging roof */}
      <mesh position={[0, 0.72, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[0.82, 0.44, 4]} />
        <meshStandardMaterial color={roofCol} roughness={0.82} />
      </mesh>
      {/* roof rim trim */}
      <mesh position={[0, 0.52, 0]} castShadow>
        <boxGeometry args={[0.96, 0.06, 0.84]} />
        <meshStandardMaterial color="#6e4e38" roughness={0.88} />
      </mesh>
      {/* arched wooden door + stone doorstep + brass knob */}
      <mesh position={[0, 0.08, 0.41]}>
        <boxGeometry args={[0.30, 0.055, 0.14]} />
        <meshStandardMaterial color="#aba49a" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.20, 0.365]}>
        <boxGeometry args={[0.20, 0.32, 0.036]} />
        <meshStandardMaterial color="#6b4d37" roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.36, 0.365]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.10, 0.10, 0.036, 12, 1, false, Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color="#6b4d37" roughness={0.86} />
      </mesh>
      <mesh position={[0.06, 0.22, 0.39]}>
        <sphereGeometry args={[0.018, 8, 6]} />
        <meshStandardMaterial color="#edc45c" metalness={0.7} roughness={0.25} />
      </mesh>
      {/* porch warm lantern */}
      <mesh position={[0.15, 0.38, 0.39]}>
        <sphereGeometry args={[0.026, 8, 6]} />
        <meshStandardMaterial
          color="#ffeab8"
          emissive="#ffc866"
          emissiveIntensity={glow * 2.2 + 0.2}
        />
      </mesh>
      <WarmGlowHalo position={[0.15, 0.38, 0.44]} scale={0.34} intensity={glow} />
      {/* framed glowing front windows */}
      <FramedWindow position={[-0.27, 0.31, 0.365]} glow={glow} size={0.14} />
      <FramedWindow position={[0.27, 0.31, 0.365]} glow={glow} size={0.14} />
      {/* round clay chimney with stone cap */}
      <mesh position={[0.25, 0.84, -0.14]} castShadow>
        <cylinderGeometry args={[0.072, 0.086, 0.34, 10]} />
        <meshStandardMaterial color="#967466" roughness={0.94} />
      </mesh>
      <mesh position={[0.25, 1.01, -0.14]}>
        <cylinderGeometry args={[0.092, 0.088, 0.04, 10]} />
        <meshStandardMaterial color="#7e6054" roughness={0.94} />
      </mesh>
      <group position={[0.25, 1.04, -0.14]}>
        <ChimneySmoke night={glow} />
      </group>
    </group>
  );
}

/* ---------- 2. Snowy Log Cabin ---------- */

function Cabin({ glow, theme }: { glow: number; theme: PlanetConfig['theme'] }) {
  return (
    <group scale={1.68}>
      <StoneBase radius={0.60} color="#9aa6b5" />
      <mesh position={[0, 0.27, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.84, 0.48, 0.70]} />
        <meshStandardMaterial color={theme === 'forest' ? '#705540' : '#654d3b'} roughness={0.94} />
      </mesh>
      {/* cozy marshmallow snow-blanketed roof */}
      <mesh position={[0, 0.66, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[0.84, 0.46, 4]} />
        <meshStandardMaterial color="#f2f7fc" roughness={0.92} />
      </mesh>
      {/* plump rounded snow eaves */}
      {[
        [0, 0.49, 0.35, 0],
        [0, 0.49, -0.35, 0],
        [-0.42, 0.49, 0, Math.PI / 2],
        [0.42, 0.49, 0, Math.PI / 2],
      ].map(([x, y, z, ry], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[0, ry, Math.PI / 2]} castShadow>
          <capsuleGeometry args={[0.052, 0.74, 6, 10]} />
          <meshStandardMaterial color="#f6faff" roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0, 0.23, 0.355]}>
        <boxGeometry args={[0.19, 0.36, 0.04]} />
        <meshStandardMaterial color="#3f332c" roughness={0.9} />
      </mesh>
      <FramedWindow position={[-0.26, 0.30, 0.356]} glow={glow} size={0.14} frameColor="#46362b" />
      <FramedWindow position={[0.26, 0.30, 0.356]} glow={glow} size={0.14} frameColor="#46362b" />
      <mesh position={[0.24, 0.76, -0.18]} castShadow>
        <cylinderGeometry args={[0.068, 0.08, 0.32, 10]} />
        <meshStandardMaterial color="#837368" roughness={0.95} />
      </mesh>
      <group position={[0.24, 0.94, -0.18]}>
        <ChimneySmoke night={glow} />
      </group>
    </group>
  );
}

/* ---------- 3. Coastal Clay Lighthouse + Keeper's Cat Cottage ---------- */

function Lighthouse({ glow, theme: _theme }: { glow: number; theme: PlanetConfig['theme'] }) {
  const beamRef = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (beamRef.current) beamRef.current.rotation.y += dt * 0.55;
  });

  return (
    <group scale={1.76}>
      <StoneBase radius={0.68} color="#989ea6" />
      {/* Lighthouse Tower (left-back) */}
      <group position={[-0.22, 0, -0.06]}>
        <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.17, 0.25, 1.0, 16]} />
          <meshStandardMaterial color="#f4ede0" roughness={0.86} />
        </mesh>
        {[0.32, 0.64].map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <cylinderGeometry args={[0.215 - (y - 0.32) * 0.08, 0.232 - (y - 0.32) * 0.08, 0.16, 16]} />
            <meshStandardMaterial color="#cf584a" roughness={0.85} />
          </mesh>
        ))}
        {/* cute front door */}
        <mesh position={[0, 0.16, 0.22]}>
          <boxGeometry args={[0.11, 0.22, 0.04]} />
          <meshStandardMaterial color="#584338" roughness={0.88} />
        </mesh>
        {/* wrap-around gallery deck + railing ring */}
        <mesh position={[0, 1.06, 0]} castShadow>
          <cylinderGeometry args={[0.26, 0.24, 0.08, 16]} />
          <meshStandardMaterial color="#424a54" roughness={0.8} />
        </mesh>
        <mesh position={[0, 1.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.24, 0.014, 8, 20]} />
          <meshStandardMaterial color="#343b44" roughness={0.75} />
        </mesh>
        {/* warm glowing lantern room */}
        <mesh position={[0, 1.22, 0]}>
          <cylinderGeometry args={[0.155, 0.155, 0.22, 14]} />
          <meshStandardMaterial
            color="#fff4d2"
            emissive="#ffd27a"
            emissiveIntensity={1.1 + glow * 1.8}
            roughness={0.25}
            transparent
            opacity={0.94}
          />
        </mesh>
        {/* soft rotating volumetric beacon cone (apex at lantern, wide mouth outward) */}
        <group ref={beamRef} position={[0, 1.22, 0]}>
          <mesh position={[0, 0, 0.80]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.34, 1.45, 14, 1, true]} />
            <meshBasicMaterial
              color="#ffe5a3"
              transparent
              opacity={0.14 + glow * 0.22}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
        <WarmGlowHalo position={[0, 1.22, 0]} scale={0.78} intensity={0.45 + glow * 0.7} />
        {/* rounded dome cap + finial */}
        <mesh position={[0, 1.36, 0]} castShadow>
          <sphereGeometry args={[0.18, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#cf584a" roughness={0.8} />
        </mesh>
        <mesh position={[0, 1.56, 0]}>
          <sphereGeometry args={[0.032, 8, 6]} />
          <meshStandardMaterial color="#f0c85c" metalness={0.65} roughness={0.28} />
        </mesh>
      </group>

      {/* Attached Keeper's Cozy Coastal Cat Cottage (right-front) */}
      <group position={[0.24, 0, 0.08]}>
        <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.52, 0.36, 0.46]} />
          <meshStandardMaterial color="#f7f2e8" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.52, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[0.48, 0.28, 4]} />
          <meshStandardMaterial color="#cf5c48" roughness={0.84} />
        </mesh>
        {/* cute coastal arched door */}
        <mesh position={[-0.08, 0.14, 0.235]}>
          <boxGeometry args={[0.13, 0.22, 0.03]} />
          <meshStandardMaterial color="#4c7a88" roughness={0.86} />
        </mesh>
        <mesh position={[-0.08, 0.25, 0.235]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.065, 0.065, 0.03, 12, 1, false, Math.PI / 2, Math.PI]} />
          <meshStandardMaterial color="#4c7a88" roughness={0.86} />
        </mesh>
        <FramedWindow position={[0.12, 0.24, 0.235]} glow={glow} size={0.12} frameColor="#4c7a88" />
        {/* tiny red lifebuoy mounted on cottage side */}
        <mesh position={[0.268, 0.23, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.062, 0.02, 8, 14]} />
          <meshStandardMaterial color="#dc5c48" roughness={0.8} />
        </mesh>
        {/* mini cottage chimney + smoke */}
        <mesh position={[0.14, 0.62, -0.08]} castShadow>
          <cylinderGeometry args={[0.046, 0.055, 0.22, 8]} />
          <meshStandardMaterial color="#a8887a" roughness={0.94} />
        </mesh>
        <group position={[0.14, 0.74, -0.08]} scale={0.7}>
          <ChimneySmoke night={glow} />
        </group>
      </group>
    </group>
  );
}

/* ---------- 4. Sculpted Sakura Torii Gate + Japanese Cat Tea House ---------- */

function Torii({ glow, theme: _theme }: { glow: number; theme: PlanetConfig['theme'] }) {
  const vermillion = '#d64f3e';
  return (
    <group scale={1.72}>
      <StoneBase radius={0.72} color="#929098" />

      {/* Front Iconic Vermilion Torii Entrance */}
      <group position={[0, 0, 0.36]} scale={0.86}>
        {[-0.43, 0.43].map((x) => (
          <group key={x}>
            <mesh position={[x, 0.04, 0]} castShadow>
              <cylinderGeometry args={[0.085, 0.10, 0.18, 12]} />
              <meshStandardMaterial color="#4a484e" roughness={0.92} />
            </mesh>
            <mesh position={[x, 0.44, 0]} rotation={[0, 0, x > 0 ? 0.04 : -0.04]} castShadow>
              <cylinderGeometry args={[0.056, 0.072, 0.84, 12]} />
              <meshStandardMaterial color={vermillion} roughness={0.76} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.58, 0]} castShadow>
          <boxGeometry args={[1.10, 0.072, 0.09]} />
          <meshStandardMaterial color={vermillion} roughness={0.76} />
        </mesh>
        <mesh position={[0, 0.70, 0]}>
          <boxGeometry args={[0.12, 0.18, 0.06]} />
          <meshStandardMaterial color="#342e32" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.83, 0]} castShadow>
          <boxGeometry args={[1.26, 0.095, 0.12]} />
          <meshStandardMaterial color={vermillion} roughness={0.76} />
        </mesh>
        <mesh position={[0, 0.90, 0]} castShadow>
          <boxGeometry args={[1.34, 0.055, 0.15]} />
          <meshStandardMaterial color="#2f2e34" roughness={0.72} />
        </mesh>
        {[-0.68, 0.68].map((x) => (
          <mesh key={`tip${x}`} position={[x, 0.93, 0]} rotation={[0, 0, x > 0 ? 0.24 : -0.24]}>
            <boxGeometry args={[0.14, 0.055, 0.15]} />
            <meshStandardMaterial color="#2f2e34" roughness={0.72} />
          </mesh>
        ))}
        {[-0.36, 0.36].map((x) => (
          <group key={`l${x}`} position={[x, 0.70, 0.08]}>
            <mesh scale={[1, 1.25, 1]}>
              <sphereGeometry args={[0.055, 12, 10]} />
              <meshStandardMaterial
                color="#ffebbc"
                emissive="#ffbd5e"
                emissiveIntensity={0.35 + glow * 2.1}
                roughness={0.5}
              />
            </mesh>
            <WarmGlowHalo position={[0, 0, 0.04]} scale={0.44} intensity={0.25 + glow * 0.85} />
          </group>
        ))}
      </group>

      {/* Cozy Japanese Cat Tea House (和风猫茶屋) nestled behind the Torii */}
      <group position={[0, 0, -0.20]}>
        {/* raised dark-wood engawa veranda deck */}
        <mesh position={[0, 0.07, 0.04]} castShadow receiveShadow>
          <boxGeometry args={[0.82, 0.08, 0.62]} />
          <meshStandardMaterial color="#6a4f3c" roughness={0.9} />
        </mesh>
        {/* warm cream plaster walls */}
        <mesh position={[0, 0.29, -0.01]} castShadow receiveShadow>
          <boxGeometry args={[0.68, 0.38, 0.48]} />
          <meshStandardMaterial color="#f5ebe0" roughness={0.9} />
        </mesh>
        {/* glowing warm shoji sliding door screen */}
        <mesh position={[0, 0.26, 0.236]}>
          <boxGeometry args={[0.30, 0.30, 0.02]} />
          <meshStandardMaterial
            color={glow > 0.1 ? '#ffebb8' : '#f2e8da'}
            emissive="#ffc466"
            emissiveIntensity={glow * 1.9 + 0.18}
            roughness={0.45}
          />
        </mesh>
        {/* timber shoji lattice bars */}
        {[-0.15, 0, 0.15].map((x) => (
          <mesh key={`v${x}`} position={[x, 0.26, 0.248]}>
            <boxGeometry args={[0.02, 0.31, 0.012]} />
            <meshStandardMaterial color="#543e32" roughness={0.86} />
          </mesh>
        ))}
        {[0.18, 0.28, 0.38].map((y) => (
          <mesh key={`h${y}`} position={[0, y, 0.248]}>
            <boxGeometry args={[0.31, 0.018, 0.012]} />
            <meshStandardMaterial color="#543e32" roughness={0.86} />
          </mesh>
        ))}
        <WarmGlowHalo position={[0, 0.26, 0.32]} scale={0.56} intensity={glow * 0.9 + 0.1} />
        {/* layered slate-plum Japanese kawara hip roof */}
        <mesh position={[0, 0.50, -0.01]} castShadow>
          <boxGeometry args={[0.88, 0.055, 0.68]} />
          <meshStandardMaterial color="#4a4054" roughness={0.82} />
        </mesh>
        <mesh position={[0, 0.66, -0.01]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[0.64, 0.30, 4]} />
          <meshStandardMaterial color="#584b63" roughness={0.8} />
        </mesh>
        {/* cute golden roof ridge + tiny cat-ear finials */}
        <mesh position={[0, 0.80, -0.01]}>
          <boxGeometry args={[0.24, 0.045, 0.06]} />
          <meshStandardMaterial color="#3c3444" roughness={0.78} />
        </mesh>
        {([-0.10, 0.10] as const).map((x) => (
          <mesh key={x} position={[x, 0.85, -0.01]}>
            <coneGeometry args={[0.036, 0.08, 6]} />
            <meshStandardMaterial color="#eab956" metalness={0.55} roughness={0.35} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ---------- 5. Cosmic Observatory + Starlight Cat Living Pod ---------- */

function Observatory({ glow, theme: _theme }: { glow: number; theme: PlanetConfig['theme'] }) {
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (ring1Ref.current) {
      ring1Ref.current.rotation.y = t * 0.6;
      ring1Ref.current.rotation.x = Math.PI * 0.34;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y = -t * 0.45;
      ring2Ref.current.rotation.z = Math.PI * 0.28;
    }
  });

  return (
    <group scale={1.74}>
      <StoneBase radius={0.70} color="#686382" />
      {/* Main Observatory Tower (left) */}
      <group position={[-0.20, 0, -0.04]}>
        <mesh position={[0, 0.32, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.31, 0.37, 0.60, 16]} />
          <meshStandardMaterial color="#9791b4" roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.61, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.315, 0.024, 10, 24]} />
          <meshStandardMaterial color="#e0be68" metalness={0.62} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.61, 0]} castShadow>
          <sphereGeometry args={[0.305, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#d2cde4" roughness={0.65} metalness={0.18} />
        </mesh>
        <mesh position={[0.08, 0.78, 0.20]} rotation={[0.58, 0, -0.25]} castShadow>
          <cylinderGeometry args={[0.048, 0.062, 0.36, 12]} />
          <meshStandardMaterial color="#e0be68" metalness={0.65} roughness={0.3} />
        </mesh>
        <group position={[0, 1.12, 0]}>
          <mesh>
            <sphereGeometry args={[0.105, 16, 12]} />
            <meshStandardMaterial
              color="#dfd4ff"
              emissive="#a48ff5"
              emissiveIntensity={1.4 + glow * 1.1}
              roughness={0.22}
            />
          </mesh>
          <mesh ref={ring1Ref}>
            <torusGeometry args={[0.175, 0.012, 8, 28]} />
            <meshStandardMaterial color="#f0cf72" metalness={0.7} roughness={0.26} />
          </mesh>
          <mesh ref={ring2Ref}>
            <torusGeometry args={[0.215, 0.009, 8, 28]} />
            <meshStandardMaterial color="#c8b8f5" metalness={0.5} roughness={0.3} />
          </mesh>
          <WarmGlowHalo position={[0, 0, 0]} scale={0.78} color="#b99eff" intensity={0.6 + glow * 0.5} />
        </group>
      </group>

      {/* Glowing Brass Airlock Corridor connecting Observatory to Cat Pod */}
      <mesh position={[0.09, 0.19, 0.04]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.11, 0.11, 0.24, 12]} />
        <meshStandardMaterial color="#7d769e" roughness={0.78} metalness={0.22} />
      </mesh>

      {/* Cozy Starlight Cat Living Pod (right-front) */}
      <group position={[0.30, 0, 0.10]}>
        <mesh position={[0, 0.20, 0]} scale={[1.05, 0.92, 1.05]} castShadow receiveShadow>
          <sphereGeometry args={[0.27, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.65]} />
          <meshStandardMaterial color="#cfc8e6" roughness={0.6} metalness={0.14} />
        </mesh>
        <mesh position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.275, 0.018, 8, 20]} />
          <meshStandardMaterial color="#e0be68" metalness={0.62} roughness={0.3} />
        </mesh>
        {/* warm amber panoramic living viewport contrasting with cosmic purple */}
        <group position={[0, 0.21, 0.245]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.105, 0.018, 8, 16]} />
            <meshStandardMaterial color="#e0be68" metalness={0.62} roughness={0.3} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.098, 0.098, 0.025, 16]} />
            <meshStandardMaterial
              color="#ffebb8"
              emissive="#ffbe60"
              emissiveIntensity={0.6 + glow * 1.6}
              roughness={0.28}
            />
          </mesh>
          <WarmGlowHalo position={[0, 0, 0.07]} scale={0.44} color="#ffd58a" intensity={0.35 + glow * 0.65} />
        </group>
        {/* cute cat-ear comm antennae on pod roof */}
        {([-0.12, 0.12] as const).map((x) => (
          <group key={x} position={[x, 0.44, 0]} rotation={[0, 0, x > 0 ? -0.24 : 0.24]}>
            <mesh>
              <coneGeometry args={[0.06, 0.12, 8]} />
              <meshStandardMaterial color="#9e92cc" roughness={0.58} metalness={0.2} />
            </mesh>
            <mesh position={[0, 0.085, 0]}>
              <sphereGeometry args={[0.024, 8, 6]} />
              <meshStandardMaterial color="#9ef2ff" emissive="#6de0ff" emissiveIntensity={1.4} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

/* ---------- 6. Dreamy Clay Mushroom House ---------- */

const MUSHROOM_CAP_SPOTS: { pos: [number, number, number]; quat: THREE.Quaternion; r: number }[] = [
  [0.52, 0.55, 0.095],
  [0.72, 1.95, 0.09],
  [0.64, 3.35, 0.088],
  [0.78, 4.75, 0.085],
  [0.32, 2.45, 0.082],
  [1.06, 0.05, 0.078],
  [1.08, 1.25, 0.076],
  [1.04, 2.65, 0.08],
  [1.06, 4.05, 0.076],
  [1.04, 5.45, 0.078],
].map(([phi, theta, r]) => {
  const dir = new THREE.Vector3(
    Math.sin(phi) * Math.cos(theta),
    Math.cos(phi),
    Math.sin(phi) * Math.sin(theta),
  );
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  // Seat sculpted clay spots right on the R = 0.55 cap exterior so they protrude proudly
  const R = 0.545;
  return {
    pos: [dir.x * R, 0.52 + dir.y * R, dir.z * R] as [number, number, number],
    quat,
    r,
  };
});

function MushroomHouse({ glow, theme: _theme }: { glow: number; theme: PlanetConfig['theme'] }) {
  return (
    <group scale={1.85}>
      <StoneBase radius={0.48} color="#bfb4c9" />
      {/* plump tapered stem */}
      <mesh position={[0, 0.27, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.28, 0.38, 0.54, 16]} />
        <meshStandardMaterial color="#f6ede0" roughness={0.90} />
      </mesh>
      {/* soft overhanging clay cap + pale gill underside */}
      <mesh position={[0, 0.52, 0]} castShadow>
        <sphereGeometry args={[0.55, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#e6899d" roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.52, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.54, 20]} />
        <meshStandardMaterial color="#f5e3d6" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {/* sculpted plush cream clay spots seated flush on the cap exterior */}
      {MUSHROOM_CAP_SPOTS.map((s, i) => (
        <mesh key={i} position={s.pos} quaternion={s.quat} scale={[1.15, 0.44, 1.15]}>
          <sphereGeometry args={[s.r, 12, 8]} />
          <meshStandardMaterial color="#fff7f0" roughness={0.85} />
        </mesh>
      ))}
      {/* arched fairy wood door */}
      <mesh position={[0, 0.24, 0.35]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.045, 14, 1, false, Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color="#735542" roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.14, 0.35]}>
        <boxGeometry args={[0.26, 0.20, 0.042]} />
        <meshStandardMaterial color="#735542" roughness={0.88} />
      </mesh>
      {/* round framed glowing porthole window */}
      <group position={[0.25, 0.30, 0.25]} rotation={[0, 0.68, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.085, 0.018, 8, 16]} />
          <meshStandardMaterial color="#735542" roughness={0.88} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.08, 0.08, 0.025, 14]} />
          <meshStandardMaterial
            color="#ffebb8"
            emissive="#ffca6e"
            emissiveIntensity={glow * 2.0 + 0.15}
            roughness={0.35}
          />
        </mesh>
        <WarmGlowHalo position={[0, 0, 0.08]} scale={0.44} intensity={glow} />
      </group>
      {/* adorable baby side mushroom */}
      <group position={[-0.36, 0.02, 0.20]} scale={0.36}>
        <mesh position={[0, 0.2, 0]}>
          <cylinderGeometry args={[0.18, 0.24, 0.4, 10]} />
          <meshStandardMaterial color="#f6ede0" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.38, 0]}>
          <sphereGeometry args={[0.38, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#e6899d" roughness={0.82} />
        </mesh>
      </group>
    </group>
  );
}

export function BuildingContent({
  id,
  theme,
  glow,
}: {
  id: PlanetConfig['building'];
  theme: PlanetConfig['theme'];
  glow: number;
}) {
  switch (id) {
    case 'cottage':
      return <Cottage glow={glow} theme={theme} />;
    case 'cabin':
      return <Cabin glow={glow} theme={theme} />;
    case 'lighthouse':
      return <Lighthouse glow={glow} theme={theme} />;
    case 'torii':
      return <Torii glow={glow} theme={theme} />;
    case 'observatory':
      return <Observatory glow={glow} theme={theme} />;
    case 'mushroom':
      return <MushroomHouse glow={glow} theme={theme} />;
    default:
      return null;
  }
}

export function Building({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const id = config.building;
  const theme = config.theme;
  const glow =
    config.timeOfDay === 'night'
      ? 1
      : config.timeOfDay === 'dusk'
        ? 0.65
        : config.timeOfDay === 'dawn'
          ? 0.32
          : 0.04;

  const node = useMemo(
    () => <BuildingContent id={id} theme={theme} glow={glow} />,
    [id, glow, theme],
  );

  if (id === 'none') return null;

  return (
    <group position={data.building.pos} quaternion={data.building.quat}>
      {node}
    </group>
  );
}
