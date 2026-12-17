import { describe, expect, it } from 'vitest';
import { pickFirst, pickNext, type Box, type Placed } from '../src/spatial';

const box = (left: number, top: number, width = 100, height = 100): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

// 3x2 grid of tiles with 10px gaps, plus a wide card under the grid.
const grid: Placed<string>[] = [
  { item: 'a1', box: box(0, 0) },
  { item: 'a2', box: box(110, 0) },
  { item: 'a3', box: box(220, 0) },
  { item: 'b1', box: box(0, 110) },
  { item: 'b2', box: box(110, 110) },
  { item: 'b3', box: box(220, 110) },
  { item: 'wide', box: box(0, 220, 320, 100) },
];

const at = (name: string) => grid.find((entry) => entry.item === name)!.box;
const others = (name: string) => grid.filter((entry) => entry.item !== name);

describe('pickNext', () => {
  it('moves to the adjacent tile in the same row or column', () => {
    expect(pickNext(at('a1'), others('a1'), 'right')).toBe('a2');
    expect(pickNext(at('a2'), others('a2'), 'down')).toBe('b2');
    expect(pickNext(at('b3'), others('b3'), 'left')).toBe('b2');
    expect(pickNext(at('b2'), others('b2'), 'up')).toBe('a2');
  });

  it('enters and leaves a wide card according to alignment', () => {
    expect(pickNext(at('b3'), others('b3'), 'down')).toBe('wide');
    expect(pickNext(at('wide'), others('wide'), 'up')).toBe('b2');
  });

  it('returns nothing at the edge', () => {
    expect(pickNext(at('a3'), others('a3'), 'right')).toBeUndefined();
    expect(pickNext(at('a1'), others('a1'), 'up')).toBeUndefined();
  });
});

describe('pickFirst', () => {
  it('starts at the top-left stop', () => {
    expect(pickFirst([...grid].reverse())).toBe('a1');
  });
});
