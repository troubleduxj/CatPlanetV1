import { CAT_PRESETS } from '../data/presets';
import type { PresetId } from '../types';

/**
 * A flat, elegant SVG cat-face avatar derived from a preset.
 * Used in cards, lists and the profile menu (not a substitute for the 3D cat).
 */
export function CatAvatar({
  presetId,
  size = 48,
  ring = true,
}: {
  presetId: PresetId;
  size?: number;
  ring?: boolean;
}) {
  const p = CAT_PRESETS[presetId];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden
      style={{
        borderRadius: '50%',
        background: 'radial-gradient(circle at 32% 28%, #232a3d, #12161f 70%)',
        boxShadow: ring ? '0 0 0 1px rgba(236,231,214,0.14), 0 4px 14px rgba(0,0,0,0.35)' : 'none',
        flexShrink: 0,
      }}
    >
      {/* ears */}
      <path d="M14 26 L18 8 L30 18 Z" fill={p.body} />
      <path d="M50 26 L46 8 L34 18 Z" fill={p.body} />
      <path d="M17 24 L19.5 12.5 L26.5 18.5 Z" fill={p.earInner} />
      <path d="M47 24 L44.5 12.5 L37.5 18.5 Z" fill={p.earInner} />
      {/* head */}
      <ellipse cx="32" cy="36" rx="21" ry="19" fill={p.body} />
      {/* patches */}
      {p.patch && (
        <ellipse cx="45" cy="24" rx="8" ry="6.5" fill={p.patch} transform="rotate(24 45 24)" opacity="0.95" />
      )}
      {p.patch2 && (
        <ellipse cx="19" cy="25" rx="7" ry="6" fill={p.patch2} transform="rotate(-20 19 25)" opacity="0.95" />
      )}
      {/* muzzle */}
      {p.belly && <ellipse cx="32" cy="43" rx="12" ry="9" fill={p.belly} opacity="0.9" />}
      {/* eyes */}
      <ellipse cx="24" cy="34" rx="3" ry="3.6" fill={p.eye} />
      <ellipse cx="40" cy="34" rx="3" ry="3.6" fill={p.eye} />
      <circle cx="25" cy="33" r="1.1" fill="#fff" opacity="0.9" />
      <circle cx="41" cy="33" r="1.1" fill="#fff" opacity="0.9" />
      {/* nose + mouth */}
      <path d="M30.5 41 L33.5 41 L32 43.4 Z" fill={p.nose} />
      <path
        d="M32 43.4 Q30.6 46 28.6 45 M32 43.4 Q33.4 46 35.4 45"
        stroke="rgba(40,30,25,0.65)"
        strokeWidth="1.1"
        fill="none"
        strokeLinecap="round"
      />
      {/* whiskers */}
      <g stroke="rgba(236,231,214,0.4)" strokeWidth="0.9" strokeLinecap="round">
        <line x1="10" y1="40" x2="20" y2="41.5" />
        <line x1="10.5" y1="45" x2="20" y2="44" />
        <line x1="54" y1="40" x2="44" y2="41.5" />
        <line x1="53.5" y1="45" x2="44" y2="44" />
      </g>
    </svg>
  );
}
