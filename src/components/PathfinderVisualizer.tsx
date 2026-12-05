import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BrickWall,
  Code2,
  Crosshair,
  Eraser,
  Mountain,
  MousePointer2,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { ThemeMode } from '../App';
import { createEmptyGrid, generateMazePreset } from '../algorithms/mazes';
import { runPathfinding } from '../algorithms/pathfinding';
import { AlgorithmNotesModal } from './AlgorithmNotesModal';
import { ControlDeck } from './ControlDeck';
import { GridBoard } from './GridBoard';
import { GuidedTour } from './GuidedTour';
import { TopBar } from './TopBar';
import {
  AlgorithmId,
  BrushTool,
  CellData,
  Coord,
  DEFAULT_VISIBLE_ALGORITHM,
  GRID_COLS,
  GRID_ROWS,
  MazePreset,
  SearchTrace,
  TERRAIN_WEIGHT,
  VISIBLE_ALGORITHM_LIST,
  coordKey,
} from '../types';

const INITIAL_START: Coord = { row: 9, col: 4 };
const INITIAL_TARGET: Coord = { row: 9, col: 30 };

const MIN_SPEED = 1;
const MAX_SPEED = 10;
const MIN_TERRAIN_WEIGHT = 2;
const MAX_TERRAIN_WEIGHT = 999;

const MAZE_OPTIONS: ReadonlyArray<{ id: MazePreset; label: string }> = [
  { id: 'recursive-division', label: 'Recursive Maze' },
  { id: 'spiral-corridor', label: 'Spiral Corridor' },
  { id: 'random-obstacles', label: 'Random Scatter' },
];

interface PathfinderVisualizerProps {
  initialAlgorithm?: AlgorithmId;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToWelcome: () => void;
}

export function PathfinderVisualizer({
  initialAlgorithm = DEFAULT_VISIBLE_ALGORITHM,
  theme,
  onToggleTheme,
  onBackToWelcome,
}: PathfinderVisualizerProps) {
  const [grid, setGrid] = useState<CellData[][]>(() =>
    createEmptyGrid(GRID_ROWS, GRID_COLS)
  );
  // Always holds the newest grid, including edits made earlier in the same event. A single
  // pointer move can paint several cells in a row, and each call has to build on the one
  // before it. All grid changes go through commitGrid so state and ref never diverge.
  const gridRef = useRef<CellData[][]>(grid);
  const commitGrid = (nextGrid: CellData[][]) => {
    gridRef.current = nextGrid;
    setGrid(nextGrid);
  };

  const [start, setStart] = useState<Coord>(INITIAL_START);
  const [target, setTarget] = useState<Coord>(INITIAL_TARGET);

  const [algorithm, setAlgorithm] = useState<AlgorithmId>(initialAlgorithm);
  const [allowDiagonal, setAllowDiagonal] = useState<boolean>(false);
  const [showCosts, setShowCosts] = useState<boolean>(false);

  const [brush, setBrush] = useState<BrushTool>('default');
  const [terrainWeight, setTerrainWeight] = useState<number>(TERRAIN_WEIGHT);
  const [terrainWeightInput, setTerrainWeightInput] = useState<string>(
    String(TERRAIN_WEIGHT)
  );
  const [speed, setSpeed] = useState<number>(6); // 1 (slow) to 10 (fast)
  const [isEditingSpeed, setIsEditingSpeed] = useState<boolean>(false);
  const [speedInput, setSpeedInput] = useState<string>('6');
  const speedInputRef = useRef<HTMLInputElement | null>(null);

  const [trace, setTrace] = useState<SearchTrace | null>(null);
  const [frame, setFrame] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [hoveredCell, setHoveredCell] = useState<Coord | null>(null);
  const [isTourOpen, setIsTourOpen] = useState<boolean>(false);
  const [isNotesOpen, setIsNotesOpen] = useState<boolean>(false);

  const isFinished = trace !== null && frame >= trace.totalFrames;

  useEffect(() => {
    setBrush('default');
  }, [initialAlgorithm]);

  useEffect(() => {
    if (isEditingSpeed && speedInputRef.current) {
      speedInputRef.current.focus();
      speedInputRef.current.select();
    }
  }, [isEditingSpeed]);

  const startEditingSpeed = () => {
    setSpeedInput(String(speed));
    setIsEditingSpeed(true);
  };

  const commitSpeedInput = () => {
    const cleaned = speedInput.replace(/[^\d.-]/g, '').trim();
    const parsed = Number(cleaned);
    if (cleaned !== '' && Number.isFinite(parsed)) {
      const clamped = Math.max(MIN_SPEED, Math.min(MAX_SPEED, Math.round(parsed)));
      setSpeed(clamped);
    }
    setIsEditingSpeed(false);
  };

  const cancelSpeedEdit = () => {
    setSpeedInput(String(speed));
    setIsEditingSpeed(false);
  };

  const handleTerrainWeightChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^\d]/g, '').slice(0, 3);
    setTerrainWeightInput(digitsOnly);
    if (digitsOnly !== '') {
      const parsed = Number(digitsOnly);
      if (Number.isFinite(parsed) && parsed >= MIN_TERRAIN_WEIGHT) {
        setTerrainWeight(Math.min(MAX_TERRAIN_WEIGHT, parsed));
      }
    }
  };

  const commitTerrainWeight = () => {
    const parsed = Number(terrainWeightInput);
    if (terrainWeightInput !== '' && Number.isFinite(parsed)) {
      const clamped = Math.max(
        MIN_TERRAIN_WEIGHT,
        Math.min(MAX_TERRAIN_WEIGHT, Math.round(parsed))
      );
      setTerrainWeight(clamped);
      setTerrainWeightInput(String(clamped));
    } else {
      setTerrainWeightInput(String(terrainWeight));
    }
  };

  // Recompute trace live when algorithm or movement topology changes if a trace is already visible
  const recomputeTrace = useCallback(
    (
      nextGrid: CellData[][],
      nextStart: Coord,
      nextTarget: Coord,
      nextAlgo: AlgorithmId,
      nextDiag: boolean,
      snapToEnd: boolean
    ) => {
      const nextTrace = runPathfinding(
        nextGrid,
        nextStart,
        nextTarget,
        nextAlgo,
        'manhattan',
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

    const delayMs = Math.max(12, Math.round(180 - speed * 17));
    const stride = speed >= 9 ? 4 : speed >= 7 ? 2 : 1;

    // Any change to `frame` re-runs this effect and clears the pending timer, so `frame` is
    // always current when the timer fires. That lets us compute the next frame here instead
    // of inside a setFrame updater, which must stay free of other state updates.
    const timer = window.setTimeout(() => {
      const next = Math.min(trace.totalFrames, frame + stride);
      setFrame(next);
      if (next >= trace.totalFrames) {
        setIsPlaying(false);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [isPlaying, frame, trace, speed]);

  const handleRunOrPause = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    setBrush('default');
    if (trace && frame < trace.totalFrames && frame > 0) {
      setIsPlaying(true);
      return;
    }
    recomputeTrace(grid, start, target, algorithm, allowDiagonal, false);
  };

  const handleSelectAlgorithm = (nextAlgo: AlgorithmId) => {
    setAlgorithm(nextAlgo);
    setBrush('default');
    if (trace) {
      recomputeTrace(grid, start, target, nextAlgo, allowDiagonal, !isPlaying && isFinished);
    }
  };

  const handleChangeAllowDiagonal = (nextDiag: boolean) => {
    setAllowDiagonal(nextDiag);
    if (trace) {
      recomputeTrace(grid, start, target, algorithm, nextDiag, !isPlaying && isFinished);
    }
  };

  const handleStepForward = () => {
    setIsPlaying(false);
    if (!trace) {
      setBrush('default');
      const nextTrace = runPathfinding(grid, start, target, algorithm, 'manhattan', allowDiagonal);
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
    setBrush('default');
  };

  const handleClearBoard = () => {
    setIsPlaying(false);
    setTrace(null);
    setFrame(0);
    setHoveredCell(null);
    setBrush('default');
    commitGrid(createEmptyGrid(GRID_ROWS, GRID_COLS));
  };

  const handleApplyMaze = (preset: MazePreset) => {
    setIsPlaying(false);
    setTrace(null);
    setFrame(0);
    setHoveredCell(null);
    setBrush('default');
    commitGrid(generateMazePreset(preset, start, target, terrainWeight));
  };

  const handlePaintCell = (row: number, col: number, tool: BrushTool) => {
    if (tool === 'default') return;
    if ((row === start.row && col === start.col) || (row === target.row && col === target.col)) {
      return;
    }

    const prev = gridRef.current;
    const existing = prev[row][col];
    const nextIsWall = tool === 'wall';
    const nextWeight = tool === 'weight' ? terrainWeight : 1;
    if (existing.isWall === nextIsWall && existing.weight === nextWeight) {
      return;
    }

    const nextGrid = prev.map((r, rIdx) =>
      rIdx === row
        ? r.map((c, cIdx) =>
            cIdx === col ? { ...c, isWall: nextIsWall, weight: nextWeight } : c
          )
        : r
    );
    commitGrid(nextGrid);

    // Keep any visible result in step with the edited grid. These are ordinary event-handler
    // state updates, not part of a state updater function.
    if (trace && !isPlaying && frame > 0) {
      const nextTrace = runPathfinding(
        nextGrid,
        start,
        target,
        algorithm,
        'manhattan',
        allowDiagonal
      );
      setTrace(nextTrace);
      setFrame(nextTrace.totalFrames);
    } else if (isPlaying) {
      setIsPlaying(false);
      setTrace(null);
      setFrame(0);
    }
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
        'manhattan',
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
    <div className="visualizer-enter visualizer-bg min-h-screen w-full max-w-full overflow-x-clip flex flex-col text-slate-900 dark:text-slate-100 transition-colors">
      <TopBar
        selectedAlgorithm={algorithm}
        onSelectAlgorithm={handleSelectAlgorithm}
        isPlaying={isPlaying}
        isFinished={isFinished}
        onPrimaryAction={handleRunOrPause}
        onBackToWelcome={onBackToWelcome}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onOpenTour={() => setIsTourOpen(true)}
        onOpenNotes={() => setIsNotesOpen(true)}
      />

      <main
        id="stage"
        className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 overflow-x-clip"
      >
        {/* Mobile algorithm selector + Algorithm Notes button beside it */}
        <div className="md:hidden mb-4 flex flex-wrap sm:flex-nowrap items-stretch gap-2">
          <nav
            data-tour="algo-mobile"
            aria-label="Select pathfinding algorithm"
            className="flex-1 min-w-[235px] p-1.5 rounded-xl bg-slate-200/75 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800"
          >
            <div className="grid grid-cols-3 gap-1.5">
              {VISIBLE_ALGORITHM_LIST.map((algo) => {
                const active = algorithm === algo.id;
                return (
                  <button
                    key={algo.id}
                    type="button"
                    onClick={() => handleSelectAlgorithm(algo.id)}
                    className={`min-h-10 px-1.5 py-2 text-[11px] sm:text-xs font-medium rounded-lg whitespace-nowrap transition-colors text-center cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-indigo-600 text-indigo-700 dark:text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800'
                    }`}
                  >
                    {algo.shortLabel}
                  </button>
                );
              })}
            </div>
          </nav>

          <button
            type="button"
            onClick={() => setIsNotesOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-[#FF6B2B] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
          >
            <Code2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Algorithm Notes</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 sm:gap-6 items-start">
          {/* Left Stage: Interactive Pathfinding Workspace */}
          <div className="flex flex-col gap-3.5 sm:gap-4 min-w-0 w-full">
            {/* Stage Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
              {/* Drawing Brush Segmented Control */}
              <div
                data-tour="grid-brushes"
                role="group"
                aria-label="Grid interaction mode"
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/75 dark:bg-[#0B1120] border border-transparent dark:border-slate-800 rounded-lg max-w-full"
              >
                <button
                  type="button"
                  onClick={() => setBrush('default')}
                  title="Default mode: interact or scroll without editing the grid"
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    brush === 'default'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <MousePointer2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Default</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrush('wall')}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    brush === 'wall'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <BrickWall className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Wall</span>
                </button>
                <div
                  className={`inline-flex items-center gap-1 rounded-md transition-colors ${
                    brush === 'weight'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setBrush('weight')}
                    className="inline-flex items-center gap-1.5 pl-2.5 sm:pl-3 pr-1 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer"
                  >
                    <Mountain className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span>Terrain</span>
                  </button>
                  <label className="sr-only" htmlFor="terrain-weight-input">
                    Custom terrain weight (2 to 999)
                  </label>
                  <div className="inline-flex items-center pr-2">
                    <input
                      id="terrain-weight-input"
                      type="text"
                      inputMode="numeric"
                      value={terrainWeightInput}
                      title="Set custom terrain weight (2–999)"
                      aria-label="Custom terrain weight (2 to 999)"
                      onFocus={(e) => {
                        setBrush('weight');
                        e.currentTarget.select();
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setBrush('weight');
                      }}
                      onChange={(e) => handleTerrainWeightChange(e.target.value)}
                      onBlur={commitTerrainWeight}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitTerrainWeight();
                          e.currentTarget.blur();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setTerrainWeightInput(String(terrainWeight));
                          e.currentTarget.blur();
                        }
                      }}
                      className="w-9 px-1 py-0.5 text-center font-mono text-[11px] font-semibold tabular-nums rounded border border-amber-400/60 dark:border-amber-500/50 bg-amber-50/80 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 focus:outline-none focus:border-amber-500"
                    />
                    <span className="ml-0.5 font-mono text-[11px] text-amber-700 dark:text-amber-300 select-none">
                      ×
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBrush('erase')}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    brush === 'erase'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Erase</span>
                </button>
              </div>

              {/* Maze Presets & Board Actions */}
              <div data-tour="board-actions" className="flex flex-wrap items-center gap-2">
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
                  className="h-10 sm:h-9 px-2.5 sm:px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:border-slate-300 dark:hover:border-slate-600 focus-visible:outline-2 focus-visible:outline-indigo-600 cursor-pointer touch-manipulation"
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
                  className="inline-flex items-center gap-1.5 h-10 sm:h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer touch-manipulation"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear Path</span>
                </button>

                <button
                  type="button"
                  onClick={handleClearBoard}
                  className="inline-flex items-center gap-1.5 h-10 sm:h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer touch-manipulation"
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
              terrainWeight={terrainWeight}
              algorithm={algorithm}
              showCosts={showCosts}
              onPaintCell={handlePaintCell}
              onMoveEndpoint={handleMoveEndpoint}
              onHoverCell={setHoveredCell}
            />

            {/* Playback & Step Scrubber Bar */}
            <div
              data-tour="playback-bar"
              className="w-full bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-3 sm:gap-4 transition-colors"
            >
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleStepBack}
                  disabled={frame <= 0}
                  aria-label="Step backward"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <SkipBack className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleRunOrPause}
                  aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white hover:bg-slate-800 dark:hover:bg-indigo-500 cursor-pointer transition-colors"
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
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <SkipForward className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Timeline Scrubber */}
              <div className="flex-1 min-w-[140px] flex items-center gap-2.5 sm:gap-3">
                <label
                  htmlFor="step-scrubber"
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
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
                  className="flex-1 min-w-0 accent-indigo-600 dark:accent-indigo-400 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                />
                <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap min-w-[58px] text-right">
                  {frame} / {trace ? trace.totalFrames : 0}
                </span>
              </div>

              {/* Speed Slider + Click-to-Edit Manual Speed Input (1x–10x) */}
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  <label htmlFor="speed-slider">Speed:</label>
                  {isEditingSpeed ? (
                    <span className="inline-flex items-center">
                      <input
                        ref={speedInputRef}
                        type="number"
                        inputMode="numeric"
                        min={MIN_SPEED}
                        max={MAX_SPEED}
                        step={1}
                        value={speedInput}
                        aria-label="Enter animation speed between 1 and 10"
                        onChange={(e) => setSpeedInput(e.target.value)}
                        onBlur={commitSpeedInput}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitSpeedInput();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            cancelSpeedEdit();
                          }
                        }}
                        className="w-11 px-1.5 py-0.5 font-mono text-xs text-center tabular-nums rounded border border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none"
                      />
                      <span className="ml-0.5 font-mono text-slate-700 dark:text-slate-300">×</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={startEditingSpeed}
                      title="Click to enter speed manually (1–10)"
                      aria-label={`Animation speed ${speed}x. Click to edit manually.`}
                      className="font-mono tabular-nums text-slate-900 dark:text-white px-1 py-0.5 rounded border-b border-dashed border-slate-400 dark:border-slate-500 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-text focus-visible:outline-2 focus-visible:outline-indigo-600"
                    >
                      {speed}×
                    </button>
                  )}
                </div>
                <input
                  id="speed-slider"
                  type="range"
                  min={MIN_SPEED}
                  max={MAX_SPEED}
                  step={1}
                  value={speed}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    setSpeed(nextVal);
                    setSpeedInput(String(nextVal));
                    setIsEditingSpeed(false);
                  }}
                  className="w-24 accent-indigo-600 dark:accent-indigo-400 cursor-pointer"
                />
              </div>
            </div>

            {/* Dual-Coded Legend & Wrapping Live Cell Inspector */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-x-6 gap-y-2.5 px-1 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-emerald-600 dark:bg-emerald-500 inline-flex items-center justify-center">
                    <Navigation className="w-2.5 h-2.5 text-white fill-white rotate-90" aria-hidden="true" />
                  </span>
                  <span>Start (drag)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-red-600 dark:bg-rose-500 inline-flex items-center justify-center">
                    <Crosshair className="w-2.5 h-2.5 text-white" aria-hidden="true" />
                  </span>
                  <span>Target (drag)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-slate-800 dark:bg-slate-500 inline-block" aria-hidden="true" />
                  <span>Wall</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="min-w-4 px-0.5 h-4 rounded-xs bg-amber-100 dark:bg-amber-950/90 border border-amber-300 dark:border-amber-700 inline-flex items-center justify-center font-mono text-[9px] font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                    {terrainWeight}
                  </span>
                  <span>Terrain ({terrainWeight}×)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-sky-300 dark:bg-sky-500/80 border border-sky-400 dark:border-sky-400 inline-block" aria-hidden="true" />
                  <span>Frontier</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-sky-100 dark:bg-sky-900/80 border border-sky-200 dark:border-sky-700 inline-block" aria-hidden="true" />
                  <span>Explored</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-xs bg-indigo-600 dark:bg-indigo-500 inline-flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden="true" />
                  </span>
                  <span>Shortest Path</span>
                </span>
              </div>

              <div className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-normal break-words leading-relaxed">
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
                ) : brush === 'default' ? (
                  <span>Default mode active · Grid editing disabled (switch to Wall, Terrain, or Erase to edit)</span>
                ) : (
                  <span>Click or drag cells to draw · Drag Start or Target to move</span>
                )}
              </div>
            </div>
          </div>

          {/* Right Stage: Control & Concept Deck */}
          <ControlDeck
            algorithm={algorithm}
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

      <GuidedTour isOpen={isTourOpen} onClose={() => setIsTourOpen(false)} />
      <AlgorithmNotesModal isOpen={isNotesOpen} onClose={() => setIsNotesOpen(false)} />
    </div>
  );
}
