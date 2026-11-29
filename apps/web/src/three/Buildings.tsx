import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getPlanetData } from './planetData';
import type { PlanetConfig } from '../types';

/**
 * Procedural miniature buildings. Local +Y points away from the planet surface;
 * scale is sized for a radius-8 planet.
 */

/** Soft puffs drifting from a chimney. */
function ChimneySmoke({ night }: { night: number }) {
  const puffs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    puffs.current.forEach((m, i) => {
      if (!m) return;
      const phase = (t * 0.26 + i / 3) % 1;
      m.position.y = 0.12 + phase * 0.9;
      m.position.x = Math.sin(phase * 4.5 + i * 1.7) * 0.09;
      m.scale.setScalar(0.05 + phase * 0.17);
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.opacity = (0.4 - phase * 0.36) * (0.45 + night * 0.55);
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
          <sphereGeometry args={[1, 8, 6]} />
          <meshStandardMaterial
            color="#e8e4dc"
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

function roofColorFor(theme: PlanetConfig['theme'], fallback: string): string {
  switch (theme) {
    case 'snow':
      return '#dce6f2';
    case 'sakura':
      return '#453f4b';
    case 'dream':
      return '#7a5a48';
    case 'ocean':
      return '#b85a43';
    default:
      return fallback;
  }
}

function Cottage({ glow, theme }: { glow: number; theme: PlanetConfig['theme'] }) {
  return (
    <group scale={1.7}>
      {/* walls */}
      <mesh position={[0, 0.26, 0]} castShadow>
        <boxGeometry args={[0.86, 0.52, 0.72]} />
        <meshStandardMaterial color={theme === 'ocean' ? '#f3efe6' : '#e6d9c2'} roughness={0.9} />
      </mesh>
      {/* roof */}
      <mesh position={[0, 0.68, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.78, 0.42, 4]} />
        <meshStandardMaterial color={roofColorFor(theme, '#b35f45')} roughness={0.8} />
      </mesh>
      {/* door */}
      <mesh position={[0, 0.2, 0.365]}>
        <boxGeometry args={[0.2, 0.4, 0.03]} />
        <meshStandardMaterial color="#5a4634" roughness={0.85} />
      </mesh>
      {/* windows */}
      {[-0.28, 0.28].map((x) => (
        <mesh key={x} position={[x, 0.32, 0.365]}>
          <boxGeometry args={[0.17, 0.17, 0.03]} />
          <meshStandardMaterial
            color="#ffe9b8"
            emissive="#ffcf7f"
            emissiveIntensity={glow * 1.8}
            roughness={0.4}
          />
        </mesh>
      ))}
      {/* chimney */}
      <mesh position={[0.26, 0.82, -0.14]}>
        <boxGeometry args={[0.11, 0.34, 0.11]} />
        <meshStandardMaterial color="#8f6a5c" roughness={0.95} />
      </mesh>
      <group position={[0.26, 1.0, -0.14]}>
        <ChimneySmoke night={glow} />
      </group>
    </group>
  );
}

function Cabin({ glow, theme }: { glow: number; theme: PlanetConfig['theme'] }) {
  return (
    <group scale={1.65}>
      <mesh position={[0, 0.24, 0]}>
        <boxGeometry args={[0.84, 0.48, 0.7]} />
        <meshStandardMaterial color={theme === 'forest' ? '#6a5240' : '#5f4a38'} roughness={0.95} />
      </mesh>
      {/* snowy roof */}
      <mesh position={[0, 0.6, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.8, 0.44, 4]} />
        <meshStandardMaterial color="#eef4f8" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.24, 0.355]}>
        <boxGeometry args={[0.18, 0.36, 0.04]} />
        <meshStandardMaterial color="#39302a" roughness={0.9} />
      </mesh>
      {[-0.25, 0.25].map((x) => (
        <mesh key={x} position={[x, 0.3, 0.356]}>
          <boxGeometry args={[0.15, 0.15, 0.04]} />
          <meshStandardMaterial
            color="#ffdf9e"
            emissive="#ffc76e"
            emissiveIntensity={glow * 2}
            roughness={0.4}
          />
        </mesh>
      ))}
      {/* snow caps on edges */}
      <mesh position={[0, 0.51, 0.28]} rotation={[0.32, 0, 0]}>
        <boxGeometry args={[0.9, 0.06, 0.12]} />
        <meshStandardMaterial color="#f2f7fa" roughness={1} />
      </mesh>
      {/* chimney */}
      <mesh position={[0.24, 0.72, -0.18]}>
        <boxGeometry args={[0.1, 0.3, 0.1]} />
        <meshStandardMaterial color="#7a6a5e" roughness={0.95} />
      </mesh>
      <group position={[0.24, 0.88, -0.18]}>
        <ChimneySmoke night={glow} />
      </group>
    </group>
  );
}

function Lighthouse({ glow, theme: _theme }: { glow: number; theme: PlanetConfig['theme'] }) {
  return (
    <group scale={1.85}>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.17, 0.23, 1.0, 12]} />
        <meshStandardMaterial color="#eee6d8" roughness={0.85} />
      </mesh>
      {/* stripes */}
      {[0.32, 0.62].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[0.205, 0.215, 0.16, 12]} />
          <meshStandardMaterial color="#c95548" roughness={0.85} />
        </mesh>
      ))}
      {/* gallery */}
      <mesh position={[0, 1.06, 0]}>
        <cylinderGeometry args={[0.24, 0.24, 0.08, 12]} />
        <meshStandardMaterial color="#3a4048" roughness={0.8} />
      </mesh>
      {/* lamp room */}
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.15, 0.15, 0.2, 10]} />
        <meshStandardMaterial
          color="#fff3cf"
          emissive="#ffd27a"
          emissiveIntensity={0.9 + glow * 1.6}
          roughness={0.3}
          transparent
          opacity={0.92}
        />
      </mesh>
      <mesh position={[0, 1.38, 0]}>
        <coneGeometry args={[0.19, 0.16, 10]} />
        <meshStandardMaterial color="#c95548" roughness={0.8} />
      </mesh>
    </group>
  );
}

function Torii({ glow, theme: _theme }: { glow: number; theme: PlanetConfig['theme'] }) {
  const vermillion = '#d14b3a';
  return (
    <group scale={2.0}>
      {[-0.42, 0.42].map((x) => (
        <mesh key={x} position={[x, 0.42, 0]} rotation={[0, 0, x > 0 ? 0.05 : -0.05]}>
          <cylinderGeometry args={[0.055, 0.07, 0.84, 8]} />
          <meshStandardMaterial color={vermillion} roughness={0.75} />
        </mesh>
      ))}
      {/* lower beam */}
      <mesh position={[0, 0.56, 0]}>
        <boxGeometry args={[1.06, 0.07, 0.09]} />
        <meshStandardMaterial color={vermillion} roughness={0.75} />
      </mesh>
      {/* top curved beam */}
      <mesh position={[0, 0.82, 0]}>
        <boxGeometry args={[1.24, 0.1, 0.12]} />
        <meshStandardMaterial color={vermillion} roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.9, 0]}>
        <boxGeometry args={[1.3, 0.055, 0.14]} />
        <meshStandardMaterial color="#2c2c30" roughness={0.7} />
      </mesh>
      {/* lanterns hanging on glow */}
      {glow > 0.1 &&
        [-0.42, 0.42].map((x) => (
          <mesh key={`l${x}`} position={[x, 0.68, 0]}>
            <sphereGeometry args={[0.055, 8, 6]} />
            <meshStandardMaterial
              color="#ffe3b0"
              emissive="#ffbe66"
              emissiveIntensity={glow * 2}
            />
          </mesh>
        ))}
    </group>
  );
}

function Observatory({ glow, theme: _theme }: { glow: number; theme: PlanetConfig['theme'] }) {
  return (
    <group scale={1.85}>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.3, 0.36, 0.6, 12]} />
        <meshStandardMaterial color="#8f8aa8" roughness={0.9} />
      </mesh>
      {/* dome with slit */}
      <mesh position={[0, 0.6, 0]}>
        <sphereGeometry args={[0.3, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#c9c4d9" roughness={0.7} metalness={0.15} />
      </mesh>
      <mesh position={[0.05, 0.75, 0.16]} rotation={[0.5, 0, 0.3]}>
        <boxGeometry args={[0.1, 0.42, 0.04]} />
        <meshStandardMaterial color="#5a5478" roughness={0.8} />
      </mesh>
      {/* glowing orb */}
      <mesh position={[0, 1.05, 0]}>
        <sphereGeometry args={[0.1, 12, 10]} />
        <meshStandardMaterial
          color="#cfc2ff"
          emissive="#9f8fe8"
          emissiveIntensity={1.4 + glow}
          roughness={0.3}
        />
      </mesh>
    </group>
  );
}

function MushroomHouse({ glow, theme: _theme }: { glow: number; theme: PlanetConfig['theme'] }) {
  return (
    <group scale={1.85}>
      <mesh position={[0, 0.26, 0]}>
        <cylinderGeometry args={[0.3, 0.36, 0.52, 12]} />
        <meshStandardMaterial color="#f0e6d6" roughness={0.9} />
      </mesh>
      {/* cap */}
      <mesh position={[0, 0.52, 0]}>
        <sphereGeometry args={[0.52, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#e08a9a" roughness={0.8} />
      </mesh>
      {/* spots */}
      {[
        [0.2, 0.72, 0.16],
        [-0.24, 0.68, 0.1],
        [0.02, 0.8, -0.18],
        [-0.1, 0.62, 0.28],
      ].map(([x, y, z], i) => (
        <mesh key={i} position={[x, y, z]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <meshStandardMaterial color="#f7eef0" roughness={0.85} />
        </mesh>
      ))}
      {/* door */}
      <mesh position={[0, 0.2, 0.35]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.14, 0.14, 0.04, 10, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#6a5140" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.2, 0.35]}>
        <boxGeometry args={[0.28, 0.2, 0.03]} />
        <meshStandardMaterial color="#6a5140" roughness={0.9} />
      </mesh>
      {/* round window */}
      <mesh position={[0.24, 0.3, 0.27]} rotation={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 0.03, 10]} />
        <meshStandardMaterial
          color="#ffe9b8"
          emissive="#ffcf7f"
          emissiveIntensity={glow * 1.6}
          roughness={0.4}
        />
      </mesh>
    </group>
  );
}

export function Building({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const id = config.building;
  const theme = config.theme;
  const glow = config.timeOfDay === 'night' ? 1 : config.timeOfDay === 'dusk' ? 0.6 : config.timeOfDay === 'dawn' ? 0.25 : 0;

  const node = useMemo(() => {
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
  }, [id, glow, theme]);

  if (!node || id === 'none') return null;

  return (
    <group position={data.building.pos} quaternion={data.building.quat}>
      {node}
    </group>
  );
}
