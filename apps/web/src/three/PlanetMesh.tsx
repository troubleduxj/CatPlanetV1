import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getPlanetData, PLANET_RADIUS } from './planetData';
import { applyClayTerrainShader, createJellyWaterMaterial } from './planetShaders';
import { useGraphicsQuality } from './graphicsQuality';
import { LIGHTING_MOODS, THEMES, TIME_OF_DAY } from '../data/themes';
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
    float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 4.4);
    float core = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 2.2);
    vec3 col = uColor * rim * uIntensity + uColor * core * uIntensity * 0.12;
    gl_FragColor = vec4(col, 1.0);
  }
`;

function Atmosphere({ color, intensity = 0.85 }: { color: string; intensity?: number }) {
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
    <mesh scale={1.08}>
      <sphereGeometry args={[PLANET_RADIUS, 48, 32]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

/* ---------- GPU Jelly-Sea Water Sphere (zero CPU vertex loop!) ---------- */

function Water({
  geometry,
  shallow,
  deep,
  sunColor,
  sunDir,
  opacity,
  roughness,
  ice,
}: {
  geometry: THREE.BufferGeometry;
  shallow: string;
  deep: string;
  sunColor: string;
  sunDir: [number, number, number];
  opacity: number;
  roughness: number;
  ice?: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);

  const shaderMat = useMemo(
    () =>
      createJellyWaterMaterial({
        shallowHex: shallow,
        deepHex: deep,
        sunHex: sunColor,
        sunDir,
        opacity,
        ice,
      }),
    [shallow, deep, sunColor, sunDir, opacity, ice],
  );

  // Clean GLTFExporter fallback so exported .glb keeps translucent colored water
  const exportMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        color: '#ffffff',
        transparent: opacity < 1,
        opacity,
        roughness,
        metalness: 0.08,
        depthWrite: false,
      }),
    [opacity, roughness],
  );

  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.userData.exportMaterial = exportMat;
    }
  }, [exportMat]);

  useEffect(() => () => shaderMat.dispose(), [shaderMat]);
  useEffect(() => () => exportMat.dispose(), [exportMat]);

  useFrame(({ clock }) => {
    shaderMat.uniforms.uTime.value = clock.elapsedTime;
  });

  return <mesh ref={meshRef} geometry={geometry} material={shaderMat} renderOrder={2} />;
}

/* ---------- main planet ---------- */

export function PlanetMesh({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const theme = THEMES[config.theme];
  const tod = TIME_OF_DAY[config.timeOfDay];
  const mood = LIGHTING_MOODS[config.mood ?? 'warm-golden'];
  const quality = useGraphicsQuality();

  const terrainMaterial = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.90,
      metalness: 0,
    });
    applyClayTerrainShader(mat, {
      rockHex: theme.rocks,
      rimHex: theme.atmosphere,
      enableDetail: quality.tier !== 'low',
    });
    return mat;
  }, [theme.rocks, theme.atmosphere, quality.tier]);

  useEffect(() => () => terrainMaterial.dispose(), [terrainMaterial]);

  return (
    <group>
      <mesh geometry={data.terrain} material={terrainMaterial} receiveShadow renderOrder={1} />
      {data.water && theme.water && (
        <Water
          geometry={data.water.geometry}
          shallow={theme.water.shallow}
          deep={theme.water.deep}
          sunColor={mood.sun}
          sunDir={tod.sun.position}
          opacity={theme.water.opacity}
          roughness={theme.water.roughness}
          ice={theme.water.ice}
        />
      )}
      <Atmosphere color={theme.atmosphere} />
    </group>
  );
}
