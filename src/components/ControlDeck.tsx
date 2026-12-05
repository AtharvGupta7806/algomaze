import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Compass,
  Loader2,
} from 'lucide-react';
import {
  ALGORITHMS,
  AlgorithmId,
  HeuristicId,
  SearchTrace,
} from '../types';

interface ControlDeckProps {
  algorithm: AlgorithmId;
  heuristic: HeuristicId;
  onChangeHeuristic: (h: HeuristicId) => void;
  allowDiagonal: boolean;
  onChangeAllowDiagonal: (allow: boolean) => void;
  showCosts: boolean;
  onChangeShowCosts: (show: boolean) => void;
  trace: SearchTrace | null;
  frame: number;
  isPlaying: boolean;
}

const HEURISTICS: ReadonlyArray<{ id: HeuristicId; label: string }> = [
  { id: 'manhattan', label: 'Manhattan' },
  { id: 'euclidean', label: 'Euclidean' },
  { id: 'octile', label: 'Octile' },
];

function formatNumber(n: number): string {
  if (Math.abs(n - Math.round(n)) < 0.05) return String(Math.round(n));
  return n.toFixed(1);
}

export function ControlDeck({
  algorithm,
  heuristic,
  onChangeHeuristic,
  allowDiagonal,
  onChangeAllowDiagonal,
  showCosts,
  onChangeShowCosts,
  trace,
  frame,
  isPlaying,
}: ControlDeckProps) {
  const meta = ALGORITHMS[algorithm];

  const exploredCount = trace ? Math.min(frame, trace.totalExploreSteps) : 0;
  const frontierCount =
    trace && exploredCount > 0
      ? trace.frontierCounts[exploredCount - 1] ?? 0
      : 0;
  const pathVisible = trace !== null && frame >= trace.totalFrames && trace.found;
  const pathRevealedSteps =
    trace && frame > trace.totalExploreSteps
      ? Math.max(0, Math.min(frame - trace.totalExploreSteps, trace.path.length) - 1)
      : 0;
  const noPath =
    trace !== null && frame >= trace.totalExploreSteps && !trace.found;

  let statusLabel = 'Ready';
  let statusColor = 'text-slate-700 dark:text-slate-300';
  let StatusIcon = Circle;

  if (isPlaying) {
    statusLabel = 'Exploring';
    statusColor = 'text-sky-700 dark:text-sky-400';
    StatusIcon = Loader2;
  } else if (pathVisible) {
    statusLabel = 'Path Found';
    statusColor = 'text-emerald-700 dark:text-emerald-400';
    StatusIcon = CheckCircle2;
  } else if (noPath) {
    statusLabel = 'No Path Found';
    statusColor = 'text-red-700 dark:text-rose-400';
    StatusIcon = AlertTriangle;
  } else if (trace && frame > 0) {
    statusLabel = 'Paused';
    statusColor = 'text-indigo-700 dark:text-indigo-400';
    StatusIcon = Compass;
  }

  return (
    <aside className="w-full bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col gap-6 transition-colors">
      {/* Live Search Metrics */}
      <section aria-labelledby="metrics-heading">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <h2
            id="metrics-heading"
            className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Search Telemetry
          </h2>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${statusColor}`}
          >
            <StatusIcon
              className={`w-3.5 h-3.5 ${isPlaying ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{statusLabel}</span>
          </span>
        </div>

        <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-600 dark:text-slate-400">Explored Nodes</dt>
            <dd className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
              {exploredCount}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-600 dark:text-slate-400">Open Frontier</dt>
            <dd className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
              {frontierCount}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-600 dark:text-slate-400">Path Steps</dt>
            <dd className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
              {trace && trace.found && frame > trace.totalExploreSteps
                ? pathRevealedSteps
                : noPath
                  ? '—'
                  : '0'}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-600 dark:text-slate-400">Total Path Cost</dt>
            <dd className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
              {pathVisible
                ? formatNumber(trace.pathCost)
                : noPath
                  ? 'Unreachable'
                  : '—'}
            </dd>
          </div>
        </dl>
      </section>

      {/* Algorithm Parameters */}
      <section
        aria-labelledby="parameters-heading"
        className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-4"
      >
        <h2
          id="parameters-heading"
          className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
        >
          Parameters
        </h2>

        {/* Heuristic Selector */}
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Heuristic Function
            </span>
            {!meta.usesHeuristic && (
              <span className="text-slate-400 dark:text-slate-500">
                Not used by {meta.shortLabel}
              </span>
            )}
          </div>
          <div
            role="group"
            aria-label="Heuristic function"
            className={`grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg ${
              !meta.usesHeuristic ? 'opacity-50' : ''
            }`}
          >
            {HEURISTICS.map((item) => {
              const active = heuristic === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!meta.usesHeuristic}
                  onClick={() => onChangeHeuristic(item.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                    !meta.usesHeuristic
                      ? 'cursor-not-allowed text-slate-500 dark:text-slate-500'
                      : active
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs cursor-pointer'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Movement Topology */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Grid Movement
          </span>
          <div
            role="group"
            aria-label="Grid movement topology"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg"
          >
            <button
              type="button"
              onClick={() => onChangeAllowDiagonal(false)}
              className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                !allowDiagonal
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              4-Directional
            </button>
            <button
              type="button"
              onClick={() => onChangeAllowDiagonal(true)}
              className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                allowDiagonal
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              8-Way Diagonal
            </button>
          </div>
        </div>

        {/* Show Cell Costs Toggle */}
        <div className="flex items-center justify-between gap-4 pt-1">
          <label
            htmlFor="show-costs-toggle"
            className="text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Display cell scores ({algorithm === 'astar' ? 'f' : algorithm === 'greedy' ? 'h' : 'g'})
          </label>
          <button
            id="show-costs-toggle"
            type="button"
            role="switch"
            aria-checked={showCosts}
            onClick={() => onChangeShowCosts(!showCosts)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
              showCosts ? 'bg-indigo-600 dark:bg-indigo-500' : 'bg-slate-200 dark:bg-slate-700'
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                showCosts ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Algorithm Concept Guide */}
      <section
        aria-labelledby="concept-heading"
        className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2.5"
      >
        <div>
          <h2
            id="concept-heading"
            className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            {meta.name}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span>{meta.weighted ? 'Weighted' : 'Unweighted'}</span>
            <span aria-hidden="true">·</span>
            <span>{meta.optimal}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{meta.complexity}</span>
          </div>
        </div>

        <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-lg font-mono text-xs text-slate-800 dark:text-indigo-200 overflow-x-auto">
          {meta.formula}
        </div>

        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {meta.summary}
        </p>
      </section>
    </aside>
  );
}
