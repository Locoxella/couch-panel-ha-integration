// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { activate, closeDialog, collectStops, defaultBoxOf, pressStop, resetClipCache, topLayerHost, type BoxOf } from '../src/dom';
import type { Box } from '../src/spatial';

const boxes = new Map<Element, Box>();
const boxOf: BoxOf = (element) => boxes.get(element);
const place = <T extends Element>(element: T, left: number, top: number, width: number, height: number): T => {
  boxes.set(element, { left, top, right: left + width, bottom: top + height });
  return element;
};

function withActionHandler<T extends HTMLElement>(element: T, options: Record<string, unknown> = {}): T {
  (element as unknown as { actionHandler: unknown }).actionHandler = { options };
  return element;
}

/** Mirrors the Home Assistant tile card's shadow structure. */
function buildTile(hasHold: boolean) {
  const card = place(document.createElement('hui-tile-card'), 0, 0, 300, 80);
  const cardRoot = card.attachShadow({ mode: 'open' });
  const container = document.createElement('ha-tile-container');
  cardRoot.appendChild(container);
  const containerRoot = container.attachShadow({ mode: 'open' });
  const body = place(withActionHandler(document.createElement('div'), { hasHold }), 0, 0, 300, 80);
  const slot = document.createElement('slot');
  slot.name = 'icon';
  containerRoot.append(body, slot);
  const icon = document.createElement('ha-tile-icon');
  icon.slot = 'icon';
  container.appendChild(icon);
  const iconInner = place(withActionHandler(document.createElement('div')), 10, 20, 40, 40);
  icon.attachShadow({ mode: 'open' }).appendChild(iconInner);
  document.body.appendChild(card);
  return { card, body, iconInner };
}

beforeEach(() => {
  document.body.innerHTML = '';
  boxes.clear();
});

describe('collectStops', () => {
  it('walks ancestors once per candidate rather than comparing every pair on a large dashboard', () => {
    let visits = 0;
    for (let i = 0; i < 100; i++) {
      const button = place(document.createElement('button'), i * 50, 0, 40, 40);
      Object.defineProperty(button, 'assignedSlot', { get() { visits++; return null; } });
      document.body.appendChild(button);
    }
    expect(collectStops(document, 'icon', boxOf)).toHaveLength(100);
    expect(visits).toBeLessThan(500);
  });

  it('turns a tile card into one stop: OK taps the icon, hold uses the card', () => {
    const tile = buildTile(true);
    const [entry, ...rest] = collectStops(document, 'icon', boxOf);
    expect(rest).toHaveLength(0);
    expect(entry.stop).toEqual({ frame: tile.card, tap: tile.iconInner, hold: tile.body, holdTap: tile.body });
    expect(collectStops(document, 'card', boxOf)[0].stop).toMatchObject({ tap: tile.body, holdTap: tile.iconInner });
  });

  it('keeps a tile icon whose action handler sits on the ha-tile-icon host around an inner button', () => {
    const tile = buildTile(false);
    const iconHost = tile.iconInner.getRootNode() as ShadowRoot;
    const host = place(withActionHandler(iconHost.host as HTMLElement), 10, 20, 48, 48);
    delete (tile.iconInner as Partial<{ actionHandler: unknown }>).actionHandler;
    tile.iconInner.setAttribute('role', 'button');
    place(tile.iconInner, 16, 26, 36, 36);
    const stops = collectStops(document, 'icon', boxOf);
    expect(stops).toHaveLength(1);
    expect(stops[0].stop).toEqual({ frame: tile.card, tap: host, hold: tile.body, holdTap: tile.body });
  });

  it('merges a button host with its inner button and keeps navigation inside an open dialog', () => {
    const host = place(document.createElement('ha-icon-button'), 400, 0, 48, 48);
    host.tabIndex = 0;
    const inner = place(document.createElement('button'), 400, 0, 48, 48);
    host.attachShadow({ mode: 'open' }).appendChild(inner);
    document.body.appendChild(host);
    expect(collectStops(document, 'icon', boxOf).map((entry) => entry.stop.tap)).toEqual([inner]);

    const dialog = place(document.createElement('div'), 100, 100, 400, 300);
    dialog.setAttribute('role', 'dialog');
    const confirm = place(document.createElement('button'), 120, 320, 100, 40);
    dialog.appendChild(confirm);
    document.body.appendChild(dialog);
    expect(collectStops(document, 'icon', boxOf).map((entry) => entry.stop.tap)).toEqual([confirm]);
  });
});

describe('defaultBoxOf', () => {
  const rect = (element: Element, left: number, top: number, width: number, height: number) => {
    element.getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} });
  };

  beforeEach(() => resetClipCache());

  it('frames an oversized picture-elements overlay by the card that clips it', () => {
    // Mirrors an `image` element at 200% size, centred on the card's corner, inside ha-card's shadow root.
    const card = document.createElement('ha-card');
    card.style.overflow = 'hidden';
    rect(card, 500, 100, 300, 200);
    const overlay = document.createElement('hui-image-element');
    rect(overlay, 350, 0, 600, 400);
    card.attachShadow({ mode: 'open' }).appendChild(overlay);
    document.body.appendChild(card);
    expect(defaultBoxOf(overlay)).toEqual({ left: 500, top: 100, right: 800, bottom: 300 });
  });

  it('keeps stops inside a scroll container reachable when they are scrolled out of view', () => {
    const scroller = document.createElement('div');
    scroller.style.overflow = 'auto';
    rect(scroller, 0, 0, 300, 200);
    const button = document.createElement('button');
    rect(button, 0, 400, 100, 40);
    scroller.appendChild(button);
    document.body.appendChild(scroller);
    expect(defaultBoxOf(button)).toEqual({ left: 0, top: 400, right: 100, bottom: 440 });
  });

  it('drops content that a hidden-overflow ancestor clips away entirely', () => {
    const collapsed = document.createElement('div');
    collapsed.style.overflow = 'hidden';
    rect(collapsed, 0, 0, 300, 0);
    const button = document.createElement('button');
    rect(button, 0, 0, 100, 40);
    collapsed.appendChild(button);
    document.body.appendChild(collapsed);
    expect(defaultBoxOf(button)).toBeUndefined();
  });
});

describe('custom card buttons', () => {
  it('treats pointer-cursor divs with a button class as stops, like the Alarmo mode bar', () => {
    const style = document.createElement('style');
    style.textContent = '.button { cursor: pointer; } .button.static { cursor: default; }';
    document.head.appendChild(style);
    const bar = document.createElement('alarmo-actions-bar');
    const root = bar.attachShadow({ mode: 'open' });
    root.appendChild(style.cloneNode(true));
    const away = place(document.createElement('div'), 0, 0, 100, 60);
    away.className = 'button';
    const label = place(document.createElement('div'), 0, 0, 100, 60);
    label.className = 'button static';
    root.append(away, label);
    document.body.appendChild(bar);
    expect(collectStops(document, 'icon', boxOf).map(({ stop }) => stop.tap)).toEqual([away]);
  });
});

describe('activate', () => {
  it('routes a dashboard view tab through Home Assistant navigation instead of clicking it', () => {
    window.history.replaceState(null, '', '/dashboard-main/home?kiosk');
    const root = document.createElement('hui-root');
    const group = document.createElement('ha-tab-group');
    const tab = document.createElement('ha-tab-group-tab');
    tab.setAttribute('data-path', 'planta-baja');
    tab.setAttribute('role', 'tab');
    group.appendChild(tab);
    root.attachShadow({ mode: 'open' }).appendChild(group);
    document.body.appendChild(root);
    let clicked = 0;
    let changed = 0;
    tab.addEventListener('click', () => clicked++);
    window.addEventListener('location-changed', () => changed++, { once: true });

    expect(activate(tab, 'tap')).toBe('navigate');
    expect(`${location.pathname}${location.search}`).toBe('/dashboard-main/planta-baja?kiosk');
    expect(window.history.state).toEqual({ from: '/dashboard-main/home' });
    expect([clicked, changed]).toEqual([0, 1]);
  });


  it('fires Home Assistant action events and skips a hold the card does not define', () => {
    const withHold = buildTile(true);
    const actions: string[] = [];
    withHold.card.addEventListener('action', (event) => actions.push((event as CustomEvent).detail.action));
    expect(activate(withHold.iconInner, 'tap')).toBe('action');
    expect(activate(withHold.body, 'hold')).toBe('action');
    expect(actions).toEqual(['tap', 'hold']);

    const withoutHold = buildTile(false);
    expect(activate(withoutHold.body, 'hold')).toBe('none');
  });

  it('holding OK on a tile without a hold action taps its other half', () => {
    const tile = buildTile(false);
    const actions: Array<[string, EventTarget | undefined]> = [];
    tile.card.addEventListener('action', (event) => actions.push([(event as CustomEvent).detail.action, event.composedPath()[0]]));
    const stop = collectStops(document, 'icon', boxOf)[0].stop;
    expect(pressStop(stop, 'hold')).toBe('action');
    expect(actions).toEqual([['tap', tile.body]]);
  });
});

/** Mirrors Home Assistant's modal sidebar: a wa-drawer dialog that slots the ha-sidebar from the light DOM. */
function buildOpenDrawer() {
  const background = place(document.createElement('button'), 600, 0, 40, 40);
  const drawer = document.createElement('wa-drawer') as HTMLElement & { open: boolean };
  drawer.open = true;
  const dialog = place(document.createElement('dialog'), 0, 0, 256, 1000);
  dialog.setAttribute('open', '');
  dialog.appendChild(document.createElement('slot'));
  drawer.attachShadow({ mode: 'open' }).appendChild(dialog);
  const sidebar = document.createElement('ha-sidebar');
  drawer.appendChild(sidebar);
  const links = ['/lovelace', '/energy'].map((href, index) => {
    const link = place(document.createElement('a'), 0, 100 + index * 50, 256, 48);
    link.href = href;
    return link;
  });
  sidebar.attachShadow({ mode: 'open' }).append(...links);
  document.body.append(background, drawer);
  return { drawer, links };
}

describe('topLayerHost', () => {
  it('finds the open native dialog a slotted control renders in, so the ring can join the top layer', () => {
    const { drawer, links } = buildOpenDrawer();
    const dialog = drawer.shadowRoot!.querySelector('dialog')!;
    expect(topLayerHost(links[0])).toBe(dialog);
    dialog.removeAttribute('open');
    expect(topLayerHost(links[0])).toBeUndefined();
  });
});

describe('closeDialog', () => {
  it('asks the owning wa-dialog to close, so Home Assistant clears its dialog state', () => {
    const host = document.createElement('wa-dialog') as HTMLElement & { requestClose: (source: Element) => void };
    const sources: Element[] = [];
    host.requestClose = (source) => sources.push(source);
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    host.attachShadow({ mode: 'open' }).appendChild(dialog);
    document.body.appendChild(host);
    expect(closeDialog(dialog)).toBe(true);
    expect(sources).toEqual([dialog]);
    expect(dialog.open).toBe(true);
  });
});

describe('sidebar drawer', () => {
  it('scopes stops to the slotted sidebar while the modal drawer is open', () => {
    const { links } = buildOpenDrawer();
    expect(collectStops(document, 'icon', boxOf).map(({ stop }) => stop.tap)).toEqual(links);
  });

  it('closes the drawer through its host so Home Assistant stays in sync', () => {
    const { drawer } = buildOpenDrawer();
    const dialog = drawer.shadowRoot!.querySelector('dialog')!;
    expect(closeDialog(dialog)).toBe(true);
    expect(drawer.open).toBe(false);
  });
});
