import type { TileOkTarget } from './dom';

export type NavigationMode = 'kiosk' | 'full';
export type Appearance = 'auto' | 'dark' | 'light';

export interface BridgeConfig {
  /** Milliseconds OK must stay pressed to count as a hold (Home Assistant uses 500). */
  holdMs: number;
  /** On tile cards, whether a short OK press runs the icon action or the card action. */
  tileOkTarget: TileOkTarget;
  /** Dashboard path the viewer opened; Back on this path asks the host to exit. */
  startPath: string;
  /** Kiosk keeps the remote inside the chosen dashboard; full allows the sidebar and other panels. */
  mode: NavigationMode;
  appearance: Appearance;
}

export const DEFAULT_CONFIG: BridgeConfig = {
  holdMs: 500,
  tileOkTarget: 'icon',
  startPath: '/',
  mode: 'kiosk',
  appearance: 'auto',
};

export function resolveConfig(raw: unknown): BridgeConfig {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof BridgeConfig, unknown>>;
  const holdMs = Number(input.holdMs);
  return {
    holdMs: Number.isFinite(holdMs) && holdMs >= 250 && holdMs <= 3000 ? Math.round(holdMs) : DEFAULT_CONFIG.holdMs,
    tileOkTarget: input.tileOkTarget === 'card' ? 'card' : 'icon',
    startPath: isLocalPath(input.startPath) ? input.startPath : DEFAULT_CONFIG.startPath,
    mode: input.mode === 'full' ? 'full' : 'kiosk',
    appearance: input.appearance === 'dark' || input.appearance === 'light' ? input.appearance : 'auto',
  };
}

export function isLocalPath(value: unknown): value is string {
  return typeof value === 'string' && /^\/(?!\/)[^\s\\]*$/.test(value);
}

/** The first path segment of a dashboard, which owns all of its views. */
export function dashboardBase(path: string): string {
  const segment = path.split(/[?#]/)[0].split('/').filter(Boolean)[0];
  return segment ? `/${segment}` : '/';
}

/** In kiosk mode only the chosen dashboard and the sign-in pages are reachable. */
export function kioskAllows(startPath: string, pathname: string): boolean {
  if (pathname.startsWith('/auth/')) return true;
  const base = dashboardBase(startPath);
  if (base === '/') return pathname === '/';
  return pathname === base || pathname.startsWith(`${base}/`);
}
