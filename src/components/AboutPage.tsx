import { ArrowLeft, ArrowRight } from 'lucide-react';
import { AlgorithmId, DEFAULT_VISIBLE_ALGORITHM } from '../types';

interface AboutPageProps {
  onBack: () => void;
  onOpenContact: () => void;
  onEnterVisualizer: (algorithm: AlgorithmId) => void;
}

export function AboutPage({
  onBack,
  onOpenContact,
  onEnterVisualizer,
}: AboutPageProps) {
  return (
    <div className="visualizer-enter min-h-screen w-full bg-[#060A14] text-white flex flex-col px-6 py-8 sm:py-12">
      <div className="w-full max-w-2xl mx-auto flex-1 flex flex-col">
        {/* Back navigation */}
        <div className="mb-10">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors py-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF6B2B] rounded"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        </div>

        {/* Header */}
        <header className="mb-10">
          <p className="text-xs font-medium tracking-[0.16em] text-[#FF6B2B] mb-2">
            About Me
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
            Atharv Gupta
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-400">
            1st Year Engineering Student · Dayananda Sagar College of Engineering (DSCE)
          </p>
        </header>

        {/* Main Bio */}
        <main className="space-y-6 text-sm sm:text-base leading-relaxed text-slate-300 border-t border-slate-800 pt-8">
          <p>
            Hi! I am a 1st year student at{' '}
            <span className="text-white font-medium">
              Dayananda Sagar College of Engineering (DSCE)
            </span>{' '}
            with a strong curiosity for algorithms, problem-solving, and building interactive
            web software.
          </p>
          <p>
            I created <span className="text-[#FF6B2B] font-semibold">AlgoMaze</span> to turn
            classic graph and pathfinding algorithms—like Breadth-First Search, Depth-First
            Search, and Dijkstra&apos;s Algorithm—into something visual, hands-on, and intuitive
            to explore step by step.
          </p>

          <div className="pt-6 border-t border-slate-800 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onEnterVisualizer(DEFAULT_VISIBLE_ALGORITHM)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Explore AlgoMaze</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenContact}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-700 hover:border-slate-500 text-slate-200 hover:text-white text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Contact Me</span>
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
