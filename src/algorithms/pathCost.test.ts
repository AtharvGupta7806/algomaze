import { describe, expect, it } from 'vitest';
import { runPathfinding } from './pathfinding';
import { AlgorithmId, CellData, Coord, coordKey } from '../types';

function createGrid(rows: number, cols: number): CellData[][] {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => ({
      row,
      col,
      isWall: false,
      weight: 1,
    }))
  );
}

/** Reference calculator matching Dijkstra's edge-cost convention (destination weight * step length). */
function expectedDijkstraCost(grid: CellData[][], path: Coord[], weighted: boolean): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const prev = path[i - 1];
    const curr = path[i];
    const isDiagonal = prev.row !== curr.row && prev.col !== curr.col;
    const base = isDiagonal ? Math.SQRT2 : 1;
    const weight = weighted ? grid[curr.row][curr.col].weight : 1;
    total += base * weight;
  }
  return total;
}

const VISIBLE_ALGORITHMS: ReadonlyArray<AlgorithmId> = ['bfs', 'dfs', 'dijkstra'];

describe('Path cost and terrain-adjusted cost calculations', () => {
  it('computes identical unweighted and terrain-adjusted costs on 4-directional unweighted grids', () => {
    const grid = createGrid(5, 6);
    grid[1][2].isWall = true;
    grid[2][2].isWall = true;
    const start = { row: 2, col: 0 };
    const target = { row: 2, col: 5 };

    for (const algo of VISIBLE_ALGORITHMS) {
      const trace = runPathfinding(grid, start, target, algo, 'manhattan', false);
      expect(trace.found).toBe(true);
      expect(trace.pathCost).toBe(trace.path.length - 1);
      expect(trace.terrainAdjustedCost).toBe(trace.pathCost);
    }
  });

  it('computes terrain-adjusted cost for 4-directional weighted paths using Dijkstra conventions', () => {
    // Single forced corridor: S -> (0,1)[w=5] -> (0,2)[w=3] -> (0,3)[w=1] -> T[w=7]
    const grid = createGrid(1, 5);
    grid[0][0].weight = 9; // Start cell weight is never charged on entry
    grid[0][1].weight = 5;
    grid[0][2].weight = 3;
    grid[0][4].weight = 7;

    const start = { row: 0, col: 0 };
    const target = { row: 0, col: 4 };

    const dijkstra = runPathfinding(grid, start, target, 'dijkstra', 'manhattan', false);
    expect(dijkstra.found).toBe(true);
    expect(dijkstra.pathCost).toBe(5 + 3 + 1 + 7);
    expect(dijkstra.terrainAdjustedCost).toBe(dijkstra.pathCost);

    for (const algo of ['bfs', 'dfs'] as const) {
      const trace = runPathfinding(grid, start, target, algo, 'manhattan', false);
      expect(trace.found).toBe(true);
      expect(trace.pathCost).toBe(4);
      expect(trace.terrainAdjustedCost).toBe(dijkstra.pathCost);
      expect(trace.nodeMetrics.get(coordKey(target.row, target.col))?.g).toBe(4);
    }
  });

  it('keeps BFS/DFS traversal unchanged when weighted terrain offers a cheaper detour', () => {
    const grid = createGrid(3, 5);
    // Direct middle row has heavy terrain; top row is open weight-1 detour
    grid[1][1].weight = 5;
    grid[1][2].weight = 5;
    grid[1][3].weight = 5;
    grid[2][0].isWall = true;
    grid[2][1].isWall = true;
    grid[2][2].isWall = true;
    grid[2][3].isWall = true;
    grid[2][4].isWall = true;

    const start = { row: 1, col: 0 };
    const target = { row: 1, col: 4 };

    const bfs = runPathfinding(grid, start, target, 'bfs', 'manhattan', false);
    const dijkstra = runPathfinding(grid, start, target, 'dijkstra', 'manhattan', false);

    // BFS ignores weights and walks straight across the 5x terrain (4 steps, terrain cost 16)
    expect(bfs.pathCost).toBe(4);
    expect(bfs.terrainAdjustedCost).toBe(5 + 5 + 5 + 1);
    expect(bfs.terrainAdjustedCost).toBeGreaterThan(dijkstra.pathCost);

    // Dijkstra detours via row 0 (6 steps, total cost 6)
    expect(dijkstra.pathCost).toBe(6);
    expect(dijkstra.terrainAdjustedCost).toBe(6);
  });

  it('computes 8-way diagonal costs accurately without weighted terrain', () => {
    const grid = createGrid(4, 4);
    const start = { row: 0, col: 0 };
    const target = { row: 3, col: 2 };

    for (const algo of VISIBLE_ALGORITHMS) {
      const trace = runPathfinding(grid, start, target, algo, 'manhattan', true);
      expect(trace.found).toBe(true);
      const expectedUnweighted = expectedDijkstraCost(grid, trace.path, false);
      expect(trace.pathCost).toBeCloseTo(expectedUnweighted, 9);
      expect(trace.terrainAdjustedCost).toBeCloseTo(expectedUnweighted, 9);
    }
  });

  it('computes 8-way diagonal weighted terrain cost identically to Dijkstra convention', () => {
    // Forced diagonal corridor with open flanking cells (required to allow diagonal moves
    // without corner cutting) and high flanking weights so Dijkstra also chooses the diagonal.
    const corridor = createGrid(4, 4);
    corridor[0][0].weight = 10; // start weight must not count
    corridor[1][1].weight = 5;
    corridor[2][2].weight = 4;
    // Block orthogonal shortcuts around (2,2) while leaving (0,1),(1,0),(1,2),(2,1) open for diagonal legality
    corridor[0][2].isWall = true;
    corridor[2][0].isWall = true;
    corridor[3][1].isWall = true;
    corridor[1][3].isWall = true;
    corridor[3][2].isWall = true;
    corridor[2][3].isWall = true;
    // Also make (0,1), (1,0), (1,2), (2,1) very heavy so Dijkstra also prefers the diagonal (1,1)->(2,2)
    corridor[0][1].weight = 50;
    corridor[1][0].weight = 50;
    corridor[1][2].weight = 50;
    corridor[2][1].weight = 50;

    const start = { row: 0, col: 0 };
    const target = { row: 2, col: 2 };

    const dijkstra = runPathfinding(corridor, start, target, 'dijkstra', 'manhattan', true);
    expect(dijkstra.path).toEqual([
      { row: 0, col: 0 },
      { row: 1, col: 1 },
      { row: 2, col: 2 },
    ]);
    expect(dijkstra.pathCost).toBeCloseTo(9 * Math.SQRT2, 9);
    expect(dijkstra.terrainAdjustedCost).toBeCloseTo(9 * Math.SQRT2, 9);

    for (const algo of ['bfs', 'dfs'] as const) {
      const trace = runPathfinding(corridor, start, target, algo, 'manhattan', true);
      expect(trace.found).toBe(true);
      expect(trace.pathCost).toBeCloseTo(expectedDijkstraCost(corridor, trace.path, false), 9);
      expect(trace.terrainAdjustedCost).toBeCloseTo(
        expectedDijkstraCost(corridor, trace.path, true),
        9
      );
    }

    const bfs = runPathfinding(corridor, start, target, 'bfs', 'manhattan', true);
    expect(bfs.pathCost).toBeCloseTo(2 * Math.SQRT2, 9);
    expect(bfs.terrainAdjustedCost).toBeCloseTo(9 * Math.SQRT2, 9);
  });

  it('returns zero for both pathCost and terrainAdjustedCost when start equals target', () => {
    const grid = createGrid(3, 3);
    grid[1][1].weight = 5;
    const here = { row: 1, col: 1 };

    for (const allowDiagonal of [false, true]) {
      for (const algo of VISIBLE_ALGORITHMS) {
        const trace = runPathfinding(grid, here, here, algo, 'manhattan', allowDiagonal);
        expect(trace.found).toBe(true);
        expect(trace.path).toEqual([here]);
        expect(trace.pathCost).toBe(0);
        expect(trace.terrainAdjustedCost).toBe(0);
      }
    }
  });

  it('returns zero costs when target is unreachable', () => {
    const grid = createGrid(3, 3);
    grid[0][1].isWall = true;
    grid[1][1].isWall = true;
    grid[2][1].isWall = true;

    for (const algo of VISIBLE_ALGORITHMS) {
      const trace = runPathfinding(grid, { row: 1, col: 0 }, { row: 1, col: 2 }, algo, 'manhattan', false);
      expect(trace.found).toBe(false);
      expect(trace.path).toEqual([]);
      expect(trace.pathCost).toBe(0);
      expect(trace.terrainAdjustedCost).toBe(0);
    }
  });
});
