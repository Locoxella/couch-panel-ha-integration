import type { CouchPanelHost } from './index';
import { cycle, dashboardChoices, DEFAULT_SETTINGS, parseSettings, SETTINGS_KEY, type Choice, type ViewerSettings } from './settings';

interface Hass {
  panels?: Record<string, { component_name?: string; url_path?: string; title?: string | null; require_admin?: boolean }>;
  user?: { is_admin?: boolean };
  localize?: (key: string) => string;
}

interface Row {
  key: keyof ViewerSettings;
  label: string;
  choices: Choice[];
}

const KEY = { enter: 13, escape: 27, left: 37, up: 38, right: 39, down: 40, back: 10009 } as const;

const frame = document.getElementById('dashboard') as HTMLIFrameElement | null;
const status = document.getElementById('status');
const panel = document.getElementById('settings');
const rowsHost = document.getElementById('settings-rows');
const save = document.getElementById('settings-save');
const exitButton = document.getElementById('settings-exit');
if (!frame || !status || !panel || !rowsHost || !save || !exitButton) throw new Error('Couch Panel viewer is incomplete');

declare const COUCH_PANEL_VERSION: string;

const bridgeUrl = new URL(`/couch_panel/static/bridge.js?v=${encodeURIComponent(COUCH_PANEL_VERSION)}`, location.href).href;

let saved = parseSettings(safeStorage()?.getItem(SETTINGS_KEY) ?? null);
let draft: ViewerSettings = { ...(saved ?? DEFAULT_SETTINGS) };
let rows: Row[] = [];

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function key(label: string): HTMLElement {
  const element = document.createElement('span');
  element.className = 'key';
  element.textContent = label;
  return element;
}

function showStatus(...parts: Array<string | Node>): void {
  status!.textContent = '';
  status!.append(...parts);
  status!.hidden = false;
}

function hassOf(): Hass | undefined {
  try {
    return (frame!.contentDocument?.querySelector('home-assistant') as (Element & { hass?: Hass }) | null)?.hass;
  } catch {
    return undefined;
  }
}

function open(path: string): void {
  frame!.src = new URL(path, location.origin).href;
  frame!.hidden = false;
}

frame.addEventListener('load', () => {
  const child = frame.contentWindow;
  let doc: Document | null = null;
  try {
    doc = frame.contentDocument;
  } catch {
    doc = null;
  }
  if (!child || !doc) {
    showStatus('This page cannot be shown in Couch Panel. Press ', key('Back'), ' to return to your dashboard.');
    return;
  }
  if (child.location.href === 'about:blank') return;
  const settings = saved ?? draft;
  (child as Window & { __COUCH_PANEL_CONFIG__?: unknown }).__COUCH_PANEL_CONFIG__ = {
    startPath: saved ? saved.dashboard : child.location.pathname,
    mode: saved ? settings.mode : 'full',
    appearance: settings.appearance,
    tileOkTarget: settings.tileOkTarget,
  };
  const script = doc.createElement('script');
  script.src = bridgeUrl;
  script.onload = () => {
    status!.hidden = true;
    if (panel!.hidden) child.focus();
  };
  script.onerror = () => showStatus('Could not load Couch Panel remote controls.');
  doc.head.appendChild(script);
  if (!saved && !child.location.pathname.startsWith('/auth/')) {
    waitForHass(() => openSettings());
  }
});

function waitForHass(run: () => void, attempt = 0): void {
  if (hassOf()?.panels) {
    run();
  } else if (attempt < 120) {
    window.setTimeout(() => waitForHass(run, attempt + 1), 250);
  }
}

function buildRows(): Row[] {
  const hass = hassOf();
  const dashboards = dashboardChoices(hass?.panels, !!hass?.user?.is_admin, (key) => hass?.localize?.(key));
  if (!dashboards.some((choice) => choice.value === draft.dashboard)) {
    dashboards.unshift({ value: draft.dashboard, label: draft.dashboard });
  }
  return [
    { key: 'dashboard', label: 'Dashboard', choices: dashboards },
    { key: 'appearance', label: 'Appearance', choices: [
      { value: 'auto', label: 'Automatic' }, { value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' },
    ] },
    { key: 'mode', label: 'Navigation', choices: [
      { value: 'kiosk', label: 'Kiosk: only this dashboard' }, { value: 'full', label: 'Full: sidebar and all panels' },
    ] },
    { key: 'tileOkTarget', label: 'OK on a tile', choices: [
      { value: 'icon', label: 'Icon action (toggle)' }, { value: 'card', label: 'Card action (more info)' },
    ] },
  ];
}

function renderRows(): void {
  rowsHost!.textContent = '';
  for (const row of rows) {
    const element = document.createElement('div');
    element.className = 'row';
    element.tabIndex = 0;
    element.dataset.key = row.key;
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = row.label;
    const value = document.createElement('span');
    value.className = 'value';
    value.textContent = row.choices.find((choice) => choice.value === draft[row.key])?.label ?? String(draft[row.key]);
    element.append(label, value);
    rowsHost!.appendChild(element);
  }
}

function focusables(): HTMLElement[] {
  return [...Array.from(rowsHost!.querySelectorAll<HTMLElement>('.row')), save!, exitButton!];
}

/** Hiding the frame while the panel is open stops the TV from compositing Home Assistant underneath it. */
function setPanelOpen(open: boolean): void {
  panel!.hidden = !open;
  document.body.classList.toggle('settings-open', open);
}

function openSettings(): void {
  if (!panel!.hidden) return;
  draft = { ...(saved ?? draft) };
  rows = buildRows();
  renderRows();
  setPanelOpen(true);
  window.focus();
  focusables()[0]?.focus();
}

function closeSettings(): void {
  setPanelOpen(false);
  try {
    frame!.contentWindow?.focus();
  } catch {
    // The frame may be on an error page.
  }
}

function applySettings(): void {
  saved = { ...draft };
  safeStorage()?.setItem(SETTINGS_KEY, JSON.stringify(saved));
  setPanelOpen(false);
  open(saved.dashboard);
}

function exit(): void {
  const tizen = (window as Window & { tizen?: { application?: { getCurrentApplication(): { exit(): void } } } }).tizen;
  try {
    if (tizen?.application) {
      tizen.application.getCurrentApplication().exit();
      return;
    }
  } catch {
    // Fall back to the TV app's home page.
  }
  // The TV app's home page is the first entry of this tab's history.
  window.history.go(1 - window.history.length);
}

window.addEventListener('keydown', (event) => {
  if (panel.hidden) return;
  const items = focusables();
  const index = items.indexOf(document.activeElement as HTMLElement);
  const row = index >= 0 && index < rows.length ? rows[index] : undefined;
  const handled = () => {
    event.preventDefault();
    event.stopPropagation();
  };
  switch (event.keyCode) {
    case KEY.up:
    case KEY.down:
      handled();
      items[Math.min(Math.max(index + (event.keyCode === KEY.down ? 1 : -1), 0), items.length - 1)]?.focus();
      return;
    case KEY.left:
    case KEY.right: {
      const actions = [save, exitButton];
      const action = actions.indexOf(document.activeElement as HTMLElement);
      if (action >= 0) {
        handled();
        actions[Math.min(Math.max(action + (event.keyCode === KEY.right ? 1 : -1), 0), actions.length - 1)].focus();
        return;
      }
      if (!row) return;
      handled();
      draft = { ...draft, [row.key]: cycle(row.choices.map((choice) => choice.value), draft[row.key], event.keyCode === KEY.right ? 1 : -1) };
      renderRows();
      focusables()[index]?.focus();
      return;
    }
    case KEY.enter:
      if (row) {
        handled();
        save.focus();
      }
      return;
    case KEY.back:
    case KEY.escape:
      handled();
      if (saved) closeSettings();
      return;
  }
}, true);

save.addEventListener('click', applySettings);
exitButton.addEventListener('click', exit);

const host: CouchPanelHost = {
  openSettings: () => waitForHass(openSettings),
  exit,
  reload: () => {
    try {
      frame.contentWindow?.location.reload();
    } catch {
      open(saved?.dashboard ?? '/');
    }
  },
};
window.__couchPanelHost = host;
open(saved?.dashboard ?? '/');
