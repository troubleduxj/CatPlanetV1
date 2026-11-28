import { Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { PlanetMesh } from './PlanetMesh';
import { ScatterProps } from './ScatterProps';
import { Building } from './Buildings';
import { Cat } from './CatModel';
import { ThemeBackdrop, Atmosphere } from './Effects';
import { TIME_OF_DAY, LIGHTING_MOODS } from '../data/themes';
import { useUIStore } from '../store/useStore';
import { ErrorBoundary } from '../app/ErrorBoundary';
import type { PlanetConfig, PresetId } from '../types';

/* ---------- lights + environment ---------- */

function SceneEnvironment({ config, envIntensity }: { config: PlanetConfig; envIntensity: number }) {
  const tod = TIME_OF_DAY[config.timeOfDay];
  const mood = LIGHTING_MOODS[config.mood ?? 'warm-golden'];
  const scene = useThree((s) => s.scene);

  useEffect(() => {
    scene.fog = new THREE.FogExp2(tod.fog, 0.0038);
    return () => {
      scene.fog = null;
    };
  }, [scene, tod.fog]);

  return (
    <group>
      <color attach="background" args={[tod.fog]} />
      <ambientLight color={mood.fill} intensity={tod.ambient.intensity * envIntensity} />
      <hemisphereLight
        color={mood.fill}
        groundColor={mood.ground}
        intensity={tod.hemisphere.intensity * envIntensity}
      />
      <directionalLight
        color={mood.sun}
        intensity={tod.sun.intensity}
        position={tod.sun.position}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      {/* cool rim light from behind — cinematic edge glow on the planet limb */}
      <directionalLight
        color={mood.rim}
        intensity={config.timeOfDay === 'night' ? 1.5 : config.timeOfDay === 'dusk' ? 1.2 : 0.95}
        position={[-tod.sun.position[0] * 1.2, 3.2, -tod.sun.position[2] * 1.2]}
      />
      {/* soft fill from the opposite side */}
      <directionalLight
        color={mood.fill}
        intensity={0.35 * envIntensity}
        position={[
          -tod.sun.position[0],
          Math.abs(tod.sun.position[1]) + 2,
          -tod.sun.position[2],
        ]}
      />
      <Stars radius={120} depth={50} count={2600} factor={3.2} saturation={0} fade speed={0.6} />
      <ThemeBackdrop config={config} />
      <Atmosphere config={config} stars={tod.stars} />
    </group>
  );
}

/* ---------- screenshot capture ---------- */

function CaptureHelper({ captureId }: { captureId: string }) {
  const request = useUIStore((s) => s.captureRequest);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!request || request.id !== captureId) return;
    try {
      gl.render(scene, camera);
      if (request.mode === 'data') {
        // downscale to a 480x360 center-cropped JPEG for card thumbnails
        const src = gl.domElement;
        const thumb = document.createElement('canvas');
        thumb.width = 480;
        thumb.height = 360;
        const ctx = thumb.getContext('2d');
        if (ctx) {
          const srcAspect = src.width / src.height;
          const dstAspect = 4 / 3;
          let sx = 0;
          let sy = 0;
          let sw = src.width;
          let sh = src.height;
          if (srcAspect > dstAspect) {
            sw = src.height * dstAspect;
            sx = (src.width - sw) / 2;
          } else {
            sh = src.width / dstAspect;
            sy = (src.height - sh) / 2;
          }
          ctx.drawImage(src, sx, sy, sw, sh, 0, 0, 480, 360);
          const url = thumb.toDataURL('image/jpeg', 0.82);
          (window as unknown as Record<string, unknown>).__cpThumb = url;
          useUIStore.setState({ lastCapture: { time: request.time, url } });
        }
      } else {
        const url = gl.domElement.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `cat-planet-${new Date().toISOString().slice(0, 10)}.png`;
        a.click();
      }
    } catch (e) {
      console.error('capture failed', e);
    }
  }, [request, gl, scene, camera, captureId]);

  return null;
}

/* ---------- gentle whole-planet hover bob (never touches the camera) ---------- */

function PlanetBob({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.position.y = Math.sin(clock.elapsedTime * 0.72) * 0.12;
    }
  });
  return <group ref={ref}>{children}</group>;
}

/* ---------- hero composition: shift planet right of center on wide screens ---------- */

function ViewOffset({ enabled }: { enabled: boolean }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);

  useEffect(() => {
    if (enabled && size.width >= 1024) {
      camera.setViewOffset(size.width, size.height, -size.width * 0.16, 0, size.width, size.height);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
  }, [enabled, size.width, size.height, camera]);

  return null;
}

/* ---------- public component ---------- */

export interface PlanetSceneHandle {
  reset: () => void;
  zoomBy: (factor: number) => void;
}

export function PlanetScene({
  config,
  presetId,
  autoRotate = true,
  envIntensity = 1,
  className,
  onControls,
  captureId = 'main',
  heroOffset = false,
}: {
  config: PlanetConfig;
  presetId: PresetId;
  autoRotate?: boolean;
  envIntensity?: number;
  className?: string;
  onControls?: (handle: PlanetSceneHandle) => void;
  captureId?: string;
  heroOffset?: boolean;
}) {
  const controlsRef = useRef<OrbitControlsImpl>(null);

  const handle: PlanetSceneHandle = {
    reset: () => {
      controlsRef.current?.reset();
    },
    zoomBy: (factor: number) => {
      const c = controlsRef.current;
      const cam = c?.object;
      if (!c || !cam) return;
      const offset = cam.position.clone().sub(c.target);
      const next = THREE.MathUtils.clamp(offset.length() * factor, 11.5, 42);
      offset.setLength(next);
      cam.position.copy(c.target).add(offset);
    },
  };

  useEffect(() => {
    onControls?.(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={className} style={{ position: 'absolute', inset: 0 }}>
      <ErrorBoundary compact>
      <Canvas
        camera={{ position: [2.6, 5.2, 26.5], fov: 42, near: 0.1, far: 400 }}
        dpr={[1, 2]}
        gl={{ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }}
        shadows
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
          gl.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
        }}
      >
        <Suspense fallback={null}>
          <SceneEnvironment config={config} envIntensity={envIntensity} />
          <PlanetBob>
            <PlanetMesh config={config} />
            <ScatterProps config={config} nightGlow={config.timeOfDay === 'night' ? 1 : config.timeOfDay === 'dusk' ? 0.6 : 0.2} />
            <Building config={config} />
            <Cat config={config} presetId={presetId} />
          </PlanetBob>
        </Suspense>
        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          rotateSpeed={0.65}
          minDistance={11.5}
          maxDistance={42}
          autoRotate={autoRotate}
          autoRotateSpeed={0.55}
          makeDefault
        />
        <CaptureHelper captureId={captureId} />
        <ViewOffset enabled={heroOffset} />
      </Canvas>
      </ErrorBoundary>
    </div>
  );
}
