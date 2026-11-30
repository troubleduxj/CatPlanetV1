import { describe, expect, it } from 'vitest';
import { buildLoginPath } from './AuthGate';

describe('buildLoginPath', () => {
  it('encodes safe internal next paths', () => {
    expect(buildLoginPath('/create')).toBe('/login?next=%2Fcreate');
    expect(buildLoginPath('/studio?from=abc')).toBe('/login?next=%2Fstudio%3Ffrom%3Dabc');
  });

  it('rejects external, protocol-relative, and recursive login paths', () => {
    expect(buildLoginPath(undefined)).toBe('/login');
    expect(buildLoginPath('')).toBe('/login');
    expect(buildLoginPath('//evil.example.com')).toBe('/login');
    expect(buildLoginPath('https://evil.example.com')).toBe('/login');
    expect(buildLoginPath('/login')).toBe('/login');
    expect(buildLoginPath('/login?next=/create')).toBe('/login');
  });
});
