import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { THEMES } from '../data/themes';
import { makeNoise3, mulberry32 } from '../lib/noise';
import { getGlowHaloTexture } from './planetShaders';
import type { AmbientStarNode, StarfieldNode } from './starfieldLayout';
import type { PlanetConfig } from '../types';

/* ============================================================
   1. Cached Low-Poly Sculpted Clay Mini-Planet Geometry (LOD 1)
   Includes vibrant biome terrain + tiny stylized tree/crystal tufts
   in 1 merged BufferGeometry (~1,600 tris vs 32,000 on LOD 0).
   ============================================================ */

const MINI_GEO_CACHE = new Map<string, THREE.BufferGeometry>();
const MINI_GEO_MAX = 48;
const HOLLOW_AURA_CACHE = new Map<string, THREE.CanvasTexture>();

/**
 * Radial halo texture that stays soft/transparent across the planet core
 * and blooms brightly around its limb — preserving rich clay biome colors!
 */
function getHollowAuraTexture(hexColor: string): THREE.CanvasTexture {
  const key = hexColor.toLowerCase();
  const cached = HOLLOW_AURA_CACHE.get(key);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const col = new THREE.Color(hexColor);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);

  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, 0.03)`);
  grad.addColorStop(0.38, `rgba(${r}, ${g}, ${b}, 0.16)`);
  grad.addColorStop(0.56, `rgba(${r}, ${g}, ${b}, 0.56)`);
  grad.addColorStop(0.76, `rgba(${r}, ${g}, ${b}, 0.18)`);
  grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  HOLLOW_AURA_CACHE.set(key, tex);
  return tex;
}

function shadeHex(hex: string, mul: number): THREE.Color {
  const c = new THREE.Color(hex);
  if (mul >= 1) {
    c.lerp(new THREE.Color('#f4f0e6'), (mul - 1) * 0.9);
  } else {
    c.multiplyScalar(mul);
  }
  return c;
}

function getMiniPlanetGeometry(config: PlanetConfig): THREE.BufferGeometry {
  const hasPond = config.decorations.includes('pond');
  const key = `${config.theme}|${config.seed}|${config.terrainColor ?? ''}|${hasPond ? 1 : 0}`;
  const hit = MINI_GEO_CACHE.get(key);
  if (hit) return hit;

  const theme = THEMES[config.theme];
  const palette: [THREE.Color, THREE.Color, THREE.Color, THREE.Color] = config.terrainColor
    ? [
        shadeHex(config.terrainColor, 0.52),
        new THREE.Color(config.terrainColor),
        shadeHex(config.terrainColor, 1.22),
        shadeHex(config.terrainColor, 1.44),
      ]
    : (theme.terrain.map((h) => new THREE.Color(h)) as [
        THREE.Color,
        THREE.Color,
        THREE.Color,
        THREE.Color,
      ]);

  const waterShallow = theme.water ? new THREE.Color(theme.water.shallow) : null;
  const waterDeep = theme.water ? new THREE.Color(theme.water.deep) : null;
  const waterThreshold = hasPond && theme.water ? theme.water.level * 0.14 : null;

  const geo = new THREE.IcosahedronGeometry(1, 5);
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const n1 = makeNoise3(config.seed);
  const n2 = makeNoise3(config.seed ^ 0x5bd1e995);
  const dir = new THREE.Vector3();
  const col = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    dir.fromBufferAttribute(posAttr, i).normalize();
    const h = (n1(dir.x * 1.15, dir.y * 1.15, dir.z * 1.15) - 0.5) * 0.18 +
      (n2(dir.x * 2.6, dir.y * 2.6, dir.z * 2.6) - 0.5) * 0.06;

    if (waterThreshold !== null && waterShallow && waterDeep && h < waterThreshold) {
      const r = 1 + waterThreshold;
      posAttr.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);
      const d = THREE.MathUtils.clamp((waterThreshold - h) / 0.08, 0, 1);
      col.lerpColors(waterShallow, waterDeep, d);
    } else {
      const r = 1 + h;
      posAttr.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);
      const t = THREE.MathUtils.clamp((h + 0.12) / 0.24, 0, 1);
      if (t < 0.45) col.lerpColors(palette[0], palette[1], t / 0.45);
      else if (t < 0.78) col.lerpColors(palette[1], palette[2], (t - 0.45) / 0.33);
      else col.lerpColors(palette[2], palette[3], (t - 0.78) / 0.22);
    }

    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  if (MINI_GEO_CACHE.size >= MINI_GEO_MAX) {
    const oldest = MINI_GEO_CACHE.keys().next().value;
    if (oldest) {
      MINI_GEO_CACHE.get(oldest)?.dispose();
      MINI_GEO_CACHE.delete(oldest);
    }
  }
  MINI_GEO_CACHE.set(key, geo);
  return geo;
}

/* ============================================================
   2. Mini Atmosphere Rim Shader (Shared GLSL)
   ============================================================ */

const MINI_RIM_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const MINI_RIM_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
    float rim = pow(1.0 - ndv, 3.2);
    float glow = pow(1.0 - ndv, 1.8) * 0.22;
    gl_FragColor = vec4(uColor * (rim + glow) * uIntensity, 1.0);
  }
`;

/* ============================================================
   3. LOD 1 Interactive Mini-Planet Component
   ============================================================ */

export function MiniStarPlanet({
  node,
  hovered,
  onHover,
  onSelect,
}: {
  node: StarfieldNode;
  hovered: boolean;
  onHover: (node: StarfieldNode | null) => void;
  onSelect: (node: StarfieldNode) => void;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const spinRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Sprite>(null);
  const scaleRef = useRef(node.miniRadius);

  const theme = THEMES[node.item.config.theme];
  const geo = useMemo(() => getMiniPlanetGeometry(node.item.config), [node.item.config]);

  // Warmth rises with blessings: blend theme atmosphere color toward golden starlight
  const auraHex = useMemo(() => {
    const base = new THREE.Color(theme.atmosphere);
    const gold = new THREE.Color('#ffd98c');
    base.lerp(gold, 0.22 + node.blessingLuminance * 0.55);
    return `#${base.getHexString()}`;
  }, [theme.atmosphere, node.blessingLuminance]);

  const haloTex = useMemo(() => getHollowAuraTexture(auraHex), [auraHex]);
  const windowTex = useMemo(() => getGlowHaloTexture('#ffdc8a'), []);

  // Tiny biome foliage puffs around the mini-planet so forest/sakura/ocean/galaxy read instantly!
  const biomePuffs = useMemo(() => {
    const rng = mulberry32(node.item.config.seed ^ 0x9e3779b9);
    const foliage = theme.trees.foliage;
    return Array.from({ length: 7 }, (_, i) => {
      const dir = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
      const r = 1.05;
      return {
        pos: [dir.x * r, dir.y * r, dir.z * r] as [number, number, number],
        scale: 0.12 + rng() * 0.07,
        color: foliage[i % foliage.length] ?? theme.thumb.light,
      };
    });
  }, [node.item.config.seed, theme.trees.foliage, theme.thumb.light]);

  const rimMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(auraHex) },
          uIntensity: { value: 0.45 + node.blessingLuminance * 0.78 },
        },
        vertexShader: MINI_RIM_VERT,
        fragmentShader: MINI_RIM_FRAG,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.FrontSide,
      }),
    [auraHex, node.blessingLuminance],
  );
  useEffect(() => () => rimMat.dispose(), [rimMat]);

  // Deterministic warm window beacon direction on the front-facing hemisphere
  const beaconPos = useMemo<[number, number, number]>(() => {
    const rng = mulberry32(node.item.config.seed ^ 0x1337);
    const a = (rng() - 0.5) * 1.4;
    const b = 0.2 + (rng() - 0.5) * 0.7;
    const r = 1.09;
    return [Math.sin(a) * Math.cos(b) * r, Math.sin(b) * r, Math.cos(a) * Math.cos(b) * r];
  }, [node.item.config.seed]);

  const showHaloRing = node.item.isOwn || node.isNew || node.blessingLuminance >= 0.48;
  const ringColor = node.item.isOwn
    ? '#f7cd6d'
    : node.isNew
      ? '#c8f2dc'
      : '#f0cb82';

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const clampedDt = Math.min(dt, 0.08);
    if (rootRef.current) {
      rootRef.current.position.y = node.position[1] + Math.sin(t * 0.65 + node.phase) * 0.45;
      const targetScale = node.miniRadius * (hovered ? 1.16 : 1.0);
      scaleRef.current = THREE.MathUtils.lerp(scaleRef.current, targetScale, 1 - Math.exp(-9 * clampedDt));
      rootRef.current.scale.setScalar(scaleRef.current);
    }
    if (spinRef.current) {
      spinRef.current.rotation.y = t * (0.14 + node.blessingLuminance * 0.08) + node.phase;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.18 + node.phase;
    }
    if (haloRef.current) {
      const pulse = 1 + Math.sin(t * (1.4 + node.blessingLuminance * 0.8) + node.phase) * 0.07;
      const baseHalo = 3.2 + node.blessingLuminance * 1.9 + (hovered ? 0.65 : 0);
      haloRef.current.scale.set(baseHalo * pulse, baseHalo * pulse, 1);
      const mat = haloRef.current.material as THREE.SpriteMaterial;
      mat.opacity = Math.min(
        0.92,
        0.24 + node.blessingLuminance * 0.52 + (node.item.isOwn ? 0.2 : 0) + (node.isNew ? 0.16 : 0) + (hovered ? 0.2 : 0),
      );
    }
    rimMat.uniforms.uIntensity.value =
      (0.45 + node.blessingLuminance * 0.78) * (hovered ? 1.38 : 1.0);
  });

  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHover(node);
  };
  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHover(null);
  };
  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(node);
  };

  return (
    <group ref={rootRef} position={node.position} scale={node.miniRadius}>
      {/* Generous invisible hit sphere for effortless hover/click across space */}
      <mesh
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
        visible={false}
      >
        <sphereGeometry args={[1.55, 12, 10]} />
        <meshBasicMaterial transparent opacity={0} />
      </mesh>

      {/* Spinning sculpted clay miniature world */}
      <group ref={spinRef}>
        <mesh geometry={geo}>
          <meshStandardMaterial
            vertexColors
            roughness={0.86}
            metalness={0.02}
            emissive={theme.thumb.base}
            emissiveIntensity={0.14 + node.blessingLuminance * 0.16 + (hovered ? 0.14 : 0)}
          />
        </mesh>

        {/* Stylized miniature biome puffs (pine/sakura/palm/crystal tufts) */}
        {biomePuffs.map((puff, i) => (
          <mesh key={i} position={puff.pos} scale={puff.scale}>
            <icosahedronGeometry args={[1, 1]} />
            <meshStandardMaterial
              color={puff.color}
              roughness={0.88}
              emissive={puff.color}
              emissiveIntensity={0.14 + node.blessingLuminance * 0.12}
            />
          </mesh>
        ))}

        {/* Warm glowing window beacon on every cat planet */}
        <mesh position={beaconPos}>
          <sphereGeometry args={[0.075, 8, 6]} />
          <meshBasicMaterial color="#fff3cc" />
        </mesh>
        <sprite position={beaconPos} scale={[0.48, 0.48, 1]} renderOrder={5}>
          <spriteMaterial
            map={windowTex}
            transparent
            opacity={0.75 + node.blessingLuminance * 0.22}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      </group>

      {/* Atmospheric Fresnel rim */}
      <mesh scale={1.12} material={rimMat}>
        <sphereGeometry args={[1, 20, 14]} />
      </mesh>

      {/* Soft starlight glow halo scaled by blessings */}
      <sprite ref={haloRef} scale={[3.4, 3.4, 1]} renderOrder={3}>
        <spriteMaterial
          map={haloTex}
          transparent
          opacity={0.45}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </sprite>

      {/* Delicate celestial orbit ring for own planets, newly lit stars, & high-blessing stars */}
      {showHaloRing && (
        <mesh
          ref={ringRef}
          rotation={[Math.PI * 0.38, 0.25, 0]}
          renderOrder={4}
        >
          <ringGeometry args={[1.38, node.item.isOwn ? 1.54 : 1.48, 48]} />
          <meshBasicMaterial
            color={ringColor}
            transparent
            opacity={
              node.item.isOwn
                ? 0.56
                : node.isNew
                  ? 0.44
                  : 0.18 + node.blessingLuminance * 0.34
            }
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

/* ============================================================
   4. LOD 2 Single-Draw-Call Living Star Sea (Shader Points)
   ============================================================ */

const STAR_SEA_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aGlow;
  uniform float uTime;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = color;
    float twinkle = 0.72 + 0.28 * sin(uTime * (1.35 + aGlow * 1.1) + aPhase);
    vAlpha = clamp((0.42 + aGlow * 0.58) * twinkle, 0.2, 1.0);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = max(18.0, -mv.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / dist), 3.0, 42.0);
  }
`;

const STAR_SEA_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;

    // Bright warm star core + soft halo + delicate 4-point star flare
    float core = exp(-r * r * 38.0);
    float halo = exp(-r * r * 7.5) * 0.62;
    float crossX = exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 6.5) * 0.42;
    float crossY = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 6.5) * 0.42;
    float shape = core + halo + crossX + crossY;

    vec3 col = mix(vColor, vec3(1.0, 0.98, 0.92), clamp(core * 0.85, 0.0, 1.0));
    gl_FragColor = vec4(col * shape * 1.3, shape * vAlpha);
  }
`;

export function FarStarSea({
  farNodes,
  ambientStars,
  hoveredId,
  onHover,
  onSelect,
}: {
  farNodes: readonly StarfieldNode[];
  ambientStars: readonly AmbientStarNode[];
  hoveredId: string | null;
  onHover: (node: StarfieldNode | null) => void;
  onSelect: (node: StarfieldNode) => void;
}) {
  const totalCount = farNodes.length + ambientStars.length;
  const hoverHaloTex = useMemo(() => getGlowHaloTexture('#ffe6a6'), []);
  const hoveredFarNode = useMemo(
    () => (hoveredId ? farNodes.find((n) => n.item.id === hoveredId) ?? null : null),
    [farNodes, hoveredId],
  );

  const { geometry, material } = useMemo(() => {
    const positions = new Float32Array(totalCount * 3);
    const colors = new Float32Array(totalCount * 3);
    const sizes = new Float32Array(totalCount);
    const phases = new Float32Array(totalCount);
    const glows = new Float32Array(totalCount);

    const tmpColor = new THREE.Color();
    const gold = new THREE.Color('#ffe4a3');
    let idx = 0;

    for (const node of farNodes) {
      positions[idx * 3] = node.position[0];
      positions[idx * 3 + 1] = node.position[1];
      positions[idx * 3 + 2] = node.position[2];

      const theme = THEMES[node.item.config.theme];
      tmpColor.set(theme.atmosphere).lerp(gold, 0.28 + node.blessingLuminance * 0.5);
      colors[idx * 3] = tmpColor.r;
      colors[idx * 3 + 1] = tmpColor.g;
      colors[idx * 3 + 2] = tmpColor.b;

      sizes[idx] =
        2.4 + node.blessingLuminance * 2.4 + (node.isNew ? 0.9 : 0) + (node.item.isOwn ? 1.2 : 0);
      phases[idx] = node.phase;
      glows[idx] = Math.min(1, 0.45 + node.blessingLuminance * 0.55 + (node.isNew ? 0.2 : 0));
      idx++;
    }

    for (const amb of ambientStars) {
      positions[idx * 3] = amb.position[0];
      positions[idx * 3 + 1] = amb.position[1];
      positions[idx * 3 + 2] = amb.position[2];

      tmpColor.set(amb.color);
      colors[idx * 3] = tmpColor.r;
      colors[idx * 3 + 1] = tmpColor.g;
      colors[idx * 3 + 2] = tmpColor.b;

      sizes[idx] = amb.size * 1.45;
      phases[idx] = amb.phase;
      glows[idx] = amb.glow * 0.65;
      idx++;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aGlow', new THREE.BufferAttribute(glows, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
      },
      vertexShader: STAR_SEA_VERT,
      fragmentShader: STAR_SEA_FRAG,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    return { geometry: geo, material: mat };
  }, [farNodes, ambientStars, totalCount]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
  });

  return (
    <group>
      {totalCount > 0 && <points geometry={geometry} material={material} frustumCulled={false} />}
      {hoveredFarNode && (
        <sprite position={hoveredFarNode.position} scale={[7.5, 7.5, 1]} renderOrder={6}>
          <spriteMaterial
            map={hoverHaloTex}
            transparent
            opacity={0.92}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      )}
      {/* Lightweight click targets for real community far-field stars */}
      {farNodes.map((node) => (
        <mesh
          key={node.item.id}
          position={node.position}
          visible={false}
          onPointerOver={(e) => {
            e.stopPropagation();
            onHover(node);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            onHover(null);
          }}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(node);
          }}
        >
          <sphereGeometry args={[3.4, 8, 6]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>
      ))}
    </group>
  );
}

/* ============================================================
   5. Whisper-Soft Constellation Filaments
   Links the focused star gently to its nearest neighbor stars
   ============================================================ */

export function ConstellationFilaments({
  focusedNode,
  allNodes,
}: {
  focusedNode: StarfieldNode | null;
  allNodes: readonly StarfieldNode[];
}) {
  const { geometry, material } = useMemo(() => {
    const verts: number[] = [];
    if (focusedNode && allNodes.length > 1) {
      const [fx, fy, fz] = focusedNode.position;
      const neighbors = allNodes
        .filter((n) => n.item.id !== focusedNode.item.id)
        .map((n) => ({
          node: n,
          d: Math.hypot(n.position[0] - fx, n.position[1] - fy, n.position[2] - fz),
        }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 4);

      for (const { node } of neighbors) {
        verts.push(fx, fy, fz, node.position[0], node.position[1], node.position[2]);
      }

      // Also softly connect user's own planets together as a personal constellation
      const ownNodes = allNodes.filter((n) => n.item.isOwn);
      for (let i = 0; i + 1 < ownNodes.length; i++) {
        const a = ownNodes[i]!;
        const b = ownNodes[i + 1]!;
        verts.push(...a.position, ...b.position);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#f2d38a',
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return { geometry: geo, material: mat };
  }, [focusedNode, allNodes]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  if (!focusedNode || allNodes.length <= 1) return null;
  return <lineSegments geometry={geometry} material={material} frustumCulled={false} />;
}

/* ============================================================
   6. Celebratory Blessing Starlight Burst around Focused Planet
   ============================================================ */

const BURST_COUNT = 44;

export function BlessingStarlightBurst({
  origin,
  burstTick,
}: {
  origin: [number, number, number];
  burstTick: number;
}) {
  const ref = useRef<THREE.Points>(null);
  const startTimeRef = useRef(-10);
  const lastTickRef = useRef(burstTick);
  const tex = useMemo(() => getGlowHaloTexture('#ffe08a'), []);

  const { dirs, speeds, positions } = useMemo(() => {
    const rng = mulberry32(88421);
    const dirsArr = new Float32Array(BURST_COUNT * 3);
    const speedsArr = new Float32Array(BURST_COUNT);
    const posArr = new Float32Array(BURST_COUNT * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < BURST_COUNT; i++) {
      v.set(rng() - 0.5, (rng() - 0.35) * 1.1, rng() - 0.5).normalize();
      dirsArr[i * 3] = v.x;
      dirsArr[i * 3 + 1] = v.y;
      dirsArr[i * 3 + 2] = v.z;
      speedsArr[i] = 0.7 + rng() * 0.9;
    }
    return { dirs: dirsArr, speeds: speedsArr, positions: posArr };
  }, []);

  useFrame(({ clock }) => {
    if (burstTick !== lastTickRef.current) {
      lastTickRef.current = burstTick;
      if (burstTick > 0) startTimeRef.current = clock.elapsedTime;
    }
    const pts = ref.current;
    if (!pts) return;
    const elapsed = clock.elapsedTime - startTimeRef.current;
    const mat = pts.material as THREE.PointsMaterial;

    if (elapsed < 0 || elapsed > 1.75) {
      pts.visible = false;
      return;
    }
    pts.visible = true;
    const t = elapsed / 1.75; // 0..1
    const ease = 1 - Math.pow(1 - t, 3);
    const attr = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;

    for (let i = 0; i < BURST_COUNT; i++) {
      const i3 = i * 3;
      const dist = 8.4 + ease * 8.5 * speeds[i]!;
      arr[i3] = dirs[i3]! * dist;
      arr[i3 + 1] = dirs[i3 + 1]! * dist + ease * 1.8;
      arr[i3 + 2] = dirs[i3 + 2]! * dist;
    }
    attr.needsUpdate = true;
    mat.opacity = Math.sin(t * Math.PI) * 0.95;
    mat.size = 1.1 + (1 - t) * 0.9;
  });

  return (
    <points ref={ref} position={origin} visible={false} frustumCulled={false} renderOrder={8}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={tex}
        color="#ffe8a8"
        size={1.4}
        transparent
        opacity={0}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}
