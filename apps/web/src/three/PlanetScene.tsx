import { Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { PlanetMesh } from './PlanetMesh';
import { ScatterProps } from './ScatterProps';
import { Building } from './Buildings';
import { Cat } from './CatModel';
import { Atmosphere } from './Effects';
import { getPlanetData, PLANET_RADIUS } from './planetData';
import { exportObjectToGlb } from './glbExporter';
import { useGraphicsQuality, type GraphicsQuality } from './graphicsQuality';
import { TIME_OF_DAY, LIGHTING_MOODS } from '../data/themes';
import { useUIStore } from '../store/useStore';
import { ErrorBoundary } from '../app/ErrorBoundary';
import type { CameraPresetId, CatMorphParams, PlanetConfig, PresetId } from '../types';

/* ---------- lights + environment ---------- */

function SceneEnvironment({
  config,
  envIntensity,
  quality,
}: {
  config: PlanetConfig;
  envIntensity: number;
  quality: GraphicsQuality;
}) {
  const tod = TIME_OF_DAY[config.timeOfDay];
  const mood = LIGHTING_MOODS[config.mood ?? 'warm-golden'];
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    scene.fog = new THREE.FogExp2(tod.fog, 0.0038);
    return () => {
      scene.fog = null;
    };
  }, [scene, tod.fog]);

  // Lightweight procedural Studio PMREM environment map for glossy eyes, water & metallic bells
  useEffect(() => {
    if (quality.tier === 'low') return;
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const rt = pmrem.fromScene(room, 0.04);
    const prevEnv = scene.environment;
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.32;
    return () => {
      scene.environment = prevEnv;
      rt.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, quality.tier]);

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
        castShadow={quality.shadows}
        shadow-mapSize={quality.shadowMapSize}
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
      <Stars radius={120} depth={50} count={quality.starCount} factor={3.2} saturation={0} fade speed={0.6} />
      <Atmosphere config={config} stars={tod.stars} particleScale={quality.particleScale} />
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
      } else if (request.mode === 'raw') {
        const url = gl.domElement.toDataURL('image/png');
        useUIStore.setState({ lastCapture: { time: request.time, url } });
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

function PlanetBob({
  children,
  groupRef,
}: {
  children: React.ReactNode;
  groupRef: React.RefObject<THREE.Group | null>;
}) {
  useFrame(({ clock }) => {
    if (groupRef.current) {
      groupRef.current.position.y = Math.sin(clock.elapsedTime * 0.72) * 0.12;
    }
  });
  return <group ref={groupRef}>{children}</group>;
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

/* ---------- smooth camera preset controller ---------- */

const DEFAULT_CAM_POS = new THREE.Vector3(2.6, 5.2, 26.5);
const ORIGIN = new THREE.Vector3(0, 0, 0);
const WORLD_UP = new THREE.Vector3(0, 1, 0);

function CameraTransition({
  controlsRef,
  transitionRef,
}: {
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  transitionRef: React.MutableRefObject<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>;
}) {
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    const c = controlsRef.current;
    if (!c) return;
    const onStart = () => {
      transitionRef.current.active = false;
    };
    c.addEventListener('start', onStart);
    return () => {
      c.removeEventListener('start', onStart);
    };
  }, [controlsRef, transitionRef]);

  useFrame((_, dt) => {
    const tr = transitionRef.current;
    const c = controlsRef.current;
    if (!tr.active || !c) return;
    const alpha = 1 - Math.exp(-5.5 * Math.min(dt, 0.1));
    camera.position.lerp(tr.pos, alpha);
    c.target.lerp(tr.target, alpha);
    c.update();
    if (
      camera.position.distanceToSquared(tr.pos) < 0.002 &&
      c.target.distanceToSquared(tr.target) < 0.002
    ) {
      camera.position.copy(tr.pos);
      c.target.copy(tr.target);
      c.update();
      tr.active = false;
    }
  });

  return null;
}

/* ---------- public component ---------- */

export interface PlanetSceneHandle {
  reset: () => void;
  zoomBy: (factor: number) => void;
  setCameraPreset: (preset: CameraPresetId) => void;
  exportGlb: (planetName: string) => Promise<void>;
}

export function PlanetScene({
  config,
  presetId,
  furColor,
  catMorph,
  autoRotate = true,
  envIntensity = 1,
  className,
  onControls,
  onCatClick,
  captureId = 'main',
  heroOffset = false,
}: {
  config: PlanetConfig;
  presetId: PresetId;
  furColor?: string;
  catMorph?: Partial<CatMorphParams>;
  autoRotate?: boolean;
  envIntensity?: number;
  className?: string;
  onControls?: (handle: PlanetSceneHandle) => void;
  onCatClick?: () => void;
  captureId?: string;
  heroOffset?: boolean;
}) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const planetGroupRef = useRef<THREE.Group | null>(null);
  const configRef = useRef(config);
  configRef.current = config;
  const transitionRef = useRef({
    active: false,
    pos: DEFAULT_CAM_POS.clone(),
    target: ORIGIN.clone(),
  });
  const quality = useGraphicsQuality();

  const handle: PlanetSceneHandle = {
    reset: () => {
      transitionRef.current = {
        active: true,
        pos: DEFAULT_CAM_POS.clone(),
        target: ORIGIN.clone(),
      };
    },
    zoomBy: (factor: number) => {
      transitionRef.current.active = false;
      const c = controlsRef.current;
      const cam = c?.object;
      if (!c || !cam) return;
      const offset = cam.position.clone().sub(c.target);
      const next = THREE.MathUtils.clamp(offset.length() * factor, 4.5, 42);
      offset.setLength(next);
      cam.position.copy(c.target).add(offset);
    },
    setCameraPreset: (preset: CameraPresetId) => {
      if (preset === 'overview') {
        transitionRef.current = {
          active: true,
          pos: DEFAULT_CAM_POS.clone(),
          target: ORIGIN.clone(),
        };
        return;
      }

      const data = getPlanetData(configRef.current);
      const focusPoint = (dir: THREE.Vector3, surfacePos: THREE.Vector3, dist: number, lift: number) => {
        const side = new THREE.Vector3().crossVectors(WORLD_UP, dir);
        if (side.lengthSq() < 0.01) side.set(1, 0, 0);
        side.normalize();
        const camPos = surfacePos
          .clone()
          .addScaledVector(dir, dist)
          .addScaledVector(WORLD_UP, lift)
          .addScaledVector(side, dist * 0.22);
        transitionRef.current = {
          active: true,
          pos: camPos,
          target: surfacePos.clone().addScaledVector(dir, 0.7),
        };
      };

      if (preset === 'cat') {
        focusPoint(data.cat.dir, data.cat.pos, 6.2, 1.4);
      } else if (preset === 'building') {
        focusPoint(data.building.dir, data.building.pos, 7.6, 1.8);
      } else if (preset === 'pond' && data.pond) {
        const pondPos = data.pond.dir.clone().multiplyScalar(PLANET_RADIUS);
        focusPoint(data.pond.dir, pondPos, 8.2, 2.0);
      } else {
        transitionRef.current = {
          active: true,
          pos: DEFAULT_CAM_POS.clone(),
          target: ORIGIN.clone(),
        };
      }
    },
    exportGlb: async (planetName: string) => {
      if (!planetGroupRef.current) throw new Error('scene_not_ready');
      await exportObjectToGlb(planetGroupRef.current, planetName);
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
        dpr={quality.dpr}
        gl={{
          antialias: quality.antialias,
          preserveDrawingBuffer: false,
          powerPreference: quality.tier === 'low' ? 'low-power' : 'high-performance',
        }}
        shadows={quality.shadows}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
          gl.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
        }}
      >
        <Suspense fallback={null}>
          <SceneEnvironment config={config} envIntensity={envIntensity} quality={quality} />
          <PlanetBob groupRef={planetGroupRef}>
            <PlanetMesh config={config} />
            <ScatterProps config={config} nightGlow={config.timeOfDay === 'night' ? 1 : config.timeOfDay === 'dusk' ? 0.6 : 0.2} />
            <Building config={config} />
            <Cat config={config} presetId={presetId} furColor={furColor} morph={catMorph} onPet={onCatClick} />
          </PlanetBob>
        </Suspense>
        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          rotateSpeed={0.65}
          minDistance={5.2}
          maxDistance={42}
          autoRotate={autoRotate}
          autoRotateSpeed={0.55}
          makeDefault
        />
        <CameraTransition controlsRef={controlsRef} transitionRef={transitionRef} />
        <CaptureHelper captureId={captureId} />
        <ViewOffset enabled={heroOffset} />
      </Canvas>
      </ErrorBoundary>
    </div>
  );
}
