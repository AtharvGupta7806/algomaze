// @vitest-environment jsdom
import { StrictMode } from 'react';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyGrid, generateMazePreset } from '../algorithms/mazes';
import { runPathfinding as realRunPathfinding } from '../algorithms/pathfinding';
import { GRID_COLS, GRID_ROWS } from '../types';
import { PathfinderVisualizer } from './PathfinderVisualizer';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------
// Instrumentation
// ---------------------------------------------------------------------------

// Counts every search the component runs, but still runs the real algorithm.
vi.mock('../algorithms/pathfinding', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../algorithms/pathfinding')>();
  return { ...actual, runPathfinding: vi.fn(actual.runPathfinding) };
});

// Purity detector. React requires state updater functions (`setX(prev => ...)`) to be pure.
// Every useState setter is wrapped so that calling ANY setter while an updater function is
// executing is recorded. This catches the bug regardless of when React happens to run the
// updater (eagerly, lazily during render, or twice under StrictMode).
const purity = vi.hoisted(() => ({
  depth: 0,
  violations: [] as string[],
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();

  const useState = ((initial: unknown) => {
    const [state, set] = actual.useState(initial);
    const wrapped = actual.useRef<((action: unknown) => void) | null>(null);
    if (wrapped.current === null) {
      wrapped.current = (action: unknown) => {
        if (purity.depth > 0) {
          const where = (new Error().stack ?? '').split('\n').slice(2, 4).join(' | ');
          purity.violations.push(`state set inside an updater function: ${where}`);
        }
        if (typeof action === 'function') {
          set((prev: unknown) => {
            purity.depth++;
            try {
              return (action as (p: unknown) => unknown)(prev);
            } finally {
              purity.depth--;
            }
          });
        } else {
          set(action);
        }
      };
    }
    return [state, wrapped.current];
  }) as typeof actual.useState;

  return { ...actual, useState };
});

const searchSpy = vi.mocked(realRunPathfinding);

// ---------------------------------------------------------------------------
// Test harness
// ---------------------------------------------------------------------------

const CELL = 10;
const START = { row: 9, col: 4 };
const TARGET = { row: 9, col: 30 };

let container: HTMLDivElement;
let root: Root;
let gridEl: HTMLElement;
let consoleError: ReturnType<typeof vi.spyOn>;
let consoleWarn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  purity.depth = 0;
  purity.violations.length = 0;
  searchSpy.mockClear();
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  consoleError.mockRestore();
  consoleWarn.mockRestore();
});

function mount(strict: boolean): void {
  const ui = (
    <PathfinderVisualizer
      initialAlgorithm="bfs"
      theme="dark"
      onToggleTheme={() => {}}
      onBackToWelcome={() => {}}
    />
  );
  act(() => root.render(strict ? <StrictMode>{ui}</StrictMode> : ui));

  gridEl = container.querySelector<HTMLElement>('[role="grid"]')!;
  gridEl.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      right: GRID_COLS * CELL,
      bottom: GRID_ROWS * CELL,
      width: GRID_COLS * CELL,
      height: GRID_ROWS * CELL,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
}

const px = (index: number) => index * CELL + CELL / 2;

const buttonByLabel = (label: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const buttonByText = (text: string) =>
  [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
const cell = (row: number, col: number) =>
  container.querySelector<HTMLElement>(`[aria-label^="Row ${row + 1}, Column ${col + 1}"]`)!;
const cellLabel = (row: number, col: number) => cell(row, col).getAttribute('aria-label') ?? '';
const isWall = (row: number, col: number) => cellLabel(row, col).includes(', Wall');

const click = (el: HTMLElement) => act(() => el.click());

function setInput(selector: string, value: number): void {
  const input = container.querySelector<HTMLInputElement>(selector)!;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setter.call(input, String(value));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function pointer(target: Element, type: string, x: number, y: number): void {
  act(() => {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        pointerId: 1,
        pointerType: 'mouse',
      })
    );
  });
}

/** Press on one cell, optionally slide to another cell in ONE move event, then release. */
function stroke(from: [number, number], to?: [number, number]): void {
  pointer(cell(from[0], from[1]), 'pointerdown', px(from[1]), px(from[0]));
  if (to) pointer(gridEl, 'pointermove', px(to[1]), px(to[0]));
  pointer(gridEl, 'pointerup', 0, 0);
}

/** "12 / 345" scrubber read-out. */
function counter(): { frame: number; total: number } {
  const match = /(\d+) \/ (\d+)/.exec(container.textContent ?? '');
  if (!match) throw new Error('step counter not found');
  return { frame: Number(match[1]), total: Number(match[2]) };
}

const telemetry = () => container.querySelector('#metrics-heading')!.parentElement!.textContent!;
const isPlayingNow = () => buttonByLabel('Pause simulation') !== null;

/**
 * Run BFS, then jump the scrubber to the last frame so the search is "finished".
 * Note: starting a search resets the brush to Default, so choose a brush afterwards.
 */
function finishSearch(): void {
  click(buttonByLabel('Step forward'));
  setInput('#step-scrubber', counter().total);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe.each([
  { name: 'StrictMode', strict: true },
  { name: 'no StrictMode', strict: false },
])('PathfinderVisualizer state updaters ($name)', ({ strict }) => {
  describe('handlePaintCell', () => {
    it('recomputes exactly once for one painted cell and stays finished', () => {
      mount(strict);
      finishSearch();
      click(buttonByText('Wall')); // stepping resets the brush, so pick it afterwards
      expect(telemetry()).toContain('Path Found');
      searchSpy.mockClear();

      stroke([3, 10]);

      expect(isWall(3, 10)).toBe(true);
      expect(searchSpy).toHaveBeenCalledTimes(1);
      // The trace now describes the new grid, and playback is parked on its last frame.
      const { frame, total } = counter();
      expect(frame).toBe(total);
      expect(telemetry()).toContain('Path Found');
      expect(purity.violations).toEqual([]);
      expect(consoleError).not.toHaveBeenCalled();
      expect(consoleWarn).not.toHaveBeenCalled();
    });

    it('shows the result for the NEW grid after painting', () => {
      mount(strict);
      finishSearch();
      click(buttonByText('Wall')); // stepping resets the brush, so pick it afterwards

      stroke([3, 10]);

      const expectedGrid = createEmptyGrid(GRID_ROWS, GRID_COLS);
      expectedGrid[3][10].isWall = true;
      const expected = realRunPathfinding(expectedGrid, START, TARGET, 'bfs', 'manhattan', false);
      expect(counter()).toEqual({ frame: expected.totalFrames, total: expected.totalFrames });
    });

    it('applies every cell of a fast stroke that spans many cells in one event', () => {
      mount(strict);
      finishSearch();
      click(buttonByText('Wall')); // stepping resets the brush, so pick it afterwards

      // One pointermove crosses cells (3,3)..(3,12): handlePaintCell is called repeatedly
      // within a single event, so each call must build on the previous result.
      stroke([3, 2], [3, 12]);

      for (let col = 2; col <= 12; col++) expect(isWall(3, col)).toBe(true);
      expect(isWall(3, 13)).toBe(false);

      const expectedGrid = createEmptyGrid(GRID_ROWS, GRID_COLS);
      for (let col = 2; col <= 12; col++) expectedGrid[3][col].isWall = true;
      const expected = realRunPathfinding(expectedGrid, START, TARGET, 'bfs', 'manhattan', false);
      expect(counter().total).toBe(expected.totalFrames);
      expect(purity.violations).toEqual([]);
    });

    it('never paints over the start or target cell', () => {
      mount(strict);
      finishSearch();
      click(buttonByText('Wall')); // stepping resets the brush, so pick it afterwards

      stroke([9, 0], [9, 34]);

      expect(cellLabel(START.row, START.col)).toContain('Start node');
      expect(cellLabel(TARGET.row, TARGET.col)).toContain('Target node');
      expect(isWall(START.row, START.col)).toBe(false);
      expect(isWall(TARGET.row, TARGET.col)).toBe(false);
      // Every other cell on the row became a wall; start and target are intact.
      let walls = 0;
      for (let col = 0; col < GRID_COLS; col++) if (isWall(9, col)) walls++;
      expect(walls).toBe(GRID_COLS - 2);

      // The displayed result matches an independent search of that exact grid.
      const expectedGrid = createEmptyGrid(GRID_ROWS, GRID_COLS);
      for (let col = 0; col < GRID_COLS; col++) {
        if (col !== START.col && col !== TARGET.col) expectedGrid[9][col].isWall = true;
      }
      const expected = realRunPathfinding(expectedGrid, START, TARGET, 'bfs', 'manhattan', false);
      expect(counter().total).toBe(expected.totalFrames);
      expect(purity.violations).toEqual([]);
    });

    it('stops playback and clears the trace when painting during a run', () => {
      mount(strict);
      click(buttonByLabel('Play simulation'));
      expect(telemetry()).toContain('Exploring');
      click(buttonByText('Wall')); // starting a run switches to the default brush
      searchSpy.mockClear();

      stroke([3, 10]);

      expect(isWall(3, 10)).toBe(true);
      expect(searchSpy).not.toHaveBeenCalled();
      expect(telemetry()).toContain('Ready');
      expect(counter()).toEqual({ frame: 0, total: 0 });
      expect(buttonByLabel('Play simulation')).not.toBeNull();
      expect(purity.violations).toEqual([]);
      expect(consoleError).not.toHaveBeenCalled();
    });

    it('does not run a search when there is no trace', () => {
      mount(strict);
      click(buttonByText('Wall'));

      stroke([3, 10]);

      expect(isWall(3, 10)).toBe(true);
      expect(searchSpy).not.toHaveBeenCalled();
      expect(counter()).toEqual({ frame: 0, total: 0 });
      expect(purity.violations).toEqual([]);
    });

    it('does nothing when the cell already has the requested state', () => {
      mount(strict);
      click(buttonByLabel('Play simulation'));
      click(buttonByText('Erase'));
      searchSpy.mockClear();

      stroke([3, 10]); // erasing an empty cell changes nothing

      expect(telemetry()).toContain('Exploring');
      expect(searchSpy).not.toHaveBeenCalled();
      expect(isPlayingNow()).toBe(true);
    });

    it('keeps terrain painting working', () => {
      mount(strict);
      finishSearch();
      click(buttonByText('Terrain')); // stepping resets the brush, so pick it afterwards
      searchSpy.mockClear();

      stroke([4, 6], [4, 8]);

      for (let col = 6; col <= 8; col++) {
        expect(cellLabel(4, col)).toContain('Weighted terrain cost 5');
      }
      expect(purity.violations).toEqual([]);
    });
  });

  describe('grid commits stay in sync with what is on screen', () => {
    it('painting after Clear Grid builds on the cleared grid', () => {
      mount(strict);
      click(buttonByText('Wall'));
      stroke([3, 10]);
      expect(isWall(3, 10)).toBe(true);

      click(buttonByText('Clear Grid'));
      expect(isWall(3, 10)).toBe(false);

      click(buttonByText('Wall')); // Clear Grid resets the brush
      stroke([3, 11]);
      expect(isWall(3, 11)).toBe(true);
      expect(isWall(3, 10)).toBe(false); // the old wall must not come back
      expect(purity.violations).toEqual([]);
    });

    it('painting after loading a pattern builds on that pattern', () => {
      mount(strict);
      const select = container.querySelector<HTMLSelectElement>('#maze-preset-select')!;
      act(() => {
        select.value = 'spiral-corridor'; // deterministic preset
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });

      const expected = generateMazePreset('spiral-corridor', START, TARGET, 5);
      const wallCount = () =>
        container.querySelectorAll('[role="gridcell"][aria-label*=", Wall"]').length;
      const expectedWalls = expected.flat().filter((c) => c.isWall);
      expect(expectedWalls.length).toBeGreaterThan(20);
      expect(wallCount()).toBe(expectedWalls.length);

      // Erase one wall: every other wall of the pattern must still be there afterwards.
      const victim = expectedWalls[0];
      click(buttonByText('Erase'));
      stroke([victim.row, victim.col]);

      expect(isWall(victim.row, victim.col)).toBe(false);
      expect(wallCount()).toBe(expectedWalls.length - 1);
      expect(purity.violations).toEqual([]);
    });

    it('painting while a result is showing, after Clear Grid, recomputes for the cleared grid', () => {
      mount(strict);
      click(buttonByText('Wall'));
      stroke([3, 10]);
      click(buttonByText('Clear Grid'));
      finishSearch();
      click(buttonByText('Wall'));
      stroke([5, 5]);

      const expectedGrid = createEmptyGrid(GRID_ROWS, GRID_COLS);
      expectedGrid[5][5].isWall = true; // and NOT (3,10)
      const expected = realRunPathfinding(expectedGrid, START, TARGET, 'bfs', 'manhattan', false);
      expect(counter().total).toBe(expected.totalFrames);
    });
  });

  describe('playback loop', () => {
    it('plays to the final frame, stops there once, and does not search again', () => {
      vi.useFakeTimers();
      mount(strict);
      setInput('#speed-slider', 10); // 12ms per tick, 4 frames per tick
      click(buttonByLabel('Play simulation'));
      expect(searchSpy).toHaveBeenCalledTimes(1);

      const seen: number[] = [counter().frame];
      for (let i = 0; i < 2000 && !telemetry().includes('Path Found'); i++) {
        act(() => {
          vi.advanceTimersByTime(12);
        });
        seen.push(counter().frame);
      }

      const { frame, total } = counter();
      expect(telemetry()).toContain('Path Found');
      expect(frame).toBe(total);
      expect(Math.max(...seen)).toBe(total); // never overshoots the last frame
      for (let i = 1; i < seen.length; i++) {
        expect(seen[i] - seen[i - 1]).toBeLessThanOrEqual(4);
        expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]);
      }
      expect(isPlayingNow()).toBe(false);
      expect(buttonByLabel('Play simulation')).not.toBeNull();
      expect(searchSpy).toHaveBeenCalledTimes(1);

      // No further ticks once finished.
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(counter()).toEqual({ frame, total });

      expect(purity.violations).toEqual([]);
      expect(consoleError).not.toHaveBeenCalled();
      expect(consoleWarn).not.toHaveBeenCalled();
    });

    it('still pauses and resumes from the same frame', () => {
      vi.useFakeTimers();
      mount(strict);
      setInput('#speed-slider', 10);
      click(buttonByLabel('Play simulation'));
      for (let i = 0; i < 5; i++) {
        act(() => {
          vi.advanceTimersByTime(12);
        });
      }
      click(buttonByLabel('Pause simulation'));
      const paused = counter().frame;
      expect(paused).toBeGreaterThan(1);

      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(counter().frame).toBe(paused); // paused means paused

      click(buttonByLabel('Play simulation'));
      act(() => {
        vi.advanceTimersByTime(12);
      });
      expect(counter().frame).toBe(paused + 4);
      expect(searchSpy).toHaveBeenCalledTimes(1); // resuming does not recompute
      expect(purity.violations).toEqual([]);
    });
  });
});
