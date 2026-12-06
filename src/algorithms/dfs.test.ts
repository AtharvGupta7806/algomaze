import { describe, expect, it } from 'vitest';
import { runPathfinding } from './pathfinding';
import { CellData, Coord, SearchTrace, coordKey } from '../types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface ParsedMap {
  grid: CellData[][];
  start: Coord;
  target: Coord;
}

/** Build a grid from ASCII rows: '#' wall, '.' open, 'S' start, 'T' target. */
function parseMap(rows: string[]): ParsedMap {
  let start: Coord | null = null;
  let target: Coord | null = null;
  const grid: CellData[][] = rows.map((line, row) =>
    line.split('').map((ch, col) => {
      if (ch === 'S') start = { row, col };
      if (ch === 'T') target = { row, col };
      return { row, col, isWall: ch === '#', weight: 1 };
    })
  );
  if (!start || !target) throw new Error('Map needs both S and T');
  return { grid, start, target };
}

function openGrid(rows: number, cols: number): CellData[][] {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => ({ row, col, isWall: false, weight: 1 }))
  );
}

function dfs(
  grid: CellData[][],
  start: Coord,
  target: Coord,
  allowDiagonal = false
): SearchTrace {
  return runPathfinding(grid, start, target, 'dfs', 'manhattan', allowDiagonal);
}

/** Deterministic PRNG so the fuzz tests are reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomGrid(
  rng: () => number,
  rows: number,
  cols: number,
  wallChance: number,
  start: Coord,
  target: Coord,
  withWeights = false
): CellData[][] {
  const grid = openGrid(rows, cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const isEndpoint =
        (r === start.row && c === start.col) || (r === target.row && c === target.col);
      if (isEndpoint) continue;
      const roll = rng();
      if (roll < wallChance) grid[r][c].isWall = true;
      else if (withWeights && roll < wallChance + 0.15) grid[r][c].weight = 5;
    }
  }
  return grid;
}

// Independent reference implementations (deliberately written differently from
// the production code: recursion instead of an explicit stack).

const ORTHOGONAL: ReadonlyArray<[number, number]> = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];
const WITH_DIAGONALS: ReadonlyArray<[number, number]> = [
  ...ORTHOGONAL,
  [-1, 1],
  [1, 1],
  [1, -1],
  [-1, -1],
];

function neighborsOf(grid: CellData[][], r: number, c: number, diagonal: boolean): Coord[] {
  const out: Coord[] = [];
  for (const [dr, dc] of diagonal ? WITH_DIAGONALS : ORTHOGONAL) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nc < 0 || nr >= grid.length || nc >= grid[0].length) continue;
    if (grid[nr][nc].isWall) continue;
    // No corner cutting: a diagonal move needs both orthogonal neighbours open.
    if (dr !== 0 && dc !== 0 && (grid[r + dr][c].isWall || grid[r][c + dc].isWall)) continue;
    out.push({ row: nr, col: nc });
  }
  return out;
}

/** Textbook recursive DFS: visit on entry, recurse into each unvisited neighbour in order. */
function referenceDfsOrder(
  grid: CellData[][],
  start: Coord,
  target: Coord,
  diagonal: boolean
): string[] {
  const order: string[] = [];
  const visited = new Set<string>();
  let done = false;

  const visit = (r: number, c: number): void => {
    visited.add(coordKey(r, c));
    order.push(coordKey(r, c));
    if (r === target.row && c === target.col) {
      done = true;
      return;
    }
    for (const n of neighborsOf(grid, r, c, diagonal)) {
      if (visited.has(coordKey(n.row, n.col))) continue;
      visit(n.row, n.col);
      if (done) return;
    }
  };

  visit(start.row, start.col);
  return order;
}

function reachableCells(
  grid: CellData[][],
  start: Coord,
  diagonal: boolean
): Set<string> {
  const seen = new Set<string>([coordKey(start.row, start.col)]);
  const queue: Coord[] = [start];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const n of neighborsOf(grid, cur.row, cur.col, diagonal)) {
      const key = coordKey(n.row, n.col);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push(n);
    }
  }
  return seen;
}

/** Path must start at start, end at target, avoid walls and only use legal moves. */
function expectValidPath(
  trace: SearchTrace,
  grid: CellData[][],
  start: Coord,
  target: Coord,
  diagonal: boolean
): void {
  const { path } = trace;
  expect(path.length).toBeGreaterThan(0);
  expect(path[0]).toEqual(start);
  expect(path[path.length - 1]).toEqual(target);
  expect(new Set(path.map((p) => coordKey(p.row, p.col))).size).toBe(path.length);
  for (let i = 0; i < path.length; i++) {
    expect(grid[path[i].row][path[i].col].isWall).toBe(false);
    if (i === 0) continue;
    const prev = path[i - 1];
    const legal = neighborsOf(grid, prev.row, prev.col, diagonal).some(
      (n) => n.row === path[i].row && n.col === path[i].col
    );
    expect(legal).toBe(true);
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('DFS: textbook behaviour', () => {
  it('explores an open 3x3 grid in textbook depth-first order (hand-checked)', () => {
    // Neighbour order is up, right, down, left. From (0,0) DFS runs along the top row,
    // down the right column, back along the bottom row, then snakes through the middle.
    const grid = openGrid(3, 3);
    const start = { row: 0, col: 0 };
    const target = { row: 2, col: 0 };

    const trace = dfs(grid, start, target);

    expect(trace.exploreOrder).toEqual([
      '0,0', '0,1', '0,2', '1,2', '2,2', '2,1', '1,1', '1,0', '2,0',
    ]);
    expect(trace.found).toBe(true);
    // The path is the DFS tree path, not a shortest path: (2,1) -> (2,0) would be shorter.
    expect(trace.path.map((p) => coordKey(p.row, p.col))).toEqual([
      '0,0', '0,1', '0,2', '1,2', '2,2', '2,1', '1,1', '1,0', '2,0',
    ]);
  });

  it('does not stop at a node merely because a sibling already discovered it', () => {
    // Regression for mark-on-push: (2,0) is a neighbour of (2,1), but DFS must first go
    // deeper through (1,1) and (1,0) before it is allowed to come back to (2,0).
    const grid = openGrid(3, 3);
    const trace = dfs(grid, { row: 0, col: 0 }, { row: 2, col: 0 });
    expect(trace.totalExploreSteps).toBe(9);
    expect(trace.path).toHaveLength(9);
  });

  it('matches a recursive textbook DFS on 300 random 4-directional grids', () => {
    const rng = mulberry32(1234);
    const start = { row: 1, col: 1 };
    const target = { row: 7, col: 9 };
    for (let i = 0; i < 300; i++) {
      const grid = randomGrid(rng, 9, 11, 0.28, start, target);
      const trace = dfs(grid, start, target);
      expect(trace.exploreOrder).toEqual(referenceDfsOrder(grid, start, target, false));
    }
  });

  it('matches a recursive textbook DFS on 300 random 8-way grids', () => {
    const rng = mulberry32(5678);
    const start = { row: 1, col: 1 };
    const target = { row: 7, col: 9 };
    for (let i = 0; i < 300; i++) {
      const grid = randomGrid(rng, 9, 11, 0.28, start, target);
      const trace = dfs(grid, start, target, true);
      expect(trace.exploreOrder).toEqual(referenceDfsOrder(grid, start, target, true));
    }
  });
});

describe('DFS: obstacles', () => {
  it('finds a valid path around walls', () => {
    const { grid, start, target } = parseMap([
      'S..#T',
      '.#.#.',
      '.#...',
      '...#.',
    ]);
    const trace = dfs(grid, start, target);

    expect(trace.found).toBe(true);
    expectValidPath(trace, grid, start, target, false);
    expect(trace.exploreOrder).toEqual(referenceDfsOrder(grid, start, target, false));
  });

  it('is forced through the only gap in a wall', () => {
    const { grid, start, target } = parseMap([
      'S.#...',
      '..#.#.',
      '....#T',
      '.##.#.',
    ]);
    const trace = dfs(grid, start, target);

    expect(trace.found).toBe(true);
    expectValidPath(trace, grid, start, target, false);
  });

  it('never enters a wall cell', () => {
    const { grid, start, target } = parseMap([
      'S.#.T',
      '..#..',
      '.....',
    ]);
    const trace = dfs(grid, start, target);
    for (const key of trace.exploreOrder) {
      const [r, c] = key.split(',').map(Number);
      expect(grid[r][c].isWall).toBe(false);
    }
  });

  it('does not allow diagonal corner cutting between two walls', () => {
    const { grid, start, target } = parseMap([
      'S#.',
      '#.T',
      '...',
    ]);
    // With diagonals on, (0,0) -> (1,1) would cut between two walls, so S is sealed in.
    const trace = dfs(grid, start, target, true);
    expect(trace.found).toBe(false);
    expect(trace.exploreOrder).toEqual(['0,0']);
  });

  it('produces valid paths with 8-way movement', () => {
    const { grid, start, target } = parseMap([
      'S....',
      '.###.',
      '.#T#.',
      '.#.#.',
      '.....',
    ]);
    const trace = dfs(grid, start, target, true);
    expect(trace.found).toBe(true);
    expectValidPath(trace, grid, start, target, true);
  });

  it('ignores terrain weights (explore order and path are identical)', () => {
    const rng = mulberry32(99);
    const start = { row: 2, col: 2 };
    const target = { row: 8, col: 10 };
    for (let i = 0; i < 40; i++) {
      const seed = Math.floor(rng() * 1e9);
      const plain = randomGrid(mulberry32(seed), 10, 12, 0.2, start, target, false);
      const weighted = randomGrid(mulberry32(seed), 10, 12, 0.2, start, target, true);
      const a = dfs(plain, start, target);
      const b = dfs(weighted, start, target);
      expect(b.exploreOrder).toEqual(a.exploreOrder);
      expect(b.path).toEqual(a.path);
      expect(b.pathCost).toBe(a.pathCost);
    }
  });

  it('does not mutate the grid it is given', () => {
    const { grid, start, target } = parseMap(['S.#.T', '..#..', '.....']);
    const before = JSON.stringify(grid);
    dfs(grid, start, target);
    expect(JSON.stringify(grid)).toBe(before);
  });
});

describe('DFS: unreachable and degenerate cases', () => {
  it('reports no path when a wall column separates start and target', () => {
    const { grid, start, target } = parseMap([
      'S.#..',
      '.##..',
      '..#.T',
    ]);
    const trace = dfs(grid, start, target);

    expect(trace.found).toBe(false);
    expect(trace.path).toEqual([]);
    expect(trace.pathCost).toBe(0);
    expect(trace.pathIndexMap.size).toBe(0);
    // Every reachable cell on the start side is explored exactly once, nothing else.
    expect([...trace.exploreOrder].sort()).toEqual(['0,0', '0,1', '1,0', '2,0', '2,1']);
    expect(trace.totalExploreSteps).toBe(5);
    expect(trace.totalFrames).toBe(5);
  });

  it('reports no path when the target is fully enclosed', () => {
    const { grid, start, target } = parseMap([
      '.....',
      '.###.',
      '.#T#.',
      '.###.',
      'S....',
    ]);
    for (const diagonal of [false, true]) {
      const trace = dfs(grid, start, target, diagonal);
      expect(trace.found).toBe(false);
      expect(trace.path).toEqual([]);
      expect(trace.exploreOrder).not.toContain(coordKey(target.row, target.col));
    }
  });

  it('reports no path when the start is boxed in', () => {
    const { grid, start, target } = parseMap([
      '#S#..',
      '###..',
      '....T',
    ]);
    const trace = dfs(grid, start, target);
    expect(trace.found).toBe(false);
    expect(trace.exploreOrder).toEqual(['0,1']);
    expect(trace.totalFrames).toBe(1);
  });

  it('handles start equal to target', () => {
    const grid = openGrid(4, 4);
    const here = { row: 2, col: 2 };
    const trace = dfs(grid, here, here);
    expect(trace.found).toBe(true);
    expect(trace.exploreOrder).toEqual(['2,2']);
    expect(trace.path).toEqual([here]);
    expect(trace.pathCost).toBe(0);
  });

  it('handles a 1x1 grid and a single-row corridor', () => {
    const only = { row: 0, col: 0 };
    const same = dfs(openGrid(1, 1), only, only);
    expect(same.found).toBe(true);
    expect(same.exploreOrder).toEqual(['0,0']);

    const corridor = parseMap(['S...T']);
    const trace = dfs(corridor.grid, corridor.start, corridor.target);
    expect(trace.found).toBe(true);
    expect(trace.path).toHaveLength(5);
    expect(trace.pathCost).toBe(4);
  });
});

describe('DFS: path reconstruction and trace invariants', () => {
  it('finds a path exactly when the target is reachable (400 random grids)', () => {
    const rng = mulberry32(2024);
    const start = { row: 0, col: 0 };
    const target = { row: 9, col: 11 };
    for (let i = 0; i < 400; i++) {
      const diagonal = i % 2 === 1;
      const grid = randomGrid(rng, 10, 12, 0.35, start, target);
      const trace = dfs(grid, start, target, diagonal);
      const reachable = reachableCells(grid, start, diagonal).has(
        coordKey(target.row, target.col)
      );

      expect(trace.found).toBe(reachable);
      if (reachable) {
        expectValidPath(trace, grid, start, target, diagonal);
      } else {
        expect(trace.path).toEqual([]);
        expect(trace.pathCost).toBe(0);
        // Unreachable target: DFS must exhaust the whole start-side component.
        expect(trace.totalExploreSteps).toBe(reachableCells(grid, start, diagonal).size);
      }
    }
  });

  it('keeps the trace data the UI relies on internally consistent', () => {
    const rng = mulberry32(777);
    const start = { row: 1, col: 1 };
    const target = { row: 8, col: 10 };
    for (let i = 0; i < 150; i++) {
      const diagonal = i % 3 === 0;
      const grid = randomGrid(rng, 10, 12, 0.25, start, target);
      const trace = dfs(grid, start, target, diagonal);

      // Each cell is explored at most once, and visitedAtStep is 1-based explore order.
      expect(new Set(trace.exploreOrder).size).toBe(trace.exploreOrder.length);
      trace.exploreOrder.forEach((key, idx) => {
        expect(trace.visitedAtStep.get(key)).toBe(idx + 1);
        // A cell is discovered (frontier) no later than the step it is explored.
        const discovered = trace.frontierAtStep.get(key);
        expect(discovered).toBeDefined();
        expect(discovered!).toBeLessThanOrEqual(idx + 1);
        // Every explored cell has g/h/f metrics for the hover inspector and cost overlay.
        expect(trace.nodeMetrics.has(key)).toBe(true);
      });

      expect(trace.frontierCounts).toHaveLength(trace.exploreOrder.length);
      expect(trace.totalFrames).toBe(trace.totalExploreSteps + trace.path.length);
      trace.path.forEach((p, idx) => {
        expect(trace.pathIndexMap.get(coordKey(p.row, p.col))).toBe(idx);
      });

      if (trace.found) {
        const targetKey = coordKey(target.row, target.col);
        expect(trace.exploreOrder[trace.exploreOrder.length - 1]).toBe(targetKey);
        // DFS ignores weights, so g at the target equals the path cost.
        expect(trace.nodeMetrics.get(targetKey)!.g).toBeCloseTo(trace.pathCost, 9);
      }
    }
  });

  it('reports pathCost as step count (4-way) and counts diagonals as sqrt(2)', () => {
    const open = openGrid(3, 3);
    const orth = dfs(open, { row: 0, col: 0 }, { row: 2, col: 0 });
    expect(orth.pathCost).toBe(orth.path.length - 1);

    const diag = dfs(open, { row: 0, col: 0 }, { row: 2, col: 2 }, true);
    expectValidPath(diag, open, { row: 0, col: 0 }, { row: 2, col: 2 }, true);
    let expected = 0;
    for (let i = 1; i < diag.path.length; i++) {
      const a = diag.path[i - 1];
      const b = diag.path[i];
      expected += a.row !== b.row && a.col !== b.col ? Math.SQRT2 : 1;
    }
    expect(diag.pathCost).toBeCloseTo(expected, 9);
  });
});
