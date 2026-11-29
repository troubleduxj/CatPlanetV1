import { describe, expect, it } from 'vitest';
import { postcardFilename, wrapPostcardText } from './postcardRenderer';

describe('postcardRenderer helpers', () => {
  it('generates clean filenames for Latin, CJK, and empty planet names', () => {
    expect(postcardFilename("Mochi's World", 'landscape')).toBe('mochi-s-world-postcard-landscape.png');
    expect(postcardFilename('橘子的樱花星球', 'portrait')).toBe('橘子的樱花星球-postcard-portrait.png');
    expect(postcardFilename('!!!', 'portrait')).toBe('cat-planet-postcard-portrait.png');
  });

  it('wraps English words without exceeding maxWidth or maxLines', () => {
    const measure = (s: string) => s.length * 10;
    const lines = wrapPostcardText(
      measure,
      'May Mochi always have warm sunbeams and quiet starlight',
      200,
      3,
    );
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(lines.every((l) => measure(l) <= 200)).toBe(true);
    expect(lines[0]).toBe('May Mochi always');
  });

  it('wraps CJK text cleanly character-by-character', () => {
    const measure = (s: string) => s.length * 20;
    const lines = wrapPostcardText(
      measure,
      '愿小猫在这座小小星球上永远拥有温柔的风与微光',
      160,
      4,
    );
    expect(lines).toEqual(['愿小猫在这座小小', '星球上永远拥有温', '柔的风与微光']);
  });

  it('returns empty array for blank messages', () => {
    expect(wrapPostcardText((s) => s.length * 10, '   ', 200, 3)).toEqual([]);
  });
});
