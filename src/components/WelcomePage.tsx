import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { ALGORITHM_LIST, AlgorithmId } from '../types';
import { AnimatedGridBackground } from './AnimatedGridBackground';
import { NamasteBlocksIcon } from './NamasteBlocksIcon';

interface WelcomePageProps {
  onEnterVisualizer: (algorithm: AlgorithmId) => void;
  onOpenContact: () => void;
  onOpenAbout: () => void;
}

// Exactly 10-word descriptions of what each algorithm is best for
const ALGORITHM_BEST_FOR: Record<AlgorithmId, string> = {
  astar: 'Best for finding optimal shortest paths quickly using smart heuristics.',
  dijkstra: 'Best for guaranteed shortest paths across complex weighted terrain maps.',
  greedy: 'Best for rapid target-directed exploration when speed beats absolute optimality.',
  bfs: 'Best for guaranteeing minimum steps across simple unweighted grid mazes.',
  dfs: 'Best for deep maze traversal and exploring long corridor branches.',
};

export function WelcomePage({
  onEnterVisualizer,
  onOpenContact,
  onOpenAbout,
}: WelcomePageProps) {
  const [isLeaving, setIsLeaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAlgorithmPrompt, setShowAlgorithmPrompt] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setShowAlgorithmPrompt(false);
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const launchVisualizer = (algorithm: AlgorithmId) => {
    if (isLeaving) return;
    setShowAlgorithmPrompt(false);
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      onEnterVisualizer(algorithm);
      return;
    }
    setIsLeaving(true);
    window.setTimeout(() => {
      onEnterVisualizer(algorithm);
    }, 300);
  };

  return (
    <div
      className={`relative min-h-screen w-full overflow-hidden bg-[#060A14] text-white flex flex-col items-center justify-between px-4 sm:px-6 py-8 sm:py-11 transition-all duration-300 ease-out ${
        isLeaving ? 'opacity-0 scale-[1.02]' : 'opacity-100 scale-100'
      }`}
    >
      {/* Full-page subtle translucent animated grid with Steve (left) and Mountains (right) */}
      <AnimatedGridBackground />

      {/* Gentle central radial scrim to keep center text crisp while showing the full-page grid, Steve & Mountains */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_center,rgba(6,10,20,0.68)_0%,rgba(6,10,20,0.34)_46%,rgba(6,10,20,0.12)_80%,rgba(6,10,20,0.45)_100%)]"
      />

      {/* Transparent corner 3-line menu without any top bar */}
      <div ref={menuRef} className="fixed top-5 right-5 z-30">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label="Open menu"
          className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-transparent text-white/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B2B]"
        >
          {menuOpen ? (
            <X className="w-6 h-6" aria-hidden="true" />
          ) : (
            <Menu className="w-6 h-6" aria-hidden="true" />
          )}
        </button>

        {menuOpen && (
          <div
            role="menu"
            aria-label="Site links"
            className="absolute right-0 top-full mt-1.5 w-44 rounded-xl bg-slate-950/90 backdrop-blur-md border border-white/15 py-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.6)]"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenContact();
              }}
              className="w-full text-left px-4 py-2.5 text-sm font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              Contact Me
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenAbout();
              }}
              className="w-full text-left px-4 py-2.5 text-sm font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              About Me
            </button>
          </div>
        )}
      </div>

      {/* Top Brand Header */}
      <header className="relative z-10 w-full max-w-4xl mx-auto flex flex-col items-center text-center pt-1">
        <p className="welcome-fade-up text-xs sm:text-sm font-medium tracking-[0.18em] text-indigo-200/85 mb-3">
          An Interactive Pathfinding Visualizer
        </p>

        <h1 className="welcome-fade-up welcome-delay-1 flex items-center justify-center gap-3 sm:gap-4">
          <NamasteBlocksIcon className="w-10 h-9 sm:w-12 sm:h-10 shrink-0 drop-shadow-[0_0_20px_rgba(255,107,43,0.45)]" />
          <span className="font-display font-bold text-[clamp(2.25rem,5.5vw,4.25rem)] leading-none tracking-[0.14em] text-[#FF6B2B] drop-shadow-[0_0_32px_rgba(255,107,43,0.45)]">
            PATHFINDER
          </span>
        </h1>
      </header>

      {/* Center Welcome Copy & Enter PathFinder CTA */}
      <main className="relative z-10 w-full max-w-xl mx-auto flex flex-col items-center text-center my-auto py-8">
        <h2 className="welcome-fade-up welcome-delay-2 font-display text-xl sm:text-3xl font-semibold text-white tracking-tight mb-4 text-balance">
          Welcome to PathFinder
        </h2>

        <p className="welcome-fade-up welcome-delay-3 text-sm sm:text-base leading-relaxed text-slate-200/95 max-w-lg mb-9 text-balance">
          Explore the world of pathfinding algorithms through interactive visualizations.
          Discover how algorithms navigate grids, explore nodes, overcome obstacles, and find
          the shortest or most efficient path.
        </p>

        <div className="welcome-fade-up welcome-delay-4">
          <button
            type="button"
            onClick={() => setShowAlgorithmPrompt(true)}
            className="group relative inline-flex items-center justify-center gap-2.5 min-h-12 px-7 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-display text-sm sm:text-base font-semibold tracking-wide shadow-[0_0_32px_rgba(79,70,229,0.48)] hover:shadow-[0_0_44px_rgba(99,102,241,0.68)] transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-400"
          >
            <span>Enter PathFinder</span>
            <ArrowRight
              className="w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-200 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </button>
        </div>
      </main>

      {/* Bottom Interactive Algorithm Quick-Launch Links */}
      <footer className="welcome-fade-up welcome-delay-5 relative z-10 w-full max-w-3xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs sm:text-sm font-mono">
        {ALGORITHM_LIST.map((algo, index) => (
          <div key={algo.id} className="inline-flex items-center gap-3">
            {index > 0 && (
              <span aria-hidden="true" className="text-slate-600 select-none">
                ·
              </span>
            )}
            <button
              type="button"
              onClick={() => launchVisualizer(algo.id)}
              className="text-slate-300 hover:text-[#FF6B2B] underline-offset-4 hover:underline transition-colors py-1 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF6B2B] rounded-xs"
            >
              {algo.shortLabel}
            </button>
          </div>
        ))}
      </footer>

      {/* Algorithm Selector Modal — Opened when user clicks "Enter PathFinder" */}
      {showAlgorithmPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="choose-algo-title"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAlgorithmPrompt(false);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl bg-[#0B1120] border border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.7)] overflow-hidden">
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
              <div>
                <h2
                  id="choose-algo-title"
                  className="font-display text-lg font-semibold text-white"
                >
                  Choose an Algorithm
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Select which pathfinding algorithm you want to explore first.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAlgorithmPrompt(false)}
                aria-label="Close algorithm selector"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="divide-y divide-white/10">
              {ALGORITHM_LIST.map((algo) => (
                <button
                  key={algo.id}
                  type="button"
                  onClick={() => launchVisualizer(algo.id)}
                  className="group w-full text-left px-6 py-4 hover:bg-white/[0.06] transition-colors flex items-center justify-between gap-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#FF6B2B]"
                >
                  <div className="min-w-0">
                    <div className="font-display text-sm sm:text-base font-semibold text-white group-hover:text-[#FF6B2B] transition-colors">
                      {algo.name}
                    </div>
                    <p className="mt-1 text-xs sm:text-sm text-slate-300 leading-snug">
                      {ALGORITHM_BEST_FOR[algo.id]}
                    </p>
                  </div>
                  <ArrowRight
                    className="w-4 h-4 shrink-0 text-slate-500 group-hover:text-[#FF6B2B] group-hover:translate-x-1 transition-all"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
