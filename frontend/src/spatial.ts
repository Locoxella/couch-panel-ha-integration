export type Direction = 'up' | 'down' | 'left' | 'right';

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Placed<T> {
  item: T;
  box: Box;
}

const ORTHOGONAL_WEIGHT = 2;
const ALIGNMENT_WEIGHT = 0.05;

function center(box: Box): { x: number; y: number } {
  return { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
}

function rangeGap(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  if (aEnd < bStart) {
    return bStart - aEnd;
  }
  if (bEnd < aStart) {
    return aStart - bEnd;
  }
  return 0;
}

/**
 * Scores a candidate for a directional move. Lower is better; undefined means
 * the candidate does not lie in that direction.
 */
export function directionalScore(from: Box, to: Box, direction: Direction): number | undefined {
  const a = center(from);
  const b = center(to);
  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'right' || direction === 'down' ? 1 : -1;
  const centerDelta = horizontal ? (b.x - a.x) * sign : (b.y - a.y) * sign;
  if (centerDelta <= 1) {
    return undefined;
  }

  const primaryGap = horizontal
    ? Math.max(0, sign > 0 ? to.left - from.right : from.left - to.right)
    : Math.max(0, sign > 0 ? to.top - from.bottom : from.top - to.bottom);
  const orthogonalGap = horizontal
    ? rangeGap(from.top, from.bottom, to.top, to.bottom)
    : rangeGap(from.left, from.right, to.left, to.right);
  const misalignment = horizontal ? Math.abs(b.y - a.y) : Math.abs(b.x - a.x);

  return primaryGap + orthogonalGap * ORTHOGONAL_WEIGHT + misalignment * ALIGNMENT_WEIGHT;
}

export function pickNext<T>(from: Box, candidates: Placed<T>[], direction: Direction): T | undefined {
  let best: T | undefined;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    const score = directionalScore(from, candidate.box, direction);
    if (score !== undefined && score < bestScore) {
      best = candidate.item;
      bestScore = score;
    }
  }
  return best;
}

/** Picks the reading-order first item: the top row, then the leftmost. */
export function pickFirst<T>(candidates: Placed<T>[]): T | undefined {
  const sorted = [...candidates].sort((a, b) => {
    const rowDelta = a.box.top - b.box.top;
    return Math.abs(rowDelta) > 8 ? rowDelta : a.box.left - b.box.left;
  });
  return sorted[0]?.item;
}
