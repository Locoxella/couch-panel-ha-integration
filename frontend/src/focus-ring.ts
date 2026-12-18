import type { Box } from './spatial';

const RING_ID = 'couch-panel-focus-ring';

const LAYER_ID = 'couch-panel-focus-layer';

const STYLE = `
#${LAYER_ID} {
  position: fixed;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  margin: 0;
  padding: 0;
  overflow: visible;
  z-index: 2147483647;
  pointer-events: none;
}
#${RING_ID} {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 2147483647;
  pointer-events: none;
  box-sizing: border-box;
  border: 4px solid var(--couch-panel-accent, #ffb300);
  border-radius: 18px;
  box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.55), 0 0 12px var(--couch-panel-accent, #ffb300);
  /* Moved with transform on its own compositor layer, so a move does not repaint the dashboard under it. */
  will-change: transform;
  overflow: hidden;
  display: none;
}
#${RING_ID}.visible { display: block; }
#${RING_ID}.gliding { transition: transform 90ms ease-out; }
#${RING_ID} .progress {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 8px;
  width: 0;
  background: var(--couch-panel-accent, #ffb300);
}
#${RING_ID}.pressing .progress { width: 100%; transition: width var(--couch-panel-hold-ms, 500ms) linear; }
#${RING_ID}.held { background: rgba(255, 179, 0, 0.18); }
#${RING_ID}.nothing { animation: couch-panel-shake 220ms ease-in-out 2; }
@keyframes couch-panel-shake {
  0%, 100% { margin-left: 0; }
  25% { margin-left: -6px; }
  75% { margin-left: 6px; }
}
`;

/** Gap between the element and the ring's outer edge (the border sits inside it). */
const PADDING = 8;

export class FocusRing {
  /** Positioned at the viewport origin; carries its own stylesheet so it can move into a dialog's shadow tree. */
  private readonly layer: HTMLDivElement;
  private readonly ring: HTMLDivElement;
  private readonly home: HTMLElement;
  /** Last applied geometry; tracking runs every frame and skips identical writes. */
  private placed = '';

  constructor(doc: Document, holdMs: number) {
    this.home = doc.body;
    this.layer = doc.createElement('div');
    this.layer.id = LAYER_ID;
    const style = doc.createElement('style');
    style.textContent = STYLE;
    this.ring = doc.createElement('div');
    this.ring.id = RING_ID;
    this.ring.style.setProperty('--couch-panel-hold-ms', `${holdMs}ms`);
    const progress = doc.createElement('div');
    progress.className = 'progress';
    this.ring.appendChild(progress);
    this.layer.append(style, this.ring);
    this.home.appendChild(this.layer);
  }

  /** Moves the ring into an open modal dialog (the top layer) or back to the page. */
  attach(host: HTMLElement | undefined): void {
    const target = host && host.isConnected ? host : this.home;
    if (this.layer.parentNode !== target) {
      target.appendChild(this.layer);
    }
  }

  get host(): Node | null {
    return this.layer.parentNode;
  }

  /**
   * Frames a box. `glide` animates a deliberate focus move; per-frame tracking (scrolling, re-layout)
   * snaps so the ring never trails behind the content.
   */
  show(box: Box | undefined, glide = false): void {
    if (!box) {
      this.ring.classList.remove('visible');
      this.placed = '';
      return;
    }
    // A transformed dialog becomes the containing block of fixed children; offset by the layer's real origin.
    const origin = this.layer.getBoundingClientRect();
    const x = Math.round(box.left - origin.left - PADDING);
    const y = Math.round(box.top - origin.top - PADDING);
    const width = Math.round(box.right - box.left + PADDING * 2);
    const height = Math.round(box.bottom - box.top + PADDING * 2);
    const placed = `${x},${y},${width},${height}`;
    if (placed === this.placed) {
      return;
    }
    const wasVisible = this.placed !== '';
    this.placed = placed;
    this.ring.classList.toggle('gliding', glide && wasVisible);
    this.ring.style.width = `${width}px`;
    this.ring.style.height = `${height}px`;
    this.ring.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    this.ring.classList.add('visible');
  }

  pressStart(): void {
    this.ring.classList.remove('held', 'nothing');
    this.ring.classList.add('pressing');
  }

  holdArmed(): void {
    this.ring.classList.add('held');
  }

  pressEnd(): void {
    this.ring.classList.remove('pressing', 'held');
  }

  nothingToDo(): void {
    this.ring.classList.remove('nothing');
    void this.ring.offsetWidth;
    this.ring.classList.add('nothing');
  }
}
