import { authImeTarget, isAuthUsername, useNumericKeypad } from './auth';
import { kioskAllows, resolveConfig, type BridgeConfig } from './config';
import { HiddenSectionsFallback, supportsHas } from './compat';
import { buildDiagnostics } from './diagnostics';
import {
  activate,
  pressStop,
  buildStops,
  closeDialog,
  collectCandidates,
  composedContains,
  composedParent,
  deepActiveElement,
  deepElements,
  defaultBoxOf,
  findOpenDialog,
  isCloseControl,
  isSlider,
  isTextEntry,
  topLayerHost,
  viewTabUrl,
  type Stop,
} from './dom';
import { FocusRing } from './focus-ring';
import { PressTracker } from './press';
import { pickFirst, pickNext, type Box, type Direction } from './spatial';

declare global {
  interface Window {
    __COUCH_PANEL_CONFIG__?: unknown;
    __couchPanel?: CouchPanelApi;
    __couchPanelHost?: CouchPanelHost;
  }
}

/** Implemented by the viewer page that frames Home Assistant. */
export interface CouchPanelHost {
  openSettings(): void;
  exit(): void;
  reload(): void;
}

export interface CouchPanelApi {
  version: string;
  /** Handles the remote's Back key; false means the viewer should exit. */
  back(): boolean;
  /** Moves the focus ring to the control that is or contains the element; false if it is not focusable. */
  focusElement(element: Element): boolean;
}

declare const COUCH_PANEL_VERSION: string;

const KEY = {
  enter: 13,
  escape: 27,
  left: 37,
  up: 38,
  right: 39,
  down: 40,
  red: 403,
  blue: 406,
  channelUp: 427,
  channelDown: 428,
  imeDone: 65376,
  imeCancel: 65385,
  back: 10009,
} as const;

const DIRECTIONS: Record<number, Direction> = {
  [KEY.left]: 'left',
  [KEY.up]: 'up',
  [KEY.right]: 'right',
  [KEY.down]: 'down',
};

const BACK_DEBOUNCE_MS = 300;
/** Views render asynchronously after navigation, so compatibility fixes rescan a few times. */
const COMPAT_SCAN_DELAYS_MS = [0, 1000, 3000, 8000];
/** Re-walking Home Assistant's DOM is the slow part of a move, so candidates are reused briefly. */
const CANDIDATE_TTL_MS = 3000;
const TAB_REFOCUS_MS = 300;
/** Home Assistant tears its dialog wrappers down after wa-after-hide; retry focus restoration briefly. */
const OVERLAY_RESTORE_DELAYS_MS = [0, 150, 400, 1000];
const OVERLAY_TAGS = new Set(['wa-dialog', 'wa-drawer']);

const isAuthPage = window.location.pathname.startsWith('/auth/');
const diagnostics = isAuthPage ? undefined : buildDiagnostics('bridge');

/** The custom element that renders an element, such as hui-image-element for a picture-elements image. */
function hostName(element: Element): string | undefined {
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root.host.localName : undefined;
}

type ActionConfig = Record<string, { action?: string; navigation_path?: string } | undefined>;

/**
 * Describes a gesture from Home Assistant's action handler (remote or pointer) and the action the
 * tapped element has configured. Newer frontends run element actions directly, without a
 * `hass-action` event, so the element's own config is the only place to read them.
 */
function describeGesture(event: Event): Record<string, string | undefined> {
  const gesture = (event as CustomEvent<{ action?: string }>).detail?.action;
  const source = event.composedPath()[0];
  const owner = source instanceof Element ? source.getRootNode() : undefined;
  const element = owner instanceof ShadowRoot ? owner.host : source instanceof Element ? source : undefined;
  const config = (element as (Element & { _config?: ActionConfig; config?: ActionConfig }) | undefined);
  const configured = gesture ? (config?._config ?? config?.config)?.[`${gesture}_action`] : undefined;
  return {
    gesture,
    element: element?.localName,
    action: configured?.action,
    navigate: configured?.navigation_path,
    path: location.pathname,
  };
}

function host(): CouchPanelHost | undefined {
  try {
    return window.parent !== window ? window.parent.__couchPanelHost : undefined;
  } catch {
    return undefined;
  }
}

/** Waits for Home Assistant's root element to boot before sending it UI events. */
function whenHassReady(run: (root: HTMLElement) => void, attempt = 0): void {
  const root = document.querySelector('home-assistant') as (HTMLElement & { hass?: unknown }) | null;
  if (root?.hass) {
    run(root);
  } else if (attempt < 60) {
    window.setTimeout(() => whenHassReady(run, attempt + 1), 250);
  }
}

class Bridge implements CouchPanelApi {
  readonly version = COUCH_PANEL_VERSION;
  private current?: Stop;
  private anchor?: Stop;
  private lastBack = 0;
  private readonly ring: FocusRing;
  private readonly press: PressTracker;
  private candidates?: { at: number; elements: HTMLElement[] };
  private readonly hiddenSections = isAuthPage || supportsHas() ? undefined : new HiddenSectionsFallback(document);

  constructor(private readonly config: BridgeConfig) {
    this.ring = new FocusRing(document, config.holdMs);
    this.press = new PressTracker(config.holdMs, {
      onHoldArmed: () => this.ring.holdArmed(),
      onResult: (kind) => {
        this.ring.pressEnd();
        const stop = this.current;
        this.invalidate();
        if (!stop) {
          return;
        }
        const outcome = pressStop(stop, kind);
        diagnostics?.report('press', {
          kind,
          outcome,
          target: stop.tap.tagName.toLowerCase(),
          card: hostName(stop.tap),
          role: stop.tap.getAttribute('role') ?? undefined,
          path: location.pathname,
        });
        if (outcome === 'none') {
          this.ring.nothingToDo();
        }
      },
      onCancel: () => this.ring.pressEnd(),
    });
    window.addEventListener('keydown', (event) => this.onKeyDown(event), true);
    window.addEventListener('keyup', (event) => this.onKeyUp(event), true);
    window.addEventListener('blur', () => this.press.cancel());
    for (const type of ['wa-show', 'wa-after-show', 'wa-after-hide']) {
      window.addEventListener(type, (event) => this.onOverlayToggled(event), true);
    }
    if (isAuthPage) {
      const syncInput = () => {
        const active = deepActiveElement(document);
        if (active instanceof HTMLInputElement && isTextEntry(active)) {
          useNumericKeypad(active);
          this.current = { frame: active, tap: active, hold: active };
        }
      };
      window.addEventListener('focusin', syncInput, true);
      syncInput();
    }
    this.trackRing();
    if (!isAuthPage) {
      this.applyUi();
      this.scheduleCompatScans();
      window.addEventListener('location-changed', () => this.onLocationChanged());
      window.addEventListener('popstate', () => this.onLocationChanged());
    }
    if (diagnostics?.enabled) {
      // Every gesture Home Assistant receives, from the remote or a pointer, to explain presses that seem to do nothing.
      window.addEventListener('action', (event) => diagnostics.report('gesture', describeGesture(event)), true);
    }
    diagnostics?.report('bridge-start', { path: location.pathname, mode: config.mode, tileOkTarget: config.tileOkTarget });
  }

  back(): boolean {
    const now = Date.now();
    if (now - this.lastBack < BACK_DEBOUNCE_MS) {
      return true;
    }
    this.lastBack = now;
    this.press.cancel();
    this.invalidate();

    const active = deepActiveElement(document);
    if (isTextEntry(active)) {
      if (isAuthPage && active) this.focusElement(active);
      (active as HTMLElement).blur();
      return true;
    }
    const dialog = findOpenDialog(document);
    if (dialog && closeDialog(dialog)) {
      return true;
    }
    if (window.location.pathname !== this.config.startPath && window.history.length > 1) {
      window.history.back();
      return true;
    }
    return false;
  }

  focusElement(element: Element): boolean {
    this.invalidate();
    const match = this.stops().find(
      ({ stop }) => stop.tap === element || stop.frame === element || composedContains(element, stop.tap),
    );
    if (match) {
      this.focus(match.stop);
    }
    return !!match;
  }

  private onKeyDown(event: KeyboardEvent): void {
    const code = event.keyCode;
    const direction = DIRECTIONS[code];
    const active = deepActiveElement(document);

    if (isAuthPage && active instanceof HTMLElement && isTextEntry(active)) {
      if (code === KEY.imeDone || code === KEY.imeCancel ||
          (code === KEY.enter && !event.isComposing && isAuthUsername(active))) {
        this.consume(event);
        this.focusElement(active);
        const next = code === KEY.imeCancel ? undefined : authImeTarget(active);
        active.blur();
        if (next) this.focusElement(next);
        return;
      }
    }

    if (direction) {
      if (isTextEntry(active) && (direction === 'left' || direction === 'right')) {
        return;
      }
      if (isSlider(active) && (direction === 'left' || direction === 'right') && this.current?.tap === active) {
        return;
      }
      this.consume(event);
      this.press.cancel();
      this.move(direction);
      return;
    }

    if (code === KEY.enter) {
      if (isTextEntry(active)) {
        return;
      }
      this.consume(event);
      if (event.repeat || this.press.pressed) {
        return;
      }
      if (!this.ensureCurrent()) {
        return;
      }
      this.ring.pressStart();
      this.press.down();
      return;
    }

    if (code === KEY.back || (code === KEY.escape && !isTextEntry(active))) {
      this.consume(event);
      if (!this.back()) {
        host()?.exit();
      }
      return;
    }

    if (code === KEY.channelUp || code === KEY.channelDown) {
      this.consume(event);
      this.switchView(code === KEY.channelUp ? -1 : 1);
      return;
    }

    if (code === KEY.red) {
      this.consume(event);
      const viewer = host();
      if (viewer) {
        viewer.reload();
      } else {
        window.location.reload();
      }
      return;
    }

    if (code === KEY.blue) {
      this.consume(event);
      host()?.openSettings();
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (event.keyCode !== KEY.enter || !this.press.pressed) {
      return;
    }
    this.consume(event);
    this.press.up();
  }

  private consume(event: KeyboardEvent): void {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  /** Re-resolves the current stop after re-renders, dialogs opening or closing. */
  private ensureCurrent(): boolean {
    const stops = this.stops();
    const live = (stop: Stop | undefined) => stop && stops.find((entry) => entry.stop.frame === stop.frame)?.stop;
    const next = live(this.current) ?? live(this.anchor) ?? pickFirst(stops.map(({ stop, box }) => ({ item: stop, box })));
    if (next && next !== this.current) {
      this.focus(next);
    }
    return !!next;
  }

  private invalidate(): void {
    this.candidates = undefined;
  }

  private stops(): Array<{ stop: Stop; box: Box }> {
    const now = Date.now();
    const cached = this.candidates;
    if (cached && now - cached.at < CANDIDATE_TTL_MS && cached.elements.every((element) => element.isConnected)) {
      const stops = buildStops(cached.elements, this.config.tileOkTarget);
      if (stops.length > 0) return stops;
    }
    const { elements } = collectCandidates(document);
    this.candidates = { at: now, elements };
    // Views can render after the timed scans (slow TVs, first load); catch them whenever the page is walked.
    this.hiddenSections?.scan();
    return buildStops(elements, this.config.tileOkTarget);
  }

  private move(direction: Direction): void {
    const stops = this.stops();
    const placed = stops.map(({ stop, box }) => ({ item: stop, box }));
    const active = isAuthPage ? deepActiveElement(document) : null;
    const current = (active && stops.find(({ stop }) => stop.tap === active)) ??
      (this.current && stops.find((entry) => entry.stop.frame === this.current?.frame));
    const next = current
      ? pickNext(current.box, placed.filter((entry) => entry.item !== current.stop), direction)
      : this.anchorIn(stops) ?? pickFirst(placed);
    if (next) {
      this.focus(next);
    } else if (direction === 'up' || direction === 'down') {
      window.scrollBy({ top: (direction === 'down' ? 1 : -1) * window.innerHeight * 0.4, behavior: 'smooth' });
    }
  }

  private anchorIn(stops: Array<{ stop: Stop }>): Stop | undefined {
    return this.anchor && stops.find((entry) => entry.stop.frame === this.anchor?.frame)?.stop;
  }

  /** Home Assistant dialogs and drawers (wa-dialog, wa-drawer) opening or closing change the navigable scope. */
  private onOverlayToggled(event: Event): void {
    const source = event.composedPath()[0];
    if (!(source instanceof Element) || !OVERLAY_TAGS.has(source.localName)) {
      return;
    }
    this.invalidate();
    if (event.type === 'wa-show') {
      return;
    }
    if (event.type === 'wa-after-hide') {
      this.current = undefined;
      this.ring.attach(undefined);
      this.ring.show(undefined);
      this.restoreAfterOverlay(0);
      return;
    }
    const stops = this.stops();
    const dialog = findOpenDialog(document);
    if (!dialog || (this.current && stops.some(({ stop }) => stop.frame === this.current?.frame))) {
      return;
    }
    const isClose = (element: Element) => {
      for (let node: Element | null = element; node && node !== dialog; node = composedParent(node)) {
        if (isCloseControl(node)) return true;
      }
      return false;
    };
    const placed = stops.map(({ stop, box }) => ({ item: stop, box }));
    const first = pickFirst(placed.filter(({ item }) => !isClose(item.tap))) ?? pickFirst(placed);
    if (first) {
      this.focus(first);
    }
  }

  private restoreAfterOverlay(attempt: number): void {
    const delay = OVERLAY_RESTORE_DELAYS_MS[attempt];
    if (delay === undefined) return;
    window.setTimeout(() => {
      if (this.current) return;
      this.invalidate();
      if (findOpenDialog(document) || !this.ensureCurrent()) this.restoreAfterOverlay(attempt + 1);
    }, delay);
  }

  private focus(stop: Stop): void {
    this.current = stop;
    this.ring.attach(topLayerHost(stop.frame));
    if (!findOpenDialog(document)) {
      this.anchor = stop;
    }
    stop.frame.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    try {
      stop.tap.focus({ preventScroll: true });
    } catch {
      // Some custom elements throw on focus; the ring still marks the stop.
    }
    this.ring.show(defaultBoxOf(stop.frame), true);
  }

  private trackRing(): void {
    const tick = () => {
      const host = this.ring.host;
      if (host instanceof HTMLDialogElement && (!host.open || !host.isConnected)) {
        this.ring.attach(undefined);
      }
      const frame = this.current?.frame;
      this.ring.show(frame && frame.isConnected ? defaultBoxOf(frame) : undefined);
      window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  }

  private viewTabs(): { tabs: HTMLElement[]; selected: number } {
    const tabs = deepElements(document).filter(
      (element): element is HTMLElement =>
        element instanceof HTMLElement && element.getAttribute('role') === 'tab' && defaultBoxOf(element) !== undefined,
    );
    const selected = tabs.findIndex(
      (tab) => tab.getAttribute('aria-selected') === 'true' || tab.hasAttribute('active') || tab.hasAttribute('selected'),
    );
    return { tabs, selected };
  }

  private focusSelectedTab(): void {
    if (this.current) {
      return;
    }
    const { tabs, selected } = this.viewTabs();
    if (selected >= 0) {
      this.focusElement(tabs[selected]);
    }
  }

  private switchView(delta: number): void {
    const { tabs, selected } = this.viewTabs();
    if (tabs.length < 2) {
      return;
    }
    const target = tabs[(Math.max(selected, 0) + delta + tabs.length) % tabs.length];
    // Same path as OK on a tab: dashboard view tabs navigate through Home Assistant's router.
    this.invalidate();
    if (this.focusElement(target) && this.current) {
      activate(this.current.tap, 'tap');
    } else {
      target.click();
    }
    this.invalidate();
  }

  /** Applies Home Assistant's own kiosk mode and the chosen appearance once the frontend has booted. */
  private applyUi(): void {
    const { mode, appearance } = this.config;
    whenHassReady((root) => {
      window.dispatchEvent(new CustomEvent('hass-kiosk-mode', { detail: { enable: mode === 'kiosk' } }));
      const dark = appearance === 'auto' ? undefined : appearance === 'dark';
      root.dispatchEvent(new CustomEvent('settheme', { detail: { dark }, bubbles: true, composed: true }));
    });
    this.onLocationChanged();
  }

  private scheduleCompatScans(): void {
    if (!this.hiddenSections) return;
    for (const delay of COMPAT_SCAN_DELAYS_MS) window.setTimeout(() => this.hiddenSections?.scan(), delay);
  }

  private onLocationChanged(): void {
    diagnostics?.report('location', { path: location.pathname });
    const onTab = !!this.current && !!viewTabUrl(this.current.frame);
    this.current = undefined;
    if (onTab) {
      // Keep the remote on the tab bar: Home Assistant may re-render the tabs while it switches views.
      window.setTimeout(() => this.focusSelectedTab(), TAB_REFOCUS_MS);
    }
    this.invalidate();
    this.scheduleCompatScans();
    if (this.config.mode !== 'kiosk' || kioskAllows(this.config.startPath, location.pathname)) {
      return;
    }
    diagnostics?.report('kiosk-redirect', { from: location.pathname, startPath: this.config.startPath });
    window.history.replaceState(null, '', this.config.startPath);
    window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: true } }));
  }
}

if (!window.__couchPanel) {
  window.__couchPanel = new Bridge(resolveConfig(window.__COUCH_PANEL_CONFIG__));
}
