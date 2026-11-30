import * as THREE from 'three';
import type { CatPresetDef } from '../data/presets';
import type { CatMorphParams, PresetId } from '../types';

export function resolveCoatPattern(
  presetId: PresetId,
  coatPattern: CatMorphParams['coatPattern'],
): Exclude<CatMorphParams['coatPattern'], 'preset'> {
  if (coatPattern !== 'preset') return coatPattern;
  if (presetId === 'orange-tabby') return 'tabby';
  if (presetId === 'calico') return 'calico';
  if (presetId === 'ragdoll') return 'pointed';
  if (presetId === 'gray-white' || presetId === 'black-white') return 'bicolor';
  return 'solid';
}

function getBaseColor(p: CatPresetDef, furColor: string | undefined): THREE.Color {
  const c = new THREE.Color(p.body);
  if (furColor && /^#[0-9a-fA-F]{6}$/.test(furColor)) {
    c.lerp(new THREE.Color(furColor), 0.78);
  }
  return c;
}

export function isDarkFurColor(p: CatPresetDef, furColor: string | undefined): boolean {
  const c = getBaseColor(p, furColor);
  const lum = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  return lum < 0.22;
}

/* ---------- shared procedural micro-felt / warm-clay bump map ---------- */

let cachedFeltBump: THREE.CanvasTexture | null = null;

export function getFeltBumpTexture(): THREE.CanvasTexture {
  if (cachedFeltBump) return cachedFeltBump;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = Math.floor(110 + rand() * 36);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.lineWidth = 0.85;
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 3 + rand() * 7;
    const light = rand() > 0.5;
    ctx.strokeStyle = light ? 'rgba(220,220,220,0.22)' : 'rgba(50,50,50,0.20)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 3.5);
  cachedFeltBump = tex;
  return tex;
}

/* ---------- Dual-track dark/light velvet figurine shading (GLTFExporter-safe) ---------- */

export function applyDualTrackVelvetRim(
  material: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial,
  rimColorHex: string,
  strength = 0.24,
  isDarkFur = false,
): void {
  const rimCol = isDarkFur
    ? new THREE.Color('#c8d4e8') // crisp cool silver-velvet silhouette sheen prevents crushed black!
    : new THREE.Color(rimColorHex);
  const darkFlag = isDarkFur ? 1.0 : 0.0;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uVelvetRimColor = { value: rimCol };
    shader.uniforms.uVelvetRimStrength = { value: strength };
    shader.uniforms.uIsDarkFur = { value: darkFlag };
    shader.fragmentShader =
      `uniform vec3 uVelvetRimColor;\nuniform float uVelvetRimStrength;\nuniform float uIsDarkFur;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        vec3 vDir = normalize(vViewPosition);
        vec3 nDir = normalize(normal);
        float ndv = clamp(abs(dot(nDir, vDir)), 0.0, 1.0);
        float velvetFresnel = pow(1.0 - ndv, mix(2.7, 2.3, uIsDarkFur));
        if (uIsDarkFur > 0.5) {
          // Dark fur track: subtle key velvet sheen + cool-slate silhouette separation
          float topSheen = pow(max(0.0, dot(nDir, normalize(vec3(-0.25, 0.75, 0.60)))), 1.8) * 0.035;
          gl_FragColor.rgb += uVelvetRimColor * (velvetFresnel * uVelvetRimStrength * 0.85 + topSheen);
        } else {
          // Light/warm fur track: cozy warm fuzzy rim + soft grazing contour depth
          gl_FragColor.rgb += uVelvetRimColor * velvetFresnel * uVelvetRimStrength;
          gl_FragColor.rgb *= 1.0 - 0.07 * pow(1.0 - ndv, 2.2);
        }
        #include <dithering_fragment>
        `,
      );
  };
  material.customProgramCacheKey = () =>
    `velvet-dual-${rimColorHex}-${strength.toFixed(2)}-${isDarkFur ? 'd' : 'l'}`;
}

function drawMicroFurStrokes(
  ctx: CanvasRenderingContext2D,
  size: number,
  fluff: CatMorphParams['furFluff'],
) {
  const count = fluff === 'long' ? 900 : fluff === 'plush' ? 680 : 480;
  const len = fluff === 'long' ? 11 : fluff === 'plush' ? 8 : 5.5;
  ctx.lineWidth = 1.1;
  for (let i = 0; i < count; i++) {
    const x = (i * 97 + 13) % size;
    const y = (i * 53 + 29) % size;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,252,245,0.08)' : 'rgba(60,40,28,0.045)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i % 5) - 2) * 0.6, y + len);
    ctx.stroke();
  }
}

/* ---------- Head coat texture (glTF flipY=false: Y=0 top of head, Y=size chin) ---------- */

export function createHeadCoatTexture(
  p: CatPresetDef,
  presetId: PresetId,
  furColor: string | undefined,
  morph: CatMorphParams,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const base = getBaseColor(p, furColor);
  const baseHex = `#${base.getHexString()}`;
  const bellyHex = p.belly ?? '#faf5ec';
  const stripeHex =
    p.patch && !furColor ? p.patch : `#${base.clone().multiplyScalar(0.64).getHexString()}`;
  const pattern = resolveCoatPattern(presetId, morph.coatPattern);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, 'rgba(255,250,242,0.14)');
  baseGrad.addColorStop(0.55, 'rgba(255,255,255,0)');
  baseGrad.addColorStop(1, 'rgba(70,45,30,0.08)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  const cx = size * 0.5;

  if (pattern === 'tabby') {
    ctx.save();
    ctx.fillStyle = stripeHex;
    ctx.globalAlpha = 0.44;
    for (const dx of [-38, -16, 0, 16, 38]) {
      ctx.beginPath();
      ctx.ellipse(cx + dx, size * 0.25, 6.5, 34, dx * 0.004, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.32;
    for (const side of [-1, 1]) {
      for (const dy of [0, 16]) {
        ctx.beginPath();
        ctx.ellipse(cx + side * 86, size * 0.52 + dy, 26, 4.8, side * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  } else if (pattern === 'bicolor') {
    ctx.save();
    ctx.fillStyle = bellyHex;
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.45);
    ctx.quadraticCurveTo(cx - 48, size * 0.54, cx - 108, size * 0.72);
    ctx.lineTo(cx - 125, size);
    ctx.lineTo(cx + 125, size);
    ctx.lineTo(cx + 108, size * 0.72);
    ctx.quadraticCurveTo(cx + 48, size * 0.54, cx, size * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (pattern === 'calico') {
    const patch1 = p.patch ?? '#e58e52';
    const patch2 = p.patch2 ?? '#3d3c44';
    const patches = [
      { x: cx - 76, y: size * 0.30, rx: 64, ry: 50, rot: -0.32, c: patch1 },
      { x: cx + 80, y: size * 0.33, rx: 60, ry: 48, rot: 0.28, c: patch2 },
      { x: cx - 120, y: size * 0.50, rx: 44, ry: 36, rot: 0.18, c: patch2 },
      { x: cx + 124, y: size * 0.54, rx: 46, ry: 34, rot: -0.22, c: patch1 },
    ];
    for (const pt of patches) {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      const rg = ctx.createRadialGradient(0, 0, pt.rx * 0.25, 0, 0, pt.rx);
      rg.addColorStop(0, pt.c);
      rg.addColorStop(0.82, pt.c);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(0, 0, pt.rx, pt.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (pattern === 'pointed') {
    const maskHex = p.patch ?? '#8d7f9e';
    const maskCol = new THREE.Color(maskHex).multiplyScalar(0.82);
    const r = Math.round(maskCol.r * 255);
    const g = Math.round(maskCol.g * 255);
    const b = Math.round(maskCol.b * 255);
    const grad = ctx.createRadialGradient(cx, size * 0.52, 16, cx, size * 0.52, 114);
    grad.addColorStop(0, `rgba(${r},${g},${b},0.78)`);
    grad.addColorStop(0.55, `rgba(${r},${g},${b},0.46)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, size * 0.52, 112, 82, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (pattern !== 'pointed' && pattern !== 'bicolor' && p.belly) {
    const bellyCol = new THREE.Color(bellyHex);
    const r = Math.round(bellyCol.r * 255);
    const g = Math.round(bellyCol.g * 255);
    const b = Math.round(bellyCol.b * 255);
    const mg = ctx.createRadialGradient(cx, size * 0.61, 10, cx, size * 0.61, 62);
    mg.addColorStop(0, `rgba(${r},${g},${b},0.75)`);
    mg.addColorStop(0.65, `rgba(${r},${g},${b},0.34)`);
    mg.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.ellipse(cx, size * 0.61, 62, 42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (morph.faceMarking === 'blaze') {
    const bg = ctx.createLinearGradient(cx, size * 0.28, cx, size * 0.58);
    bg.addColorStop(0, 'rgba(255,252,246,0)');
    bg.addColorStop(0.25, bellyHex);
    bg.addColorStop(0.85, bellyHex);
    bg.addColorStop(1, 'rgba(255,252,246,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(cx, size * 0.42, 14, 58, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (morph.faceMarking === 'forehead-m') {
    ctx.save();
    ctx.strokeStyle = stripeHex;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7.5;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(cx - 24, size * 0.37);
    ctx.lineTo(cx - 12, size * 0.30);
    ctx.lineTo(cx, size * 0.36);
    ctx.lineTo(cx + 12, size * 0.30);
    ctx.lineTo(cx + 24, size * 0.37);
    ctx.stroke();
    ctx.restore();
  } else if (morph.faceMarking === 'beauty-mark') {
    ctx.fillStyle = '#40302b';
    ctx.beginPath();
    ctx.arc(cx + 42, size * 0.56, 5.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const blushAlpha = morph.faceMarking === 'cheeks-blush' ? 0.58 : 0.20;
  for (const side of [-1, 1]) {
    const bx = cx + side * 62;
    const by = size * 0.565;
    const bg = ctx.createRadialGradient(bx, by, 2, bx, by, 26);
    bg.addColorStop(0, `rgba(244, 134, 156, ${blushAlpha})`);
    bg.addColorStop(0.6, `rgba(244, 134, 156, ${blushAlpha * 0.45})`);
    bg.addColorStop(1, 'rgba(244, 134, 156, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(bx, by, 28, 17, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawMicroFurStrokes(ctx, size, morph.furFluff);

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/* ---------- Body coat texture (glTF flipY=false: Y=0 neck, Y=size bottom) ---------- */

export function createBodyCoatTexture(
  p: CatPresetDef,
  presetId: PresetId,
  furColor: string | undefined,
  morph: CatMorphParams,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const base = getBaseColor(p, furColor);
  const baseHex = `#${base.getHexString()}`;
  const bellyHex = p.belly ?? '#faf5ec';
  const stripeHex =
    p.patch && !furColor ? p.patch : `#${base.clone().multiplyScalar(0.64).getHexString()}`;
  const pattern = resolveCoatPattern(presetId, morph.coatPattern);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (pattern === 'tabby') {
    ctx.save();
    ctx.fillStyle = stripeHex;
    ctx.globalAlpha = 0.40;
    for (let y = 76; y < size - 54; y += 64) {
      ctx.beginPath();
      ctx.ellipse(size * 0.5, y, size * 0.52, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (pattern === 'calico') {
    const patch1 = p.patch ?? '#e58e52';
    const patch2 = p.patch2 ?? '#3d3c44';
    const patches = [
      { x: 105, y: 200, rx: 88, ry: 70, c: patch1 },
      { x: 405, y: 220, rx: 86, ry: 72, c: patch2 },
      { x: 130, y: 360, rx: 78, ry: 64, c: patch2 },
      { x: 382, y: 355, rx: 76, ry: 62, c: patch1 },
      { x: 0, y: 290, rx: 62, ry: 56, c: patch1 },
      { x: size, y: 290, rx: 62, ry: 56, c: patch1 },
    ];
    for (const pt of patches) {
      const rg = ctx.createRadialGradient(pt.x, pt.y, pt.rx * 0.25, pt.x, pt.y, pt.rx);
      rg.addColorStop(0, pt.c);
      rg.addColorStop(0.82, pt.c);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, pt.rx, pt.ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pattern === 'pointed') {
    const maskCol = new THREE.Color(p.patch ?? '#8d7f9e').multiplyScalar(0.86);
    const r = Math.round(maskCol.r * 255);
    const g = Math.round(maskCol.g * 255);
    const b = Math.round(maskCol.b * 255);
    for (const x of [0, size]) {
      const grad = ctx.createRadialGradient(x, size * 0.52, 18, x, size * 0.52, 175);
      grad.addColorStop(0, `rgba(${r},${g},${b},0.36)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
  }

  if (p.belly) {
    const bellyCol = new THREE.Color(bellyHex);
    const r = Math.round(bellyCol.r * 255);
    const g = Math.round(bellyCol.g * 255);
    const b = Math.round(bellyCol.b * 255);
    const alpha = pattern === 'bicolor' ? 0.94 : pattern === 'calico' ? 0.85 : 0.78;
    const bg = ctx.createRadialGradient(size * 0.5, size * 0.52, 24, size * 0.5, size * 0.52, 136);
    bg.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
    bg.addColorStop(0.68, `rgba(${r},${g},${b},${alpha * 0.72})`);
    bg.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(size * 0.5, size * 0.52, 114, 166, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawMicroFurStrokes(ctx, size, morph.furFluff);

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/* ---------- Analytical Anti-Aliased GPU Cat Eye Shader ---------- */

export function createAnalyticalEyeMaterial(
  eyeColorHex: string,
  eyeStyle: CatMorphParams['eyeStyle'],
  side: -1 | 1,
  eyelidHex: string,
): THREE.ShaderMaterial {
  const iris = new THREE.Color(eyeColorHex);
  const eyeTop = iris.clone().multiplyScalar(0.46);
  const eyeBottom = iris.clone().lerp(new THREE.Color('#fff4d4'), 0.42);
  const styleIdx =
    eyeStyle === 'almond' ? 1 : eyeStyle === 'sleepy' ? 2 : eyeStyle === 'starry' ? 3 : 0;

  return new THREE.ShaderMaterial({
    uniforms: {
      uSide: { value: side },
      uEyeTop: { value: eyeTop },
      uEyeMid: { value: iris },
      uEyeBottom: { value: eyeBottom },
      uLidColor: { value: new THREE.Color(eyelidHex) },
      uPupilCenter: { value: new THREE.Vector2(0, 0) },
      uPupilScale: { value: 1.0 },
      uEyeStyle: { value: styleIdx },
      uBlink: { value: 0.0 },
      uHappyArc: { value: 0.0 },
      uCross: { value: 0.0 },
      uCurious: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uSide;
      uniform vec3 uEyeTop;
      uniform vec3 uEyeMid;
      uniform vec3 uEyeBottom;
      uniform vec3 uLidColor;
      uniform vec2 uPupilCenter;
      uniform float uPupilScale;
      uniform float uEyeStyle;
      uniform float uBlink;
      uniform float uHappyArc;
      uniform float uCross;
      uniform float uCurious;

      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;

      float star4(vec2 p, float r) {
        vec2 ap = abs(p) / max(r, 0.001);
        float d = pow(pow(ap.x, 0.55) + pow(ap.y, 0.55), 1.82);
        return 1.0 - smoothstep(0.76, 1.0, d);
      }

      void main() {
        // glTF UV: vUv.y = 0 at TOP of eye, 1 at BOTTOM -> convert to p.y in [-1, 1] (+1 TOP!)
        vec2 p = vec2(vUv.x * 2.0 - 1.0, 1.0 - vUv.y * 2.0);
        float r = length(p);
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewPos);

        // --- 1. Base open jewel glass-bead eye ---
        float ty = clamp(0.5 - p.y * 0.5, 0.0, 1.0);
        vec3 irisCol = mix(uEyeTop, uEyeMid, smoothstep(0.0, 0.45, ty));
        irisCol = mix(irisCol, uEyeBottom, smoothstep(0.45, 0.90, ty));

        // Luminous lower-iris glass crescent glow
        float crescent = smoothstep(0.08, 0.80, -p.y) * (1.0 - smoothstep(0.58, 0.92, r));
        irisCol = mix(irisCol, min(irisCol * 1.25 + vec3(0.08), vec3(1.0)), crescent * 0.45);

        // Deep limbal outer frame
        float limbal = smoothstep(0.76, 0.95, r);
        vec3 col = mix(irisCol, vec3(0.06, 0.04, 0.04), limbal);

        // Analytical feline pupil (tracks uPupilCenter inside iris!)
        vec2 pRad = (uEyeStyle > 0.5 && uEyeStyle < 1.5)
          ? vec2(0.28, 0.54) * uPupilScale
          : vec2(0.44, 0.49) * uPupilScale;
        vec2 pd = (p - uPupilCenter) / max(pRad, vec2(0.08));
        float pr;
        if (uEyeStyle > 0.5 && uEyeStyle < 1.5) {
          // Sleek vertical feline slit-almond
          float pinch = max(0.28, 1.0 - 0.55 * clamp(pd.y * pd.y, 0.0, 1.0));
          pr = length(vec2(pd.x / pinch, pd.y));
        } else {
          pr = length(pd);
        }
        float pupilMask = (1.0 - smoothstep(0.92, 1.04, pr)) * (1.0 - smoothstep(0.84, 0.94, r));
        col = mix(col, vec3(0.05, 0.03, 0.035), pupilMask);

        // Upper depth shadow
        float upperShad = smoothstep(0.15, 0.85, p.y) * 0.34;
        col *= (1.0 - upperShad);

        // Twin jewel catchlights (follow gaze gently!)
        vec2 h1Pos = vec2(0.32, 0.30) + uPupilCenter * 0.25;
        float h1 = 1.0 - smoothstep(0.15, 0.21, length((p - h1Pos) * vec2(1.0, 1.15)));
        vec2 h2Pos = vec2(-0.28, -0.26) + uPupilCenter * 0.18;
        float h2 = 1.0 - smoothstep(0.075, 0.115, length(p - h2Pos));
        float sparkles = max(h1, h2 * 0.92);

        // Extra curious sparkle or starry eye 4-point stars
        if (uEyeStyle > 2.5 || uCurious > 0.15) {
          float sAmt = max(step(2.5, uEyeStyle), uCurious * 0.85);
          float st1 = star4(p - (vec2(-0.30, 0.24) + uPupilCenter * 0.2), 0.17);
          float st2 = star4(p - (vec2(0.24, -0.32) + uPupilCenter * 0.15), 0.13);
          sparkles = max(sparkles, max(st1, st2) * sAmt);
        }
        col = mix(col, vec3(1.0, 0.99, 0.95), clamp(sparkles, 0.0, 1.0) * (1.0 - smoothstep(0.86, 0.96, r)));

        // Subtle curved glass cabochon specular sheen (controlled so iris never washes out!)
        vec3 L = normalize(vec3(0.35, 0.72, 0.60));
        vec3 H = normalize(L + V);
        float glassSpec = pow(max(dot(N, H), 0.0), 42.0) * 0.28;
        col += vec3(glassSpec);

        // --- 2. Dynamic seamless upper eyelid (sleepy / blink / grumpy slanted brow!) ---
        float restLid = (uEyeStyle > 1.5 && uEyeStyle < 2.5) ? 0.36 : 0.0;
        float blinkClose = max(uBlink, restLid);
        // Slanted angry brow tilts down toward nose (+p.x for right eye, -p.x for left eye)
        float crossLine = mix(1.15, 0.12, uCross) + uSide * p.x * 0.42 * uCross;
        float blinkLine = mix(1.15, -1.15, blinkClose);
        float lidY = min(crossLine, blinkLine);
        float lidAmt = max(uCross, blinkClose);

        if (lidAmt > 0.01) {
          float lidMask = smoothstep(lidY - 0.04, lidY + 0.04, p.y);
          float lashLine = smoothstep(lidY - 0.09, lidY - 0.02, p.y) * (1.0 - smoothstep(lidY + 0.02, lidY + 0.09, p.y));
          // Soft shaded fur eyelid + crisp dark cocoa lash line
          float lidShade = 0.84 + 0.22 * max(0.0, dot(N, L));
          vec3 lidCol = uLidColor * lidShade;
          col = mix(col, lidCol, lidMask);
          col = mix(col, vec3(0.14, 0.09, 0.08), lashLine * smoothstep(0.06, 0.22, lidAmt));
        }

        // --- 3. Cozy upward ^_^ happy smiling eyes (petting / chin / yawn / knead) ---
        if (uHappyArc > 0.01) {
          float lidShade = 0.86 + 0.18 * max(0.0, dot(N, L));
          vec3 cozyBg = mix(uLidColor, vec3(0.97, 0.93, 0.88), 0.55) * lidShade;
          // Soft rosy warmth below the smile arc
          float blush = 1.0 - smoothstep(0.08, 0.62, length((p - vec2(0.0, -0.34)) * vec2(0.85, 1.2)));
          cozyBg = mix(cozyBg, vec3(0.96, 0.62, 0.70), blush * 0.36);

          // Upward ^ arch: circle centered at (0, -0.36), radius 0.58, top segment!
          vec2 ap = p - vec2(0.0, -0.36);
          float arcDist = abs(length(ap) - 0.58);
          float withinX = 1.0 - smoothstep(0.46, 0.56, abs(p.x));
          float upperHalf = smoothstep(-0.08, 0.04, ap.y);
          float arcLine = (1.0 - smoothstep(0.075, 0.12, arcDist)) * withinX * upperHalf;
          // Rounded end caps at (±0.50, -0.06)
          float capL = 1.0 - smoothstep(0.075, 0.115, length(p - vec2(-0.48, -0.04)));
          float capR = 1.0 - smoothstep(0.075, 0.115, length(p - vec2(0.48, -0.04)));
          float smileStroke = clamp(max(arcLine, max(capL, capR)), 0.0, 1.0);

          vec3 happyCol = mix(cozyBg, vec3(0.18, 0.11, 0.09), smileStroke);
          col = mix(col, happyCol, uHappyArc);
        }

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/* ---------- Fallback Canvas eye texture (used by GLTFExporter for .glb export!) ---------- */

export function createExportEyeTexture(
  eyeColorHex: string,
  eyeStyle: CatMorphParams['eyeStyle'],
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;

  const iris = new THREE.Color(eyeColorHex);
  const darkIris = iris.clone().multiplyScalar(0.32);
  const brightIris = iris.clone().lerp(new THREE.Color('#fff5d6'), 0.48);

  ctx.fillStyle = '#1b1210';
  ctx.fillRect(0, 0, size, size);

  const irisGrad = ctx.createLinearGradient(0, 20, 0, size - 16);
  irisGrad.addColorStop(0.0, `#${darkIris.getHexString()}`);
  irisGrad.addColorStop(0.4, `#${iris.getHexString()}`);
  irisGrad.addColorStop(0.82, `#${brightIris.getHexString()}`);
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.45, 0, Math.PI * 2);
  ctx.fill();

  const pupilRx = eyeStyle === 'almond' ? 32 : 52;
  const pupilRy = eyeStyle === 'almond' ? 62 : 58;
  ctx.fillStyle = '#140d0e';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 2, pupilRx, pupilRy, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(cx + 38, cy - 36, 24, 20, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 253, 244, 0.90)';
  ctx.beginPath();
  ctx.arc(cx - 34, cy + 34, 11, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ---------- 3D Engraved Champagne-Gold Fish Name Tag Texture ---------- */

export function createNameTagTexture(catName: string): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm luminous champagne gold gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#fff0b8');
  grad.addColorStop(0.5, '#f6cf6b');
  grad.addColorStop(1, '#dfa93f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Delicate inner oval engraving border
  ctx.strokeStyle = 'rgba(92, 56, 12, 0.55)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(12, 12, w - 24, h - 24, 34);
  ctx.stroke();

  // Bold high-contrast engraved cat name
  const label = catName.trim().slice(0, 10) || 'Cat';
  const fontSize = label.length <= 4 ? 54 : label.length <= 6 ? 44 : 32;
  ctx.fillStyle = '#2b1806';
  ctx.font = `800 ${fontSize}px "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
