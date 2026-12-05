import { Moon, Pause, Play, RotateCcw, Sun } from 'lucide-react';
import { ThemeMode } from '../App';
import { ALGORITHM_LIST, AlgorithmId } from '../types';

interface TopBarProps {
  selectedAlgorithm: AlgorithmId;
  onSelectAlgorithm: (id: AlgorithmId) => void;
  isPlaying: boolean;
  isFinished: boolean;
  onPrimaryAction: () => void;
  onBackToWelcome: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function TopBar({
  selectedAlgorithm,
  onSelectAlgorithm,
  isPlaying,
  isFinished,
  onPrimaryAction,
  onBackToWelcome,
  theme,
  onToggleTheme,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 w-full bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 md:gap-4 lg:gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={onBackToWelcome}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-[#E05212] hover:text-[#C2410C] dark:text-[#FF6B2B] dark:hover:text-[#FF844D] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E05212] rounded"
        >
          AlgoMaze
        </button>

        {/* Zone 2: Single horizontal row of all 5 algorithms on desktop (no horizontal scroll/slider) */}
        <nav
          aria-label="Pathfinding algorithms"
          className="hidden md:flex items-center justify-center md:gap-3 lg:gap-5 xl:gap-6 shrink-0"
        >
          {ALGORITHM_LIST.map((algo) => {
            const active = algo.id === selectedAlgorithm;
            return (
              <button
                key={algo.id}
                type="button"
                onClick={() => onSelectAlgorithm(algo.id)}
                className={`relative py-2 md:text-xs lg:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 rounded-sm ${
                  active
                    ? 'text-indigo-700 dark:text-indigo-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {algo.shortLabel}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-indigo-600 dark:bg-indigo-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme Toggle + Primary Search Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onPrimaryAction}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 min-h-9 sm:min-h-10 text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 active:bg-indigo-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : isFinished ? (
              <>
                <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                <span>Replay</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                <span>Run Search</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
