import { Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { PlanetMesh } from './PlanetMesh';
import { ScatterProps } from './ScatterProps';
import { Building } from './Buildings';
import { Cat } from './CatModel';
import { CourtyardScene } from './CourtyardScene';
import { Atmosphere } from './Effects';
import { getPlanetData, PLANET_RADIUS } from './planetData';
import {
  COURTYARD_BUILDING_XZ,
  COURTYARD_CAT_HOME_XZ,
  COURTYARD_POND_XZ,
  getCourtyardData,
} from './courtyardData';
import { exportObjectToGlb } from './glbExporter';
import { useGraphicsQuality, type GraphicsQuality } from './graphicsQuality';
import { TIME_OF_DAY, LIGHTING_MOODS } from '../data/themes';
import { useUIStore } from '../store/useStore';
import { ErrorBoundary } from '../app/ErrorBoundary';
import type {
  CameraPresetId,
  CatBehaviorMode,
  CatMorphParams,
  PlanetConfig,
  PlanetViewMode,
  PresetId,
} from '../types';

/* ---------- lights + environment ---------- */

function SceneEnvironment({
  config,
  envIntensity,
  quality,
  isCourtyard,
}: {
  config: PlanetConfig;
  envIntensity: number;
  quality: GraphicsQuality;
  isCourtyard: boolean;
}) {
  const tod = TIME_OF_DAY[config.timeOfDay];
  const mood = LIGHTING_MOODS[config.mood ?? 'warm-golden'];
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    scene.fog = new THREE.FogExp2(tod.fog, isCourtyard ? 0.0062 : 0.0038);
    return () => {
      scene.fog = null;
    };
  }, [scene, tod.fog, isCourtyard]);

  // Lightweight procedural Studio PMREM environment map for glossy eyes, water & metallic bells
  useEffect(() => {
    if (quality.tier === 'low') return;
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const rt = pmrem.fromScene(room, 0.04);
    const prevEnv = scene.environment;
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.34;
    return () => {
      scene.environment = prevEnv;
      rt.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, quality.tier]);

  const shadowExtent = isCourtyard ? 20 : 12;

  return (
    <group>
      <color attach="background" args={[tod.fog]} />
      <ambientLight color={mood.fill} intensity={tod.ambient.intensity * envIntensity * (isCourtyard ? 1.12 : 1)} />
      <hemisphereLight
        color={mood.fill}
        groundColor={mood.ground}
        intensity={tod.hemisphere.intensity * envIntensity * (isCourtyard ? 1.1 : 1)}
      />
      <directionalLight
        color={mood.sun}
        intensity={tod.sun.intensity}
        position={isCourtyard ? [tod.sun.position[0] * 1.9, Math.max(9, tod.sun.position[1] * 2.2), tod.sun.position[2] * 1.9] : tod.sun.position}
        castShadow={quality.shadows}
        shadow-mapSize={quality.shadowMapSize}
        shadow-camera-near={1}
        shadow-camera-far={75}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      {/* cool rim light from behind — cinematic edge glow */}
      <directionalLight
        color={mood.rim}
        intensity={config.timeOfDay === 'night' ? 1.5 : config.timeOfDay === 'dusk' ? 1.2 : 0.95}
        position={[-tod.sun.position[0] * 1.4, isCourtyard ? 7.5 : 3.2, -tod.sun.position[2] * 1.4]}
      />
      {/* soft fill from the opposite side */}
      <directionalLight
        color={mood.fill}
        intensity={0.35 * envIntensity}
        position={[
          -tod.sun.position[0],
          Math.abs(tod.sun.position[1]) + (isCourtyard ? 5 : 2),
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

/* ---------- gentle hover bob (orbit mode only; courtyard stays rock-steady) ---------- */

function PlanetBob({
  children,
  groupRef,
  enabled,
}: {
  children: React.ReactNode;
  groupRef: React.RefObject<THREE.Group | null>;
  enabled: boolean;
}) {
  useFrame(({ clock }) => {
    if (groupRef.current) {
      groupRef.current.position.y = enabled ? Math.sin(clock.elapsedTime * 0.72) * 0.12 : 0;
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

/* ---------- smooth camera transition & courtyard pan clamping ---------- */

const ORBIT_CAM_POS = new THREE.Vector3(2.6, 5.2, 26.5);
const COURTYARD_CAM_POS = new THREE.Vector3(0.8, 10.6, 19.8);
const COURTYARD_TARGET = new THREE.Vector3(0.0, 0.8, -0.6);
const ORIGIN = new THREE.Vector3(0, 0, 0);
const WORLD_UP = new THREE.Vector3(0, 1, 0);

function CameraController({
  controlsRef,
  transitionRef,
  mode,
}: {
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  transitionRef: React.MutableRefObject<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
    speed: number;
    snap?: boolean;
  }>;
  mode: PlanetViewMode;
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
    if (!c) return;

    if (tr.active) {
      if (tr.snap) {
        camera.position.copy(tr.pos);
        c.target.copy(tr.target);
        tr.snap = false;
        tr.active = false;
        c.update();
      } else {
        const alpha = 1 - Math.exp(-tr.speed * Math.min(dt, 0.1));
        camera.position.lerp(tr.pos, alpha);
        c.target.lerp(tr.target, alpha);
        c.update();
        if (
          camera.position.distanceToSquared(tr.pos) < 0.0025 &&
          c.target.distanceToSquared(tr.target) < 0.0025
        ) {
          camera.position.copy(tr.pos);
          c.target.copy(tr.target);
          c.update();
          tr.active = false;
        }
      }
    }

    // Clamp courtyard pan target safely inside the island meadow
    if (mode === 'courtyard') {
      const clampedX = THREE.MathUtils.clamp(c.target.x, -9.5, 9.5);
      const clampedZ = THREE.MathUtils.clamp(c.target.z, -10.5, 8.5);
      const clampedY = THREE.MathUtils.clamp(c.target.y, -1.5, 5.0);
      if (clampedX !== c.target.x || clampedZ !== c.target.z || clampedY !== c.target.y) {
        c.target.set(clampedX, clampedY, clampedZ);
        c.update();
      }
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
  catName,
  catPersonality,
  autoRotate = true,
  envIntensity = 1,
  viewMode = 'orbit',
  catBehaviorMode = 'roam',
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
  catName?: string;
  catPersonality?: string[];
  autoRotate?: boolean;
  envIntensity?: number;
  viewMode?: PlanetViewMode;
  catBehaviorMode?: CatBehaviorMode;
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

  // Live cat position in Courtyard mode so 'cat' camera preset tracks a roaming cat!
  const catLivePosRef = useRef(new THREE.Vector3(COURTYARD_CAT_HOME_XZ[0], 0, COURTYARD_CAT_HOME_XZ[1]));

  // Silky ~0.85s cloud-swoop transition between orbit ⇄ courtyard
  const [renderedMode, setRenderedMode] = useState<PlanetViewMode>(viewMode);
  const [veilPhase, setVeilPhase] = useState<'idle' | 'in' | 'out'>('idle');
  const renderedModeRef = useRef<PlanetViewMode>(viewMode);
  renderedModeRef.current = renderedMode;

  const transitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
    speed: number;
    snap?: boolean;
  }>({
    active: false,
    pos: (viewMode === 'courtyard' ? COURTYARD_CAM_POS : ORBIT_CAM_POS).clone(),
    target: (viewMode === 'courtyard' ? COURTYARD_TARGET : ORIGIN).clone(),
    speed: 5.5,
  });
  const quality = useGraphicsQuality();

  // Trigger cloud-swoop dive / ascend when viewMode changes
  useEffect(() => {
    if (viewMode === renderedModeRef.current) return;

    // Phase 1 (0..380ms): Camera swoops inward (landing) or lifts skyward (ascending) while clouds bloom
    setVeilPhase('in');
    if (viewMode === 'courtyard') {
      const pData = getPlanetData(configRef.current);
      transitionRef.current = {
        active: true,
        pos: pData.cat.pos.clone().addScaledVector(pData.cat.dir, 2.2),
        target: pData.cat.pos.clone(),
        speed: 6.8,
      };
    } else {
      transitionRef.current = {
        active: true,
        pos: new THREE.Vector3(0, 26, 26),
        target: ORIGIN.clone(),
        speed: 4.8,
      };
    }

    const swapTimer = window.setTimeout(() => {
      setRenderedMode(viewMode);
      setVeilPhase('out');
      // Place camera slightly high/close then smoothly glide into ideal overview framing
      if (viewMode === 'courtyard') {
        if (controlsRef.current) {
          controlsRef.current.object.position.set(1.2, 16.5, 25.0);
          controlsRef.current.target.copy(COURTYARD_TARGET);
          controlsRef.current.update();
        }
        transitionRef.current = {
          active: true,
          pos: COURTYARD_CAM_POS.clone(),
          target: COURTYARD_TARGET.clone(),
          speed: 5.2,
        };
      } else {
        if (controlsRef.current) {
          controlsRef.current.object.position.set(1.8, 3.8, 15.0);
          controlsRef.current.target.copy(ORIGIN);
          controlsRef.current.update();
        }
        transitionRef.current = {
          active: true,
          pos: ORBIT_CAM_POS.clone(),
          target: ORIGIN.clone(),
          speed: 5.2,
        };
      }
    }, 390);

    const endTimer = window.setTimeout(() => {
      setVeilPhase('idle');
    }, 860);

    return () => {
      window.clearTimeout(swapTimer);
      window.clearTimeout(endTimer);
    };
  }, [viewMode]);

  const handle: PlanetSceneHandle = {
    reset: () => {
      const isYard = renderedModeRef.current === 'courtyard';
      transitionRef.current = {
        active: true,
        pos: (isYard ? COURTYARD_CAM_POS : ORBIT_CAM_POS).clone(),
        target: (isYard ? COURTYARD_TARGET : ORIGIN).clone(),
        speed: 5.5,
      };
    },
    zoomBy: (factor: number) => {
      transitionRef.current.active = false;
      const c = controlsRef.current;
      const cam = c?.object;
      if (!c || !cam) return;
      const offset = cam.position.clone().sub(c.target);
      const minD = renderedModeRef.current === 'courtyard' ? 5.2 : 4.5;
      const maxD = renderedModeRef.current === 'courtyard' ? 32 : 42;
      const next = THREE.MathUtils.clamp(offset.length() * factor, minD, maxD);
      offset.setLength(next);
      cam.position.copy(c.target).add(offset);
    },
    setCameraPreset: (preset: CameraPresetId) => {
      const isYard = renderedModeRef.current === 'courtyard';
      if (isYard) {
        const cy = getCourtyardData(configRef.current);
        if (preset === 'overview') {
          transitionRef.current = {
            active: true,
            pos: COURTYARD_CAM_POS.clone(),
            target: COURTYARD_TARGET.clone(),
            speed: 5.5,
          };
        } else if (preset === 'cat') {
          const cp = catLivePosRef.current;
          transitionRef.current = {
            active: true,
            pos: new THREE.Vector3(cp.x + 1.6, cp.y + 2.25, cp.z + 4.5),
            target: new THREE.Vector3(cp.x, cp.y + 0.72, cp.z),
            speed: 5.8,
          };
        } else if (preset === 'building') {
          const [bx, bz] = COURTYARD_BUILDING_XZ;
          const by = cy.heightAt(bx, bz);
          transitionRef.current = {
            active: true,
            pos: new THREE.Vector3(bx + 4.4, by + 6.4, bz + 10.6),
            target: new THREE.Vector3(bx, by + 2.2, bz),
            speed: 5.5,
          };
        } else if (preset === 'pond' && cy.pondCenter) {
          const [px, pz] = COURTYARD_POND_XZ;
          const py = cy.waterYAt(px, pz);
          transitionRef.current = {
            active: true,
            pos: new THREE.Vector3(px + 4.8, py + 5.8, pz + 7.2),
            target: new THREE.Vector3(px, py + 0.1, pz),
            speed: 5.5,
          };
        } else {
          transitionRef.current = {
            active: true,
            pos: COURTYARD_CAM_POS.clone(),
            target: COURTYARD_TARGET.clone(),
            speed: 5.5,
          };
        }
        return;
      }

      if (preset === 'overview') {
        transitionRef.current = {
          active: true,
          pos: ORBIT_CAM_POS.clone(),
          target: ORIGIN.clone(),
          speed: 5.5,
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
          speed: 5.5,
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
          pos: ORBIT_CAM_POS.clone(),
          target: ORIGIN.clone(),
          speed: 5.5,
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

  const isCourtyard = renderedMode === 'courtyard';

  return (
    <div className={className} style={{ position: 'absolute', inset: 0 }}>
      <ErrorBoundary compact>
        <Canvas
          camera={{
            position: isCourtyard ? [0.8, 10.6, 19.8] : [2.6, 5.2, 26.5],
            fov: 42,
            near: 0.1,
            far: 400,
          }}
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
            <SceneEnvironment
              config={config}
              envIntensity={envIntensity}
              quality={quality}
              isCourtyard={isCourtyard}
            />
            <PlanetBob groupRef={planetGroupRef} enabled={!isCourtyard}>
              {isCourtyard ? (
                <CourtyardScene
                  config={config}
                  presetId={presetId}
                  furColor={furColor}
                  catMorph={catMorph}
                  catName={catName}
                  catPersonality={catPersonality}
                  catBehaviorMode={catBehaviorMode}
                  catLivePosRef={catLivePosRef}
                  onCatClick={onCatClick}
                />
              ) : (
                <>
                  <PlanetMesh config={config} />
                  <ScatterProps
                    config={config}
                    nightGlow={config.timeOfDay === 'night' ? 1 : config.timeOfDay === 'dusk' ? 0.6 : 0.2}
                  />
                  <Building config={config} />
                  <Cat
                    config={config}
                    presetId={presetId}
                    furColor={furColor}
                    morph={catMorph}
                    catName={catName}
                    personality={catPersonality}
                    onPet={onCatClick}
                  />
                </>
              )}
            </PlanetBob>
          </Suspense>
          <OrbitControls
            ref={controlsRef}
            enablePan={isCourtyard}
            panSpeed={0.65}
            enableDamping
            dampingFactor={0.08}
            rotateSpeed={0.65}
            minDistance={isCourtyard ? 5.5 : 5.2}
            maxDistance={isCourtyard ? 32 : 42}
            minPolarAngle={isCourtyard ? 0.28 : 0}
            maxPolarAngle={isCourtyard ? 1.32 : Math.PI}
            autoRotate={autoRotate && !isCourtyard}
            autoRotateSpeed={0.55}
            makeDefault
          />
          <CameraController controlsRef={controlsRef} transitionRef={transitionRef} mode={renderedMode} />
          <CaptureHelper captureId={captureId} />
          <ViewOffset enabled={heroOffset && !isCourtyard} />
        </Canvas>
      </ErrorBoundary>

      {/* Silky Cloud-Swoop Atmospheric Transition Veil (~0.85s, pure CSS compositor) */}
      <div
        aria-hidden="true"
        className={`cloud-swoop-veil ${veilPhase !== 'idle' ? `veil-${veilPhase}` : ''}`}
      />
    </div>
  );
}
