import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  COURTYARD_BUILDING_XZ,
  COURTYARD_CAT_HOME_XZ,
  COURTYARD_POND_XZ,
  getCourtyardData,
  type CourtyardScatter,
} from './courtyardData';
import {
  cloudGeometry,
  flowerHeadGeometry,
  flowerStemGeometry,
  grassBladeGeometry,
  lanternGeometry,
  mushroomGeometry,
  rockGeometry,
  treeGeometry,
} from './planetData';
import {
  applyClayTerrainShader,
  applyWindSway,
  createJellyWaterMaterial,
  getGlowHaloTexture,
} from './planetShaders';
import { BuildingContent } from './Buildings';
import { CatHouse } from './CatHouse';
import {
  CardboardBox,
  CatBed,
  CatTower,
  FoodBowls,
  YarnBall,
} from './ScatterProps';
import { CatCharacter, type CatLocomotionState } from './CatModel';
import { useGraphicsQuality } from './graphicsQuality';
import { LIGHTING_MOODS, THEMES, TIME_OF_DAY } from '../data/themes';
import { mulberry32 } from '../lib/noise';
import type { CatBehaviorMode, CatMorphParams, PlanetConfig, PresetId } from '../types';

const Y_AXIS = new THREE.Vector3(0, 1, 0);

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/* ---------- Generic Instanced Courtyard Scatter (with GPU Wind Sway) ---------- */

function CourtyardInstanced({
  items,
  geometry,
  color,
  vertexColors,
  roughness = 0.9,
  emissive,
  emissiveIntensity,
  windStrength = 0,
  windSpeed = 1.6,
  windTime,
  castShadow = false,
  colorPalette,
}: {
  items: CourtyardScatter[];
  geometry: THREE.BufferGeometry;
  color?: string;
  vertexColors?: boolean;
  roughness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  windStrength?: number;
  windSpeed?: number;
  windTime?: { value: number };
  castShadow?: boolean;
  colorPalette?: string[];
}) {
  const ref = useRef<THREE.InstancedMesh>(null);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors,
      color,
      roughness,
      metalness: 0,
      emissive: emissive ? new THREE.Color(emissive) : undefined,
      emissiveIntensity: emissiveIntensity ?? 1,
    });
    if (windStrength > 0 && windTime) {
      applyWindSway(mat, windTime, windStrength, windSpeed);
    }
    return mat;
  }, [vertexColors, color, roughness, emissive, emissiveIntensity, windStrength, windSpeed, windTime]);

  useEffect(() => () => material.dispose(), [material]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    items.forEach((it, i) => {
      q.setFromAxisAngle(Y_AXIS, it.rotY);
      s.setScalar(it.scale);
      m.compose(it.pos, q, s);
      mesh.setMatrixAt(i, m);
      if (colorPalette && colorPalette.length > 0) {
        const c = new THREE.Color(colorPalette[it.variant % colorPalette.length]).multiply(it.tint);
        mesh.setColorAt(i, c);
      } else {
        mesh.setColorAt(i, it.tint);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, geometry, colorPalette]);

  if (items.length === 0) return null;

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, items.length]}
      castShadow={castShadow}
      receiveShadow
      frustumCulled={false}
    />
  );
}

/* ---------- GPU Jelly Pond & Optional Ocean Halo ---------- */

function CourtyardWaterMesh({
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
        planar: true,
      }),
    [shallow, deep, sunColor, sunDir, opacity, ice],
  );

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

/* ---------- Courtyard Pond Life (Swimming Koi, Lily Pads & Wooden Shore Dock) ---------- */

const KOI_LIST = [
  { body: '#f07b42', tail: '#fff4e6', r: 1.15, speed: 0.52, phase: 0.0 },
  { body: '#f7f2e8', tail: '#e85f48', r: 1.75, speed: 0.41, phase: 2.2 },
  { body: '#f4be48', tail: '#f08a3c', r: 2.25, speed: 0.34, phase: 4.3 },
];

const LILY_SPECS = [
  { dx: 1.5, dz: -1.3, r: 0.44, rot: 0.4, flower: true },
  { dx: -1.4, dz: 1.4, r: 0.38, rot: 2.1, flower: false },
  { dx: 0.4, dz: 1.8, r: 0.34, rot: 3.7, flower: true },
  { dx: -1.7, dz: -0.9, r: 0.32, rot: 5.1, flower: false },
];

function CourtyardPondLife({
  config,
  waterYAt,
}: {
  config: PlanetConfig;
  waterYAt: (x: number, z: number) => number;
}) {
  const theme = THEMES[config.theme];
  const isIce = Boolean(theme.water?.ice);
  const [px, pz] = COURTYARD_POND_XZ;
  const koiRefs = useRef<(THREE.Group | null)[]>([]);
  const tailRefs = useRef<(THREE.Mesh | null)[]>([]);

  useFrame(({ clock }) => {
    if (isIce) return;
    const t = clock.elapsedTime;
    KOI_LIST.forEach((k, i) => {
      const g = koiRefs.current[i];
      if (!g) return;
      const theta = t * k.speed + k.phase;
      const x = px + Math.cos(theta) * k.r * 1.05;
      const z = pz + Math.sin(theta) * k.r * 0.88;
      const wy = waterYAt(x, z);
      g.position.set(x, wy - 0.05 + Math.sin(t * 2.1 + i) * 0.02, z);
      g.rotation.y = -theta;
      const tail = tailRefs.current[i];
      if (tail) tail.rotation.y = Math.sin(t * 9.5 + i * 1.8) * 0.38;
    });
  });

  const dockX = px - 3.65;
  const dockZ = pz - 0.85;
  const dockY = waterYAt(dockX, dockZ) + 0.16;

  return (
    <group>
      {/* Charming miniature wooden pond dock extending from the west shore */}
      <group position={[dockX, dockY, dockZ]} rotation={[0, 0.25, 0]}>
        {[-0.42, -0.14, 0.14, 0.42, 0.70].map((lx, i) => (
          <mesh key={i} position={[lx, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.24, 0.075, 1.28]} />
            <meshStandardMaterial color={i % 2 ? '#a57c58' : '#966e4c'} roughness={0.92} />
          </mesh>
        ))}
        {[
          [-0.45, -0.52],
          [-0.45, 0.52],
          [0.72, -0.52],
          [0.72, 0.52],
        ].map(([x, z], i) => (
          <mesh key={`p-${i}`} position={[x, -0.25, z]} castShadow>
            <cylinderGeometry args={[0.06, 0.07, 0.72, 8]} />
            <meshStandardMaterial color="#6e4f38" roughness={0.94} />
          </mesh>
        ))}
      </group>

      {/* Lily pads & lotus blossoms */}
      {!isIce &&
        LILY_SPECS.map((pad, i) => {
          const x = px + pad.dx;
          const z = pz + pad.dz;
          const y = waterYAt(x, z) + 0.025;
          return (
            <group key={`pad-${i}`} position={[x, y, z]} rotation={[0, pad.rot, 0]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[pad.r, 16, 0.18, Math.PI * 1.82]} />
                <meshStandardMaterial color="#5ea458" roughness={0.82} side={THREE.DoubleSide} />
              </mesh>
              {pad.flower && (
                <group position={[0, 0.05, 0]} scale={1.55}>
                  {[0, 1, 2, 3, 4].map((pIdx) => {
                    const a = (pIdx / 5) * Math.PI * 2;
                    return (
                      <mesh
                        key={pIdx}
                        position={[Math.cos(a) * 0.045, 0, Math.sin(a) * 0.045]}
                        scale={[1, 0.65, 1.3]}
                      >
                        <sphereGeometry args={[0.034, 8, 6]} />
                        <meshStandardMaterial color="#f8bfd0" roughness={0.72} />
                      </mesh>
                    );
                  })}
                  <mesh position={[0, 0.015, 0]}>
                    <sphereGeometry args={[0.025, 8, 6]} />
                    <meshStandardMaterial color="#f7d560" roughness={0.6} />
                  </mesh>
                </group>
              )}
            </group>
          );
        })}

      {/* Swimming clay koi fish */}
      {!isIce &&
        KOI_LIST.map((koi, i) => (
          <group
            key={`koi-${i}`}
            scale={1.55}
            ref={(el) => {
              koiRefs.current[i] = el;
            }}
          >
            <mesh scale={[1.55, 0.65, 0.58]}>
              <sphereGeometry args={[0.095, 10, 8]} />
              <meshStandardMaterial color={koi.body} roughness={0.5} />
            </mesh>
            <mesh
              ref={(el) => {
                tailRefs.current[i] = el;
              }}
              position={[-0.16, 0, 0]}
              rotation={[0, 0, Math.PI / 2]}
            >
              <coneGeometry args={[0.055, 0.10, 6]} />
              <meshStandardMaterial color={koi.tail} roughness={0.58} />
            </mesh>
          </group>
        ))}
    </group>
  );
}

/* ---------- Terrace Steps & Garden Details ---------- */

function TerraceSteps({
  heightAt,
  color,
}: {
  heightAt: (x: number, z: number) => number;
  color: string;
}) {
  const [bx, bz] = COURTYARD_BUILDING_XZ;
  const steps = [0, 1, 2, 3];
  return (
    <group>
      {steps.map((i) => {
        const z = bz + 3.95 + i * 0.54;
        const y = heightAt(bx, z) + 0.04;
        return (
          <mesh key={i} position={[bx, y, z]} castShadow receiveShadow>
            <boxGeometry args={[2.1 - i * 0.05, 0.20, 0.52]} />
            <meshStandardMaterial color={color} roughness={0.94} />
          </mesh>
        );
      })}
    </group>
  );
}

/* ---------- Courtyard Butterflies & Drifting Meringue Clouds ---------- */

const BUTTERFLY_COLS = ['#f0ad62', '#f8efe0', '#cfb0f0', '#f0c4d6'];

function CourtyardButterflies({ seed }: { seed: number }) {
  const COUNT = 10;
  const ref = useRef<THREE.InstancedMesh>(null);
  const rng = useMemo(() => mulberry32((seed ^ 0x4b12c) >>> 0), [seed]);
  const state = useMemo(
    () =>
      Array.from({ length: COUNT }, () => ({
        cx: (rng() - 0.5) * 14,
        cz: (rng() - 0.5) * 12,
        r: 1.2 + rng() * 2.2,
        yBase: 1.5 + rng() * 2.0,
        speed: (0.45 + rng() * 0.55) * (rng() > 0.5 ? 1 : -1),
        phase: rng() * Math.PI * 2,
        color: new THREE.Color(BUTTERFLY_COLS[Math.floor(rng() * BUTTERFLY_COLS.length)]),
      })),
    [rng],
  );
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const scl = useMemo(() => new THREE.Vector3(), []);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    state.forEach((s, i) => mesh.setColorAt(i, s.color));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [state]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < COUNT; i++) {
      const s = state[i]!;
      const a = t * s.speed + s.phase;
      pos.set(
        s.cx + Math.cos(a) * s.r,
        s.yBase + Math.sin(t * 2.1 + s.phase) * 0.35,
        s.cz + Math.sin(a) * s.r,
      );
      q.setFromAxisAngle(Y_AXIS, -a);
      scl.set(0.45 + Math.abs(Math.sin(t * 15 + s.phase)) * 0.75, 1, 1);
      m.compose(pos, q, scl);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, COUNT]} frustumCulled={false}>
      <planeGeometry args={[0.24, 0.16]} />
      <meshStandardMaterial roughness={1} side={THREE.DoubleSide} transparent opacity={0.94} depthWrite={false} />
    </instancedMesh>
  );
}

/* ---------- Roaming / Staying Courtyard Cat Controller ---------- */

function CourtyardCat({
  config,
  presetId,
  furColor,
  morph,
  catName,
  personality,
  behaviorMode,
  catLivePosRef,
  onPet,
}: {
  config: PlanetConfig;
  presetId: PresetId;
  furColor?: string;
  morph?: Partial<CatMorphParams>;
  catName?: string;
  personality?: string[];
  behaviorMode: CatBehaviorMode;
  catLivePosRef: React.MutableRefObject<THREE.Vector3>;
  onPet?: () => void;
}) {
  const data = getCourtyardData(config);
  const groupRef = useRef<THREE.Group>(null);
  const camera = useThree((s) => s.camera);

  // Shared zero-allocation locomotion state consumed by CatBody's 4-leg articulated gait!
  const locomotionRef = useRef<CatLocomotionState>({
    walkBlend: 0,
    walkPhase: 0,
    walkAmp: 0,
    turnYaw: 0,
  });

  const stateRef = useRef({
    x: COURTYARD_CAT_HOME_XZ[0],
    z: COURTYARD_CAT_HOME_XZ[1],
    yaw: 0,
    targetX: COURTYARD_CAT_HOME_XZ[0],
    targetZ: COURTYARD_CAT_HOME_XZ[1],
    waypointIdx: 0,
    state: 'idle' as 'idle' | 'walking',
    idleRemaining: 3.0,
    petPauseRemaining: 0,
  });

  // Reset cleanly when seed/theme changes
  useEffect(() => {
    const st = stateRef.current;
    st.x = COURTYARD_CAT_HOME_XZ[0];
    st.z = COURTYARD_CAT_HOME_XZ[1];
    st.targetX = st.x;
    st.targetZ = st.z;
    st.yaw = 0;
    st.state = 'idle';
    st.idleRemaining = 2.8;
    locomotionRef.current.walkBlend = 0;
    locomotionRef.current.walkAmp = 0;
    locomotionRef.current.turnYaw = 0;
    catLivePosRef.current.set(st.x, data.heightAt(st.x, st.z), st.z);
  }, [config.seed, config.theme, data, catLivePosRef]);

  // React immediately when user toggles Roam ⇄ Stay
  useEffect(() => {
    const st = stateRef.current;
    if (behaviorMode === 'stay') {
      st.targetX = COURTYARD_CAT_HOME_XZ[0];
      st.targetZ = COURTYARD_CAT_HOME_XZ[1];
      const dist = Math.hypot(st.targetX - st.x, st.targetZ - st.z);
      st.state = dist > 0.25 ? 'walking' : 'idle';
    } else {
      st.idleRemaining = Math.min(st.idleRemaining, 1.2);
    }
  }, [behaviorMode]);

  const handlePet = () => {
    // Pause strolling warmly, sit down, and turn toward camera so user can enjoy petting!
    const st = stateRef.current;
    st.petPauseRemaining = 5.5;
    st.state = 'idle';
    onPet?.();
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.08);
    const st = stateRef.current;
    const loco = locomotionRef.current;
    const grp = groupRef.current;
    if (!grp) return;

    const isNight = config.timeOfDay === 'night';
    let wantWalk = false;
    let distMoved = 0;
    let desiredTurnYaw = 0;

    if (st.petPauseRemaining > 0) {
      st.petPauseRemaining = Math.max(0, st.petPauseRemaining - dt);
      const lookYaw = Math.atan2(camera.position.x - st.x, camera.position.z - st.z);
      st.yaw += shortestAngleDiff(st.yaw, lookYaw) * Math.min(1, dt * 4.5);
    } else if (behaviorMode === 'stay') {
      const dx = COURTYARD_CAT_HOME_XZ[0] - st.x;
      const dz = COURTYARD_CAT_HOME_XZ[1] - st.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.14) {
        wantWalk = true;
        // Wait until cat has risen onto all four paws before stepping smoothly forward
        const ready = THREE.MathUtils.smoothstep(loco.walkBlend, 0.35, 0.85);
        const speed = 1.85 * ready;
        const step = Math.min(dist, speed * dt);
        st.x += (dx / dist) * step;
        st.z += (dz / dist) * step;
        distMoved = step;
        const moveYaw = Math.atan2(dx, dz);
        const yawDiff = shortestAngleDiff(st.yaw, moveYaw);
        st.yaw += yawDiff * Math.min(1, dt * 5.8);
        desiredTurnYaw = THREE.MathUtils.clamp(yawDiff * 0.38, -0.35, 0.35);
      } else {
        st.yaw += shortestAngleDiff(st.yaw, 0) * Math.min(1, dt * 4.0);
      }
    } else {
      // 'roam' mode: stand up gracefully onto all 4 paws, stroll in 4-beat feline gait, then sit down!
      if (st.state === 'idle') {
        st.idleRemaining -= dt;
        if (st.idleRemaining <= 0) {
          const pts = data.roamPoints;
          if (isNight) {
            const homeIdx = pts.findIndex((p) => p.id === 'cathouse');
            st.waypointIdx = homeIdx >= 0 ? homeIdx : 0;
          } else {
            let nextIdx =
              (st.waypointIdx + 1 + Math.floor(Math.random() * Math.max(1, pts.length - 1))) %
              pts.length;
            if (nextIdx === st.waypointIdx) nextIdx = (st.waypointIdx + 1) % pts.length;
            st.waypointIdx = nextIdx;
          }
          const nextPt = pts[st.waypointIdx]!;
          st.targetX = nextPt.x;
          st.targetZ = nextPt.z;
          st.state = Math.hypot(st.targetX - st.x, st.targetZ - st.z) > 0.35 ? 'walking' : 'idle';
          if (st.state === 'idle') st.idleRemaining = isNight ? 12 : 4.5;
        }
      } else {
        const dx = st.targetX - st.x;
        const dz = st.targetZ - st.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.18) {
          st.x = st.targetX;
          st.z = st.targetZ;
          st.state = 'idle';
          st.idleRemaining = isNight ? 14 : 4.2 + Math.random() * 3.8;
        } else {
          wantWalk = true;
          // Smooth stand-up ramp + gentle arrival deceleration
          const ready = THREE.MathUtils.smoothstep(loco.walkBlend, 0.35, 0.85);
          const arrivalSlow = THREE.MathUtils.clamp(dist / 0.9, 0.35, 1.0);
          const speed = 1.48 * ready * arrivalSlow;
          const step = Math.min(dist, speed * dt);
          st.x += (dx / dist) * step;
          st.z += (dz / dist) * step;
          distMoved = step;
          const moveYaw = Math.atan2(dx, dz);
          const yawDiff = shortestAngleDiff(st.yaw, moveYaw);
          st.yaw += yawDiff * Math.min(1, dt * 4.8);
          desiredTurnYaw = THREE.MathUtils.clamp(yawDiff * 0.42, -0.38, 0.38);
        }
      }
    }

    // Smooth Sit <-> Stand-Up quadruped posture transition
    const blendSpeed = wantWalk ? 3.1 : 2.5;
    const targetBlend = wantWalk ? 1 : 0;
    if (loco.walkBlend < targetBlend) {
      loco.walkBlend = Math.min(targetBlend, loco.walkBlend + dt * blendSpeed);
    } else {
      loco.walkBlend = Math.max(targetBlend, loco.walkBlend - dt * blendSpeed);
    }

    // Distance-coupled 4-beat feline gait phase (eliminates foot-sliding!)
    if (distMoved > 0.0001) {
      loco.walkPhase += distMoved * 6.8;
    }
    const targetAmp = wantWalk && loco.walkBlend > 0.35 ? 1 : 0;
    loco.walkAmp = THREE.MathUtils.lerp(loco.walkAmp, targetAmp, Math.min(1, dt * 8.0));
    loco.turnYaw = THREE.MathUtils.lerp(loco.turnYaw, desiredTurnYaw, Math.min(1, dt * 5.0));

    const groundY = data.heightAt(st.x, st.z);
    grp.position.set(st.x, groundY, st.z);
    grp.rotation.y = st.yaw;
    catLivePosRef.current.set(st.x, groundY, st.z);
  });

  return (
    <group
      ref={groupRef}
      position={[
        COURTYARD_CAT_HOME_XZ[0],
        data.heightAt(COURTYARD_CAT_HOME_XZ[0], COURTYARD_CAT_HOME_XZ[1]),
        COURTYARD_CAT_HOME_XZ[1],
      ]}
    >
      {/* True-to-life storybook diorama proportion: cat (~1.30 tall) fits comfortably inside CatHouse & Cottage doors */}
      <group scale={1.38}>
        <CatCharacter
          presetId={presetId}
          furColor={furColor}
          morph={morph}
          catName={catName}
          personality={personality}
          isNight={config.timeOfDay === 'night'}
          locomotionRef={locomotionRef}
          onPet={handlePet}
        />
      </group>
    </group>
  );
}

/* ---------- Main CourtyardScene Component ---------- */

export function CourtyardScene({
  config,
  presetId,
  furColor,
  catMorph,
  catName,
  catPersonality,
  catBehaviorMode,
  catLivePosRef,
  onCatClick,
}: {
  config: PlanetConfig;
  presetId: PresetId;
  furColor?: string;
  catMorph?: Partial<CatMorphParams>;
  catName?: string;
  catPersonality?: string[];
  catBehaviorMode: CatBehaviorMode;
  catLivePosRef: React.MutableRefObject<THREE.Vector3>;
  onCatClick?: () => void;
}) {
  const data = getCourtyardData(config);
  const theme = THEMES[config.theme];
  const tod = TIME_OF_DAY[config.timeOfDay];
  const mood = LIGHTING_MOODS[config.mood ?? 'warm-golden'];
  const quality = useGraphicsQuality();
  const enableWind = quality.tier !== 'low';
  const windTime = useMemo(() => ({ value: 0 }), []);
  const nightGlow =
    config.timeOfDay === 'night'
      ? 1
      : config.timeOfDay === 'dusk'
        ? 0.65
        : config.timeOfDay === 'dawn'
          ? 0.32
          : 0.04;

  // Shared geometries
  const treeGeo = useMemo(() => treeGeometry(config.theme)[0], [config.theme]);
  const flowerHeadGeo = useMemo(() => flowerHeadGeometry(), []);
  const flowerStemGeo = useMemo(() => flowerStemGeometry(), []);
  const grassGeo = useMemo(() => grassBladeGeometry(), []);
  const rockGeo = useMemo(() => rockGeometry(), []);
  const [mushStemGeo, mushCapGeo] = useMemo(() => mushroomGeometry(), []);
  const [lanternPostGeo, lanternLampGeo] = useMemo(() => lanternGeometry(), []);
  const cloudGeo = useMemo(() => cloudGeometry(), []);
  const glowTex = useMemo(() => getGlowHaloTexture('#ffcf78'), []);

  useEffect(() => () => treeGeo.dispose(), [treeGeo]);
  useEffect(
    () => () => {
      flowerHeadGeo.dispose();
      flowerStemGeo.dispose();
      grassGeo.dispose();
      rockGeo.dispose();
      mushStemGeo.dispose();
      mushCapGeo.dispose();
      lanternPostGeo.dispose();
      lanternLampGeo.dispose();
      cloudGeo.dispose();
    },
    [flowerHeadGeo, flowerStemGeo, grassGeo, rockGeo, mushStemGeo, mushCapGeo, lanternPostGeo, lanternLampGeo, cloudGeo],
  );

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
      planar: true,
    });
    return mat;
  }, [theme.rocks, theme.atmosphere, quality.tier]);
  useEffect(() => () => terrainMaterial.dispose(), [terrainMaterial]);

  const cloudRefs = useRef<(THREE.Mesh | null)[]>([]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (enableWind) windTime.value = t;
    data.clouds.forEach((c, i) => {
      const mesh = cloudRefs.current[i];
      if (!mesh) return;
      mesh.position.x = c.x + Math.sin(t * c.speed * 0.45 + c.phase) * 2.2;
      mesh.position.y = c.y + Math.sin(t * 0.55 + c.phase) * 0.25;
    });
  });

  const isCrystal = theme.trees.shape === 'crystal';

  return (
    <group>
      {/* 1. Micro-curved clay island surface + sculpted floating diorama cliff skirt */}
      <mesh geometry={data.terrain} material={terrainMaterial} receiveShadow renderOrder={1} />
      <mesh geometry={data.cliffSkirt} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.94} metalness={0} />
      </mesh>

      {/* 2. Southeast GPU Jelly Pond (+ Ocean Island Halo Ring) & Pond Life */}
      {data.pondWater && theme.water && (
        <>
          <CourtyardWaterMesh
            geometry={data.pondWater}
            shallow={theme.water.shallow}
            deep={theme.water.deep}
            sunColor={mood.sun}
            sunDir={tod.sun.position}
            opacity={theme.water.opacity}
            roughness={theme.water.roughness}
            ice={theme.water.ice}
          />
          <CourtyardPondLife config={config} waterYAt={data.waterYAt} />
        </>
      )}
      {data.oceanHalo && theme.water && (
        <CourtyardWaterMesh
          geometry={data.oceanHalo}
          shallow={theme.water.shallow}
          deep={theme.water.deep}
          sunColor={mood.sun}
          sunDir={tod.sun.position}
          opacity={Math.min(0.86, theme.water.opacity)}
          roughness={theme.water.roughness}
        />
      )}

      {/* 3. Zone 2: North Landmark Terrace Full-Scale Main Building + Sculpted Steps */}
      {config.building !== 'none' && (
        <>
          <group position={data.building.pos} rotation={[0, data.building.rotY, 0]} scale={2.25}>
            <BuildingContent id={config.building} theme={config.theme} glow={nightGlow} />
          </group>
          <TerraceSteps heightAt={data.heightAt} color={theme.rocks} />
        </>
      )}

      {/* 4. Zone 1: Full-Scale Signature Theme CatHouse + Cozy Cat Amenities */}
      <group position={data.catHouse.pos} rotation={[0, data.catHouse.rotY, 0]}>
        <CatHouse theme={config.theme} glow={nightGlow} scale={2.45} />
      </group>
      {data.catCorner && (
        <group>
          <group position={data.catCorner.tower.pos} rotation={[0, data.catCorner.tower.rotY, 0]} scale={1.48}>
            <CatTower />
          </group>
          <group position={data.catCorner.bed.pos} rotation={[0, data.catCorner.bed.rotY, 0]} scale={1.75}>
            <CatBed />
          </group>
          <group position={data.catCorner.bowls.pos} rotation={[0, data.catCorner.bowls.rotY, 0]} scale={1.45}>
            <FoodBowls />
          </group>
          <group position={data.catCorner.yarn.pos} rotation={[0, data.catCorner.yarn.rotY, 0]} scale={1.35}>
            <YarnBall />
          </group>
          <group position={data.catCorner.box.pos} rotation={[0, data.catCorner.box.rotY, 0]} scale={1.38}>
            <CardboardBox />
          </group>
        </group>
      )}

      {/* 5. Sculpted Garden Stepping Stones & Curved Meadow Overlook Fence */}
      {data.steppingStones.map((st, i) => (
        <mesh key={`stone-${i}`} position={st.pos} rotation={[0, st.rotY, 0]} receiveShadow>
          <cylinderGeometry args={[0.36, 0.42, 0.08, 7]} />
          <meshStandardMaterial color={theme.rocks} roughness={0.94} />
        </mesh>
      ))}
      {data.fencePosts.map((fp, i) => {
        const next = i < data.fencePosts.length - 1 ? data.fencePosts[i + 1] : null;
        const linkNext = next && fp.pos.distanceTo(next.pos) < 3.2;
        let railMid: [number, number, number] | null = null;
        let railLen = 0;
        let railYaw = 0;
        if (linkNext && next) {
          const dx = next.pos.x - fp.pos.x;
          const dz = next.pos.z - fp.pos.z;
          railLen = Math.hypot(dx, dz);
          railYaw = -Math.atan2(dz, dx);
          railMid = [
            (fp.pos.x + next.pos.x) * 0.5,
            (fp.pos.y + next.pos.y) * 0.5 + 0.44,
            (fp.pos.z + next.pos.z) * 0.5,
          ];
        }
        return (
          <group key={`fence-${i}`}>
            <group position={fp.pos}>
              <mesh position={[0, 0.34, 0]} castShadow>
                <cylinderGeometry args={[0.075, 0.09, 0.72, 8]} />
                <meshStandardMaterial color="#8b694a" roughness={0.92} />
              </mesh>
              <mesh position={[0, 0.72, 0]}>
                <sphereGeometry args={[0.082, 8, 6]} />
                <meshStandardMaterial color="#9c7856" roughness={0.9} />
              </mesh>
            </group>
            {railMid && (
              <mesh position={railMid} rotation={[0, railYaw, 0]} castShadow>
                <boxGeometry args={[railLen, 0.085, 0.06]} />
                <meshStandardMaterial color="#9c7856" roughness={0.92} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* 6. Zone 4: Wind-Swaying Clay Trees, Flowers, Grass, Rocks, Mushrooms & Path Lanterns */}
      <CourtyardInstanced
        items={data.trees}
        geometry={treeGeo}
        vertexColors
        color="#ffffff"
        roughness={isCrystal ? 0.35 : 0.88}
        windStrength={enableWind && !isCrystal ? 0.032 : 0}
        windSpeed={1.35}
        windTime={windTime}
        castShadow
        key={`ct-trees-${config.theme}`}
      />
      <CourtyardInstanced
        items={data.flowers}
        geometry={flowerStemGeo}
        color="#5a8a52"
        roughness={0.95}
        windStrength={enableWind ? 0.14 : 0}
        windSpeed={2.2}
        windTime={windTime}
      />
      <CourtyardInstanced
        items={data.flowers}
        geometry={flowerHeadGeo}
        roughness={0.72}
        colorPalette={theme.flowers}
        windStrength={enableWind ? 0.14 : 0}
        windSpeed={2.2}
        windTime={windTime}
      />
      <CourtyardInstanced
        items={data.grass}
        geometry={grassGeo}
        color={theme.grass}
        roughness={0.95}
        windStrength={enableWind ? 0.24 : 0}
        windSpeed={2.4}
        windTime={windTime}
      />
      <CourtyardInstanced items={data.rocks} geometry={rockGeo} color={theme.rocks} roughness={0.92} castShadow />
      <CourtyardInstanced items={data.mushrooms} geometry={mushStemGeo} roughness={0.9} />
      <CourtyardInstanced
        items={data.mushrooms}
        geometry={mushCapGeo}
        roughness={0.78}
        colorPalette={theme.mushroomColors}
      />

      {/* Glowing Garden Lanterns + Zero-Cost Fake-Bloom Halos */}
      {data.lanterns.length > 0 && (
        <group>
          <CourtyardInstanced items={data.lanterns} geometry={lanternPostGeo} roughness={0.9} castShadow />
          <CourtyardInstanced
            items={data.lanterns}
            geometry={lanternLampGeo}
            color="#ffe2ad"
            roughness={0.35}
            emissive="#ffbd59"
            emissiveIntensity={nightGlow > 0.05 ? 1.8 * nightGlow + 0.25 : 0.16}
          />
          {nightGlow > 0.12 &&
            data.lanterns.map((it, i) => (
              <sprite
                key={`chalo-${i}`}
                position={[it.pos.x, it.pos.y + 0.62 * it.scale, it.pos.z]}
                scale={[1.05 * it.scale, 1.05 * it.scale, 1]}
                renderOrder={4}
              >
                <spriteMaterial
                  map={glowTex}
                  transparent
                  opacity={Math.min(0.84, nightGlow * 0.74)}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </sprite>
            ))}
        </group>
      )}

      {/* Pillowy Meringue Clouds Drifting Above the Courtyard */}
      {data.clouds.map((c, i) => (
        <mesh
          key={`ccloud-${i}`}
          ref={(el) => {
            cloudRefs.current[i] = el;
          }}
          geometry={cloudGeo}
          position={[c.x, c.y, c.z]}
          scale={c.scale}
        >
          <meshStandardMaterial
            vertexColors
            color="#ffffff"
            roughness={0.96}
            metalness={0}
            transparent
            opacity={0.86}
            depthWrite={false}
          />
        </mesh>
      ))}

      {config.decorations.includes('butterflies') && <CourtyardButterflies seed={config.seed} />}

      {/* 7. Interactive Roaming / Staying Cat Figurine */}
      <CourtyardCat
        config={config}
        presetId={presetId}
        furColor={furColor}
        morph={catMorph}
        catName={catName}
        personality={catPersonality}
        behaviorMode={catBehaviorMode}
        catLivePosRef={catLivePosRef}
        onPet={onCatClick}
      />
    </group>
  );
}
