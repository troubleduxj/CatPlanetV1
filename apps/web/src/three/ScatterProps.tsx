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
import { THEMES } from '../data/themes';
import { mulberry32 } from '../lib/noise';
import type { PlanetConfig } from '../types';

const Y_AXIS = new THREE.Vector3(0, 1, 0);

/* generic instanced scatter renderer */
function Instanced({
  items,
  geometry,
  color,
  vertexColors,
  roughness = 1,
  emissive,
  emissiveIntensity,
  roughnessOverrides,
}: {
  items: ScatterItem[];
  geometry: THREE.BufferGeometry;
  color?: string;
  vertexColors?: boolean;
  roughness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  roughnessOverrides?: never;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);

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
      args={[geometry, undefined, items.length]}
      frustumCulled={false}
    >
      <meshStandardMaterial
        vertexColors={vertexColors}
        color={color}
        roughness={roughness}
        metalness={0}
        emissive={emissive}
        emissiveIntensity={emissiveIntensity}
      />
    </instancedMesh>
  );
}

/* ---------- trees ---------- */

function Trees({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const geo = useMemo(() => treeGeometry(config.theme)[0], [config.theme]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <Instanced
      items={data.trees}
      geometry={geo}
      vertexColors
      color="#ffffff"
      roughness={0.95}
      key={`trees-${config.theme}`}
    />
  );
}

/* ---------- flowers ---------- */

function Flowers({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const theme = THEMES[config.theme];
  const headGeo = useMemo(() => flowerHeadGeometry(), []);
  const stemGeo = useMemo(() => flowerStemGeometry(), []);
  useEffect(() => () => { headGeo.dispose(); stemGeo.dispose(); }, [headGeo, stemGeo]);
  const headRef = useRef<THREE.InstancedMesh>(null);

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
      <Instanced items={data.flowers} geometry={stemGeo} color="#5a8a52" roughness={1} />
      <instancedMesh ref={headRef} args={[headGeo, undefined, data.flowers.length]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
    </group>
  );
}

/* ---------- grass ---------- */

function Grass({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const theme = THEMES[config.theme];
  const geo = useMemo(() => grassBladeGeometry(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return <Instanced items={data.grass} geometry={geo} color={theme.grass} roughness={1} />;
}

/* ---------- rocks ---------- */

function Rocks({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const theme = THEMES[config.theme];
  const geo = useMemo(() => rockGeometry(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return <Instanced items={data.rocks} geometry={geo} color={theme.rocks} roughness={0.9} />;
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
        <meshStandardMaterial roughness={0.75} />
      </instancedMesh>
    </group>
  );
}

/* ---------- lanterns ---------- */

function Lanterns({ config, glow }: { config: PlanetConfig; glow: number }) {
  const data = getPlanetData(config);
  const [postGeo, lampGeo] = useMemo(() => lanternGeometry(), []);
  useEffect(() => () => { postGeo.dispose(); lampGeo.dispose(); }, [postGeo, lampGeo]);
  if (data.lanterns.length === 0) return null;
  return (
    <group>
      <Instanced items={data.lanterns} geometry={postGeo} roughness={0.9} />
      <Instanced
        items={data.lanterns}
        geometry={lampGeo}
        color="#ffd9a0"
        roughness={0.4}
        emissive="#ffbe66"
        emissiveIntensity={glow > 0.05 ? 1.6 * glow + 0.12 : 0.08}
      />
    </group>
  );
}

/* ---------- clouds ---------- */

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
              color="#eef0f2"
              roughness={1}
              metalness={0}
              transparent
              opacity={0.82}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function ScatterProps({ config, nightGlow }: { config: PlanetConfig; nightGlow: number }) {
  return (
    <group>
      <Trees config={config} />
      <Flowers config={config} />
      <Grass config={config} />
      <Rocks config={config} />
      <Mushrooms config={config} />
      <Lanterns config={config} glow={nightGlow} />
      <Clouds config={config} />
      <CatCorner config={config} />
      {config.decorations.includes('butterflies') && <Butterflies config={config} />}
      <Fish config={config} />
    </group>
  );
}

/* ============================================================
   Cat life amenities — the corner that makes the planet a home
   ============================================================ */

const CARPET = '#d8c7a4';
const SISAL = '#a9906b';

function CatTower() {
  return (
    <group scale={1.2}>
      <mesh position={[0, 0.05, 0]} castShadow>
        <boxGeometry args={[0.6, 0.1, 0.6]} />
        <meshStandardMaterial color={CARPET} roughness={1} />
      </mesh>
      <mesh position={[0, 0.45, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.07, 0.75, 8]} />
        <meshStandardMaterial color={SISAL} roughness={1} />
      </mesh>
      <mesh position={[0, 0.85, 0]} castShadow>
        <cylinderGeometry args={[0.26, 0.26, 0.08, 10]} />
        <meshStandardMaterial color={CARPET} roughness={1} />
      </mesh>
      <mesh position={[0, 1.22, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, 0.6, 8]} />
        <meshStandardMaterial color={SISAL} roughness={1} />
      </mesh>
      <mesh position={[0, 1.55, 0]} castShadow>
        <cylinderGeometry args={[0.21, 0.21, 0.07, 10]} />
        <meshStandardMaterial color={CARPET} roughness={1} />
      </mesh>
      {/* dangling pom-pom */}
      <mesh position={[0.17, 1.44, 0.1]}>
        <cylinderGeometry args={[0.008, 0.008, 0.22, 4]} />
        <meshStandardMaterial color="#8a7a5e" />
      </mesh>
      <mesh position={[0.17, 1.31, 0.1]}>
        <sphereGeometry args={[0.065, 8, 6]} />
        <meshStandardMaterial color="#d97a8a" roughness={0.9} />
      </mesh>
    </group>
  );
}

function CatBed() {
  return (
    <group scale={[1, 0.55, 1]}>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.1, 16]} />
        <meshStandardMaterial color="#e0a494" roughness={1} />
      </mesh>
      <mesh position={[0, 0.07, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.32, 0.11, 10, 22]} />
        <meshStandardMaterial color="#c97a6a" roughness={1} />
      </mesh>
    </group>
  );
}

function FoodBowls() {
  return (
    <group>
      {/* mat */}
      <mesh position={[0, 0.015, 0]}>
        <boxGeometry args={[0.46, 0.03, 0.3]} />
        <meshStandardMaterial color="#7a6a5c" roughness={1} />
      </mesh>
      {/* water bowl */}
      <mesh position={[-0.13, 0.07, 0]}>
        <cylinderGeometry args={[0.1, 0.07, 0.09, 12]} />
        <meshStandardMaterial color="#5a8aa8" roughness={0.6} />
      </mesh>
      <mesh position={[-0.13, 0.115, 0]}>
        <cylinderGeometry args={[0.085, 0.085, 0.014, 12]} />
        <meshStandardMaterial color="#9fd2e8" roughness={0.15} metalness={0.1} />
      </mesh>
      {/* food bowl */}
      <mesh position={[0.13, 0.07, 0]}>
        <cylinderGeometry args={[0.1, 0.07, 0.09, 12]} />
        <meshStandardMaterial color="#c97858" roughness={0.7} />
      </mesh>
      {[
        [-0.02, 0.1],
        [0.06, 0.14],
        [0.15, 0.09],
      ].map(([x, z], i) => (
        <mesh key={i} position={[0.13 + x, 0.125 + (i % 2) * 0.02, z - 0.11]}>
          <sphereGeometry args={[0.024, 6, 5]} />
          <meshStandardMaterial color="#8a5f3e" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

function YarnBall() {
  const thread = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.1, 0.1, 0.06),
      new THREE.Vector3(0.3, 0.05, 0.18),
      new THREE.Vector3(0.52, 0.02, 0.1),
    ]);
    return new THREE.TubeGeometry(curve, 10, 0.014, 5, false);
  }, []);
  useEffect(() => () => thread.dispose(), [thread]);
  return (
    <group>
      <mesh position={[0, 0.13, 0]} castShadow>
        <sphereGeometry args={[0.13, 12, 9]} />
        <meshStandardMaterial color="#d97a8a" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.13, 0]} rotation={[0.5, 0.8, 0.3]}>
        <torusGeometry args={[0.128, 0.018, 8, 22]} />
        <meshStandardMaterial color="#c96477" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.13, 0]} rotation={[2.1, 0.3, 1.2]}>
        <torusGeometry args={[0.126, 0.016, 8, 22]} />
        <meshStandardMaterial color="#c96477" roughness={0.95} />
      </mesh>
      <mesh geometry={thread} />
    </group>
  );
}

function CardboardBox() {
  const wall = '#c2a279';
  return (
    <group>
      <mesh position={[0, 0.02, 0]}>
        <boxGeometry args={[0.98, 0.04, 0.98]} />
        <meshStandardMaterial color="#b1946c" roughness={1} />
      </mesh>
      {/* back + sides */}
      <mesh position={[0, 0.24, -0.47]} castShadow>
        <boxGeometry args={[0.98, 0.42, 0.04]} />
        <meshStandardMaterial color={wall} roughness={1} />
      </mesh>
      <mesh position={[-0.47, 0.24, 0]} castShadow>
        <boxGeometry args={[0.04, 0.42, 0.98]} />
        <meshStandardMaterial color={wall} roughness={1} />
      </mesh>
      <mesh position={[0.47, 0.24, 0]} castShadow>
        <boxGeometry args={[0.04, 0.42, 0.98]} />
        <meshStandardMaterial color={wall} roughness={1} />
      </mesh>
      {/* front flap folded outward — the classic cat-in-box look */}
      <mesh position={[0, 0.14, 0.62]} rotation={[-1.1, 0, 0]} castShadow>
        <boxGeometry args={[0.98, 0.42, 0.04]} />
        <meshStandardMaterial color={wall} roughness={1} />
      </mesh>
    </group>
  );
}

function CatCorner({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const cc = data.catCorner;
  const theme = THEMES[config.theme];

  /* stone ledge ring under the cat — their own lookout platform */
  const ledgeStones = useMemo(() => {
    const rng = mulberry32((config.seed % 3333) + 71);
    return Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 + rng() * 0.6;
      const r = 0.52 + rng() * 0.22;
      return {
        pos: [Math.cos(a) * r, -0.07 - rng() * 0.05, Math.sin(a) * r] as [number, number, number],
        rot: [rng() * 3, rng() * 3, rng() * 3] as [number, number, number],
        scale: 0.85 + rng() * 0.5,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.seed]);

  if (!cc) return null;

  return (
    <group>
      {/* lookout ledge */}
      <group position={data.cat.pos} quaternion={data.cat.quat}>
        {ledgeStones.map((s, i) => (
          <mesh key={i} position={s.pos} rotation={s.rot} scale={[s.scale, s.scale * 0.42, s.scale]} castShadow>
            <dodecahedronGeometry args={[0.34, 0]} />
            <meshStandardMaterial color={theme.rocks} roughness={0.95} />
          </mesh>
        ))}
      </group>
      <group position={cc.tower.pos} quaternion={cc.tower.quat}>
        <CatTower />
      </group>
      <group position={cc.bed.pos} quaternion={cc.bed.quat}>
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

const BUTTERFLY_COLORS = ['#e8a25a', '#f2e8d9', '#c9a7e8', '#e8c0d0'];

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      // tangent direction for orientation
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

/* ---------- fish (when there is water) ---------- */

function Fish({ config }: { config: PlanetConfig }) {
  const data = getPlanetData(config);
  const pond = data.pond;
  const FISH = 3;
  const groups = useRef<(THREE.Group | null)[]>([]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    groups.current.forEach((g, i) => {
      if (!g) return;
      const theta = t * (0.5 + i * 0.18) + i * 2.4;
      const r = 0.75 + i * 0.3;
      g.position.set(Math.cos(theta) * r, 0.05 + Math.sin(t * 2 + i) * 0.02, Math.sin(theta) * r);
      g.rotation.y = -theta;
    });
  });

  if (!pond || !data.water) return null;

  return (
    <group
      position={pond.dir.clone().multiplyScalar(data.water.radius)}
      quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pond.dir)}
    >
      {Array.from({ length: FISH }).map((_, i) => (
        <group
          key={i}
          ref={(el) => {
            groups.current[i] = el;
          }}
        >
          <mesh scale={[1.5, 0.62, 0.5]}>
            <sphereGeometry args={[0.09, 8, 6]} />
            <meshStandardMaterial color="#e88a5a" roughness={0.6} />
          </mesh>
          <mesh position={[-0.16, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <coneGeometry args={[0.05, 0.09, 4]} />
            <meshStandardMaterial color="#d9744a" roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
