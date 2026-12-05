import React, { useRef } from 'react';
import { Crosshair, Mountain, Navigation } from 'lucide-react';
import {
  AlgorithmId,
  BrushTool,
  CellData,
  Coord,
  SearchTrace,
  coordKey,
} from '../types';

interface GridBoardProps {
  grid: CellData[][];
  start: Coord;
  target: Coord;
  trace: SearchTrace | null;
  frame: number;
  brush: BrushTool;
  algorithm: AlgorithmId;
  showCosts: boolean;
  onPaintCell: (row: number, col: number, tool: BrushTool) => void;
  onMoveEndpoint: (kind: 'start' | 'target', row: number, col: number) => void;
  onHoverCell: (coord: Coord | null) => void;
}

type DragMode = 'none' | 'start' | 'target' | 'wall' | 'weight' | 'erase';

function formatCompactCost(value: number): string {
  if (Math.abs(value - Math.round(value)) < 0.05) {
    return String(Math.round(value));
  }
  return value.toFixed(1);
}

export function GridBoard({
  grid,
  start,
  target,
  trace,
  frame,
  brush,
  algorithm,
  showCosts,
  onPaintCell,
  onMoveEndpoint,
  onHoverCell,
}: GridBoardProps) {
  const dragModeRef = useRef<DragMode>('none');
  const lastCellRef = useRef<string>('');

  const handleCellPointerDown = (row: number, col: number, e: React.PointerEvent) => {
    e.preventDefault();
    const key = coordKey(row, col);
    lastCellRef.current = key;

    if (row === start.row && col === start.col) {
      dragModeRef.current = 'start';
      return;
    }
    if (row === target.row && col === target.col) {
      dragModeRef.current = 'target';
      return;
    }

    const cell = grid[row][col];
    if (brush === 'wall') {
      const nextTool: BrushTool = cell.isWall ? 'erase' : 'wall';
      dragModeRef.current = nextTool;
      onPaintCell(row, col, nextTool);
    } else if (brush === 'weight') {
      const nextTool: BrushTool = cell.weight > 1 ? 'erase' : 'weight';
      dragModeRef.current = nextTool;
      onPaintCell(row, col, nextTool);
    } else {
      dragModeRef.current = 'erase';
      onPaintCell(row, col, 'erase');
    }
  };

  const handleCellPointerEnter = (row: number, col: number) => {
    onHoverCell({ row, col });
    const mode = dragModeRef.current;
    if (mode === 'none') return;

    const key = coordKey(row, col);
    if (key === lastCellRef.current) return;
    lastCellRef.current = key;

    if (mode === 'start' || mode === 'target') {
      onMoveEndpoint(mode, row, col);
    } else {
      onPaintCell(row, col, mode);
    }
  };

  const endDrag = () => {
    dragModeRef.current = 'none';
    lastCellRef.current = '';
  };

  const exploreStep = trace ? Math.min(frame, trace.totalExploreSteps) : 0;
  const pathStep = trace && frame > trace.totalExploreSteps ? frame - trace.totalExploreSteps : 0;
  const activeExploreKey =
    trace && frame >= 1 && frame <= trace.totalExploreSteps
      ? trace.exploreOrder[frame - 1]
      : null;

  return (
    <div
      className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 select-none touch-none"
      onPointerUp={endDrag}
      onPointerLeave={() => {
        endDrag();
        onHoverCell(null);
      }}
      onPointerCancel={endDrag}
    >
      <div
        role="grid"
        aria-label="Interactive pathfinding grid"
        className="grid grid-cols-[repeat(35,minmax(0,1fr))] border-t border-l border-slate-200 bg-slate-100 rounded-md overflow-hidden"
      >
        {grid.map((rowCells) =>
          rowCells.map((cell) => {
            const key = coordKey(cell.row, cell.col);
            const isStart = cell.row === start.row && cell.col === start.col;
            const isTarget = cell.row === target.row && cell.col === target.col;

            const pathIdx = trace?.pathIndexMap.get(key);
            const isPath = pathIdx !== undefined && pathStep > 0 && pathIdx < pathStep;

            const visitedStep = trace?.visitedAtStep.get(key);
            const isVisited = visitedStep !== undefined && visitedStep <= exploreStep && exploreStep > 0;

            const frontierStep = trace?.frontierAtStep.get(key);
            const isFrontier =
              !isVisited &&
              frontierStep !== undefined &&
              frontierStep <= exploreStep &&
              exploreStep > 0;

            const isCurrent = activeExploreKey === key;
            const metrics = trace?.nodeMetrics.get(key);

            let cellBg = 'bg-white hover:bg-slate-50';
            if (isStart) {
              cellBg = 'bg-emerald-600 hover:bg-emerald-700';
            } else if (isTarget) {
              cellBg = 'bg-red-600 hover:bg-red-700';
            } else if (cell.isWall) {
              cellBg = 'bg-slate-800';
            } else if (isPath) {
              cellBg = 'bg-indigo-600 animate-path-pop';
            } else if (isCurrent) {
              cellBg = 'bg-sky-500';
            } else if (isVisited) {
              cellBg =
                cell.weight > 1
                  ? 'bg-amber-200/90 animate-cell-pop'
                  : 'bg-sky-100 animate-cell-pop';
            } else if (isFrontier) {
              cellBg =
                cell.weight > 1
                  ? 'bg-amber-300/80'
                  : 'bg-sky-300/85';
            } else if (cell.weight > 1) {
              cellBg = 'bg-amber-50 hover:bg-amber-100';
            }

            const costValue =
              showCosts && metrics && (isVisited || isFrontier || isPath)
                ? algorithm === 'astar'
                  ? metrics.f
                  : algorithm === 'greedy'
                    ? metrics.h
                    : metrics.g
                : null;

            return (
              <div
                key={key}
                role="gridcell"
                aria-label={`Row ${cell.row + 1}, Column ${cell.col + 1}${
                  isStart
                    ? ', Start node'
                    : isTarget
                      ? ', Target node'
                      : cell.isWall
                        ? ', Wall'
                        : cell.weight > 1
                          ? ', Weighted terrain cost 5'
                          : ''
                }`}
                onPointerDown={(e) => handleCellPointerDown(cell.row, cell.col, e)}
                onPointerEnter={() => handleCellPointerEnter(cell.row, cell.col)}
                className={`relative aspect-square border-r border-b border-slate-200/80 flex items-center justify-center transition-colors duration-100 ${
                  isStart || isTarget ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
                } ${cellBg}`}
              >
                {isStart && (
                  <Navigation
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white fill-white rotate-90"
                    aria-hidden="true"
                  />
                )}

                {isTarget && (
                  <Crosshair
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white"
                    aria-hidden="true"
                  />
                )}

                {!isStart && !isTarget && !cell.isWall && isPath && !showCosts && (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-white/90"
                  />
                )}

                {!isStart &&
                  !isTarget &&
                  !cell.isWall &&
                  !isPath &&
                  cell.weight > 1 &&
                  !showCosts && (
                    <Mountain
                      className={`w-3 h-3 ${
                        isVisited || isFrontier ? 'text-amber-800/80' : 'text-amber-600/75'
                      }`}
                      aria-hidden="true"
                    />
                  )}

                {!isStart && !isTarget && !cell.isWall && costValue !== null && (
                  <span
                    className={`font-mono text-[8px] sm:text-[9px] leading-none font-medium tabular-nums pointer-events-none ${
                      isPath
                        ? 'text-white'
                        : isCurrent
                          ? 'text-white'
                          : 'text-slate-700'
                    }`}
                  >
                    {formatCompactCost(costValue)}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
