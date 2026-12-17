import { deepElements } from './dom';

/**
 * Home Assistant collapses hidden sections with `.section:has(hui-section[hidden])`. Browsers without
 * `:has()` (Chromium < 105, such as Tizen 6.5) keep an empty grid slot, so this mirrors that rule.
 */
export function syncHiddenSections(root: ParentNode): void {
  for (const section of Array.from(root.querySelectorAll<HTMLElement>('.section'))) {
    const hidden = section.querySelector(':scope > hui-section[hidden]') !== null;
    section.style.display = hidden ? 'none' : '';
  }
}

export function supportsHas(): boolean {
  try {
    return typeof CSS !== 'undefined' && CSS.supports('selector(:has(a))');
  } catch {
    return false;
  }
}

/** Watches every sections view in the document and keeps its hidden sections collapsed. */
export class HiddenSectionsFallback {
  private readonly observed = new WeakSet<ShadowRoot>();

  constructor(private readonly document: Document) {}

  scan(): void {
    for (const element of deepElements(this.document)) {
      const root = element.localName === 'hui-sections-view' ? element.shadowRoot : null;
      if (!root || this.observed.has(root)) continue;
      this.observed.add(root);
      syncHiddenSections(root);
      new MutationObserver(() => syncHiddenSections(root)).observe(root, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['hidden'],
      });
    }
  }
}
