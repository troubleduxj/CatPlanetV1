import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getGlowHaloTexture } from './planetShaders';
import type { ThemeId } from '../types';

/**
 * Reusable warm-clay miniature Cat House (猫耳专属小猫屋).
 * Local +Y points up from the ground; +Z is the front arched cat doorway.
 * Grounded with a skirt pad extending to y = -0.10 so it never floats on curved spheres.
 * Designed for both Phase 2A (CatCorner on outer orbit planet) and Phase 2B (Landing Courtyard).
 */

function MiniHalo({
  position,
  scale = 0.38,
  color = '#ffd58a',
  intensity,
}: {
  position: [number, number, number];
  scale?: number;
  color?: string;
  intensity: number;
}) {
  const ref = useRef<THREE.Sprite>(null);
  const tex = useMemo(() => getGlowHaloTexture(color), [color]);

  useFrame(({ clock }) => {
    const sp = ref.current;
    if (!sp) return;
    const pulse = 1 + Math.sin(clock.elapsedTime * 2.4) * 0.07;
    sp.scale.set(scale * pulse, scale * pulse, 1);
    (sp.material as THREE.SpriteMaterial).opacity = Math.min(0.84, intensity * 0.72);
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

/** Plush rounded clay cat ears crowning the roof ridge */
function RoofCatEars({
  y,
  outerColor,
  innerColor,
  spread = 0.21,
}: {
  y: number;
  outerColor: string;
  innerColor: string;
  spread?: number;
}) {
  return (
    <group position={[0, y, 0.02]}>
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * spread, 0, 0]} rotation={[0, 0, -side * 0.2]}>
          <mesh castShadow>
            <coneGeometry args={[0.125, 0.23, 10]} />
            <meshStandardMaterial color={outerColor} roughness={0.84} />
          </mesh>
          <mesh position={[0, 0.10, 0]}>
            <sphereGeometry args={[0.042, 8, 6]} />
            <meshStandardMaterial color={outerColor} roughness={0.84} />
          </mesh>
          <mesh position={[0, -0.01, 0.052]} scale={[0.62, 0.68, 0.55]}>
            <coneGeometry args={[0.105, 0.18, 8]} />
            <meshStandardMaterial color={innerColor} roughness={0.86} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Cozy arched cat doorway with warm interior hearth light + cute welcome mat */
function CatDoorway({
  z,
  trimColor,
  matColor,
  glow,
}: {
  z: number;
  trimColor: string;
  matColor: string;
  glow: number;
}) {
  return (
    <group position={[0, 0, z]}>
      {/* cozy dark-warm interior recess */}
      <mesh position={[0, 0.14, 0.005]}>
        <boxGeometry args={[0.24, 0.24, 0.032]} />
        <meshStandardMaterial
          color={glow > 0.15 ? '#593b28' : '#2e221c'}
          emissive="#ffbe5c"
          emissiveIntensity={glow * 0.95 + 0.08}
          roughness={0.75}
        />
      </mesh>
      {/* top arch (thetaStart = PI/2, thetaLength = PI after X+90deg => upper semicircle!) */}
      <mesh position={[0, 0.26, 0.005]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.032, 14, 1, false, Math.PI / 2, Math.PI]} />
        <meshStandardMaterial
          color={glow > 0.15 ? '#593b28' : '#2e221c'}
          emissive="#ffbe5c"
          emissiveIntensity={glow * 0.95 + 0.08}
          roughness={0.75}
        />
      </mesh>
      {/* sculpted doorframe surround */}
      <mesh position={[0, 0.26, 0.016]} rotation={[0, 0, 0]}>
        <torusGeometry args={[0.132, 0.022, 8, 16, Math.PI]} />
        <meshStandardMaterial color={trimColor} roughness={0.86} />
      </mesh>
      {([-0.132, 0.132] as const).map((x) => (
        <mesh key={x} position={[x, 0.14, 0.016]}>
          <boxGeometry args={[0.04, 0.25, 0.038]} />
          <meshStandardMaterial color={trimColor} roughness={0.86} />
        </mesh>
      ))}
      {/* cute golden fish nameplate above door */}
      <mesh position={[0, 0.43, 0.025]} scale={[1.4, 0.72, 0.45]}>
        <sphereGeometry args={[0.038, 10, 8]} />
        <meshStandardMaterial color="#f0c85c" metalness={0.55} roughness={0.32} />
      </mesh>
      <mesh position={[0.06, 0.43, 0.025]} rotation={[0, 0, Math.PI / 2]}>
        <coneGeometry args={[0.026, 0.04, 6]} />
        <meshStandardMaterial color="#f0c85c" metalness={0.55} roughness={0.32} />
      </mesh>
      {/* front welcome mat */}
      <mesh position={[0, 0.03, 0.14]} receiveShadow>
        <boxGeometry args={[0.32, 0.026, 0.19]} />
        <meshStandardMaterial color={matColor} roughness={0.96} />
      </mesh>
      <MiniHalo position={[0, 0.20, 0.10]} scale={0.44} intensity={glow * 0.85} />
    </group>
  );
}

/** Glowing side porthole window with wooden/metal rim */
function SidePorthole({
  x,
  rotY,
  frameColor,
  glow,
}: {
  x: number;
  rotY: number;
  frameColor: string;
  glow: number;
}) {
  return (
    <group position={[x, 0.28, 0.02]} rotation={[0, rotY, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.088, 0.02, 8, 16]} />
        <meshStandardMaterial color={frameColor} roughness={0.85} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.082, 0.082, 0.024, 14]} />
        <meshStandardMaterial
          color={glow > 0.1 ? '#ffebb8' : '#d6e6f0'}
          emissive="#ffc96e"
          emissiveIntensity={glow * 2.1 + 0.15}
          roughness={0.3}
        />
      </mesh>
      <MiniHalo position={[0, 0, 0.08]} scale={0.38} intensity={glow} />
    </group>
  );
}

/* ---------- Cosmic Space-Pod Variant for Galaxy Theme ---------- */

function GalaxyCatPod({ glow }: { glow: number }) {
  return (
    <group>
      {/* solid metallic landing pad extending to y = -0.10 */}
      <mesh position={[0, -0.02, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.46, 0.52, 0.16, 18]} />
        <meshStandardMaterial color="#5e587a" roughness={0.85} metalness={0.22} />
      </mesh>
      {/* pearl-lavender spherical cat habitat capsule */}
      <mesh position={[0, 0.34, 0]} scale={[1.06, 0.96, 1.04]} castShadow receiveShadow>
        <sphereGeometry args={[0.42, 20, 14]} />
        <meshStandardMaterial color="#d4cceb" roughness={0.55} metalness={0.14} />
      </mesh>
      {/* golden equatorial trim belt */}
      <mesh position={[0, 0.30, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.44, 0.026, 10, 24]} />
        <meshStandardMaterial color="#e6c368" metalness={0.65} roughness={0.28} />
      </mesh>
      {/* cozy warm glowing viewport doorway */}
      <group position={[0, 0.25, 0.37]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.165, 0.028, 10, 20]} />
          <meshStandardMaterial color="#e6c368" metalness={0.62} roughness={0.3} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.155, 0.155, 0.04, 18]} />
          <meshStandardMaterial
            color="#ffe5ad"
            emissive="#ffbe5e"
            emissiveIntensity={0.55 + glow * 1.65}
            roughness={0.28}
          />
        </mesh>
        <MiniHalo position={[0, 0, 0.09]} scale={0.52} color="#ffd58a" intensity={0.35 + glow * 0.7} />
      </group>
      {/* welcome landing ramp */}
      <mesh position={[0, 0.045, 0.48]} rotation={[0.18, 0, 0]}>
        <boxGeometry args={[0.26, 0.035, 0.22]} />
        <meshStandardMaterial color="#7d75a0" roughness={0.75} metalness={0.25} />
      </mesh>
      {/* adorable brass cat-ear space antennae with glowing cyan orb tips */}
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * 0.21, 0.72, 0]} rotation={[0, 0, -side * 0.25]}>
          <mesh castShadow>
            <coneGeometry args={[0.11, 0.20, 10]} />
            <meshStandardMaterial color="#9c90c9" roughness={0.58} metalness={0.2} />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <sphereGeometry args={[0.042, 10, 8]} />
            <meshStandardMaterial
              color="#bdf4ff"
              emissive="#7be4ff"
              emissiveIntensity={1.2 + glow * 0.9}
              roughness={0.2}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ---------- Theme Palettes for Classic Clay Cat House ---------- */

interface CatHousePalette {
  base: string;
  wall: string;
  roof: string;
  earInner: string;
  trim: string;
  mat: string;
  snowEaves?: boolean;
  lifebuoy?: boolean;
  lantern?: boolean;
  dots?: boolean;
}

const PALETTES: Record<Exclude<ThemeId, 'galaxy'>, CatHousePalette> = {
  forest: {
    base: '#9b9488',
    wall: '#f4e7d1',
    roof: '#c7684b',
    earInner: '#f2b8a8',
    trim: '#704f38',
    mat: '#61965a',
  },
  ocean: {
    base: '#cbb992',
    wall: '#f7f4ec',
    roof: '#49a6b5',
    earInner: '#b9ebee',
    trim: '#4d7c8a',
    mat: '#e2745e',
    lifebuoy: true,
  },
  sakura: {
    base: '#97929c',
    wall: '#f6ede4',
    roof: '#53465d',
    earInner: '#f5b8c9',
    trim: '#543f35',
    mat: '#f2adc0',
    lantern: true,
  },
  snow: {
    base: '#a6b7ca',
    wall: '#6e523e',
    roof: '#f4f9ff',
    earInner: '#e7b9c2',
    trim: '#47362a',
    mat: '#c95e52',
    snowEaves: true,
  },
  dream: {
    base: '#c1b5d1',
    wall: '#f7effb',
    roof: '#ea93aa',
    earInner: '#fff2e8',
    trim: '#8a6b86',
    mat: '#b8a8e6',
    dots: true,
  },
};

export function CatHouse({
  theme,
  glow,
  scale = 1,
}: {
  theme: ThemeId;
  glow: number;
  scale?: number;
}) {
  if (theme === 'galaxy') {
    return (
      <group scale={scale}>
        <GalaxyCatPod glow={glow} />
      </group>
    );
  }

  const p = PALETTES[theme];

  return (
    <group scale={scale}>
      {/* grounded stone/wood foundation pad (sinks to y = -0.10 so corners never float) */}
      <mesh position={[0, -0.02, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.48, 0.54, 0.16, 16]} />
        <meshStandardMaterial color={p.base} roughness={0.94} />
      </mesh>

      {/* warm cozy body walls */}
      <mesh position={[0, 0.27, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.66, 0.44, 0.60]} />
        <meshStandardMaterial color={p.wall} roughness={0.90} />
      </mesh>

      {/* corner timber trim posts */}
      {[
        [-0.32, 0.29],
        [0.32, 0.29],
        [-0.32, -0.29],
        [0.32, -0.29],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.27, z]} castShadow>
          <boxGeometry args={[0.048, 0.46, 0.048]} />
          <meshStandardMaterial color={p.trim} roughness={0.9} />
        </mesh>
      ))}

      {/* thick clay roof */}
      {theme === 'dream' ? (
        <group>
          <mesh position={[0, 0.47, 0]} scale={[1.05, 0.78, 0.98]} castShadow>
            <sphereGeometry args={[0.46, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={p.roof} roughness={0.82} />
          </mesh>
          {/* cute cream spots seated flush on dream dome exterior */}
          {[
            [0.31, 0.70, 0.21],
            [-0.32, 0.69, 0.19],
            [0.02, 0.77, -0.24],
            [0.0, 0.68, 0.34],
          ].map(([x, y, z], i) => (
            <mesh key={i} position={[x, y, z]}>
              <sphereGeometry args={[0.055, 10, 8]} />
              <meshStandardMaterial color="#fff7f0" roughness={0.86} />
            </mesh>
          ))}
        </group>
      ) : (
        <group>
          <mesh position={[0, 0.65, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[0.64, 0.36, 4]} />
            <meshStandardMaterial color={p.roof} roughness={0.84} />
          </mesh>
          <mesh position={[0, 0.49, 0]} castShadow>
            <boxGeometry args={[0.76, 0.05, 0.70]} />
            <meshStandardMaterial color={p.trim} roughness={0.88} />
          </mesh>
        </group>
      )}

      {/* marshmallow snow eaves for Snow theme */}
      {p.snowEaves &&
        [
          [0, 0.48, 0.32, 0],
          [0, 0.48, -0.32, 0],
          [-0.35, 0.48, 0, Math.PI / 2],
          [0.35, 0.48, 0, Math.PI / 2],
        ].map(([x, y, z, ry], i) => (
          <mesh key={i} position={[x, y, z]} rotation={[0, ry, Math.PI / 2]}>
            <capsuleGeometry args={[0.044, 0.60, 6, 8]} />
            <meshStandardMaterial color="#f7fbff" roughness={0.95} />
          </mesh>
        ))}

      {/* signature plush cat ears crowning the roof */}
      <RoofCatEars
        y={theme === 'dream' ? 0.76 : 0.77}
        outerColor={p.roof}
        innerColor={p.earInner}
        spread={0.18}
      />

      {/* cozy arched cat doorway + welcome mat + golden fish nameplate */}
      <CatDoorway z={0.302} trimColor={p.trim} matColor={p.mat} glow={glow} />

      {/* glowing round side windows */}
      <SidePorthole x={0.335} rotY={Math.PI / 2} frameColor={p.trim} glow={glow} />
      {!p.lifebuoy && <SidePorthole x={-0.335} rotY={-Math.PI / 2} frameColor={p.trim} glow={glow} />}

      {/* coastal coral lifebuoy accent for Ocean theme */}
      {p.lifebuoy && (
        <group position={[-0.345, 0.28, 0.02]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh>
            <torusGeometry args={[0.082, 0.026, 8, 16]} />
            <meshStandardMaterial color="#e0604c" roughness={0.82} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 4]}>
            <boxGeometry args={[0.19, 0.032, 0.058]} />
            <meshStandardMaterial color="#f8f6f2" roughness={0.85} />
          </mesh>
        </group>
      )}

      {/* glowing Japanese paper lantern on front eave for Sakura theme */}
      {p.lantern && (
        <group position={[0.24, 0.37, 0.34]}>
          <mesh scale={[1, 1.28, 1]}>
            <sphereGeometry args={[0.044, 10, 8]} />
            <meshStandardMaterial
              color="#ffe5b8"
              emissive="#ff9f54"
              emissiveIntensity={0.4 + glow * 2.0}
              roughness={0.45}
            />
          </mesh>
          <MiniHalo position={[0, 0, 0.05]} scale={0.38} color="#ffb972" intensity={0.25 + glow * 0.75} />
        </group>
      )}
    </group>
  );
}
