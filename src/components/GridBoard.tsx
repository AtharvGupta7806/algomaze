import React, { useEffect, useRef } from 'react';
import { Crosshair, Navigation } from 'lucide-react';
import {
  AlgorithmId,
  BrushTool,
  CellData,
  Coord,
  SearchTrace,
  coordKey,
} from '../types';
import { getCellFromPoint, interpolateCells } from './gridPointer';

interface GridBoardProps {
  grid: CellData[][];
  start: Coord;
  target: Coord;
  trace: SearchTrace | null;
  frame: number;
  brush: BrushTool;
  terrainWeight: number;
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
  terrainWeight,
  algorithm,
  showCosts,
  onPaintCell,
  onMoveEndpoint,
  onHoverCell,
}: GridBoardProps) {
  const dragModeRef = useRef<DragMode>('none');
  const lastCellRef = useRef<Coord | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const isDefaultMode = brush === 'default';

  useEffect(() => {
    if (isDefaultMode) {
      dragModeRef.current = 'none';
      lastCellRef.current = null;
    }
  }, [isDefaultMode, grid]);

  useEffect(() => {
    const handleGlobalPointerEnd = () => {
      dragModeRef.current = 'none';
      lastCellRef.current = null;
    };
    window.addEventListener('pointerup', handleGlobalPointerEnd);
    window.addEventListener('pointercancel', handleGlobalPointerEnd);
    return () => {
      window.removeEventListener('pointerup', handleGlobalPointerEnd);
      window.removeEventListener('pointercancel', handleGlobalPointerEnd);
    };
  }, []);

  const handleCellPointerDown = (row: number, col: number, e: React.PointerEvent) => {
    // In Default mode, disable all grid editing and allow natural page scrolling/panning
    if (isDefaultMode) {
      return;
    }

    e.preventDefault();
    lastCellRef.current = { row, col };

    // Touch and pen pointers are implicitly captured by the cell that received pointerdown,
    // which stops pointerenter firing on other cells. Capture on the grid itself instead and
    // follow the pointer through handleGridPointerMove. Mouse is left alone so leaving the
    // board still ends a drag.
    if (e.pointerType !== 'mouse') {
      try {
        gridRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // Capture can fail for synthetic or already-released pointers; drawing still works
        // while the pointer stays over the same element.
      }
    }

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
      const nextTool: BrushTool = cell.weight === terrainWeight ? 'erase' : 'weight';
      dragModeRef.current = nextTool;
      onPaintCell(row, col, nextTool);
    } else {
      dragModeRef.current = 'erase';
      onPaintCell(row, col, 'erase');
    }
  };

  const handleCellPointerEnter = (row: number, col: number) => {
    onHoverCell({ row, col });
  };

  // Drawing and endpoint dragging follow the pointer by coordinates, so they work for touch
  // (where pointerenter never fires on neighbouring cells) as well as mouse and pen.
  const handleGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDefaultMode) return;

    const mode = dragModeRef.current;
    if (mode === 'none') return;

    const gridEl = gridRef.current;
    if (!gridEl || grid.length === 0) return;

    const cell = getCellFromPoint(
      gridEl.getBoundingClientRect(),
      grid.length,
      grid[0].length,
      e.clientX,
      e.clientY
    );
    if (!cell) {
      // Pointer is outside the grid: forget the last cell so re-entering does not draw a
      // straight line across the board from where the pointer left.
      lastCellRef.current = null;
      return;
    }

    const last = lastCellRef.current;
    if (last && last.row === cell.row && last.col === cell.col) return;
    lastCellRef.current = cell;

    // Mouse hover is handled by each cell's pointerenter; touch and pen never get it.
    if (e.pointerType !== 'mouse') onHoverCell(cell);

    if (mode === 'start' || mode === 'target') {
      onMoveEndpoint(mode, cell.row, cell.col);
      return;
    }

    // Fill any cells skipped between two move events so fast strokes stay continuous.
    const cells = last ? interpolateCells(last, cell) : [cell];
    for (const c of cells) {
      onPaintCell(c.row, c.col, mode);
    }
  };

  const endDrag = () => {
    dragModeRef.current = 'none';
    lastCellRef.current = null;
  };

  const exploreStep = trace ? Math.min(frame, trace.totalExploreSteps) : 0;
  const pathStep = trace && frame > trace.totalExploreSteps ? frame - trace.totalExploreSteps : 0;
  const activeExploreKey =
    trace && frame >= 1 && frame <= trace.totalExploreSteps
      ? trace.exploreOrder[frame - 1]
      : null;

  return (
    <div
      className={`w-full max-w-full bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-2 sm:p-4 select-none transition-colors ${
        isDefaultMode ? 'touch-auto' : 'touch-none'
      }`}
      onPointerUp={endDrag}
      onPointerLeave={() => {
        endDrag();
        onHoverCell(null);
      }}
      onPointerCancel={endDrag}
    >
      <div
        ref={gridRef}
        role="grid"
        aria-label="Interactive pathfinding grid"
        className="pathfinder-grid w-full rounded-md overflow-hidden"
        onPointerMove={handleGridPointerMove}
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

            let cellBg =
              'bg-white hover:bg-slate-50 dark:bg-[#0F172A] dark:hover:bg-slate-800';
            if (isStart) {
              cellBg = 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400';
            } else if (isTarget) {
              cellBg = 'bg-red-600 hover:bg-red-700 dark:bg-rose-500 dark:hover:bg-rose-400';
            } else if (cell.isWall) {
              cellBg = 'bg-slate-800 dark:bg-slate-500';
            } else if (isPath) {
              cellBg = 'bg-indigo-600 dark:bg-indigo-500 animate-path-pop';
            } else if (isCurrent) {
              cellBg = 'bg-sky-500 dark:bg-cyan-400';
            } else if (isVisited) {
              cellBg =
                cell.weight > 1
                  ? 'bg-amber-200/90 dark:bg-amber-700/75 animate-cell-pop'
                  : 'bg-sky-100 dark:bg-sky-900/70 animate-cell-pop';
            } else if (isFrontier) {
              cellBg =
                cell.weight > 1
                  ? 'bg-amber-300/80 dark:bg-amber-600/80'
                  : 'bg-sky-300/85 dark:bg-sky-500/75';
            } else if (cell.weight > 1) {
              cellBg =
                cell.weight >= 15
                  ? 'bg-amber-200 hover:bg-amber-300/80 dark:bg-amber-900/90 dark:hover:bg-amber-800/90'
                  : cell.weight >= 5
                    ? 'bg-amber-100 hover:bg-amber-200/80 dark:bg-amber-950/90 dark:hover:bg-amber-900/85'
                    : 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/70';
            }

            const costValue =
              showCosts && metrics && (isVisited || isFrontier || isPath)
                ? algorithm === 'astar'
                  ? metrics.f
                  : algorithm === 'greedy'
                    ? metrics.h
                    : metrics.g
                : null;

            const cursorClass = isDefaultMode
              ? 'cursor-default'
              : isStart || isTarget
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-crosshair';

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
                          ? `, Weighted terrain cost ${cell.weight}`
                          : ''
                }`}
                onPointerDown={(e) => handleCellPointerDown(cell.row, cell.col, e)}
                onPointerEnter={() => handleCellPointerEnter(cell.row, cell.col)}
                className={`pathfinder-cell relative overflow-hidden flex items-center justify-center transition-colors duration-100 ${cursorClass} ${cellBg}`}
              >
                {isStart && (
                  <Navigation
                    className="w-2 h-2 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4 text-white fill-white rotate-90 shrink-0"
                    aria-hidden="true"
                  />
                )}

                {isTarget && (
                  <Crosshair
                    className="w-2 h-2 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4 text-white shrink-0"
                    aria-hidden="true"
                  />
                )}

                {!isStart && !isTarget && !cell.isWall && isPath && !showCosts && (
                  <span
                    aria-hidden="true"
                    className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-white/90"
                  />
                )}

                {!isStart &&
                  !isTarget &&
                  !cell.isWall &&
                  !isPath &&
                  cell.weight > 1 &&
                  !showCosts && (
                    <span
                      className={`font-mono text-[6px] sm:text-[9px] md:text-[10px] leading-none font-semibold tabular-nums pointer-events-none ${
                        isVisited || isFrontier
                          ? 'text-amber-900 dark:text-amber-100'
                          : 'text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {cell.weight}
                    </span>
                  )}

                {!isStart && !isTarget && !cell.isWall && costValue !== null && (
                  <span
                    className={`font-mono text-[6px] sm:text-[8px] md:text-[9px] leading-none font-medium tabular-nums pointer-events-none ${
                      isPath || isCurrent
                        ? 'text-white'
                        : 'text-slate-700 dark:text-slate-100'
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
