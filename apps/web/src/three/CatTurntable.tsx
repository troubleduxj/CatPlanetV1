import { useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { CatCharacter } from './CatModel';
import { useGraphicsQuality } from './graphicsQuality';
import type { CatMorphParams, PresetId } from '../types';

/** Slowly spinning turntable for the cat appearance preview. */
function Spin({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.55;
  });
  return <group ref={ref}>{children}</group>;
}

export function CatTurntable({
  presetId,
  furColor,
  morph,
}: {
  presetId: PresetId;
  furColor?: string;
  morph?: Partial<CatMorphParams>;
}) {
  const quality = useGraphicsQuality();
  return (
    <Canvas
      camera={{ position: [0.35, 1.05, 3.1], fov: 36, near: 0.1, far: 50 }}
      dpr={quality.dpr}
      gl={{ antialias: quality.antialias, alpha: true }}
    >
      <ambientLight intensity={0.85} color="#c9d4e8" />
      <directionalLight position={[2.6, 3.2, 2.8]} intensity={2.3} color="#fff2de" />
      <directionalLight position={[-3, 2.4, -2.6]} intensity={1.3} color="#9cc3ff" />
      <directionalLight position={[0, -2.4, 1.4]} intensity={0.5} color="#e8d9c9" />
      <Spin>
        <CatCharacter presetId={presetId} furColor={furColor} morph={morph} />
      </Spin>
      <OrbitControls
        target={[0, 0.42, 0]}
        enableZoom={false}
        enablePan={false}
        minPolarAngle={0.9}
        maxPolarAngle={1.5}
      />
    </Canvas>
  );
}
