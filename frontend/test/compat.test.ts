// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { HiddenSectionsFallback } from '../src/compat';

describe('hidden sections without :has()', () => {
  it('collapses hidden sections and restores them when they become visible', async () => {
    const view = document.createElement('hui-sections-view');
    document.body.append(view);
    const root = view.attachShadow({ mode: 'open' });
    // Home Assistant 2026.x wraps each hui-section in a .section-container div.
    root.innerHTML =
      '<div class="section"><div class="section-container"><hui-section hidden></hui-section></div></div>' +
      '<div class="section"><div class="section-container"><hui-section></hui-section></div></div>';
    const [hiddenSlot, visibleSlot] = Array.from(root.querySelectorAll<HTMLElement>('.section'));

    new HiddenSectionsFallback(document).scan();
    expect(hiddenSlot.style.display).toBe('none');
    expect(visibleSlot.style.display).toBe('');

    hiddenSlot.querySelector('hui-section')!.removeAttribute('hidden');
    await new Promise((resolve) => setTimeout(resolve));
    expect(hiddenSlot.style.display).toBe('');
  });
});
