export type PressKind = 'tap' | 'hold';

export interface TimerApi {
  set(callback: () => void, ms: number): number;
  clear(id: number): void;
}

const browserTimers: TimerApi = {
  set: (callback, ms) => window.setTimeout(callback, ms),
  clear: (id) => window.clearTimeout(id),
};

export interface PressCallbacks {
  onHoldArmed?: () => void;
  onResult: (kind: PressKind) => void;
  onCancel?: () => void;
}

// Safety net for remotes or engines that never deliver the matching keyup.
const STUCK_PRESS_MS = 8000;

/**
 * Turns the OK key's keydown/keyup pair into a single tap or hold result.
 * Auto-repeated keydown events while the key stays pressed are ignored.
 */
export class PressTracker {
  private holdTimer?: number;
  private stuckTimer?: number;
  private held = false;
  private active = false;

  constructor(
    private readonly holdMs: number,
    private readonly callbacks: PressCallbacks,
    private readonly timers: TimerApi = browserTimers,
  ) {}

  get pressed(): boolean {
    return this.active;
  }

  down(): void {
    if (this.active) {
      return;
    }
    this.active = true;
    this.held = false;
    this.holdTimer = this.timers.set(() => {
      this.held = true;
      this.callbacks.onHoldArmed?.();
    }, this.holdMs);
    this.stuckTimer = this.timers.set(() => this.cancel(), STUCK_PRESS_MS);
  }

  up(): void {
    if (!this.active) {
      return;
    }
    const kind: PressKind = this.held ? 'hold' : 'tap';
    this.reset();
    this.callbacks.onResult(kind);
  }

  cancel(): void {
    if (!this.active) {
      return;
    }
    this.reset();
    this.callbacks.onCancel?.();
  }

  private reset(): void {
    if (this.holdTimer !== undefined) {
      this.timers.clear(this.holdTimer);
    }
    if (this.stuckTimer !== undefined) {
      this.timers.clear(this.stuckTimer);
    }
    this.holdTimer = undefined;
    this.stuckTimer = undefined;
    this.active = false;
    this.held = false;
  }
}
