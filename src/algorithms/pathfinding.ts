import {
  AlgorithmId,
  CellData,
  Coord,
  HeuristicId,
  NodeMetrics,
  SearchTrace,
  coordKey,
} from '../types';

class MinHeap<T> {
  private data: T[] = [];
  private readonly compare: (a: T, b: T) => number;

  constructor(compare: (a: T, b: T) => number) {
    this.compare = compare;
  }

  get size(): number {
    return this.data.length;
  }

  push(item: T): void {
    this.data.push(item);
    this.bubbleUp(this.data.length - 1);
  }

  pop(): T | undefined {
    if (this.data.length === 0) return undefined;
    const top = this.data[0];
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(index: number): void {
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.compare(this.data[index], this.data[parent]) < 0) {
        [this.data[index], this.data[parent]] = [this.data[parent], this.data[index]];
        index = parent;
      } else {
        break;
      }
    }
  }

  private sinkDown(index: number): void {
    const length = this.data.length;
    while (true) {
      const left = index * 2 + 1;
      const right = index * 2 + 2;
      let smallest = index;

      if (left < length && this.compare(this.data[left], this.data[smallest]) < 0) {
        smallest = left;
      }
      if (right < length && this.compare(this.data[right], this.data[smallest]) < 0) {
        smallest = right;
      }
      if (smallest !== index) {
        [this.data[index], this.data[smallest]] = [this.data[smallest], this.data[index]];
        index = smallest;
      } else {
        break;
      }
    }
  }
}

function computeHeuristic(a: Coord, b: Coord, heuristic: HeuristicId): number {
  const dr = Math.abs(a.row - b.row);
  const dc = Math.abs(a.col - b.col);
  switch (heuristic) {
    case 'manhattan':
      return dr + dc;
    case 'euclidean':
      return Math.hypot(dr, dc);
    case 'octile':
      return Math.max(dr, dc) + (Math.SQRT2 - 1) * Math.min(dr, dc);
  }
}

const ORTHOGONAL_DIRS: ReadonlyArray<[number, number]> = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];

const DIAGONAL_DIRS: ReadonlyArray<[number, number]> = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 1],
  [1, 1],
  [1, -1],
  [-1, -1],
];

function getNeighbors(
  grid: CellData[][],
  node: Coord,
  allowDiagonal: boolean
): Array<{ coord: Coord; isDiagonal: boolean }> {
  const rows = grid.length;
  const cols = grid[0].length;
  const dirs = allowDiagonal ? DIAGONAL_DIRS : ORTHOGONAL_DIRS;
  const result: Array<{ coord: Coord; isDiagonal: boolean }> = [];

  for (const [dr, dc] of dirs) {
    const nr = node.row + dr;
    const nc = node.col + dc;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
    if (grid[nr][nc].isWall) continue;

    const isDiagonal = dr !== 0 && dc !== 0;
    // Prevent diagonal corner cutting through two adjacent orthogonal walls
    if (isDiagonal && (grid[node.row + dr][node.col].isWall || grid[node.row][node.col + dc].isWall)) {
      continue;
    }
    result.push({ coord: { row: nr, col: nc }, isDiagonal });
  }

  return result;
}

function reconstructPath(
  cameFrom: Map<string, Coord>,
  start: Coord,
  target: Coord,
  grid: CellData[][],
  respectWeights: boolean
): { path: Coord[]; pathCost: number; terrainAdjustedCost: number } {
  const startKey = coordKey(start.row, start.col);
  const targetKey = coordKey(target.row, target.col);

  if (startKey === targetKey) {
    return { path: [start], pathCost: 0, terrainAdjustedCost: 0 };
  }
  if (!cameFrom.has(targetKey)) {
    return { path: [], pathCost: 0, terrainAdjustedCost: 0 };
  }

  const path: Coord[] = [];
  let current: Coord | undefined = target;
  let totalCost = 0;
  let terrainAdjustedCost = 0;

  while (current) {
    path.push(current);
    const key = coordKey(current.row, current.col);
    if (key === startKey) break;
    const prev = cameFrom.get(key);
    if (!prev) break;

    const isDiag = prev.row !== current.row && prev.col !== current.col;
    const stepBase = isDiag ? Math.SQRT2 : 1;
    const cellWeight = grid[current.row][current.col].weight;
    totalCost += stepBase * (respectWeights ? cellWeight : 1);
    terrainAdjustedCost += stepBase * cellWeight;
    current = prev;
  }

  path.reverse();
  return { path, pathCost: totalCost, terrainAdjustedCost };
}

export function runPathfinding(
  grid: CellData[][],
  start: Coord,
  target: Coord,
  algorithm: AlgorithmId,
  heuristic: HeuristicId,
  allowDiagonal: boolean
): SearchTrace {
  const startKey = coordKey(start.row, start.col);
  const targetKey = coordKey(target.row, target.col);

  const exploreOrder: string[] = [];
  const visitedAtStep = new Map<string, number>();
  const frontierAtStep = new Map<string, number>();
  const frontierCounts: number[] = [];
  const nodeMetrics = new Map<string, NodeMetrics>();
  const cameFrom = new Map<string, Coord>();
  const closed = new Set<string>();
  const activeFrontier = new Set<string>([startKey]);

  const h0 = algorithm === 'astar' || algorithm === 'greedy' ? computeHeuristic(start, target, heuristic) : 0;
  nodeMetrics.set(startKey, { g: 0, h: h0, f: h0 });
  frontierAtStep.set(startKey, 0);

  let found = false;
  const respectWeights = algorithm === 'astar' || algorithm === 'dijkstra';

  if (algorithm === 'bfs') {
    const queue: Coord[] = [start];
    const seen = new Set<string>([startKey]);
    let head = 0;

    while (head < queue.length) {
      const current = queue[head++];
      const curKey = coordKey(current.row, current.col);
      activeFrontier.delete(curKey);
      closed.add(curKey);

      const step = exploreOrder.length + 1;
      exploreOrder.push(curKey);
      visitedAtStep.set(curKey, step);

      if (curKey === targetKey) {
        frontierCounts.push(activeFrontier.size);
        found = true;
        break;
      }

      const curG = nodeMetrics.get(curKey)?.g ?? 0;

      for (const { coord: next, isDiagonal } of getNeighbors(grid, current, allowDiagonal)) {
        const nextKey = coordKey(next.row, next.col);
        if (seen.has(nextKey)) continue;
        seen.add(nextKey);
        cameFrom.set(nextKey, current);
        const nextG = curG + (isDiagonal ? Math.SQRT2 : 1);
        nodeMetrics.set(nextKey, { g: nextG, h: 0, f: nextG });
        if (!frontierAtStep.has(nextKey)) {
          frontierAtStep.set(nextKey, step);
        }
        activeFrontier.add(nextKey);
        queue.push(next);
      }

      frontierCounts.push(activeFrontier.size);
    }
  } else if (algorithm === 'dfs') {
    // Textbook DFS: a node is marked visited when it is *popped* (entered), not when it is
    // pushed. A node may therefore sit on the stack several times, and the entry pushed
    // last (from the deepest node) wins. The parent is recorded at that moment, so the
    // DFS tree, and the reconstructed path, follow the real depth-first traversal.
    interface DfsEntry {
      coord: Coord;
      parent: Coord | null;
    }
    const stack: DfsEntry[] = [{ coord: start, parent: null }];

    while (stack.length > 0) {
      const { coord: current, parent } = stack.pop()!;
      const curKey = coordKey(current.row, current.col);
      if (closed.has(curKey)) continue; // stale entry: already entered via a deeper route

      if (parent) {
        cameFrom.set(curKey, parent);
        const isDiagonal = parent.row !== current.row && parent.col !== current.col;
        const g =
          (nodeMetrics.get(coordKey(parent.row, parent.col))?.g ?? 0) +
          (isDiagonal ? Math.SQRT2 : 1);
        nodeMetrics.set(curKey, { g, h: 0, f: g });
      }

      activeFrontier.delete(curKey);
      closed.add(curKey);

      const step = exploreOrder.length + 1;
      exploreOrder.push(curKey);
      visitedAtStep.set(curKey, step);

      if (curKey === targetKey) {
        frontierCounts.push(activeFrontier.size);
        found = true;
        break;
      }

      const curG = nodeMetrics.get(curKey)?.g ?? 0;
      const neighbors = getNeighbors(grid, current, allowDiagonal);
      // Push in reverse so the first neighbour (up, right, down, left) is explored first
      for (let i = neighbors.length - 1; i >= 0; i--) {
        const { coord: next, isDiagonal } = neighbors[i];
        const nextKey = coordKey(next.row, next.col);
        if (closed.has(nextKey)) continue;
        if (!frontierAtStep.has(nextKey)) {
          // First discovery: show it on the frontier with a provisional cost. The cost is
          // replaced with the real one when the node is entered.
          frontierAtStep.set(nextKey, step);
          const provisionalG = curG + (isDiagonal ? Math.SQRT2 : 1);
          nodeMetrics.set(nextKey, { g: provisionalG, h: 0, f: provisionalG });
        }
        activeFrontier.add(nextKey);
        stack.push({ coord: next, parent: current });
      }

      frontierCounts.push(activeFrontier.size);
    }
  } else {
    // Priority queue search: A*, Dijkstra, or Greedy Best-First
    interface HeapEntry {
      coord: Coord;
      priority: number;
      tieBreaker: number;
      order: number;
    }

    let pushCounter = 0;
    const heap = new MinHeap<HeapEntry>((a, b) => {
      if (Math.abs(a.priority - b.priority) > 1e-9) return a.priority - b.priority;
      if (Math.abs(a.tieBreaker - b.tieBreaker) > 1e-9) return a.tieBreaker - b.tieBreaker;
      return a.order - b.order;
    });

    const gScore = new Map<string, number>([[startKey, 0]]);
    heap.push({ coord: start, priority: h0, tieBreaker: h0, order: pushCounter++ });

    while (heap.size > 0) {
      const entry = heap.pop()!;
      const current = entry.coord;
      const curKey = coordKey(current.row, current.col);
      if (closed.has(curKey)) continue;

      activeFrontier.delete(curKey);
      closed.add(curKey);

      const step = exploreOrder.length + 1;
      exploreOrder.push(curKey);
      visitedAtStep.set(curKey, step);

      if (curKey === targetKey) {
        frontierCounts.push(activeFrontier.size);
        found = true;
        break;
      }

      const curG = gScore.get(curKey) ?? 0;

      for (const { coord: next, isDiagonal } of getNeighbors(grid, current, allowDiagonal)) {
        const nextKey = coordKey(next.row, next.col);
        if (closed.has(nextKey)) continue;

        const baseMove = isDiagonal ? Math.SQRT2 : 1;
        const moveCost = respectWeights ? baseMove * grid[next.row][next.col].weight : baseMove;
        const tentativeG = curG + moveCost;

        const prevG = gScore.get(nextKey);
        if (prevG === undefined || tentativeG < prevG - 1e-9) {
          gScore.set(nextKey, tentativeG);
          cameFrom.set(nextKey, current);

          const h =
            algorithm === 'astar' || algorithm === 'greedy'
              ? computeHeuristic(next, target, heuristic)
              : 0;
          const f = algorithm === 'greedy' ? h : tentativeG + h;
          const priority = algorithm === 'dijkstra' ? tentativeG : f;
          const tieBreaker = algorithm === 'astar' ? h : tentativeG;

          nodeMetrics.set(nextKey, { g: tentativeG, h, f: algorithm === 'greedy' ? h : tentativeG + h });
          if (!frontierAtStep.has(nextKey)) {
            frontierAtStep.set(nextKey, step);
          }
          activeFrontier.add(nextKey);
          heap.push({ coord: next, priority, tieBreaker, order: pushCounter++ });
        }
      }

      frontierCounts.push(activeFrontier.size);
    }
  }

  const { path, pathCost, terrainAdjustedCost } = found
    ? reconstructPath(cameFrom, start, target, grid, respectWeights)
    : { path: [], pathCost: 0, terrainAdjustedCost: 0 };

  const pathIndexMap = new Map<string, number>();
  path.forEach((coord, idx) => {
    pathIndexMap.set(coordKey(coord.row, coord.col), idx);
  });

  const totalExploreSteps = exploreOrder.length;
  const totalFrames = totalExploreSteps + path.length;

  return {
    exploreOrder,
    visitedAtStep,
    frontierAtStep,
    frontierCounts,
    nodeMetrics,
    path,
    pathIndexMap,
    pathCost,
    terrainAdjustedCost,
    found,
    totalExploreSteps,
    totalFrames,
  };
}
