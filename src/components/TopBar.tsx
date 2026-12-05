import { Pause, Play, RotateCcw } from 'lucide-react';
import { ALGORITHM_LIST, AlgorithmId } from '../types';

interface TopBarProps {
  selectedAlgorithm: AlgorithmId;
  onSelectAlgorithm: (id: AlgorithmId) => void;
  isPlaying: boolean;
  isFinished: boolean;
  onPrimaryAction: () => void;
  onBackToWelcome: () => void;
}

export function TopBar({
  selectedAlgorithm,
  onSelectAlgorithm,
  isPlaying,
  isFinished,
  onPrimaryAction,
  onBackToWelcome,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={onBackToWelcome}
          className="font-display text-lg font-bold tracking-tight text-[#E05212] hover:text-[#C2410C] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E05212] rounded"
        >
          Pathfinder
        </button>

        {/* Zone 2: Clean single-line algorithm links */}
        <nav
          aria-label="Pathfinding algorithms"
          className="hidden md:flex items-center gap-6 overflow-x-auto"
        >
          {ALGORITHM_LIST.map((algo) => {
            const active = algo.id === selectedAlgorithm;
            return (
              <button
                key={algo.id}
                type="button"
                onClick={() => onSelectAlgorithm(algo.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 rounded-sm ${
                  active
                    ? 'text-indigo-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {algo.shortLabel}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-indigo-600"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-10 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : isFinished ? (
              <>
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Replay Search</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Run Search</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
