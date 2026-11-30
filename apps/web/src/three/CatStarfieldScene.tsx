import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { PlanetMesh } from './PlanetMesh';
import { ScatterProps } from './ScatterProps';
import { Building } from './Buildings';
import { Cat } from './CatModel';
import { Atmosphere } from './Effects';
import {
  BlessingStarlightBurst,
  ConstellationFilaments,
  FarStarSea,
  MiniStarPlanet,
} from './StarfieldMiniPlanet';
import {
  computeStarfieldLayout,
  type StarfieldMode,
  type StarfieldNode,
  type StarfieldPlanetItem,
} from './starfieldLayout';
import { useGraphicsQuality, type GraphicsQuality } from './graphicsQuality';
import { LIGHTING_MOODS, THEMES, TIME_OF_DAY } from '../data/themes';
import { ErrorBoundary } from '../app/ErrorBoundary';
import { useI18n } from '../i18n';
import type { PlanetConfig } from '../types';

export type StarfieldCameraView = 'focus' | 'galaxy';

/* ---------- dynamic starfield environment tracking the focused planet ---------- */

function StarfieldEnvironment({
  config,
  focusPos,
  quality,
}: {
  config: PlanetConfig;
  focusPos: [number, number, number];
  quality: GraphicsQuality;
}) {
  const tod = TIME_OF_DAY[config.timeOfDay];
  const mood = LIGHTING_MOODS[config.mood ?? 'warm-golden'];
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const sunTarget = useMemo(() => new THREE.Object3D(), []);
  const bgColorRef = useRef(new THREE.Color('#0c1122'));
  const targetBgColor = useMemo(() => {
    const c = new THREE.Color(tod.fog);
    c.lerp(new THREE.Color('#0a0e1c'), 0.42);
    return c;
  }, [tod.fog]);

  useEffect(() => {
    scene.add(sunTarget);
    return () => {
      scene.remove(sunTarget);
    };
  }, [scene, sunTarget]);

  useEffect(() => {
    if (!scene.background || !(scene.background instanceof THREE.Color)) {
      scene.background = bgColorRef.current.clone();
    }
    scene.fog = new THREE.FogExp2(targetBgColor.getHex(), 0.0021);
    return () => {
      scene.fog = null;
    };
  }, [scene, targetBgColor]);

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

  useFrame((_, dt) => {
    const clampedDt = Math.min(dt, 0.08);
    const alpha = 1 - Math.exp(-3.2 * clampedDt);
    bgColorRef.current.lerp(targetBgColor, alpha);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(bgColorRef.current);
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(bgColorRef.current);
    }

    // Track focused planet so shadow frustum & sun angle follow wherever the camera flies
    sunTarget.position.set(focusPos[0], focusPos[1], focusPos[2]);
    if (sunRef.current) {
      sunRef.current.position.set(
        focusPos[0] + tod.sun.position[0] * 1.25,
        focusPos[1] + tod.sun.position[1] * 1.25,
        focusPos[2] + tod.sun.position[2] * 1.25,
      );
      sunRef.current.target = sunTarget;
      sunTarget.updateMatrixWorld();
    }
  });

  return (
    <group>
      <ambientLight color={mood.fill} intensity={tod.ambient.intensity * 1.05} />
      <hemisphereLight
        color={mood.fill}
        groundColor={mood.ground}
        intensity={tod.hemisphere.intensity * 1.05}
      />
      <directionalLight
        ref={sunRef}
        color={mood.sun}
        intensity={tod.sun.intensity}
        position={[
          focusPos[0] + tod.sun.position[0] * 1.25,
          focusPos[1] + tod.sun.position[1] * 1.25,
          focusPos[2] + tod.sun.position[2] * 1.25,
        ]}
        castShadow={quality.shadows}
        shadow-mapSize={quality.shadowMapSize}
        shadow-camera-near={1}
        shadow-camera-far={75}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <directionalLight
        color={mood.rim}
        intensity={config.timeOfDay === 'night' ? 1.45 : 1.05}
        position={[
          focusPos[0] - tod.sun.position[0] * 1.4,
          focusPos[1] + 3.4,
          focusPos[2] - tod.sun.position[2] * 1.4,
        ]}
      />
      <directionalLight
        color={mood.fill}
        intensity={0.38}
        position={[
          focusPos[0] - tod.sun.position[0],
          focusPos[1] + Math.abs(tod.sun.position[1]) + 2,
          focusPos[2] - tod.sun.position[2],
        ]}
      />
      <Stars
        radius={210}
        depth={85}
        count={Math.round(quality.starCount * 0.9)}
        factor={3.1}
        saturation={0.12}
        fade
        speed={0.45}
      />
    </group>
  );
}

/* ---------- LOD 0 full-detail focused planet with smooth bloom-in animation ---------- */

function FocusedFullPlanet({
  node,
  quality,
  onCatClick,
}: {
  node: StarfieldNode;
  quality: GraphicsQuality;
  onCatClick?: (item: StarfieldPlanetItem) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const scaleRef = useRef(0.55);
  const lastIdRef = useRef(node.item.id);
  const config = node.item.config;
  const tod = TIME_OF_DAY[config.timeOfDay];

  if (lastIdRef.current !== node.item.id) {
    lastIdRef.current = node.item.id;
    scaleRef.current = 0.42;
  }

  useFrame(({ clock }, dt) => {
    const g = groupRef.current;
    if (!g) return;
    const clampedDt = Math.min(dt, 0.08);
    scaleRef.current = THREE.MathUtils.lerp(scaleRef.current, 1.0, 1 - Math.exp(-6.5 * clampedDt));
    g.scale.setScalar(scaleRef.current);
    g.position.set(
      node.position[0],
      node.position[1] + Math.sin(clock.elapsedTime * 0.72) * 0.14,
      node.position[2],
    );
  });

  const nightGlow = config.timeOfDay === 'night' ? 1 : config.timeOfDay === 'dusk' ? 0.6 : 0.22;

  return (
    <group ref={groupRef} position={node.position}>
      <PlanetMesh config={config} />
      <ScatterProps config={config} nightGlow={nightGlow} />
      <Building config={config} />
      <Cat
        config={config}
        presetId={node.item.presetId}
        furColor={node.item.furColor}
        morph={node.item.catMorph}
        catName={node.item.catName}
        personality={node.item.catPersonality}
        onPet={onCatClick ? () => onCatClick(node.item) : undefined}
      />
      <Atmosphere config={config} stars={tod.stars} particleScale={quality.particleScale * 0.85} />
    </group>
  );
}

/* ---------- hero projection offset (keeps left hero copy clear on wide screens) ---------- */

function StarfieldViewOffset({ enabled }: { enabled: boolean }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);

  useEffect(() => {
    if (enabled && size.width >= 880) {
      camera.setViewOffset(size.width, size.height, -size.width * 0.17, 0, size.width, size.height);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
    return () => {
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
    };
  }, [enabled, size.width, size.height, camera]);

  return null;
}

/* ---------- smooth fly-to camera rig + subtle hero mouse parallax ---------- */

const HERO_OFFSET = new THREE.Vector3(4.2, 7.6, 37.5);
const EXPLORE_FOCUS_OFFSET = new THREE.Vector3(3.6, 6.8, 31.5);
const GALAXY_CAM_POS = new THREE.Vector3(0, 34, 102);
const ORIGIN = new THREE.Vector3(0, 0, 0);

function StarfieldCameraRig({
  controlsRef,
  focusPos,
  focusId,
  mode,
  cameraView,
  pointerRef,
}: {
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  focusPos: [number, number, number];
  focusId: string | null;
  mode: StarfieldMode;
  cameraView: StarfieldCameraView;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const camera = useThree((s) => s.camera);
  const flightRef = useRef({
    active: false,
    goalPos: new THREE.Vector3(2.6, 5.2, 26.5),
    goalTarget: new THREE.Vector3(0, 0, 0),
    speed: 4.6,
  });
  const initializedRef = useRef(false);
  const userDraggingRef = useRef(false);
  const prevKeyRef = useRef<string>('');
  const tmpTarget = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const c = controlsRef.current;
    if (!c) return;
    const onStart = () => {
      flightRef.current.active = false;
      userDraggingRef.current = true;
    };
    const onEnd = () => {
      userDraggingRef.current = false;
    };
    c.addEventListener('start', onStart);
    c.addEventListener('end', onEnd);
    return () => {
      c.removeEventListener('start', onStart);
      c.removeEventListener('end', onEnd);
    };
  }, [controlsRef]);

  useEffect(() => {
    const key = `${cameraView}:${focusId ?? ''}:${focusPos[0].toFixed(1)},${focusPos[1].toFixed(1)},${focusPos[2].toFixed(1)}`;
    if (key === prevKeyRef.current) return;
    prevKeyRef.current = key;

    const offset = mode === 'hero' ? HERO_OFFSET : EXPLORE_FOCUS_OFFSET;
    const goalTarget =
      cameraView === 'galaxy'
        ? ORIGIN.clone()
        : new THREE.Vector3(focusPos[0], focusPos[1], focusPos[2]);
    const goalPos =
      cameraView === 'galaxy'
        ? GALAXY_CAM_POS.clone()
        : goalTarget.clone().add(offset);

    if (!initializedRef.current) {
      initializedRef.current = true;
      camera.position.copy(goalPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(goalTarget);
        controlsRef.current.update();
      }
      return;
    }

    flightRef.current = {
      active: true,
      goalPos,
      goalTarget,
      speed: cameraView === 'galaxy' ? 3.8 : 4.8,
    };
  }, [camera, controlsRef, focusId, focusPos, mode, cameraView]);

  useFrame((_, dt) => {
    const c = controlsRef.current;
    if (!c) return;
    const clampedDt = Math.min(dt, 0.08);
    const fl = flightRef.current;

    if (fl.active) {
      const alpha = 1 - Math.exp(-fl.speed * clampedDt);
      camera.position.lerp(fl.goalPos, alpha);
      c.target.lerp(fl.goalTarget, alpha);
      c.update();
      if (
        camera.position.distanceToSquared(fl.goalPos) < 0.015 &&
        c.target.distanceToSquared(fl.goalTarget) < 0.015
      ) {
        camera.position.copy(fl.goalPos);
        c.target.copy(fl.goalTarget);
        c.update();
        fl.active = false;
      }
      return;
    }

    // Subtle zero-jank pointer parallax on Landing Hero when idle
    if (mode === 'hero' && cameraView === 'focus' && !userDraggingRef.current) {
      tmpTarget.set(
        focusPos[0] + pointerRef.current.x * 1.15,
        focusPos[1] + pointerRef.current.y * 0.75,
        focusPos[2],
      );
      c.target.lerp(tmpTarget, 1 - Math.exp(-3.0 * clampedDt));
      c.update();
    }
  });

  return null;
}

/* ---------- zero-rerender 3D→2D hover tooltip projector ---------- */

function HoverProjector({
  node,
  tooltipRef,
}: {
  node: StarfieldNode | null;
  tooltipRef: React.RefObject<HTMLDivElement | null>;
}) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const proj = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const el = tooltipRef.current;
    if (!el || !node) return;
    proj.set(node.position[0], node.position[1] + node.miniRadius + 1.4, node.position[2]);
    proj.project(camera);

    const visible = proj.z > -1 && proj.z < 1;
    if (!visible) {
      el.style.opacity = '0';
      return;
    }

    const x = (proj.x * 0.5 + 0.5) * size.width;
    const y = (-proj.y * 0.5 + 0.5) * size.height;
    const clampedX = Math.max(96, Math.min(size.width - 96, x));
    const clampedY = Math.max(54, Math.min(size.height - 48, y));

    el.style.opacity = '1';
    el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%)`;
  });

  return null;
}

/* ---------- Public CatStarfieldScene Component ---------- */

export interface CatStarfieldSceneProps {
  items: readonly StarfieldPlanetItem[];
  mode: StarfieldMode;
  focusedId?: string | null;
  onFocusChange?: (item: StarfieldPlanetItem) => void;
  cameraView?: StarfieldCameraView;
  onSelectPlanet?: (item: StarfieldPlanetItem) => void;
  blessingBurstTick?: number;
  autoRotate?: boolean;
  heroOffset?: boolean;
  onCatClick?: (item: StarfieldPlanetItem) => void;
  className?: string;
}

export function CatStarfieldScene({
  items,
  mode,
  focusedId,
  onFocusChange,
  cameraView = 'focus',
  onSelectPlanet,
  blessingBurstTick = 0,
  autoRotate = true,
  heroOffset = false,
  onCatClick,
  className,
}: CatStarfieldSceneProps) {
  const { t, lang } = useI18n();
  const quality = useGraphicsQuality();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [hoveredNode, setHoveredNode] = useState<StarfieldNode | null>(null);

  const layout = useMemo(
    () =>
      computeStarfieldLayout(items, {
        mode,
        qualityTier: quality.tier,
      }),
    [items, mode, quality.tier],
  );

  // Resolve active focused node (prefer caller's focusedId if still in constellation, else defaultFocusId)
  const resolvedFocusId = useMemo(() => {
    if (focusedId && layout.nodes.some((n) => n.item.id === focusedId)) {
      return focusedId;
    }
    return layout.defaultFocusId;
  }, [focusedId, layout.nodes, layout.defaultFocusId]);

  const focusedNode = useMemo(
    () => layout.nodes.find((n) => n.item.id === resolvedFocusId) ?? layout.nodes[0] ?? null,
    [layout.nodes, resolvedFocusId],
  );

  const lastNotifiedIdRef = useRef<string | null>(null);

  // Notify parent when resolved focus id changes (e.g. initial load or filter narrows list)
  useEffect(() => {
    const id = focusedNode?.item.id ?? null;
    if (focusedNode && onFocusChange && id !== lastNotifiedIdRef.current) {
      lastNotifiedIdRef.current = id;
      onFocusChange(focusedNode.item);
    }
  }, [focusedNode, onFocusChange]);

  // Clear hover if hovered star disappears or becomes focused
  useEffect(() => {
    if (hoveredNode && (hoveredNode.item.id === focusedNode?.item.id || !layout.nodes.some((n) => n.item.id === hoveredNode.item.id))) {
      setHoveredNode(null);
    }
  }, [hoveredNode, focusedNode, layout.nodes]);

  const handleSelectNode = useCallback(
    (node: StarfieldNode) => {
      setHoveredNode(null);
      onSelectPlanet?.(node.item);
      onFocusChange?.(node.item);
    },
    [onSelectPlanet, onFocusChange],
  );

  const handleHoverNode = useCallback((node: StarfieldNode | null) => {
    setHoveredNode(node);
  }, []);

  // Split unfocused nodes into LOD 1 midground planets & LOD 2 far star sea
  // In Galaxy overview mode, render ALL anchor/mid stars (including the focused one!) as glowing mini-planets?
  // Keeping the focused planet at LOD 0 even while zoomed out (or at normal scale) makes swooping in seamless!
  const { miniNodes, farNodes } = useMemo(() => {
    const mini: StarfieldNode[] = [];
    const far: StarfieldNode[] = [];
    const activeId = focusedNode?.item.id ?? null;
    for (const n of layout.nodes) {
      if (n.item.id === activeId) continue;
      if (n.tier === 'anchor' || n.tier === 'mid') {
        mini.push(n);
      } else {
        far.push(n);
      }
    }
    return { miniNodes: mini, farNodes: far };
  }, [layout.nodes, focusedNode]);

  const focusPos: [number, number, number] = focusedNode?.position ?? [0, 0, 0];
  const envConfig: PlanetConfig = focusedNode?.item.config ?? {
    theme: 'forest',
    seed: 305118472,
    timeOfDay: 'dawn',
    mood: 'warm-golden',
    building: 'cottage',
    decorations: ['trees', 'flowers', 'grass', 'pond', 'catcorner'],
  };

  return (
    <div
      className={className}
      style={{
        position: 'absolute',
        inset: 0,
        cursor: hoveredNode ? 'pointer' : 'grab',
      }}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerRef.current.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        }
      }}
    >
      <ErrorBoundary compact>
        <Canvas
          camera={{
            position:
              cameraView === 'galaxy'
                ? [GALAXY_CAM_POS.x, GALAXY_CAM_POS.y, GALAXY_CAM_POS.z]
                : mode === 'hero'
                  ? [HERO_OFFSET.x, HERO_OFFSET.y, HERO_OFFSET.z]
                  : [EXPLORE_FOCUS_OFFSET.x, EXPLORE_FOCUS_OFFSET.y, EXPLORE_FOCUS_OFFSET.z],
            fov: 42,
            near: 0.2,
            far: 550,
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
            gl.toneMappingExposure = 1.06;
            gl.domElement.addEventListener('webglcontextlost', (ev) => ev.preventDefault());
          }}
        >
          <Suspense fallback={null}>
            <StarfieldEnvironment config={envConfig} focusPos={focusPos} quality={quality} />

            {/* LOD 0: Active full-detail Cat Planet */}
            {focusedNode && (
              <FocusedFullPlanet
                node={focusedNode}
                quality={quality}
                onCatClick={onCatClick}
              />
            )}

            {/* LOD 1: Interactive clay mini-planets arranged by blessings, freshness & ownership */}
            {miniNodes.map((node) => (
              <MiniStarPlanet
                key={node.item.id}
                node={node}
                hovered={hoveredNode?.item.id === node.item.id}
                onHover={handleHoverNode}
                onSelect={handleSelectNode}
              />
            ))}

            {/* LOD 2: Single-draw-call living star sea (far community stars + ambient starlight) */}
            <FarStarSea
              farNodes={farNodes}
              ambientStars={layout.ambientStars}
              hoveredId={hoveredNode?.item.id ?? null}
              onHover={handleHoverNode}
              onSelect={handleSelectNode}
            />

            {/* Whisper-soft celestial filaments connecting nearby constellation neighbors */}
            <ConstellationFilaments focusedNode={focusedNode} allNodes={layout.nodes} />

            {/* Golden blessing burst when viewer sends starlight */}
            <BlessingStarlightBurst origin={focusPos} burstTick={blessingBurstTick} />
          </Suspense>

          <OrbitControls
            ref={controlsRef}
            enableZoom={mode === 'explore'}
            enablePan={mode === 'explore'}
            panSpeed={0.7}
            enableDamping
            dampingFactor={0.08}
            rotateSpeed={0.6}
            minDistance={mode === 'explore' ? 12 : 18}
            maxDistance={mode === 'explore' ? 165 : 44}
            autoRotate={autoRotate}
            autoRotateSpeed={cameraView === 'galaxy' ? 0.28 : 0.42}
            makeDefault
          />

          <StarfieldCameraRig
            controlsRef={controlsRef}
            focusPos={focusPos}
            focusId={focusedNode?.item.id ?? null}
            mode={mode}
            cameraView={cameraView}
            pointerRef={pointerRef}
          />

          <StarfieldViewOffset enabled={heroOffset && cameraView === 'focus'} />
          <HoverProjector node={hoveredNode} tooltipRef={tooltipRef} />
        </Canvas>
      </ErrorBoundary>

      {/* Projected glassmorphic hover tooltip (zero per-frame React re-renders) */}
      {hoveredNode && (
        <div ref={tooltipRef} className="star-hover-tip" aria-live="polite">
          <div className="star-hover-head">
            <span
              className="theme-dot"
              style={{ background: THEMES[hoveredNode.item.config.theme].thumb.base }}
            />
            <strong>{hoveredNode.item.planetName}</strong>
            {hoveredNode.item.isOwn && (
              <span className="star-badge star-badge-own">{t('starfield.badge.own')}</span>
            )}
            {!hoveredNode.item.isOwn && hoveredNode.isNew && (
              <span className="star-badge star-badge-new">{t('starfield.badge.new')}</span>
            )}
          </div>
          <div className="star-hover-meta">
            <span>{hoveredNode.item.catName}</span>
            <span className="sep">·</span>
            <span className="star-hover-likes">
              ✦ {hoveredNode.item.likes.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US')}
            </span>
          </div>
          <div className="star-hover-cta">{t('starfield.hoverFly')}</div>
        </div>
      )}
    </div>
  );
}
