import { describe, expect, it } from 'vitest';
import { cycle, dashboardChoices, parseSettings } from '../src/settings';

describe('parseSettings', () => {
  it('requires a same-origin dashboard path and normalizes the rest', () => {
    expect(parseSettings('{"dashboard":"https://evil.example/"}')).toBeUndefined();
    expect(parseSettings('not json')).toBeUndefined();
    expect(parseSettings('{"dashboard":"/dashboard-tv","mode":"full","appearance":"pink"}')).toEqual({
      dashboard: '/dashboard-tv', mode: 'full', appearance: 'auto', tileOkTarget: 'icon',
    });
  });
});

describe('dashboardChoices', () => {
  it('lists dashboards the user may open, translating built-in titles', () => {
    const panels = {
      lovelace: { component_name: 'lovelace', url_path: 'lovelace', title: null },
      tv: { component_name: 'lovelace', url_path: 'dashboard-tv', title: 'TV' },
      admin: { component_name: 'lovelace', url_path: 'dashboard-admin', title: 'Admin', require_admin: true },
      home: { component_name: 'home', url_path: 'home', title: 'home' },
      config: { component_name: 'config', url_path: 'config', title: 'config' },
    };
    const localize = (key: string) => (key === 'panel.home' ? 'Home' : undefined);
    expect(dashboardChoices(panels, false, localize)).toEqual([
      { value: '/home', label: 'Home' },
      { value: '/lovelace', label: 'Overview' },
      { value: '/dashboard-tv', label: 'TV' },
    ]);
    expect(dashboardChoices(panels, true, localize).map((choice) => choice.value)).toContain('/dashboard-admin');
  });
});

describe('cycle', () => {
  it('wraps in both directions', () => {
    expect(cycle(['a', 'b', 'c'], 'c', 1)).toBe('a');
    expect(cycle(['a', 'b', 'c'], 'a', -1)).toBe('c');
  });
});
