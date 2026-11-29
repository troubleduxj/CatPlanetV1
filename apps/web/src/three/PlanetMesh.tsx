import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getPlanetData, PLANET_RADIUS } from './planetData';
import { THEMES } from '../data/themes';
import type { PlanetConfig } from '../types';

/* ---------- atmosphere rim glow ---------- */

const atmosphereVertex = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const atmosphereFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 4.6);
    float core = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 2.2);
    vec3 col = uColor * rim * uIntensity + uColor * core * uIntensity * 0.1;
    gl_FragColor = vec4(col, 1.0);
  }
`;

function Atmosphere({ color, intensity = 0.8 }: { color: string; intensity?: number }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(color) },
          uIntensity: { value: intensity },
        },
        vertexShader: atmosphereVertex,
        fragmentShader: atmosphereFragment,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.FrontSide,
      }),
    [color, intensity],
  );
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh scale={1.075}>
      <sphereGeometry args={[PLANET_RADIUS, 48, 32]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

/* ---------- water sphere ---------- */

function Water({
  geometry,
  color,
  opacity,
  roughness,
  ice,
}: {
  geometry: THREE.BufferGeometry;
  color: string;
  opacity: number;
  roughness: number;
  ice?: boolean;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const base = useMemo(() => {
    const attr = geometry.getAttribute('position') as THREE.BufferAttribute;
    return { positions: attr.array.slice() as unknown as Float32Array };
  }, [geometry]);

  useFrame(({ clock }) => {
    if (ice || !ref.current) return;
    const t = clock.elapsedTime;
    const attr = (ref.current.geometry as THREE.BufferGeometry).getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const orig = base.positions;
    for (let i = 0; i < attr.count; i++) {
      const x = orig[i * 3];
      const y = orig[i * 3 + 1];
      const z = orig[i * 3 + 2];
      const len = Math.sqrt(x * x + y * y + z * z) || 1;
      const wave =
        Math.sin(t * 1.4 + x * 1.9 + z * 1.3) * 0.045 +
        Math.sin(t * 2.2 + y * 2.6 - x * 1.1) * 0.022;
      const k = (len + wave) / len;
      arr[i * 3] = x * k;
      arr[i * 3 + 1] = y * k;
      arr[i * 3 + 2] = z * k;
    }
    attr.needsUpdate = true;
  });

  return (
    <mesh ref={ref} geometry={geometry} renderOrder={2}>
      <meshStandardMaterial
        vertexColors
        color={color}
        transparent={opacity < 1}
        opacity={opacity}
        roughness={roughness}
        metalness={0.08}
        depthWrite={false}
      />
    </mesh>
  );
}

/* ---------- main planet ---------- */

export function PlanetMesh({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const theme = THEMES[config.theme];

  return (
    <group>
      <mesh geometry={data.terrain} renderOrder={1}>
        <meshStandardMaterial vertexColors roughness={0.95} metalness={0} />
      </mesh>
      {data.water && theme.water && (
        <Water
          geometry={data.water.geometry}
          color="#ffffff"
          opacity={theme.water.opacity}
          roughness={theme.water.roughness}
          ice={theme.water.ice}
        />
      )}
      <Atmosphere color={theme.atmosphere} />
    </group>
  );
}
