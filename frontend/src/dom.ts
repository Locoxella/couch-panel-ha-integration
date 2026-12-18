import type { Box } from './spatial';
import type { PressKind } from './press';

export type TileOkTarget = 'icon' | 'card';

interface ActionHandlerOptions {
  disabled?: boolean;
  hasHold?: boolean;
  hasTap?: boolean;
}

interface ActionHandlerHost extends HTMLElement {
  actionHandler?: { options?: ActionHandlerOptions };
}

/** One remote focus stop. A Home Assistant tile card is a single stop. */
export interface Stop {
  /** Element whose box is highlighted and used for spatial navigation. */
  frame: HTMLElement;
  tap: HTMLElement;
  hold: HTMLElement;
  /** Tapped instead when `hold` defines no hold action: the other half of a tile card. */
  holdTap?: HTMLElement;
}

export type BoxOf = (element: Element) => Box | undefined;

const INTERACTIVE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="slider"]',
  '[role="link"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const DIALOG_SELECTOR = 'dialog[open], [role="dialog"], [role="alertdialog"], ha-dialog[open], mwc-dialog[open]';

const MIN_SIZE = 4;

const CLIPPING_OVERFLOW = new Set(['hidden', 'clip']);

interface Clipper {
  element: Element;
  x: boolean;
  y: boolean;
}

/** Ancestors that clip an element's overflow; cached because the walk calls getComputedStyle per level. */
let clippers = new WeakMap<Element, Clipper[]>();

/** Forgets cached clipping ancestors, for example after the page re-renders. */
export function resetClipCache(): void {
  clippers = new WeakMap();
}

function clippingAncestors(element: Element): Clipper[] {
  const cached = clippers.get(element);
  if (cached) return cached;
  const result: Clipper[] = [];
  for (let parent = composedParent(element); parent; parent = composedParent(parent)) {
    const style = window.getComputedStyle(parent);
    const x = CLIPPING_OVERFLOW.has(style.overflowX);
    const y = CLIPPING_OVERFLOW.has(style.overflowY);
    if (x || y) result.push({ element: parent, x, y });
  }
  clippers.set(element, result);
  return result;
}

/**
 * Trims a box to what its overflow:hidden ancestors let through, so oversized content (such as a
 * picture-elements overlay larger than its card) is framed by the card that actually shows it.
 * Scroll containers are left alone so off-screen stops stay reachable.
 */
export function clipBox(element: Element, box: Box): Box | undefined {
  const clipped = { ...box };
  for (const { element: clipper, x, y } of clippingAncestors(element)) {
    const rect = clipper.getBoundingClientRect();
    if (x) {
      clipped.left = Math.max(clipped.left, rect.left);
      clipped.right = Math.min(clipped.right, rect.right);
    }
    if (y) {
      clipped.top = Math.max(clipped.top, rect.top);
      clipped.bottom = Math.min(clipped.bottom, rect.bottom);
    }
  }
  if (clipped.right - clipped.left < MIN_SIZE || clipped.bottom - clipped.top < MIN_SIZE) {
    return undefined;
  }
  return clipped;
}

export function defaultBoxOf(element: Element): Box | undefined {
  const rect = element.getBoundingClientRect();
  if (rect.width < MIN_SIZE || rect.height < MIN_SIZE) {
    return undefined;
  }
  const style = window.getComputedStyle(element);
  if (style.visibility === 'hidden' || style.pointerEvents === 'none' || Number(style.opacity) === 0) {
    return undefined;
  }
  return clipBox(element, { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom });
}

/** The parent across shadow boundaries (and slot assignments). */
export function composedParent(element: Element): Element | null {
  if (element.assignedSlot) {
    return element.assignedSlot;
  }
  if (element.parentElement) {
    return element.parentElement;
  }
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}

export function composedContains(ancestor: Element, node: Element): boolean {
  for (let current: Element | null = node; current; current = composedParent(current)) {
    if (current === ancestor) {
      return true;
    }
  }
  return false;
}

function closestComposed(element: Element, localName: string): HTMLElement | undefined {
  for (let current: Element | null = element; current; current = composedParent(current)) {
    if (current.localName === localName) {
      return current as HTMLElement;
    }
  }
  return undefined;
}

function actionOptions(element: Element): ActionHandlerOptions | undefined {
  const handler = (element as ActionHandlerHost).actionHandler;
  return handler ? handler.options ?? {} : undefined;
}

/** Custom cards such as Alarmo's mode bar use plain divs with a click listener and a pointer cursor. */
const CLICKABLE_CLASS_SELECTOR = '[class~="button"], [class~="btn"], [class~="clickable"]';

function isCandidate(element: Element): boolean {
  const options = actionOptions(element);
  if (options) {
    return !options.disabled;
  }
  if (element.matches(INTERACTIVE_SELECTOR)) {
    return true;
  }
  return (
    element.matches(CLICKABLE_CLASS_SELECTOR) &&
    !element.hasAttribute('disabled') &&
    window.getComputedStyle(element).cursor === 'pointer'
  );
}

const SKIPPED_SUBTREES = new Set(['svg', 'style', 'script', 'template', 'ha-svg-icon']);

/**
 * Depth-first walk of a root, entering every open shadow root. With followSlots, slotted light-DOM
 * content is visited where it renders, which is needed when the scope is inside a shadow tree
 * (for example the dialog of Home Assistant's modal sidebar drawer).
 */
export function deepElements(root: ParentNode, followSlots = false): Element[] {
  const result: Element[] = [];
  const seen = new Set<Element>();
  const visit = (node: ParentNode): void => {
    for (const child of Array.from(node.children)) {
      if (seen.has(child)) continue;
      seen.add(child);
      result.push(child);
      if (SKIPPED_SUBTREES.has(child.localName)) continue;
      if (child.shadowRoot) {
        visit(child.shadowRoot);
      }
      if (followSlots && child instanceof HTMLSlotElement) {
        for (const assigned of child.assignedElements({ flatten: true })) {
          if (seen.has(assigned)) continue;
          seen.add(assigned);
          result.push(assigned);
          if (assigned.shadowRoot) visit(assigned.shadowRoot);
          visit(assigned);
        }
      }
      visit(child);
    }
  };
  visit(root);
  return result;
}

/** The topmost open dialog, if any; remote navigation stays inside it. */
export function findOpenDialog(root: ParentNode, boxOf: BoxOf = defaultBoxOf): HTMLElement | undefined {
  const dialogs = deepElements(root).filter(
    (element) => element.matches(DIALOG_SELECTOR) && boxOf(element) !== undefined,
  );
  return dialogs[dialogs.length - 1] as HTMLElement | undefined;
}

function area(box: Box): number {
  return (box.right - box.left) * (box.bottom - box.top);
}

/**
 * Drops wrappers whose interactive descendant covers most of them, so a host
 * like ha-icon-button and its inner button become one stop.
 */
function dropWrappers(placed: Array<{ element: HTMLElement; box: Box }>): Array<{ element: HTMLElement; box: Box }> {
  const areas = new Map<Element, number>();
  for (const { element, box } of placed) areas.set(element, area(box));
  for (const { element, box } of placed) {
    const size = area(box);
    for (let parent = composedParent(element); parent; parent = composedParent(parent)) {
      const outer = areas.get(parent);
      if (outer !== undefined && size >= outer * 0.6) areas.delete(parent);
    }
  }
  return placed.filter(({ element }) => areas.has(element));
}

/** Interactive elements in the current scope: the topmost open dialog, otherwise the whole page. */
export interface Candidates {
  scope: ParentNode;
  elements: HTMLElement[];
}

export function collectCandidates(root: ParentNode, boxOf: BoxOf = defaultBoxOf): Candidates {
  resetClipCache();
  const dialog = findOpenDialog(root, boxOf);
  const scope = dialog ?? root;
  const elements = deepElements(scope, !!dialog).filter(
    (element): element is HTMLElement => element instanceof HTMLElement && isCandidate(element),
  );
  return { scope, elements };
}

export function buildStops(candidates: HTMLElement[], tileOkTarget: TileOkTarget, boxOf: BoxOf = defaultBoxOf): Array<{ stop: Stop; box: Box }> {
  const placed: Array<{ element: HTMLElement; box: Box }> = [];
  for (const element of candidates) {
    const box = element.isConnected ? boxOf(element) : undefined;
    if (box) {
      placed.push({ element, box });
    }
  }

  const tiles = new Map<HTMLElement, { icon?: HTMLElement; body?: HTMLElement }>();
  const stops: Array<{ stop: Stop; box: Box }> = [];
  for (const { element, box } of dropWrappers(placed)) {
    const tileRole = tilePart(element);
    if (tileRole === 'inside-icon') {
      continue;
    }
    if (tileRole) {
      const entry = tiles.get(tileRole.card) ?? {};
      entry[tileRole.part] = element;
      tiles.set(tileRole.card, entry);
      continue;
    }
    stops.push({ stop: { frame: element, tap: element, hold: element }, box });
  }

  for (const [card, parts] of tiles) {
    const body = parts.body ?? parts.icon;
    const icon = parts.icon ?? parts.body;
    if (!body || !icon) {
      continue;
    }
    const frameBox = boxOf(card) ?? boxOf(body);
    if (!frameBox) {
      continue;
    }
    const tap = tileOkTarget === 'icon' ? icon : body;
    const other = tap === icon ? body : icon;
    stops.push({
      stop: { frame: card, tap, hold: body, ...(other !== tap ? { holdTap: other } : {}) },
      box: frameBox,
    });
  }
  return stops;
}

export function collectStops(root: ParentNode, tileOkTarget: TileOkTarget, boxOf: BoxOf = defaultBoxOf): Array<{ stop: Stop; box: Box }> {
  return buildStops(collectCandidates(root, boxOf).elements, tileOkTarget, boxOf);
}

/** Recognizes the icon and the body of a Home Assistant tile card, and elements nested in the icon. */
function tilePart(element: HTMLElement): { card: HTMLElement; part: 'icon' | 'body' } | 'inside-icon' | undefined {
  const card = closestComposed(element, 'hui-tile-card');
  if (!card) {
    return undefined;
  }
  const icon = closestComposed(element, 'ha-tile-icon');
  if (!actionOptions(element)) {
    // Newer frontends render a role="button" div inside ha-tile-icon, which owns the handler; it is not a stop of its own.
    return icon ? 'inside-icon' : undefined;
  }
  if (icon) {
    return { card, part: 'icon' };
  }
  const root = element.getRootNode();
  if (root instanceof ShadowRoot && root.host.localName === 'ha-tile-container') {
    return { card, part: 'body' };
  }
  return undefined;
}

export type ActivationResult = 'action' | 'click' | 'navigate' | 'none';

/** The URL of a dashboard view tab, the same one Home Assistant's view tab bar navigates to. */
export function viewTabUrl(tab: Element, loc: Location = window.location): string | undefined {
  const path = tab.localName === 'ha-tab-group-tab' ? tab.getAttribute('data-path') : null;
  if (path === null || !closestComposed(tab, 'hui-root')) {
    return undefined;
  }
  const dashboard = loc.pathname.split('/')[1];
  return dashboard ? `/${dashboard}/${path}${loc.search}` : undefined;
}

/** Same steps as Home Assistant's navigate(): push the entry with its `from` path, then announce it. */
export function navigateTo(url: string): void {
  if (`${location.pathname}${location.search}` === url) {
    return;
  }
  window.history.pushState({ from: location.pathname }, '', url);
  window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
}

/** Fires the same `action` event Home Assistant's own gesture handler fires. */
export function activate(target: HTMLElement, kind: PressKind): ActivationResult {
  const tabUrl = kind === 'tap' ? viewTabUrl(target) : undefined;
  if (tabUrl) {
    // Clicking the tab only moves its indicator on the TV's legacy frontend build; route like the tab bar does.
    navigateTo(tabUrl);
    return 'navigate';
  }
  const options = actionOptions(target);
  if (options) {
    if (kind === 'hold' && !options.hasHold) {
      return 'none';
    }
    if (kind === 'tap' && options.hasTap === false) {
      return 'none';
    }
    target.dispatchEvent(new CustomEvent('action', { detail: { action: kind }, bubbles: true, composed: true }));
    return 'action';
  }
  if (kind === 'hold') {
    return 'none';
  }
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
    target.focus();
  }
  target.click();
  return 'click';
}

/**
 * Runs a remote press on a stop. Tiles have no hold action by default, so holding OK falls back to
 * the tile's other tap: the card (more info) when OK taps the icon, or the icon (toggle) otherwise.
 */
export function pressStop(stop: Stop, kind: PressKind): ActivationResult {
  if (kind === 'tap') {
    return activate(stop.tap, 'tap');
  }
  const outcome = activate(stop.hold, 'hold');
  return outcome === 'none' && stop.holdTap ? activate(stop.holdTap, 'tap') : outcome;
}

const CLOSE_LABEL = /close|cerrar|dismiss|cancel|cancelar|back|atr[aá]s|volver/i;

export function isCloseControl(element: Element): boolean {
  return (
    element.getAttribute('dialogAction') === 'close' ||
    element.getAttribute('data-dialog') === 'close' ||
    element.getAttribute('slot') === 'navigationIcon' ||
    CLOSE_LABEL.test(element.getAttribute('aria-label') ?? element.getAttribute('label') ?? '')
  );
}

/**
 * The open native dialog containing an element. Modal dialogs render in the browser's top layer,
 * above any z-index, so the focus ring has to live inside them to stay visible.
 */
export function topLayerHost(element: Element): HTMLDialogElement | undefined {
  for (let current: Element | null = element; current; current = composedParent(current)) {
    if (current instanceof HTMLDialogElement && current.open) {
      return current;
    }
  }
  return undefined;
}

/** Clicks the close control of an open dialog. Returns false if none found. */
export function closeDialog(dialog: HTMLElement): boolean {
  const root = dialog.getRootNode();
  if (root instanceof ShadowRoot && root.host.localName === 'wa-drawer') {
    // Home Assistant's sidebar drawer; hiding the host keeps its state in sync.
    (root.host as HTMLElement & { open: boolean }).open = false;
    return true;
  }
  const owner = root instanceof ShadowRoot ? (root.host as HTMLElement & { requestClose?: (source: Element) => unknown }) : undefined;
  if (owner?.localName === 'wa-dialog' && typeof owner.requestClose === 'function') {
    // Same path as Escape: Home Assistant hears wa-hide and clears its dialog state and history entry.
    void owner.requestClose(dialog);
    return true;
  }
  const controls = deepElements(dialog, true).filter((element): element is HTMLElement => element instanceof HTMLElement);
  const close = controls.find(isCloseControl);
  if (close) {
    close.click();
    return true;
  }
  if (dialog instanceof HTMLDialogElement) {
    dialog.close();
    return true;
  }
  return false;
}

/** The deepest focused element across shadow roots. */
export function deepActiveElement(doc: Document): Element | null {
  let active: Element | null = doc.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

export function isTextEntry(element: Element | null): boolean {
  if (!element) {
    return false;
  }
  if (element instanceof HTMLTextAreaElement) {
    return true;
  }
  if (element instanceof HTMLInputElement) {
    return !['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'color', 'file'].includes(element.type);
  }
  return (element as HTMLElement).isContentEditable === true;
}

export function isSlider(element: Element | null): boolean {
  return !!element && (element.getAttribute('role') === 'slider' || (element instanceof HTMLInputElement && element.type === 'range'));
}
