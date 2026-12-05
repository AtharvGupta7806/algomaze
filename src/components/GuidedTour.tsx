import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Grid2x2,
  PlayCircle,
  X,
} from 'lucide-react';

interface GuidedTourProps {
  isOpen: boolean;
  onClose: () => void;
}

interface TargetSpec {
  id: string;
  selectors: string[];
  badge?: string;
  padX?: number;
  padY?: number;
}

interface MeasuredTarget {
  id: string;
  badge?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
}

interface BoxRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface TourItem {
  badge?: string;
  label: string;
  description: string;
}

interface TourSlide {
  id: string;
  title: string;
  subtitle: string;
  icon: typeof Compass;
  targets: TargetSpec[];
  items: TourItem[];
  footnote?: string;
}

const TOUR_SLIDES: ReadonlyArray<TourSlide> = [
  {
    id: 'algorithms',
    title: 'Choose Your Algorithm',
    subtitle: 'Select an algorithm before starting the visualization, or switch anytime to compare.',
    icon: Compass,
    targets: [
      {
        id: 'algo-nav',
        selectors: ['[data-tour="algo-desktop"]', '[data-tour="algo-mobile"]'],
        padX: 10,
        padY: 6,
      },
    ],
    items: [
      {
        label: 'Breadth-First Search (BFS)',
        description:
          'Explores the grid level by level and guarantees the shortest path when all moves have equal cost.',
      },
      {
        label: 'Depth-First Search (DFS)',
        description:
          'Explores one direction deeply down a corridor before backtracking to try another branch.',
      },
      {
        label: "Dijkstra's Algorithm",
        description:
          'Finds the lowest-cost path and takes weighted terrain cells into account.',
      },
    ],
  },
  {
    id: 'grid',
    title: 'Customize Your Grid',
    subtitle:
      'Shape the maze to your preference and experiment with different obstacle and terrain layouts.',
    icon: Grid2x2,
    targets: [
      {
        id: 'grid-brushes',
        selectors: ['[data-tour="grid-brushes"]'],
        padX: 6,
        padY: 5,
      },
    ],
    items: [
      {
        label: 'Default',
        description:
          'Disables grid editing so you can scroll or interact with the page without accidental changes.',
      },
      {
        label: 'Wall',
        description: 'Click or drag across cells to create impassable obstacles.',
      },
      {
        label: 'Terrain',
        description:
          'Paint weighted terrain cells with any custom cost (default 5×) by editing the weight value.',
      },
      {
        label: 'Erase',
        description: 'Remove individual walls or weighted terrain cells back to open space.',
      },
    ],
    footnote: 'When Wall, Terrain, or Erase is active, you can also drag Start or Target nodes.',
  },
  {
    id: 'controls',
    title: 'Run and Control the Visualization',
    subtitle: 'Launch the search, adjust playback speed, or reset the board with these controls.',
    icon: PlayCircle,
    targets: [
      {
        id: 'run-btn',
        selectors: ['[data-tour="run-btn"]'],
        badge: '1',
        padX: 6,
        padY: 5,
      },
      {
        id: 'board-actions',
        selectors: ['[data-tour="board-actions"]'],
        badge: '2',
        padX: 6,
        padY: 5,
      },
      {
        id: 'playback-bar',
        selectors: ['[data-tour="playback-bar"]'],
        badge: '3',
        padX: 6,
        padY: 5,
      },
    ],
    items: [
      {
        badge: '1',
        label: 'Run Search / Pause / Replay',
        description: 'Runs the selected algorithm, pauses mid-search, or replays once finished.',
      },
      {
        badge: '2',
        label: 'Load Pattern, Clear Path & Clear Grid',
        description:
          'Load preset mazes; Clear Path removes only the explored visualization (keeping walls/terrain), while Clear Grid clears walls and terrain while keeping Start and Target.',
      },
      {
        badge: '3',
        label: 'Step Playback & Speed (1×–10×)',
        description:
          'Step backward or forward frame by frame, scrub the timeline, or adjust animation speed via the slider or by clicking the speed value.',
      },
    ],
  },
];

interface ConnectorGeometry {
  id: string;
  path: string;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
}

function clamp(val: number, min: number, max: number): number {
  if (min > max) return (min + max) / 2;
  return Math.max(min, Math.min(max, val));
}

function computeConnector(
  modalRect: BoxRect,
  target: MeasuredTarget
): ConnectorGeometry | null {
  const tx = target.x + target.width / 2;
  const ty = target.y + target.height / 2;
  const tRight = target.x + target.width;
  const tBottom = target.y + target.height;

  // Check if target overlaps the modal card — skip line if overlapping or too close
  const overlapsX = target.x < modalRect.right && tRight > modalRect.left;
  const overlapsY = target.y < modalRect.bottom && tBottom > modalRect.top;
  if (overlapsX && overlapsY) {
    return null;
  }

  let sx = modalRect.left + modalRect.width / 2;
  let sy = modalRect.top;
  let ex = tx;
  let ey = tBottom;
  let c1x = sx;
  let c1y = sy;
  let c2x = ex;
  let c2y = ey;

  const edgeInset = 28;

  if (tBottom <= modalRect.top) {
    // Target is above modal
    sx = clamp(tx, modalRect.left + edgeInset, modalRect.right - edgeInset);
    sy = modalRect.top;
    ex = tx;
    ey = tBottom + 2;
    const dy = Math.max(24, sy - ey);
    c1x = sx;
    c1y = sy - dy * 0.48;
    c2x = ex;
    c2y = ey + dy * 0.48;
  } else if (target.y >= modalRect.bottom) {
    // Target is below modal
    sx = clamp(tx, modalRect.left + edgeInset, modalRect.right - edgeInset);
    sy = modalRect.bottom;
    ex = tx;
    ey = target.y - 2;
    const dy = Math.max(24, ey - sy);
    c1x = sx;
    c1y = sy + dy * 0.48;
    c2x = ex;
    c2y = ey - dy * 0.48;
  } else if (tRight <= modalRect.left) {
    // Target is left of modal
    sx = modalRect.left;
    sy = clamp(ty, modalRect.top + edgeInset, modalRect.bottom - edgeInset);
    ex = tRight + 2;
    ey = ty;
    const dx = Math.max(24, sx - ex);
    c1x = sx - dx * 0.48;
    c1y = sy;
    c2x = ex + dx * 0.48;
    c2y = ey;
  } else {
    // Target is right of modal
    sx = modalRect.right;
    sy = clamp(ty, modalRect.top + edgeInset, modalRect.bottom - edgeInset);
    ex = target.x - 2;
    ey = ty;
    const dx = Math.max(24, ex - sx);
    c1x = sx + dx * 0.48;
    c1y = sy;
    c2x = ex - dx * 0.48;
    c2y = ey;
  }

  const dist = Math.hypot(ex - sx, ey - sy);
  if (dist < 16) {
    return null;
  }

  return {
    id: target.id,
    path: `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${ex} ${ey}`,
    sx,
    sy,
    ex,
    ey,
  };
}

function findVisibleElement(selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

export function GuidedTour({ isOpen, onClose }: GuidedTourProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [measuredTargets, setMeasuredTargets] = useState<MeasuredTarget[]>([]);
  const [modalRect, setModalRect] = useState<BoxRect | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);

  const slide = TOUR_SLIDES[slideIndex];
  const isFirst = slideIndex === 0;
  const isLast = slideIndex === TOUR_SLIDES.length - 1;
  const SlideIcon = slide.icon;

  // Always start on Slide 1 whenever the tour opens
  useEffect(() => {
    if (isOpen) {
      setSlideIndex(0);
    }
  }, [isOpen]);

  // Keyboard shortcuts: Escape closes, Left/Right arrows navigate
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        setSlideIndex((prev) => Math.min(TOUR_SLIDES.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setSlideIndex((prev) => Math.max(0, prev - 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const measurePositions = useCallback(() => {
    if (!isOpen) return;

    // Measure the actual fixed overlay box (excludes scrollbars and matches SVG 1:1)
    const overlayBox = overlayRef.current?.getBoundingClientRect();
    const ox = overlayBox ? overlayBox.left : 0;
    const oy = overlayBox ? overlayBox.top : 0;
    const vw = overlayBox ? overlayBox.width : document.documentElement.clientWidth;
    const vh = overlayBox ? overlayBox.height : document.documentElement.clientHeight;

    setViewport({ width: vw, height: vh });

    const nextTargets: MeasuredTarget[] = [];
    for (const spec of slide.targets) {
      const el = findVisibleElement(spec.selectors);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const padX = spec.padX ?? 6;
      const padY = spec.padY ?? 5;

      const rawLeft = rect.left - ox - padX;
      const rawTop = rect.top - oy - padY;
      const rawRight = rect.right - ox + padX;
      const rawBottom = rect.bottom - oy + padY;

      const x = Math.max(2, rawLeft);
      const y = Math.max(2, rawTop);
      const right = Math.min(vw - 2, rawRight);
      const bottom = Math.min(vh - 2, rawBottom);
      const width = Math.max(0, right - x);
      const height = Math.max(0, bottom - y);
      const rx = Math.min(height / 2, 16);

      if (width > 0 && height > 0) {
        nextTargets.push({
          id: spec.id,
          badge: spec.badge,
          x,
          y,
          width,
          height,
          rx,
        });
      }
    }

    setMeasuredTargets(nextTargets);

    if (modalRef.current) {
      const m = modalRef.current.getBoundingClientRect();
      setModalRect({
        left: m.left - ox,
        top: m.top - oy,
        right: m.right - ox,
        bottom: m.bottom - oy,
        width: m.width,
        height: m.height,
      });
    }
  }, [isOpen, slide]);

  // Scroll first target into view if completely off-screen when changing slides
  useEffect(() => {
    if (!isOpen) return;

    const primarySpec = slide.targets[0];
    if (primarySpec) {
      const el = findVisibleElement(primarySpec.selectors);
      if (el) {
        const rect = el.getBoundingClientRect();
        const isOffscreen = rect.bottom < 0 || rect.top > window.innerHeight;
        if (isOffscreen) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }
  }, [isOpen, slide]);

  useLayoutEffect(() => {
    if (!isOpen) return;

    let rafId = 0;
    const scheduleMeasure = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(measurePositions);
    };

    measurePositions();
    // Secondary ticks in case layout or smooth scrolling settles shortly after open/slide switch
    const t1 = window.setTimeout(measurePositions, 100);
    const t2 = window.setTimeout(measurePositions, 320);

    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('scroll', scheduleMeasure, true);
    window.visualViewport?.addEventListener('resize', scheduleMeasure);
    window.visualViewport?.addEventListener('scroll', scheduleMeasure);

    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(document.documentElement);
    if (overlayRef.current) {
      observer.observe(overlayRef.current);
    }
    if (modalRef.current) {
      observer.observe(modalRef.current);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure, true);
      window.visualViewport?.removeEventListener('resize', scheduleMeasure);
      window.visualViewport?.removeEventListener('scroll', scheduleMeasure);
      observer.disconnect();
    };
  }, [isOpen, measurePositions]);

  if (!isOpen) return null;

  const connectors: ConnectorGeometry[] = modalRect
    ? measuredTargets
        .map((t) => computeConnector(modalRect, t))
        .filter((c): c is ConnectorGeometry => c !== null)
    : [];

  return createPortal(
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-tour-title"
    >
      {/* Click-outside backdrop catcher */}
      <div
        className="absolute inset-0 cursor-pointer"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* SVG Spotlight Overlay + Glowing Outlines + Curved Connector Lines */}
      {viewport.width > 0 && viewport.height > 0 && (
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          width={viewport.width}
          height={viewport.height}
          viewBox={`0 0 ${viewport.width} ${viewport.height}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <mask id="algomaze-tour-mask">
              <rect x="0" y="0" width={viewport.width} height={viewport.height} fill="white" />
              {measuredTargets.map((target) => (
                <rect
                  key={`cut-${target.id}`}
                  x={target.x}
                  y={target.y}
                  width={target.width}
                  height={target.height}
                  rx={target.rx}
                  ry={target.rx}
                  fill="black"
                />
              ))}
            </mask>

            <marker
              id="algomaze-tour-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#FF6B2B" />
            </marker>
          </defs>

          {/* Subtle dark overlay keeping highlighted real controls bright */}
          <rect
            x="0"
            y="0"
            width={viewport.width}
            height={viewport.height}
            fill="rgba(2, 6, 23, 0.62)"
            mask="url(#algomaze-tour-mask)"
          />

          {/* Glowing circular/pill spotlight outlines around real page controls */}
          {measuredTargets.map((target) => (
            <g key={`ring-${target.id}`}>
              {/* Soft outer halo */}
              <rect
                x={target.x - 3}
                y={target.y - 3}
                width={target.width + 6}
                height={target.height + 6}
                rx={target.rx + 3}
                ry={target.rx + 3}
                fill="none"
                stroke="#FF6B2B"
                strokeOpacity="0.3"
                strokeWidth="4"
              />
              {/* Crisp spotlight ring */}
              <rect
                x={target.x}
                y={target.y}
                width={target.width}
                height={target.height}
                rx={target.rx}
                ry={target.rx}
                fill="none"
                stroke="#FF6B2B"
                strokeWidth="2.25"
              />

              {/* Numbered circular callout badge on multi-target slides */}
              {target.badge && (
                <g
                  transform={`translate(${Math.max(13, target.x)}, ${Math.max(13, target.y)})`}
                >
                  <circle
                    cx="0"
                    cy="0"
                    r="10.5"
                    fill="#FF6B2B"
                    stroke="#0B1120"
                    strokeWidth="2"
                  />
                  <text
                    x="0"
                    y="0.5"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#FFFFFF"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {target.badge}
                  </text>
                </g>
              )}
            </g>
          ))}

          {/* Smooth curved connector lines pointing from the modal to each highlighted control */}
          {connectors.map((conn) => (
            <g key={`conn-${conn.id}`}>
              <path
                d={conn.path}
                fill="none"
                stroke="#FF6B2B"
                strokeOpacity="0.28"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <path
                d={conn.path}
                fill="none"
                stroke="#FF6B2B"
                strokeWidth="2"
                strokeDasharray="6 4"
                strokeLinecap="round"
                markerEnd="url(#algomaze-tour-arrow)"
              />
              <circle cx={conn.sx} cy={conn.sy} r="4" fill="#FF6B2B" />
            </g>
          ))}
        </svg>
      )}

      {/* Compact Centered Tour Modal Card */}
      <div className="absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
        <div
          ref={modalRef}
          className="pointer-events-auto w-full max-w-md max-h-[78vh] flex flex-col rounded-2xl bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-md border border-slate-200 dark:border-slate-700/80 shadow-[0_24px_64px_rgba(0,0,0,0.55)] text-slate-900 dark:text-slate-100 overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Sticky Header */}
          <div className="px-5 pt-4 pb-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#FF6B2B]/12 dark:bg-[#FF6B2B]/15 border border-[#FF6B2B]/25 text-[#E05212] dark:text-[#FF6B2B] flex items-center justify-center shrink-0 mt-0.5">
                <SlideIcon className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#E05212] dark:text-[#FF6B2B]">
                  Guided Tour · {slideIndex + 1} of {TOUR_SLIDES.length}
                </p>
                <h2
                  id="guided-tour-title"
                  className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-snug mt-0.5"
                >
                  {slide.title}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close guided tour"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B2B]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="px-5 py-4 overflow-y-auto space-y-3">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {slide.subtitle}
            </p>

            <ul className="space-y-2.5">
              {slide.items.map((item) => (
                <li
                  key={item.label}
                  className="rounded-xl bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200/75 dark:border-slate-800 px-3.5 py-2.5 flex items-start gap-2.5"
                >
                  {item.badge ? (
                    <span className="mt-0.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#FF6B2B] text-white font-mono text-[11px] font-bold shrink-0">
                      {item.badge}
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="mt-1.5 w-2 h-2 rounded-full bg-[#FF6B2B] shrink-0"
                    />
                  )}
                  <div className="min-w-0 text-xs sm:text-[13px] leading-relaxed">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {item.label}:
                    </span>{' '}
                    <span className="text-slate-600 dark:text-slate-300">
                      {item.description}
                    </span>
                  </div>
                </li>
              ))}
            </ul>

            {slide.footnote && (
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-0.5">
                {slide.footnote}
              </p>
            )}
          </div>

          {/* Sticky Footer Navigation */}
          <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSlideIndex((prev) => Math.max(0, prev - 1))}
              disabled={isFirst}
              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Previous</span>
            </button>

            <div className="flex flex-col items-center gap-1">
              <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {slideIndex + 1} of {TOUR_SLIDES.length}
              </span>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {TOUR_SLIDES.map((s, idx) => (
                  <span
                    key={s.id}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === slideIndex
                        ? 'w-5 bg-[#FF6B2B]'
                        : 'w-1.5 bg-slate-300 dark:bg-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 min-h-9 rounded-lg bg-[#E05212] hover:bg-[#C2410C] dark:bg-[#FF6B2B] dark:hover:bg-[#ff7e47] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Finish</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setSlideIndex((prev) => Math.min(TOUR_SLIDES.length - 1, prev + 1))
                }
                className="inline-flex items-center gap-1 px-3.5 py-1.5 min-h-9 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
