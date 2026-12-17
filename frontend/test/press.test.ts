import { describe, expect, it } from 'vitest';
import { PressTracker, type PressKind, type TimerApi } from '../src/press';

function fakeTimers() {
  let now = 0;
  let nextId = 1;
  const pending = new Map<number, { at: number; callback: () => void }>();
  const api: TimerApi = {
    set: (callback, ms) => {
      const id = nextId++;
      pending.set(id, { at: now + ms, callback });
      return id;
    },
    clear: (id) => {
      pending.delete(id);
    },
  };
  const advance = (ms: number) => {
    now += ms;
    for (const [id, timer] of [...pending]) {
      if (timer.at <= now) {
        pending.delete(id);
        timer.callback();
      }
    }
  };
  return { api, advance };
}

function setup() {
  const timers = fakeTimers();
  const results: PressKind[] = [];
  let armed = 0;
  let cancelled = 0;
  const tracker = new PressTracker(
    500,
    { onResult: (kind) => results.push(kind), onHoldArmed: () => armed++, onCancel: () => cancelled++ },
    timers.api,
  );
  return { tracker, results, advance: timers.advance, armed: () => armed, cancelled: () => cancelled };
}

describe('PressTracker', () => {
  it('reports a tap when OK is released before the hold time', () => {
    const { tracker, results, advance, armed } = setup();
    tracker.down();
    advance(499);
    tracker.up();
    expect(results).toEqual(['tap']);
    expect(armed()).toBe(0);
  });

  it('reports a single hold on release after the hold time, ignoring auto-repeat', () => {
    const { tracker, results, advance, armed } = setup();
    tracker.down();
    advance(200);
    tracker.down();
    advance(400);
    tracker.down();
    expect(armed()).toBe(1);
    expect(results).toEqual([]);
    tracker.up();
    expect(results).toEqual(['hold']);
  });

  it('cancels a press whose keyup never arrives and accepts the next press', () => {
    const { tracker, results, advance, cancelled } = setup();
    tracker.down();
    advance(8000);
    expect(cancelled()).toBe(1);
    tracker.up();
    expect(results).toEqual([]);
    tracker.down();
    tracker.up();
    expect(results).toEqual(['tap']);
  });
});
