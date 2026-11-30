import * as THREE from 'three';

/* ---------- Shared Zero-Cost Additive Fake-Bloom Glow Texture ---------- */

const glowTexCache = new Map<string, THREE.CanvasTexture>();

export function getGlowHaloTexture(hexColor = '#ffd58a'): THREE.CanvasTexture {
  const key = hexColor.toLowerCase();
  const cached = glowTexCache.get(key);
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

  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, `rgba(255, 252, 240, 0.95)`);
  grad.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, 0.72)`);
  grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.24)`);
  grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  glowTexCache.set(key, tex);
  return tex;
}

/* ---------- Warm Clay / Miniature Diorama Terrain Shader (GLTFExporter-safe) ---------- */

export function applyClayTerrainShader(
  material: THREE.MeshStandardMaterial,
  opts: {
    rockHex: string;
    rimHex: string;
    enableDetail: boolean;
    planar?: boolean;
  },
): void {
  if (!opts.enableDetail) return;

  const rockColor = new THREE.Color(opts.rockHex);
  const rimColor = new THREE.Color(opts.rimHex);
  const isPlanar = opts.planar ? 1.0 : 0.0;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRockColor = { value: rockColor };
    shader.uniforms.uRimColor = { value: rimColor };
    shader.uniforms.uPlanar = { value: isPlanar };

    shader.vertexShader =
      `varying vec3 vTerrainLocalPos;\nvarying vec3 vTerrainLocalNormal;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTerrainLocalPos = position;
        vTerrainLocalNormal = normalize(normal);`,
      );

    shader.fragmentShader =
      `uniform vec3 uRockColor;
      uniform vec3 uRimColor;
      uniform float uPlanar;
      varying vec3 vTerrainLocalPos;
      varying vec3 vTerrainLocalNormal;

      float clayHash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float clayNoise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(clayHash(i + vec3(0,0,0)), clayHash(i + vec3(1,0,0)), f.x),
              mix(clayHash(i + vec3(0,1,0)), clayHash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(clayHash(i + vec3(0,0,1)), clayHash(i + vec3(1,0,1)), f.x),
              mix(clayHash(i + vec3(0,1,1)), clayHash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // 1. Slope-aware warm clay rock exposure on steeper cliffs / embankments
          vec3 upAxis = uPlanar > 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(vTerrainLocalPos);
          float flatness = clamp(dot(normalize(vTerrainLocalNormal), upAxis), 0.0, 1.0);
          float slopeMask = smoothstep(0.88, 0.62, flatness);
          diffuseColor.rgb = mix(diffuseColor.rgb, uRockColor, slopeMask * 0.55);

          // 2. Subtle sculpted polymer-clay / felt micro-grain (seamless 3D noise)
          float gScale = uPlanar > 0.5 ? 1.55 : 4.6;
          float grain = clayNoise(vTerrainLocalPos * gScale) * 0.65 + clayNoise(vTerrainLocalPos * gScale * 2.4) * 0.35;
          diffuseColor.rgb *= (0.945 + grain * 0.11);`,
        )
        .replace(
          '#include <dithering_fragment>',
          `// 3. Soft warm miniature velvet rim light unifying terrain with clay figurine cat
          vec3 vDirT = normalize(vViewPosition);
          float fresT = pow(1.0 - clamp(abs(dot(normalize(normal), vDirT)), 0.0, 1.0), 3.0);
          gl_FragColor.rgb += uRimColor * fresT * (uPlanar > 0.5 ? 0.12 : 0.19);
          #include <dithering_fragment>`,
        );
  };

  material.customProgramCacheKey = () =>
    `clay-terrain-${opts.rockHex}-${opts.rimHex}-${opts.planar ? 'planar' : 'sphere'}`;
}

/* ---------- GPU Jelly-Sea Water Shader (Shoreline Foam + Sparkles + Zero CPU Wave Loop!) ---------- */

export function createJellyWaterMaterial(opts: {
  shallowHex: string;
  deepHex: string;
  sunHex: string;
  sunDir: [number, number, number];
  opacity: number;
  ice?: boolean;
  planar?: boolean;
}): THREE.ShaderMaterial {
  const shallow = new THREE.Color(opts.shallowHex);
  const deep = new THREE.Color(opts.deepHex);
  const sunCol = new THREE.Color(opts.sunHex);
  const sunDir = new THREE.Vector3(...opts.sunDir).normalize();

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: shallow },
      uDeep: { value: deep },
      uSunColor: { value: sunCol },
      uSunDir: { value: sunDir },
      uOpacity: { value: opts.opacity },
      uIsIce: { value: opts.ice ? 1.0 : 0.0 },
      uPlanar: { value: opts.planar ? 1.0 : 0.0 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aDepth;
      uniform float uTime;
      uniform float uIsIce;
      uniform float uPlanar;
      varying float vDepth;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewPos;

      void main() {
        vDepth = aDepth;
        float freqScale = uPlanar > 0.5 ? 0.65 : 1.0;

        float wave = 0.0;
        if (uIsIce < 0.5) {
          float w1 = sin(uTime * 1.45 + position.x * 1.85 * freqScale + position.z * 1.35 * freqScale) * 0.032;
          float w2 = sin(uTime * 2.15 + position.y * 2.4 * freqScale - position.x * 1.25 * freqScale) * 0.018;
          // Dampen wave amplitude right at the shoreline so water hugs the beach cleanly
          wave = (w1 + w2) * smoothstep(0.0, 0.25, aDepth);
        }

        vec3 displaced;
        if (uPlanar > 0.5) {
          displaced = position + vec3(0.0, wave * 1.35, 0.0);
        } else {
          vec3 dir = normalize(position);
          float len = length(position);
          displaced = dir * (len + wave);
        }
        vLocalPos = displaced;

        // Subtle analytical normal perturbation for shimmering sun glints
        vec3 n = normalize(normal);
        if (uIsIce < 0.5) {
          float dwx = cos(uTime * 1.45 + position.x * 1.85 * freqScale + position.z * 1.35 * freqScale) * 0.055;
          float dwz = cos(uTime * 2.15 + position.y * 2.4 * freqScale - position.x * 1.25 * freqScale) * 0.045;
          n = normalize(n + vec3(dwx, uPlanar > 0.5 ? 0.0 : dwz, uPlanar > 0.5 ? dwz : -dwx * 0.5));
        }
        vWorldNormal = normalize(normalMatrix * n);

        vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uOpacity;
      uniform float uIsIce;
      uniform float uPlanar;

      varying float vDepth;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewPos;

      float waveHash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float waveNoise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(waveHash(i + vec3(0,0,0)), waveHash(i + vec3(1,0,0)), f.x),
              mix(waveHash(i + vec3(0,1,0)), waveHash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(waveHash(i + vec3(0,0,1)), waveHash(i + vec3(1,0,1)), f.x),
              mix(waveHash(i + vec3(0,1,1)), waveHash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewPos);
        vec3 L = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.8);

        // Smooth depth-graded Animal Crossing jelly-sea color
        float depthT = smoothstep(0.0, 0.85, vDepth);
        vec3 col = mix(uShallow, uDeep, depthT);

        // Subtle animated caustic shimmer in shallow water
        float nScale = uPlanar > 0.5 ? 0.58 : 1.0;
        float n1 = waveNoise(vLocalPos * 2.2 * nScale + vec3(uTime * 0.25, -uTime * 0.18, uTime * 0.2));
        float n2 = waveNoise(vLocalPos * 4.5 * nScale - vec3(uTime * 0.32, uTime * 0.22, -uTime * 0.15));
        float ripple = n1 * 0.6 + n2 * 0.4;

        float foamMask = 0.0;
        if (uIsIce > 0.5) {
          // Silky frosted glacier ice pond for Snow theme
          float crystal = smoothstep(0.64, 0.90, ripple);
          col = mix(col, vec3(0.92, 0.97, 1.0), crystal * 0.28 + fresnel * 0.34);
          // Delicate frost rim along shore
          float frostRim = (1.0 - smoothstep(0.03, 0.19, vDepth)) * smoothstep(0.0, 0.025, vDepth);
          col = mix(col, vec3(0.95, 0.98, 1.0), frostRim * 0.52);
        } else {
          // Bright shallow turquoise caustics
          col += uShallow * smoothstep(0.52, 0.85, ripple) * (1.0 - depthT * 0.65) * 0.20;

          // Feathery animated shoreline foam lace (tapers cleanly on shallow puddles)
          float foamBand = (1.0 - smoothstep(0.03, 0.24, vDepth)) * smoothstep(0.0, 0.03, vDepth);
          float foamWave = sin(vDepth * 26.0 - uTime * 2.4 + ripple * 4.5) * 0.5 + 0.5;
          float shoreEdge = (1.0 - smoothstep(0.012, 0.075, vDepth)) * (0.55 + 0.45 * ripple);
          foamMask = clamp(
            shoreEdge * 0.58 + foamBand * smoothstep(0.54, 0.84, foamWave * 0.65 + ripple * 0.55) * 0.68,
            0.0,
            0.90
          );
          col = mix(col, vec3(0.96, 0.99, 1.0), foamMask);

          // Crisp sunlit specular sparkles + soft sky Fresnel
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 64.0) * 0.85;
          float glint = pow(max(dot(N, H), 0.0), 18.0) * smoothstep(0.62, 0.86, n2) * 0.48;
          col += uSunColor * (spec + glint);
          col = mix(col, mix(uShallow, vec3(0.96, 0.99, 1.0), 0.55), fresnel * 0.34);
        }

        // Gentle warm wrap lighting
        float wrap = dot(N, L) * 0.35 + 0.72;
        col *= clamp(wrap, 0.65, 1.15);

        // Clean shore alpha blend (translucent feathery edges, rich deep jelly core)
        float shallowFade = smoothstep(0.0, 0.045, vDepth);
        float alpha = mix(uOpacity * 0.66, min(0.96, uOpacity + 0.08), depthT) * mix(0.42, 1.0, shallowFade);
        alpha = max(alpha, foamMask * 0.72 * shallowFade);

        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/* ---------- GPU Vertex Wind Sway Injection (for Instanced Trees / Grass / Flowers) ---------- */

export function applyWindSway(
  material: THREE.MeshStandardMaterial,
  timeUniform: { value: number },
  strength = 0.045,
  speed = 1.6,
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = timeUniform;
    shader.uniforms.uWindStrength = { value: strength };
    shader.uniforms.uWindSpeed = { value: speed };

    shader.vertexShader =
      `uniform float uWindTime;\nuniform float uWindStrength;\nuniform float uWindSpeed;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float windH = max(0.0, position.y);
        float phase = 0.0;
        #ifdef USE_INSTANCING
          phase = instanceMatrix[3].x * 0.7 + instanceMatrix[3].y * 0.9 + instanceMatrix[3].z * 0.6;
        #endif
        float sway = sin(uWindTime * uWindSpeed + phase) * uWindStrength * windH * windH;
        float swayZ = cos(uWindTime * uWindSpeed * 0.82 + phase * 1.3) * uWindStrength * 0.6 * windH * windH;
        transformed.x += sway;
        transformed.z += swayZ;`,
      );
  };
  material.customProgramCacheKey = () => `wind-sway-${strength.toFixed(3)}-${speed.toFixed(2)}`;
}
