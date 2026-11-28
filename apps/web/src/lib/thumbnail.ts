import { mulberry32 } from './noise';
import { THEMES } from '../data/themes';
import { CAT_PRESETS } from '../data/presets';
import type { PlanetConfig, PresetId } from '../types';

/**
 * Paints a stylized miniature planet onto a 2D canvas.
 * Used for card thumbnails so we never exceed WebGL context limits.
 */
export function paintPlanetThumb(
  canvas: HTMLCanvasElement,
  config: PlanetConfig,
  presetId: PresetId,
  scale = 2,
): void {
  const theme = THEMES[config.theme];
  const cssW = canvas.clientWidth || 300;
  const cssH = canvas.clientHeight || 260;
  const dpr = Math.min(window.devicePixelRatio || 1, scale);
  const w = Math.round(cssW * dpr);
  const h = Math.round(cssH * dpr);
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const rng = mulberry32(config.seed || 7);
  const cx = w / 2;
  const cy = h * 0.52;
  const R = Math.min(w, h * 1.35) * 0.36;

  ctx.clearRect(0, 0, w, h);

  // --- atmosphere halo ---
  const halo = ctx.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.45);
  halo.addColorStop(0, hexA(theme.atmosphere, 0.28));
  halo.addColorStop(1, hexA(theme.atmosphere, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // --- planet body ---
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();

  const light = theme.thumb.light;
  const dark = theme.thumb.dark;
  const body = ctx.createRadialGradient(cx - R * 0.45, cy - R * 0.5, R * 0.1, cx, cy, R * 1.15);
  body.addColorStop(0, theme.thumb.base);
  body.addColorStop(0.55, theme.thumb.base);
  body.addColorStop(1, dark);
  ctx.fillStyle = body;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

  // --- terrain mottling (patchy highlands) ---
  const blobs = 26;
  for (let i = 0; i < blobs; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * R * 0.95;
    const bx = cx + Math.cos(a) * r;
    const by = cy + Math.sin(a) * r;
    const br = R * (0.1 + rng() * 0.22);
    const col = rng() > 0.45 ? light : dark;
    ctx.fillStyle = hexA(col, 0.34);
    ctx.beginPath();
    ctx.ellipse(bx, by, br, br * (0.6 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- water ---
  const water = config.decorations.includes('pond') || config.theme !== 'forest';
  if (theme.water && water) {
    const seaCount = config.theme === 'ocean' ? 4 : 2;
    for (let i = 0; i < seaCount; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * R * 0.75;
      const wx = cx + Math.cos(a) * r;
      const wy = cy + Math.sin(a) * r;
      const wr = R * (config.theme === 'ocean' ? 0.34 + rng() * 0.2 : 0.16 + rng() * 0.1);
      ctx.fillStyle = hexA(theme.water.shallow ?? '#5fb0c9', config.theme === 'ocean' ? 0.85 : 0.8);
      ctx.beginPath();
      ctx.ellipse(wx, wy, wr, wr * 0.72, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      // shimmer
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(wx - wr * 0.2, wy - wr * 0.25, wr * 0.4, wr * 0.16, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- trees near the terminator ---
  const treeCount = config.decorations.includes('trees') ? Math.min(theme.trees.count, 90) / 3 : 0;
  for (let i = 0; i < treeCount; i++) {
    const a = rng() * Math.PI * 2;
    const r = R * (0.72 + rng() * 0.24);
    const tx = cx + Math.cos(a) * r;
    const ty = cy + Math.sin(a) * r;
    // only on the lower/outer half reads better
    const shade = 0.5 + 0.5 * Math.sin(a + Math.PI / 3);
    const th = R * (0.1 + rng() * 0.08);
    ctx.fillStyle = hexA(dark, 0.75 + shade * 0.2);
    ctx.beginPath();
    ctx.moveTo(tx, ty - th);
    ctx.lineTo(tx + th * 0.34, ty + th * 0.18);
    ctx.lineTo(tx - th * 0.34, ty + th * 0.18);
    ctx.closePath();
    ctx.fill();
    if (config.theme === 'sakura') {
      ctx.fillStyle = hexA(theme.thumb.light, 0.75);
      ctx.beginPath();
      ctx.arc(tx, ty - th * 0.95, th * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- flowers / sparkles ---
  if (config.decorations.includes('flowers')) {
    for (let i = 0; i < 40; i++) {
      const a = rng() * Math.PI * 2;
      const r = R * Math.sqrt(rng()) * 1.25;
      ctx.fillStyle = hexA(theme.flowers[i % theme.flowers.length], 0.85);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, dpr * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- night lights ---
  if (config.timeOfDay === 'night' || config.timeOfDay === 'dusk') {
    for (let i = 0; i < 14; i++) {
      const a = rng() * Math.PI * 2;
      const r = R * (0.35 + rng() * 0.7);
      ctx.fillStyle = 'rgba(255,214,140,0.9)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, dpr * 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- terminator shading + rim light ---
  const shade = ctx.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.2, cx, cy, R * 1.28);
  shade.addColorStop(0.52, 'rgba(8,10,20,0)');
  shade.addColorStop(1, 'rgba(8,10,20,0.78)');
  ctx.fillStyle = shade;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = dpr * 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, R - dpr, Math.PI * 1.05, Math.PI * 1.62);
  ctx.stroke();
  ctx.restore();

  // --- orbiting moon ---
  const ma = rng() * Math.PI * 2;
  const mx = cx + Math.cos(ma) * R * 1.38;
  const my = cy + Math.sin(ma) * R * 1.38;
  ctx.fillStyle = 'rgba(230,232,240,0.85)';
  ctx.beginPath();
  ctx.arc(mx, my, R * 0.075, 0, Math.PI * 2);
  ctx.fill();

  // --- the cat, sitting on top of the world ---
  drawCatSilhouette(ctx, cx + R * 0.1, cy - R * 0.98, R * 0.22, presetId);
}

function drawCatSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  presetId: PresetId,
): void {
  const preset = CAT_PRESETS[presetId];
  const body = preset.body;

  // tail
  ctx.strokeStyle = body;
  ctx.lineWidth = s * 0.16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.5, y + s * 0.42);
  ctx.quadraticCurveTo(x - s * 1.15, y + s * 0.3, x - s * 1.05, y - s * 0.45);
  ctx.stroke();

  // body (sitting)
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.34, s * 0.52, s * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();

  // head
  ctx.beginPath();
  ctx.arc(x, y - s * 0.42, s * 0.42, 0, Math.PI * 2);
  ctx.fill();

  // ears
  ctx.beginPath();
  ctx.moveTo(x - s * 0.4, y - s * 0.62);
  ctx.lineTo(x - s * 0.48, y - s * 1.08);
  ctx.lineTo(x - s * 0.12, y - s * 0.82);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + s * 0.4, y - s * 0.62);
  ctx.lineTo(x + s * 0.48, y - s * 1.08);
  ctx.lineTo(x + s * 0.12, y - s * 0.82);
  ctx.closePath();
  ctx.fill();

  // belly
  if (preset.belly) {
    ctx.fillStyle = preset.belly;
    ctx.beginPath();
    ctx.ellipse(x + s * 0.06, y + s * 0.44, s * 0.3, s * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // closed happy eyes
  ctx.strokeStyle = 'rgba(20,16,12,0.9)';
  ctx.lineWidth = s * 0.05;
  ctx.beginPath();
  ctx.arc(x - s * 0.16, y - s * 0.44, s * 0.1, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + s * 0.16, y - s * 0.44, s * 0.1, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
}

function hexA(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
