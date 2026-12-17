import { describe, expect, it } from 'vitest';
import { dashboardBase, kioskAllows, resolveConfig } from '../src/config';

describe('resolveConfig', () => {
  it('rejects protocol-relative and absolute start paths', () => {
    expect(resolveConfig({ startPath: '//evil.example/x' }).startPath).toBe('/');
    expect(resolveConfig({ startPath: 'https://evil.example/' }).startPath).toBe('/');
    expect(resolveConfig({ startPath: '/dashboard-tv/0' }).startPath).toBe('/dashboard-tv/0');
  });

  it('defaults to kiosk mode and automatic appearance', () => {
    expect(resolveConfig({ mode: 'other', appearance: 'blue' })).toMatchObject({ mode: 'kiosk', appearance: 'auto' });
  });
});

describe('kioskAllows', () => {
  it('keeps navigation inside the chosen dashboard', () => {
    expect(dashboardBase('/dashboard-tv/living?edit=1')).toBe('/dashboard-tv');
    expect(kioskAllows('/dashboard-tv/0', '/dashboard-tv/kitchen')).toBe(true);
    expect(kioskAllows('/dashboard-tv/0', '/dashboard-tv')).toBe(true);
    expect(kioskAllows('/dashboard-tv/0', '/dashboard-tvx')).toBe(false);
    expect(kioskAllows('/dashboard-tv/0', '/config/integrations')).toBe(false);
    expect(kioskAllows('/dashboard-tv/0', '/auth/authorize')).toBe(true);
  });
});
