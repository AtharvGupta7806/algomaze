export type AlgorithmId = 'astar' | 'dijkstra' | 'greedy' | 'bfs' | 'dfs';

export type HeuristicId = 'manhattan' | 'euclidean' | 'octile';

export type BrushTool = 'default' | 'wall' | 'weight' | 'erase';

export type MazePreset =
  | 'recursive-division'
  | 'spiral-corridor'
  | 'random-obstacles';

export interface Coord {
  row: number;
  col: number;
}

export interface CellData {
  row: number;
  col: number;
  isWall: boolean;
  weight: number; // 1 = normal, 5 = weighted terrain
}

export interface NodeMetrics {
  g: number;
  h: number;
  f: number;
}

export interface SearchTrace {
  exploreOrder: string[];
  visitedAtStep: Map<string, number>;
  frontierAtStep: Map<string, number>;
  frontierCounts: number[];
  nodeMetrics: Map<string, NodeMetrics>;
  path: Coord[];
  pathIndexMap: Map<string, number>;
  pathCost: number;
  found: boolean;
  totalExploreSteps: number;
  totalFrames: number;
}

export interface AlgorithmMeta {
  id: AlgorithmId;
  shortLabel: string;
  name: string;
  formula: string;
  weighted: boolean;
  optimal: string;
  usesHeuristic: boolean;
  complexity: string;
  summary: string;
}

export const GRID_ROWS = 19;
export const GRID_COLS = 35;
export const TERRAIN_WEIGHT = 5;

export const ALGORITHMS: Record<AlgorithmId, AlgorithmMeta> = {
  astar: {
    id: 'astar',
    shortLabel: 'A* Search',
    name: 'A* Search',
    formula: 'f(n) = g(n) + h(n)',
    weighted: true,
    optimal: 'Optimal',
    usesHeuristic: true,
    complexity: 'O((V + E) log V)',
    summary:
      'Balances actual distance traveled from the start with an admissible heuristic estimate to the target, pruning away unpromising branches.',
  },
  dijkstra: {
    id: 'dijkstra',
    shortLabel: 'Dijkstra',
    name: "Dijkstra's Algorithm",
    formula: 'd(v) = min(d(v), d(u) + w(u, v))',
    weighted: true,
    optimal: 'Optimal',
    usesHeuristic: false,
    complexity: 'O((V + E) log V)',
    summary:
      'Expands outward in strict order of lowest cumulative terrain cost, guaranteeing the shortest weighted path without directional bias.',
  },
  greedy: {
    id: 'greedy',
    shortLabel: 'Greedy Best-First',
    name: 'Greedy Best-First Search',
    formula: 'priority(n) = h(n)',
    weighted: false,
    optimal: 'Suboptimal',
    usesHeuristic: true,
    complexity: 'O(V log V)',
    summary:
      'Always expands the frontier node estimated closest to the target. Fast in open space, but easily misled around concave walls or heavy terrain.',
  },
  bfs: {
    id: 'bfs',
    shortLabel: 'Breadth-First',
    name: 'Breadth-First Search',
    formula: 'queue.push(neighbor) if unvisited',
    weighted: false,
    optimal: 'Optimal (unweighted)',
    usesHeuristic: false,
    complexity: 'O(V + E)',
    summary:
      'Explores every reachable cell ring by ring using a FIFO queue. Ignores terrain weights and guarantees the fewest steps on uniform grids.',
  },
  dfs: {
    id: 'dfs',
    shortLabel: 'Depth-First',
    name: 'Depth-First Search',
    formula: 'stack.push(neighbor) if unvisited',
    weighted: false,
    optimal: 'Suboptimal',
    usesHeuristic: false,
    complexity: 'O(V + E)',
    summary:
      'Commits deeply down a single corridor using a LIFO stack before backtracking. Useful for maze traversal, but rarely produces short paths.',
  },
};

export const ALGORITHM_LIST: AlgorithmMeta[] = [
  ALGORITHMS.astar,
  ALGORITHMS.dijkstra,
  ALGORITHMS.greedy,
  ALGORITHMS.bfs,
  ALGORITHMS.dfs,
];

export const VISIBLE_ALGORITHM_LIST: AlgorithmMeta[] = [
  ALGORITHMS.bfs,
  ALGORITHMS.dfs,
  ALGORITHMS.dijkstra,
];

export const DEFAULT_VISIBLE_ALGORITHM: AlgorithmId = 'bfs';

export function coordKey(row: number, col: number): string {
  return `${row},${col}`;
}
