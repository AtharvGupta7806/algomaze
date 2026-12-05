import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { AnimatedGridBackground } from './AnimatedGridBackground';

interface WelcomePageProps {
  onEnter: () => void;
}

export function WelcomePage({ onEnter }: WelcomePageProps) {
  const [isLeaving, setIsLeaving] = useState(false);

  const handleEnter = () => {
    if (isLeaving) return;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      onEnter();
      return;
    }
    setIsLeaving(true);
    window.setTimeout(() => {
      onEnter();
    }, 320);
  };

  return (
    <div
      className={`relative min-h-screen w-full overflow-hidden bg-[#060A14] text-white flex flex-col items-center justify-center px-6 py-12 transition-all duration-300 ease-out ${
        isLeaving ? 'opacity-0 scale-[1.02]' : 'opacity-100 scale-100'
      }`}
    >
      {/* Full-screen dark animated grid & pathfinding background */}
      <AnimatedGridBackground />

      {/* Subtle centered radial scrim so central typography stays effortlessly legible while letting the glowing grid shine */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_center,rgba(6,10,20,0.82)_0%,rgba(6,10,20,0.52)_42%,rgba(6,10,20,0.22)_78%,rgba(6,10,20,0.72)_100%)]"
      />

      {/* Centered Hero Branding & Content */}
      <main className="relative z-10 w-full max-w-2xl mx-auto flex flex-col items-center text-center">
        {/* Quiet top label */}
        <p className="welcome-fade-up text-xs sm:text-sm font-medium tracking-[0.18em] text-indigo-200/80 mb-6">
          An Interactive Pathfinding Visualizer
        </p>

        {/* Central Namaste + PATHFINDER Brand Lockup */}
        <h1 className="welcome-fade-up welcome-delay-1 flex flex-col items-center gap-3.5 mb-5">
          <span
            role="img"
            aria-label="Namaste"
            className="text-4xl sm:text-5xl md:text-6xl leading-none select-none drop-shadow-[0_0_28px_rgba(255,107,43,0.45)]"
          >
            🙏
          </span>
          <span className="font-display font-bold text-[clamp(2.5rem,6vw,4.5rem)] leading-none tracking-[0.14em] text-[#FF6B2B] drop-shadow-[0_0_36px_rgba(255,107,43,0.45)] pl-[0.14em]">
            PATHFINDER
          </span>
        </h1>

        {/* Subtitle */}
        <h2 className="welcome-fade-up welcome-delay-2 font-display text-lg sm:text-2xl font-semibold text-slate-100 tracking-tight mb-4 text-balance">
          Welcome to PathFinder
        </h2>

        {/* Concise Description */}
        <p className="welcome-fade-up welcome-delay-3 text-sm sm:text-base leading-relaxed text-slate-300/95 max-w-xl mb-10 text-balance">
          Explore the world of pathfinding algorithms through interactive visualizations.
          Discover how algorithms navigate grids, explore nodes, overcome obstacles, and find
          the shortest or most efficient path.
        </p>

        {/* Prominent Primary CTA */}
        <div className="welcome-fade-up welcome-delay-4">
          <button
            type="button"
            onClick={handleEnter}
            className="group relative inline-flex items-center justify-center gap-2.5 min-h-12 px-7 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-display text-sm sm:text-base font-semibold tracking-wide shadow-[0_0_32px_rgba(79,70,229,0.45)] hover:shadow-[0_0_42px_rgba(99,102,241,0.65)] transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-400"
          >
            <span>Enter PathFinder</span>
            <ArrowRight
              className="w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-200 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Clean unboxed algorithm overview line */}
        <div className="welcome-fade-up welcome-delay-5 mt-10 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-slate-400 font-mono">
          <span>A* Search</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Dijkstra</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Greedy Best-First</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Breadth-First</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Depth-First</span>
        </div>
      </main>
    </div>
  );
}
