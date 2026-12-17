import { isLocalPath, type Appearance, type NavigationMode } from './config';
import type { TileOkTarget } from './dom';

export const SETTINGS_KEY = 'couch_panel.settings.v1';

export interface ViewerSettings {
  dashboard: string;
  appearance: Appearance;
  mode: NavigationMode;
  tileOkTarget: TileOkTarget;
}

export const DEFAULT_SETTINGS: ViewerSettings = {
  dashboard: '/lovelace',
  appearance: 'auto',
  mode: 'kiosk',
  tileOkTarget: 'icon',
};

export interface Choice<T extends string = string> {
  value: T;
  label: string;
}

export function parseSettings(raw: string | null): ViewerSettings | undefined {
  if (!raw) return undefined;
  try {
    const input = JSON.parse(raw) as Partial<Record<keyof ViewerSettings, unknown>>;
    if (!isLocalPath(input.dashboard)) return undefined;
    return {
      dashboard: input.dashboard,
      appearance: input.appearance === 'dark' || input.appearance === 'light' ? input.appearance : 'auto',
      mode: input.mode === 'full' ? 'full' : 'kiosk',
      tileOkTarget: input.tileOkTarget === 'card' ? 'card' : 'icon',
    };
  } catch {
    return undefined;
  }
}

interface PanelInfo {
  component_name?: string;
  url_path?: string;
  title?: string | null;
  require_admin?: boolean;
}

/** Dashboards the signed-in user can open, from Home Assistant's `hass.panels`. */
export function dashboardChoices(
  panels: Record<string, PanelInfo> | undefined,
  isAdmin: boolean,
  localize: (key: string) => string | undefined = () => undefined,
): Choice[] {
  const choices: Choice[] = [];
  for (const panel of Object.values(panels ?? {})) {
    const path = panel.url_path;
    if (!path || panel.component_name !== 'lovelace' && panel.component_name !== 'home') continue;
    if (panel.require_admin && !isAdmin) continue;
    const title = panel.title
      ? localize(`panel.${panel.title}`) || panel.title
      : path === 'lovelace' ? localize('panel.states') || 'Overview' : path;
    choices.push({ value: `/${path}`, label: title });
  }
  return choices.sort((a, b) => a.label.localeCompare(b.label));
}

export function cycle<T>(items: readonly T[], current: T, delta: number): T {
  const index = Math.max(items.indexOf(current), 0);
  return items[(index + delta + items.length) % items.length];
}
