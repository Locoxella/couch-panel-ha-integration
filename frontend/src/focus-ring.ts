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
  z-index: 2147483647;
  pointer-events: none;
  border: 4px solid var(--couch-panel-accent, #ffb300);
  border-radius: 18px;
  box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.55), 0 0 28px var(--couch-panel-accent, #ffb300);
  transition: left 120ms ease-out, top 120ms ease-out, width 120ms ease-out, height 120ms ease-out;
  overflow: hidden;
  display: none;
}
#${RING_ID}.visible { display: block; }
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
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-6px); }
  75% { transform: translateX(6px); }
}
`;

const PADDING = 4;

export class FocusRing {
  /** Positioned at the viewport origin; carries its own stylesheet so it can move into a dialog's shadow tree. */
  private readonly layer: HTMLDivElement;
  private readonly ring: HTMLDivElement;
  private readonly home: HTMLElement;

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

  show(box: Box | undefined): void {
    if (!box) {
      this.ring.classList.remove('visible');
      return;
    }
    // A transformed dialog becomes the containing block of fixed children; offset by the layer's real origin.
    const origin = this.layer.getBoundingClientRect();
    Object.assign(this.ring.style, {
      left: `${box.left - origin.left - PADDING}px`,
      top: `${box.top - origin.top - PADDING}px`,
      width: `${box.right - box.left + PADDING * 2}px`,
      height: `${box.bottom - box.top + PADDING * 2}px`,
    });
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
