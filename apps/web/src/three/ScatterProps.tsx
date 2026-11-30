import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  getPlanetData,
  PLANET_RADIUS,
  treeGeometry,
  flowerHeadGeometry,
  flowerStemGeometry,
  grassBladeGeometry,
  rockGeometry,
  mushroomGeometry,
  lanternGeometry,
  cloudGeometry,
  type ScatterItem,
} from './planetData';
import { applyWindSway, getGlowHaloTexture } from './planetShaders';
import { CatHouse } from './CatHouse';
import { useGraphicsQuality } from './graphicsQuality';
import { THEMES } from '../data/themes';
import { mulberry32 } from '../lib/noise';
import type { PlanetConfig } from '../types';

const Y_AXIS = new THREE.Vector3(0, 1, 0);

/* generic instanced scatter renderer with optional GPU vertex wind sway */
function Instanced({
  items,
  geometry,
  color,
  vertexColors,
  roughness = 0.92,
  emissive,
  emissiveIntensity,
  windStrength = 0,
  windSpeed = 1.6,
  windTime,
  castShadow = false,
}: {
  items: ScatterItem[];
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
    const spin = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    items.forEach((it, i) => {
      spin.setFromAxisAngle(Y_AXIS, it.variant * 2.1);
      const q = it.quat.clone().multiply(spin);
      scale.setScalar(it.scale);
      m.compose(it.pos, q, scale);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, it.tint);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, geometry]);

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

/* ---------- trees (with gentle GPU breeze sway) ---------- */

function Trees({
  config,
  windTime,
  enableWind,
}: {
  config: PlanetConfig;
  windTime: { value: number };
  enableWind: boolean;
}) {
  const data = getPlanetData(config);
  const geo = useMemo(() => treeGeometry(config.theme)[0], [config.theme]);
  useEffect(() => () => geo.dispose(), [geo]);
  const isCrystal = THEMES[config.theme].trees.shape === 'crystal';

  return (
    <Instanced
      items={data.trees}
      geometry={geo}
      vertexColors
      color="#ffffff"
      roughness={isCrystal ? 0.35 : 0.88}
      windStrength={enableWind && !isCrystal ? 0.032 : 0}
      windSpeed={1.35}
      windTime={windTime}
      castShadow
      key={`trees-${config.theme}`}
    />
  );
}

/* ---------- flowers (gentle sway) ---------- */

function Flowers({
  config,
  windTime,
  enableWind,
}: {
  config: PlanetConfig;
  windTime: { value: number };
  enableWind: boolean;
}) {
  const data = getPlanetData(config);
  const theme = THEMES[config.theme];
  const headGeo = useMemo(() => flowerHeadGeometry(), []);
  const stemGeo = useMemo(() => flowerStemGeometry(), []);
  useEffect(() => () => { headGeo.dispose(); stemGeo.dispose(); }, [headGeo, stemGeo]);
  const headRef = useRef<THREE.InstancedMesh>(null);

  const headMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.72 });
    if (enableWind) applyWindSway(mat, windTime, 0.14, 2.2);
    return mat;
  }, [enableWind, windTime]);
  useEffect(() => () => headMat.dispose(), [headMat]);

  useLayoutEffect(() => {
    const mesh = headRef.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const spin = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    data.flowers.forEach((it, i) => {
      spin.setFromAxisAngle(Y_AXIS, it.variant * 1.7);
      const q = it.quat.clone().multiply(spin);
      scale.setScalar(it.scale);
      m.compose(it.pos, q, scale);
      mesh.setMatrixAt(i, m);
      const col = new THREE.Color(theme.flowers[it.variant % theme.flowers.length]).multiply(it.tint);
      mesh.setColorAt(i, col);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [data.flowers, headGeo, theme]);

  if (data.flowers.length === 0) return null;

  return (
    <group>
      <Instanced
        items={data.flowers}
        geometry={stemGeo}
        color="#5a8a52"
        roughness={0.95}
        windStrength={enableWind ? 0.14 : 0}
        windSpeed={2.2}
        windTime={windTime}
      />
      <instancedMesh
        ref={headRef}
        args={[headGeo, headMat, data.flowers.length]}
        frustumCulled={false}
      />
    </group>
  );
}

/* ---------- grass (lively GPU wind ripple) ---------- */

function Grass({
  config,
  windTime,
  enableWind,
}: {
  config: PlanetConfig;
  windTime: { value: number };
  enableWind: boolean;
}) {
  const data = getPlanetData(config);
  const theme = THEMES[config.theme];
  const geo = useMemo(() => grassBladeGeometry(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <Instanced
      items={data.grass}
      geometry={geo}
      color={theme.grass}
      roughness={0.95}
      windStrength={enableWind ? 0.24 : 0}
      windSpeed={2.4}
      windTime={windTime}
    />
  );
}

/* ---------- rocks ---------- */

function Rocks({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const theme = THEMES[config.theme];
  const geo = useMemo(() => rockGeometry(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return <Instanced items={data.rocks} geometry={geo} color={theme.rocks} roughness={0.92} castShadow />;
}

/* ---------- mushrooms ---------- */

function Mushrooms({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const theme = THEMES[config.theme];
  const [stemGeo, capGeo] = useMemo(() => mushroomGeometry(), []);
  useEffect(() => () => { stemGeo.dispose(); capGeo.dispose(); }, [stemGeo, capGeo]);
  const capRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = capRef.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const spin = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    data.mushrooms.forEach((it, i) => {
      spin.setFromAxisAngle(Y_AXIS, it.variant * 2.4);
      const q = it.quat.clone().multiply(spin);
      scale.setScalar(it.scale);
      m.compose(it.pos, q, scale);
      mesh.setMatrixAt(i, m);
      const col = new THREE.Color(theme.mushroomColors[it.variant % theme.mushroomColors.length]).multiply(it.tint);
      mesh.setColorAt(i, col);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [data.mushrooms, capGeo, theme]);

  if (data.mushrooms.length === 0) return null;

  return (
    <group>
      <Instanced items={data.mushrooms} geometry={stemGeo} roughness={0.9} />
      <instancedMesh ref={capRef} args={[capGeo, undefined, data.mushrooms.length]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.78} />
      </instancedMesh>
    </group>
  );
}

/* ---------- lanterns (with warm zero-cost Fake-Bloom halos!) ---------- */

function Lanterns({ config, glow }: { config: PlanetConfig; glow: number }) {
  const data = getPlanetData(config);
  const [postGeo, lampGeo] = useMemo(() => lanternGeometry(), []);
  const glowTex = useMemo(() => getGlowHaloTexture('#ffcf78'), []);
  useEffect(() => () => { postGeo.dispose(); lampGeo.dispose(); }, [postGeo, lampGeo]);
  if (data.lanterns.length === 0) return null;
  return (
    <group>
      <Instanced items={data.lanterns} geometry={postGeo} roughness={0.9} castShadow />
      <Instanced
        items={data.lanterns}
        geometry={lampGeo}
        color="#ffe2ad"
        roughness={0.35}
        emissive="#ffbd59"
        emissiveIntensity={glow > 0.05 ? 1.8 * glow + 0.25 : 0.14}
      />
      {glow > 0.15 &&
        data.lanterns.map((it, i) => {
          const haloPos = it.pos.clone().addScaledVector(it.pos.clone().normalize(), 0.62 * it.scale);
          return (
            <sprite key={i} position={haloPos} scale={[0.85 * it.scale, 0.85 * it.scale, 1]} renderOrder={4}>
              <spriteMaterial
                map={glowTex}
                transparent
                opacity={Math.min(0.8, glow * 0.72)}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </sprite>
          );
        })}
    </group>
  );
}

/* ---------- plush pillowy meringue clouds ---------- */

function Clouds({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const geo = useMemo(() => cloudGeometry(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const groupRef = useRef<THREE.Group>(null);
  const spinners = useRef<(THREE.Group | null)[]>([]);

  useEffect(() => {
    spinners.current.length = data.clouds.length;
  }, [data.clouds.length]);

  useFrame((_, dt) => {
    spinners.current.forEach((g) => {
      if (!g) return;
      const speed = Number(g.userData.speed || 0.02);
      g.rotateOnAxis(g.userData.axis as THREE.Vector3, speed * dt);
    });
  });

  if (data.clouds.length === 0) return null;

  return (
    <group ref={groupRef}>
      {data.clouds.map((c, i) => (
        <group
          key={i}
          ref={(el) => {
            spinners.current[i] = el;
            if (el) {
              el.userData.speed = c.speed;
              el.userData.axis = c.tiltAxis;
              el.rotation.set(0, 0, 0);
              el.rotateOnAxis(c.tiltAxis, c.angle);
            }
          }}
        >
          <mesh geometry={geo} position={[c.radius, 0, 0]} scale={c.scale}>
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
        </group>
      ))}
    </group>
  );
}

export function ScatterProps({ config, nightGlow }: { config: PlanetConfig; nightGlow: number }) {
  const quality = useGraphicsQuality();
  const windTime = useMemo(() => ({ value: 0 }), []);
  const enableWind = quality.tier !== 'low';

  useFrame(({ clock }) => {
    if (enableWind) windTime.value = clock.elapsedTime;
  });

  return (
    <group>
      <Trees config={config} windTime={windTime} enableWind={enableWind} />
      <Flowers config={config} windTime={windTime} enableWind={enableWind} />
      <Grass config={config} windTime={windTime} enableWind={enableWind} />
      <Rocks config={config} />
      <Mushrooms config={config} />
      <Lanterns config={config} glow={nightGlow} />
      <Clouds config={config} />
      <CatCorner config={config} nightGlow={nightGlow} />
      {config.decorations.includes('butterflies') && <Butterflies config={config} />}
      <PondLife config={config} />
    </group>
  );
}

/* ============================================================
   Cat life amenities — cozy handmade clay corner around the cat
   ============================================================ */

const CARPET = '#dfd0b0';
const SISAL = '#b39871';

export function CatTower() {
  return (
    <group scale={1.2}>
      <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.36, 0.38, 0.12, 14]} />
        <meshStandardMaterial color={CARPET} roughness={0.96} />
      </mesh>
      <mesh position={[0, 0.45, 0]} castShadow>
        <cylinderGeometry args={[0.062, 0.072, 0.75, 10]} />
        <meshStandardMaterial color={SISAL} roughness={0.98} />
      </mesh>
      <mesh position={[0, 0.85, 0]} castShadow>
        <cylinderGeometry args={[0.27, 0.27, 0.085, 14]} />
        <meshStandardMaterial color={CARPET} roughness={0.96} />
      </mesh>
      <mesh position={[0, 1.22, 0]} castShadow>
        <cylinderGeometry args={[0.052, 0.056, 0.6, 10]} />
        <meshStandardMaterial color={SISAL} roughness={0.98} />
      </mesh>
      <mesh position={[0, 1.55, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.22, 0.075, 14]} />
        <meshStandardMaterial color={CARPET} roughness={0.96} />
      </mesh>
      <mesh position={[0.17, 1.44, 0.1]}>
        <cylinderGeometry args={[0.008, 0.008, 0.22, 5]} />
        <meshStandardMaterial color="#8a7a5e" />
      </mesh>
      <mesh position={[0.17, 1.31, 0.1]} castShadow>
        <sphereGeometry args={[0.068, 10, 8]} />
        <meshStandardMaterial color="#e48495" roughness={0.9} />
      </mesh>
    </group>
  );
}

export function CatBed() {
  return (
    <group scale={[1, 0.58, 1]}>
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <cylinderGeometry args={[0.31, 0.32, 0.11, 18]} />
        <meshStandardMaterial color="#eab0a0" roughness={0.96} />
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.32, 0.115, 12, 24]} />
        <meshStandardMaterial color="#d48272" roughness={0.95} />
      </mesh>
    </group>
  );
}

export function FoodBowls() {
  return (
    <group>
      <mesh position={[0, 0.012, 0]} receiveShadow>
        <boxGeometry args={[0.48, 0.032, 0.32]} />
        <meshStandardMaterial color="#827060" roughness={0.96} />
      </mesh>
      <mesh position={[-0.13, 0.07, 0]} castShadow>
        <cylinderGeometry args={[0.105, 0.075, 0.09, 14]} />
        <meshStandardMaterial color="#6194b4" roughness={0.55} />
      </mesh>
      <mesh position={[-0.13, 0.115, 0]}>
        <cylinderGeometry args={[0.088, 0.088, 0.014, 14]} />
        <meshStandardMaterial color="#a4daf0" roughness={0.14} metalness={0.1} />
      </mesh>
      <mesh position={[0.13, 0.07, 0]} castShadow>
        <cylinderGeometry args={[0.105, 0.075, 0.09, 14]} />
        <meshStandardMaterial color="#d2805e" roughness={0.65} />
      </mesh>
      {[
        [-0.02, 0.1],
        [0.06, 0.14],
        [0.15, 0.09],
      ].map(([x, z], i) => (
        <mesh key={i} position={[0.13 + x, 0.125 + (i % 2) * 0.02, z - 0.11]}>
          <sphereGeometry args={[0.024, 7, 5]} />
          <meshStandardMaterial color="#8a5f3e" roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

export function YarnBall() {
  const thread = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.1, 0.1, 0.06),
      new THREE.Vector3(0.3, 0.05, 0.18),
      new THREE.Vector3(0.52, 0.02, 0.1),
    ]);
    return new THREE.TubeGeometry(curve, 10, 0.015, 6, false);
  }, []);
  useEffect(() => () => thread.dispose(), [thread]);
  return (
    <group>
      <mesh position={[0, 0.13, 0]} castShadow>
        <sphereGeometry args={[0.135, 14, 10]} />
        <meshStandardMaterial color="#e28496" roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.13, 0]} rotation={[0.5, 0.8, 0.3]}>
        <torusGeometry args={[0.132, 0.018, 8, 22]} />
        <meshStandardMaterial color="#cf6d80" roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.13, 0]} rotation={[2.1, 0.3, 1.2]}>
        <torusGeometry args={[0.130, 0.016, 8, 22]} />
        <meshStandardMaterial color="#cf6d80" roughness={0.94} />
      </mesh>
      <mesh geometry={thread}>
        <meshStandardMaterial color="#cf6d80" roughness={0.94} />
      </mesh>
    </group>
  );
}

export function CardboardBox() {
  const wall = '#caa97f';
  return (
    <group>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[0.98, 0.04, 0.98]} />
        <meshStandardMaterial color="#b69870" roughness={0.96} />
      </mesh>
      <mesh position={[0, 0.24, -0.47]} castShadow>
        <boxGeometry args={[0.98, 0.42, 0.04]} />
        <meshStandardMaterial color={wall} roughness={0.96} />
      </mesh>
      <mesh position={[-0.47, 0.24, 0]} castShadow>
        <boxGeometry args={[0.04, 0.42, 0.98]} />
        <meshStandardMaterial color={wall} roughness={0.96} />
      </mesh>
      <mesh position={[0.47, 0.24, 0]} castShadow>
        <boxGeometry args={[0.04, 0.42, 0.98]} />
        <meshStandardMaterial color={wall} roughness={0.96} />
      </mesh>
      <mesh position={[0, 0.14, 0.62]} rotation={[-1.1, 0, 0]} castShadow>
        <boxGeometry args={[0.98, 0.42, 0.04]} />
        <meshStandardMaterial color={wall} roughness={0.96} />
      </mesh>
    </group>
  );
}

function CatCorner({ config, nightGlow }: { config: PlanetConfig; nightGlow: number }) {
  const data = getPlanetData(config);
  const cc = data.catCorner;
  const theme = THEMES[config.theme];

  const ledgeStones = useMemo(() => {
    const rng = mulberry32((config.seed % 3333) + 71);
    return Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 + rng() * 0.6;
      const r = 0.56 + rng() * 0.22;
      return {
        pos: [Math.cos(a) * r, -0.06 - rng() * 0.04, Math.sin(a) * r] as [number, number, number],
        rot: [rng() * 3, rng() * 3, rng() * 3] as [number, number, number],
        scale: 0.85 + rng() * 0.45,
      };
    });
  }, [config.seed]);

  if (!cc) return null;

  return (
    <group>
      <group position={data.cat.pos} quaternion={data.cat.quat}>
        {ledgeStones.map((s, i) => (
          <mesh key={i} position={s.pos} rotation={s.rot} scale={[s.scale, s.scale * 0.4, s.scale]} castShadow>
            <dodecahedronGeometry args={[0.32, 0]} />
            <meshStandardMaterial color={theme.rocks} roughness={0.95} />
          </mesh>
        ))}
      </group>
      <group position={cc.house.pos} quaternion={cc.house.quat}>
        <CatHouse theme={config.theme} glow={nightGlow} scale={1.48} />
      </group>
      <group position={cc.tower.pos} quaternion={cc.tower.quat}>
        <CatTower />
      </group>
      <group position={cc.bed.pos} quaternion={cc.bed.quat} scale={1.18}>
        <CatBed />
      </group>
      <group position={cc.bowls.pos} quaternion={cc.bowls.quat}>
        <FoodBowls />
      </group>
      <group position={cc.yarn.pos} quaternion={cc.yarn.quat}>
        <YarnBall />
      </group>
      <group position={cc.box.pos} quaternion={cc.box.quat}>
        <CardboardBox />
      </group>
    </group>
  );
}

/* ---------- butterflies ---------- */

const BUTTERFLY_COLORS = ['#f0ad62', '#f8efe0', '#cfb0f0', '#f0c4d6'];

function Butterflies({ config }: { config: PlanetConfig }) {
  const COUNT = 12;
  const PLANET_R = PLANET_RADIUS;
  const ref = useRef<THREE.InstancedMesh>(null);
  const rng = useMemo(() => mulberry32((config.seed ^ 0x3f21a) >>> 0), [config.seed]);

  const state = useMemo(() => {
    const arr: {
      anchor: THREE.Vector3;
      axis: THREE.Vector3;
      radius: number;
      speed: number;
      phase: number;
      color: THREE.Color;
    }[] = [];
    for (let i = 0; i < COUNT; i++) {
      const anchor = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
      const axis = anchor.clone().applyAxisAngle(new THREE.Vector3(rng(), rng(), rng()).normalize(), 0.4 + rng() * 0.9).normalize();
      arr.push({
        anchor,
        axis,
        radius: PLANET_R * (1.14 + rng() * 0.12),
        speed: (0.12 + rng() * 0.22) * (rng() > 0.5 ? 1 : -1),
        phase: rng() * Math.PI * 2,
        color: new THREE.Color(BUTTERFLY_COLORS[Math.floor(rng() * BUTTERFLY_COLORS.length)]),
      });
    }
    return arr;
  }, [rng, PLANET_R]);

  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const mq = useMemo(() => new THREE.Matrix4(), []);
  const up = useMemo(() => new THREE.Vector3(), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const next = useMemo(() => new THREE.Vector3(), []);
  const scaleV = useMemo(() => new THREE.Vector3(), []);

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
      const s = state[i];
      const theta = t * s.speed + s.phase;
      const bob = Math.sin(t * 1.6 + s.phase) * 0.22;
      pos.copy(s.anchor).multiplyScalar(s.radius + bob);
      pos.applyAxisAngle(s.axis, theta);
      next.copy(pos).applyAxisAngle(s.axis, theta + 0.15 * Math.sign(s.speed));
      up.copy(pos).normalize();
      mq.lookAt(pos, next, up);
      q.setFromRotationMatrix(mq);
      const flap = 0.45 + Math.abs(Math.sin(t * 14 + s.phase)) * 0.75;
      scaleV.set(flap, 1, 1);
      m.compose(pos, q, scaleV);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, COUNT]} frustumCulled={false}>
      <planeGeometry args={[0.17, 0.12]} />
      <meshStandardMaterial
        roughness={1}
        side={THREE.DoubleSide}
        transparent
        opacity={0.95}
        depthWrite={false}
      />
    </instancedMesh>
  );
}

/* ---------- Pond Life: Swimming Koi Fish + Floating Clay Lily Pads & Lotus ---------- */

const KOI_PALETTE = [
  { body: '#f07b42', tail: '#fff4e6' },
  { body: '#f7f2e8', tail: '#e85f48' },
  { body: '#f4be48', tail: '#f08a3c' },
];

const LILY_PADS: { x: number; z: number; r: number; rot: number; hasFlower: boolean }[] = [
  { x: 0.62, z: -0.45, r: 0.22, rot: 0.4, hasFlower: true },
  { x: -0.58, z: 0.52, r: 0.18, rot: 2.1, hasFlower: false },
  { x: -0.32, z: -0.68, r: 0.15, rot: 4.0, hasFlower: true },
];

function PondLife({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const theme = THEMES[config.theme];
  const pond = data.pond;
  const waterR = data.water?.radius ?? PLANET_RADIUS;
  const isIce = Boolean(theme.water?.ice);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const tails = useRef<(THREE.Mesh | null)[]>([]);

  const padTransforms = useMemo(() => {
    const up = new THREE.Vector3(0, 1, 0);
    return LILY_PADS.map((pad) => {
      const d2 = pad.x * pad.x + pad.z * pad.z;
      const surfaceY = Math.sqrt(Math.max(1, waterR * waterR - d2)) - waterR;
      const normal = new THREE.Vector3(pad.x, waterR + surfaceY, pad.z).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(up, normal);
      const spin = new THREE.Quaternion().setFromAxisAngle(up, pad.rot);
      quat.multiply(spin);
      return {
        ...pad,
        pos: [pad.x, surfaceY + 0.018, pad.z] as [number, number, number],
        quat,
      };
    });
  }, [waterR]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    groups.current.forEach((g, i) => {
      if (!g) return;
      const theta = t * (0.48 + i * 0.16) + i * 2.3;
      const r = 0.56 + i * 0.24;
      const surfaceY = Math.sqrt(Math.max(1, waterR * waterR - r * r)) - waterR;
      g.position.set(
        Math.cos(theta) * r,
        surfaceY - 0.025 + Math.sin(t * 2.2 + i) * 0.012,
        Math.sin(theta) * r,
      );
      g.rotation.y = -theta;
      const tail = tails.current[i];
      if (tail) tail.rotation.y = Math.sin(t * 9 + i * 1.9) * 0.38;
    });
  });

  if (!pond || !data.water) return null;

  return (
    <group
      position={pond.dir.clone().multiplyScalar(waterR)}
      quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pond.dir)}
    >
      {/* Cute clay lily pads & lotus blossoms conforming to curved water surface */}
      {!isIce &&
        padTransforms.map((pad, i) => (
          <group key={`pad-${i}`} position={pad.pos} quaternion={pad.quat}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[pad.r, 14, 0.18, Math.PI * 1.82]} />
              <meshStandardMaterial color="#5ea458" roughness={0.82} side={THREE.DoubleSide} />
            </mesh>
            {pad.hasFlower && (
              <group position={[0, 0.032, 0]}>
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
        ))}

      {/* Swimming tricolor clay koi fish */}
      {!isIce &&
        KOI_PALETTE.map((koi, i) => (
          <group
            key={`koi-${i}`}
            ref={(el) => {
              groups.current[i] = el;
            }}
          >
            <mesh scale={[1.55, 0.65, 0.58]}>
              <sphereGeometry args={[0.095, 10, 8]} />
              <meshStandardMaterial color={koi.body} roughness={0.52} />
            </mesh>
            <mesh
              ref={(el) => {
                tails.current[i] = el;
              }}
              position={[-0.16, 0, 0]}
              rotation={[0, 0, Math.PI / 2]}
            >
              <coneGeometry args={[0.055, 0.10, 6]} />
              <meshStandardMaterial color={koi.tail} roughness={0.6} />
            </mesh>
          </group>
        ))}
    </group>
  );
}
