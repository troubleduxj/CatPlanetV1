import { Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { CatCharacter } from './CatModel';
import { useGraphicsQuality } from './graphicsQuality';
import type { CatMorphParams, PresetId } from '../types';

/** Lightweight studio reflection map so glass-bead eyes and gold charms sparkle. */
function StudioEnv({ enabled }: { enabled: boolean }) {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    if (!enabled) return;
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const rt = pmrem.fromScene(room, 0.04);
    const prev = scene.environment;
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.42;
    return () => {
      scene.environment = prev;
      rt.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [enabled, gl, scene]);

  return null;
}

/** Slowly spinning turntable for the cat appearance preview. */
function Spin({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.36;
  });
  return <group ref={ref}>{children}</group>;
}

export function CatTurntable({
  presetId,
  furColor,
  morph,
  catName,
  personality,
}: {
  presetId: PresetId;
  furColor?: string;
  morph?: Partial<CatMorphParams>;
  catName?: string;
  personality?: string[];
}) {
  const quality = useGraphicsQuality();
  return (
    <Canvas
      camera={{ position: [0.22, 0.94, 2.72], fov: 35, near: 0.1, far: 50 }}
      dpr={quality.dpr}
      gl={{ antialias: quality.antialias, alpha: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.04;
      }}
    >
      <StudioEnv enabled={quality.tier !== 'low'} />
      <ambientLight intensity={0.78} color="#f5e9da" />
      <hemisphereLight args={['#fff4e4', '#d8c5b4', 0.48]} />
      <directionalLight position={[2.4, 3.0, 2.8]} intensity={2.1} color="#fff2de" />
      <directionalLight position={[-2.8, 2.2, -2.4]} intensity={1.35} color="#ffd8b4" />
      <directionalLight position={[0, -2.2, 1.4]} intensity={0.4} color="#e8d9c9" />
      <Suspense fallback={null}>
        <Spin>
          <CatCharacter
            presetId={presetId}
            furColor={furColor}
            morph={morph}
            catName={catName}
            personality={personality}
            onPet={() => {}}
          />
        </Spin>
      </Suspense>
      <OrbitControls
        target={[0, 0.44, 0]}
        enableZoom={false}
        enablePan={false}
        minPolarAngle={0.85}
        maxPolarAngle={1.55}
      />
    </Canvas>
  );
}
