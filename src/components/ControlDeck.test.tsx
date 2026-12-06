// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runPathfinding } from '../algorithms/pathfinding';
import { AlgorithmId, CellData } from '../types';
import { ControlDeck } from './ControlDeck';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function createWeightedCorridor(): CellData[][] {
  const grid: CellData[][] = Array.from({ length: 1 }, (_, row) =>
    Array.from({ length: 4 }, (_, col) => ({
      row,
      col,
      isWall: false,
      weight: 1,
    }))
  );
  grid[0][1].weight = 5;
  grid[0][2].weight = 5;
  return grid;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function readTelemetryRows(): Array<{ label: string; value: string }> {
  const rows = [...container.querySelectorAll('dl > div')];
  return rows.map((row) => ({
    label: row.querySelector('dt')?.textContent?.trim() ?? '',
    value: row.querySelector('dd')?.textContent?.trim() ?? '',
  }));
}

function renderDeck(algorithm: AlgorithmId, grid: CellData[][], finish = true) {
  const trace = runPathfinding(
    grid,
    { row: 0, col: 0 },
    { row: 0, col: grid[0].length - 1 },
    algorithm,
    'manhattan',
    false
  );
  act(() => {
    root.render(
      <ControlDeck
        algorithm={algorithm}
        allowDiagonal={false}
        onChangeAllowDiagonal={() => {}}
        showCosts={false}
        onChangeShowCosts={() => {}}
        trace={trace}
        frame={finish ? trace.totalFrames : 1}
        isPlaying={false}
      />
    );
  });
}

describe('ControlDeck path cost telemetry', () => {
  it('displays Geometric Path Distance and Terrain-Adjusted Cost for BFS and DFS', () => {
    const grid = createWeightedCorridor();

    for (const algo of ['bfs', 'dfs'] as const) {
      renderDeck(algo, grid, true);
      const rows = readTelemetryRows();
      const labels = rows.map((r) => r.label);

      expect(labels).toContain('Geometric Path Distance');
      expect(labels).toContain('Terrain-Adjusted Cost');
      expect(labels).not.toContain('Total Path Cost');

      expect(rows.find((r) => r.label === 'Geometric Path Distance')?.value).toBe('3');
      expect(rows.find((r) => r.label === 'Terrain-Adjusted Cost')?.value).toBe('11');
    }
  });

  it('retains Total Path Cost only for Dijkstra', () => {
    const grid = createWeightedCorridor();
    renderDeck('dijkstra', grid, true);
    const rows = readTelemetryRows();
    const labels = rows.map((r) => r.label);

    expect(labels).toContain('Total Path Cost');
    expect(labels).not.toContain('Geometric Path Distance');
    expect(labels).not.toContain('Terrain-Adjusted Cost');
    expect(rows.find((r) => r.label === 'Total Path Cost')?.value).toBe('11');
  });

  it('shows placeholder dashes before path completion and Unreachable when no path exists', () => {
    const grid = createWeightedCorridor();
    renderDeck('bfs', grid, false);
    let rows = readTelemetryRows();
    expect(rows.find((r) => r.label === 'Geometric Path Distance')?.value).toBe('—');
    expect(rows.find((r) => r.label === 'Terrain-Adjusted Cost')?.value).toBe('—');

    grid[0][1].isWall = true;
    renderDeck('bfs', grid, true);
    rows = readTelemetryRows();
    expect(rows.find((r) => r.label === 'Geometric Path Distance')?.value).toBe('Unreachable');
    expect(rows.find((r) => r.label === 'Terrain-Adjusted Cost')?.value).toBe('Unreachable');
  });
});
