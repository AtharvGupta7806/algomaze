import { useCallback, useEffect, useState } from 'react';
import {
  BrickWall,
  Crosshair,
  Eraser,
  Mountain,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { createEmptyGrid, generateMazePreset } from '../algorithms/mazes';
import { runPathfinding } from '../algorithms/pathfinding';
import { ControlDeck } from './ControlDeck';
import { GridBoard } from './GridBoard';
import { TopBar } from './TopBar';
import {
  ALGORITHM_LIST,
  AlgorithmId,
  BrushTool,
  CellData,
  Coord,
  GRID_COLS,
  GRID_ROWS,
  HeuristicId,
  MazePreset,
  SearchTrace,
  TERRAIN_WEIGHT,
  coordKey,
} from '../types';

const INITIAL_START: Coord = { row: 9, col: 4 };
const INITIAL_TARGET: Coord = { row: 9, col: 30 };

function createStarterGrid(): CellData[][] {
  return generateMazePreset('weighted-canyon', INITIAL_START, INITIAL_TARGET);
}

const MAZE_OPTIONS: ReadonlyArray<{ id: MazePreset; label: string }> = [
  { id: 'weighted-canyon', label: 'Weighted Canyon' },
  { id: 'recursive-division', label: 'Recursive Maze' },
  { id: 'spiral-corridor', label: 'Spiral Corridor' },
  { id: 'random-obstacles', label: 'Random Scatter' },
];

interface PathfinderVisualizerProps {
  initialAlgorithm?: AlgorithmId;
  onBackToWelcome: () => void;
}

export function PathfinderVisualizer({
  initialAlgorithm = 'astar',
  onBackToWelcome,
}: PathfinderVisualizerProps) {
  const [grid, setGrid] = useState<CellData[][]>(() => createStarterGrid());
  const [start, setStart] = useState<Coord>(INITIAL_START);
  const [target, setTarget] = useState<Coord>(INITIAL_TARGET);

  const [algorithm, setAlgorithm] = useState<AlgorithmId>(initialAlgorithm);
  const [heuristic, setHeuristic] = useState<HeuristicId>('manhattan');
  const [allowDiagonal, setAllowDiagonal] = useState<boolean>(false);
  const [showCosts, setShowCosts] = useState<boolean>(false);

  const [brush, setBrush] = useState<BrushTool>('wall');
  const [speed, setSpeed] = useState<number>(6); // 1 (slow) to 10 (fast)

  const [trace, setTrace] = useState<SearchTrace | null>(null);
  const [frame, setFrame] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [hoveredCell, setHoveredCell] = useState<Coord | null>(null);

  const isFinished = trace !== null && frame >= trace.totalFrames;

  // Recompute trace live when algorithm/heuristic/diagonal changes if a trace is already visible
  const recomputeTrace = useCallback(
    (
      nextGrid: CellData[][],
      nextStart: Coord,
      nextTarget: Coord,
      nextAlgo: AlgorithmId,
      nextHeuristic: HeuristicId,
      nextDiag: boolean,
      snapToEnd: boolean
    ) => {
      const nextTrace = runPathfinding(
        nextGrid,
        nextStart,
        nextTarget,
        nextAlgo,
        nextHeuristic,
        nextDiag
      );
      setTrace(nextTrace);
      setFrame(snapToEnd ? nextTrace.totalFrames : 1);
      setIsPlaying(!snapToEnd);
    },
    []
  );

  // Playback loop
  useEffect(() => {
    if (!isPlaying || !trace) return;
    if (frame >= trace.totalFrames) {
      setIsPlaying(false);
      return;
    }

    // Speed 1 = 160ms/step, Speed 10 = 12ms (multiple steps per tick at top speed)
    const delayMs = Math.max(12, Math.round(180 - speed * 17));
    const stride = speed >= 9 ? 4 : speed >= 7 ? 2 : 1;

    const timer = window.setTimeout(() => {
      setFrame((prev) => {
        const next = Math.min(trace.totalFrames, prev + stride);
        if (next >= trace.totalFrames) {
          setIsPlaying(false);
        }
        return next;
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [isPlaying, frame, trace, speed]);

  const handleRunOrPause = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (trace && frame < trace.totalFrames && frame > 0) {
      setIsPlaying(true);
      return;
    }
    recomputeTrace(grid, start, target, algorithm, heuristic, allowDiagonal, false);
  };

  const handleSelectAlgorithm = (nextAlgo: AlgorithmId) => {
    setAlgorithm(nextAlgo);
    if (trace) {
      recomputeTrace(grid, start, target, nextAlgo, heuristic, allowDiagonal, !isPlaying && isFinished);
    }
  };

  const handleChangeHeuristic = (nextHeuristic: HeuristicId) => {
    setHeuristic(nextHeuristic);
    if (trace) {
      recomputeTrace(grid, start, target, algorithm, nextHeuristic, allowDiagonal, !isPlaying && isFinished);
    }
  };

  const handleChangeAllowDiagonal = (nextDiag: boolean) => {
    setAllowDiagonal(nextDiag);
    if (trace) {
      recomputeTrace(grid, start, target, algorithm, heuristic, nextDiag, !isPlaying && isFinished);
    }
  };

  const handleStepForward = () => {
    setIsPlaying(false);
    if (!trace) {
      const nextTrace = runPathfinding(grid, start, target, algorithm, heuristic, allowDiagonal);
      setTrace(nextTrace);
      setFrame(Math.min(1, nextTrace.totalFrames));
      return;
    }
    setFrame((prev) => Math.min(trace.totalFrames, prev + 1));
  };

  const handleStepBack = () => {
    setIsPlaying(false);
    setFrame((prev) => Math.max(0, prev - 1));
  };

  const handleResetPath = () => {
    setIsPlaying(false);
    setTrace(null);
    setFrame(0);
  };

  const handleClearBoard = () => {
    setIsPlaying(false);
    setTrace(null);
    setFrame(0);
    setGrid(createEmptyGrid(GRID_ROWS, GRID_COLS));
  };

  const handleApplyMaze = (preset: MazePreset) => {
    setIsPlaying(false);
    setTrace(null);
    setFrame(0);
    setGrid(generateMazePreset(preset, start, target));
  };

  const handlePaintCell = (row: number, col: number, tool: BrushTool) => {
    if ((row === start.row && col === start.col) || (row === target.row && col === target.col)) {
      return;
    }

    setGrid((prev) => {
      const existing = prev[row][col];
      const nextIsWall = tool === 'wall';
      const nextWeight = tool === 'weight' ? TERRAIN_WEIGHT : 1;
      if (existing.isWall === nextIsWall && existing.weight === nextWeight) {
        return prev;
      }

      const nextGrid = prev.map((r, rIdx) =>
        rIdx === row
          ? r.map((c, cIdx) =>
              cIdx === col ? { ...c, isWall: nextIsWall, weight: nextWeight } : c
            )
          : r
      );

      if (trace && !isPlaying && frame > 0) {
        const nextTrace = runPathfinding(
          nextGrid,
          start,
          target,
          algorithm,
          heuristic,
          allowDiagonal
        );
        setTrace(nextTrace);
        setFrame(nextTrace.totalFrames);
      } else if (isPlaying) {
        setIsPlaying(false);
        setTrace(null);
        setFrame(0);
      }

      return nextGrid;
    });
  };

  const handleMoveEndpoint = (kind: 'start' | 'target', row: number, col: number) => {
    const other = kind === 'start' ? target : start;
    if (row === other.row && col === other.col) return;
    if (grid[row][col].isWall) return;

    const nextStart = kind === 'start' ? { row, col } : start;
    const nextTarget = kind === 'target' ? { row, col } : target;

    if (kind === 'start') setStart(nextStart);
    else setTarget(nextTarget);

    if (trace) {
      const nextTrace = runPathfinding(
        grid,
        nextStart,
        nextTarget,
        algorithm,
        heuristic,
        allowDiagonal
      );
      setTrace(nextTrace);
      setFrame(nextTrace.totalFrames);
      setIsPlaying(false);
    }
  };

  const hoveredData = hoveredCell ? grid[hoveredCell.row][hoveredCell.col] : null;
  const hoveredMetrics =
    hoveredCell && trace ? trace.nodeMetrics.get(coordKey(hoveredCell.row, hoveredCell.col)) : null;

  return (
    <div className="visualizer-enter min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <TopBar
        selectedAlgorithm={algorithm}
        onSelectAlgorithm={handleSelectAlgorithm}
        isPlaying={isPlaying}
        isFinished={isFinished}
        onPrimaryAction={handleRunOrPause}
        onBackToWelcome={onBackToWelcome}
      />

      <main id="stage" className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Mobile algorithm selector */}
        <div className="md:hidden mb-4 flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {ALGORITHM_LIST.map((algo) => (
            <button
              key={algo.id}
              type="button"
              onClick={() => handleSelectAlgorithm(algo.id)}
              className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                algorithm === algo.id
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              {algo.shortLabel}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
          {/* Left Stage: Interactive Pathfinding Workspace */}
          <div className="flex flex-col gap-4 min-w-0">
            {/* Stage Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Drawing Brush Segmented Control */}
              <div
                role="group"
                aria-label="Grid drawing tool"
                className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
              >
                <button
                  type="button"
                  onClick={() => setBrush('wall')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    brush === 'wall'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BrickWall className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Wall</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrush('weight')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    brush === 'weight'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Mountain className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  <span>Terrain (5×)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrush('erase')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    brush === 'erase'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Erase</span>
                </button>
              </div>

              {/* Maze Presets & Board Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor="maze-preset-select">
                  Generate maze pattern
                </label>
                <select
                  id="maze-preset-select"
                  defaultValue=""
                  onChange={(e) => {
                    const val = e.target.value as MazePreset | '';
                    if (val) {
                      handleApplyMaze(val);
                      e.target.value = '';
                    }
                  }}
                  className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-indigo-600 cursor-pointer"
                >
                  <option value="" disabled>
                    Load Pattern...
                  </option>
                  {MAZE_OPTIONS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleResetPath}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear Path</span>
                </button>

                <button
                  type="button"
                  onClick={handleClearBoard}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear Grid</span>
                </button>
              </div>
            </div>

            {/* Interactive Grid Canvas */}
            <GridBoard
              grid={grid}
              start={start}
              target={target}
              trace={trace}
              frame={frame}
              brush={brush}
              algorithm={algorithm}
              showCosts={showCosts}
              onPaintCell={handlePaintCell}
              onMoveEndpoint={handleMoveEndpoint}
              onHoverCell={setHoveredCell}
            />

            {/* Playback & Step Scrubber Bar */}
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleStepBack}
                  disabled={frame <= 0}
                  aria-label="Step backward"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <SkipBack className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleRunOrPause}
                  aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer transition-colors"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Play className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleStepForward}
                  disabled={trace !== null && frame >= trace.totalFrames}
                  aria-label="Step forward"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <SkipForward className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Timeline Scrubber */}
              <div className="flex-1 min-w-[180px] flex items-center gap-3">
                <label
                  htmlFor="step-scrubber"
                  className="text-xs font-medium text-slate-600 whitespace-nowrap"
                >
                  Step
                </label>
                <input
                  id="step-scrubber"
                  type="range"
                  min={0}
                  max={trace ? trace.totalFrames : 0}
                  value={frame}
                  disabled={!trace}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setFrame(Number(e.target.value));
                  }}
                  className="flex-1 accent-indigo-600 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                />
                <span className="font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap min-w-[68px] text-right">
                  {frame} / {trace ? trace.totalFrames : 0}
                </span>
              </div>

              {/* Speed Slider */}
              <div className="flex items-center gap-2.5">
                <label
                  htmlFor="speed-slider"
                  className="text-xs font-medium text-slate-600 whitespace-nowrap"
                >
                  Speed: <span className="font-mono tabular-nums text-slate-900">{speed}×</span>
                </label>
                <input
                  id="speed-slider"
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="w-24 accent-indigo-600 cursor-pointer"
                />
              </div>
            </div>

            {/* Dual-Coded Legend & Live Cell Inspector */}
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-emerald-600 inline-flex items-center justify-center">
                    <Navigation className="w-2.5 h-2.5 text-white fill-white rotate-90" aria-hidden="true" />
                  </span>
                  <span>Start (drag)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-red-600 inline-flex items-center justify-center">
                    <Crosshair className="w-2.5 h-2.5 text-white" aria-hidden="true" />
                  </span>
                  <span>Target (drag)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-slate-800 inline-block" aria-hidden="true" />
                  <span>Wall</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-amber-50 border border-amber-300 inline-flex items-center justify-center">
                    <Mountain className="w-2.5 h-2.5 text-amber-700" aria-hidden="true" />
                  </span>
                  <span>Terrain 5×</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-sky-300 border border-sky-400 inline-block" aria-hidden="true" />
                  <span>Frontier</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-sky-100 border border-sky-200 inline-block" aria-hidden="true" />
                  <span>Explored</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-indigo-600 inline-flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden="true" />
                  </span>
                  <span>Shortest Path</span>
                </span>
              </div>

              <div className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                {hoveredCell && hoveredData ? (
                  <span>
                    ({hoveredCell.row}, {hoveredCell.col})
                    {' · '}
                    {hoveredData.isWall
                      ? 'Wall'
                      : hoveredData.weight > 1
                        ? `Weight ${hoveredData.weight}`
                        : 'Weight 1'}
                    {hoveredMetrics
                      ? ` · g=${hoveredMetrics.g.toFixed(1)} · h=${hoveredMetrics.h.toFixed(1)} · f=${hoveredMetrics.f.toFixed(1)}`
                      : ''}
                  </span>
                ) : (
                  <span>Click or drag cells to draw · Drag Start or Target to move</span>
                )}
              </div>
            </div>
          </div>

          {/* Right Stage: Control & Concept Deck */}
          <ControlDeck
            algorithm={algorithm}
            heuristic={heuristic}
            onChangeHeuristic={handleChangeHeuristic}
            allowDiagonal={allowDiagonal}
            onChangeAllowDiagonal={handleChangeAllowDiagonal}
            showCosts={showCosts}
            onChangeShowCosts={setShowCosts}
            trace={trace}
            frame={frame}
            isPlaying={isPlaying}
          />
        </div>
      </main>
    </div>
  );
}
