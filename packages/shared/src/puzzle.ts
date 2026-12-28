/** Cooperative swap-puzzle logic shared by server and client. */

export interface PuzzleTileState {
  tileId: number; // correct target index 0..(size*size-1)
  position: number; // current slot 0..(size*size-1)
  lockedBy: string | null;
  lockedAt: number | null;
}

export function createSolvedTiles(size: 3 | 4 | 5): PuzzleTileState[] {
  const total = size * size;
  const tiles: PuzzleTileState[] = [];
  for (let i = 0; i < total; i++) {
    tiles.push({ tileId: i, position: i, lockedBy: null, lockedAt: null });
  }
  return tiles;
}

/** Creates a shuffled, guaranteed-unsolved board (swap puzzles are always solvable). */
export function shufflePuzzleTiles(size: 3 | 4 | 5, randomFn: () => number = Math.random): PuzzleTileState[] {
  const total = size * size;
  const positions = Array.from({ length: total }, (_, i) => i);
  for (let i = positions.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    const tmp = positions[i]!;
    positions[i] = positions[j]!;
    positions[j] = tmp;
  }
  // Ensure at least two tiles are out of place
  const alreadySolved = positions.every((pos, idx) => pos === idx);
  if (alreadySolved && positions.length >= 2) {
    const tmp = positions[0]!;
    positions[0] = positions[1]!;
    positions[1] = tmp;
  }
  return positions.map((position, tileId) => ({
    tileId,
    position,
    lockedBy: null,
    lockedAt: null,
  }));
}

export function isPuzzleSolved(tiles: PuzzleTileState[]): boolean {
  if (tiles.length === 0) return false;
  return tiles.every((t) => t.tileId === t.position);
}

export function puzzleProgress(tiles: PuzzleTileState[]): { correct: number; total: number; percent: number } {
  const total = tiles.length;
  const correct = tiles.filter((t) => t.tileId === t.position).length;
  return {
    correct,
    total,
    percent: total === 0 ? 0 : Math.round((correct / total) * 100),
  };
}

export function swapPuzzlePositions(
  tiles: PuzzleTileState[],
  tileIdA: number,
  tileIdB: number,
  actorId: string,
  nowMs: number,
  lockTtlMs = 5000,
): { ok: true; tiles: PuzzleTileState[]; swapped: boolean } | { ok: false; reason: 'NOT_FOUND' | 'LOCKED_BY_PARTNER' } {
  const a = tiles.find((t) => t.tileId === tileIdA);
  const b = tiles.find((t) => t.tileId === tileIdB);
  if (!a || !b) return { ok: false, reason: 'NOT_FOUND' };
  if (tileIdA === tileIdB) return { ok: true, tiles, swapped: false };

  const isLockedByOther = (tile: PuzzleTileState) =>
    tile.lockedBy !== null &&
    tile.lockedBy !== actorId &&
    tile.lockedAt !== null &&
    nowMs - tile.lockedAt < lockTtlMs;

  if (isLockedByOther(a) || isLockedByOther(b)) {
    return { ok: false, reason: 'LOCKED_BY_PARTNER' };
  }

  const next = tiles.map((tile) => {
    if (tile.tileId === tileIdA) return { ...tile, position: b.position, lockedBy: null, lockedAt: null };
    if (tile.tileId === tileIdB) return { ...tile, position: a.position, lockedBy: null, lockedAt: null };
    return tile;
  });
  return { ok: true, tiles: next, swapped: true };
}
