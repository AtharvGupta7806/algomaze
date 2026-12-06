// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyGrid } from '../algorithms/mazes';
import { BrushTool, CellData, Coord, GRID_COLS, GRID_ROWS } from '../types';
import { GridBoard } from './GridBoard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The grid is laid out as 35 x 19 cells of 10px, with its top-left corner at (0, 0).
const CELL = 10;
const START: Coord = { row: 9, col: 4 };
const TARGET: Coord = { row: 9, col: 30 };

const px = (index: number) => index * CELL + CELL / 2;

interface Harness {
  gridEl: HTMLElement;
  onPaintCell: ReturnType<typeof vi.fn>;
  onMoveEndpoint: ReturnType<typeof vi.fn>;
  onHoverCell: ReturnType<typeof vi.fn>;
  setPointerCapture: ReturnType<typeof vi.fn>;
  cell: (row: number, col: number) => HTMLElement;
  fire: (
    target: Element,
    type: string,
    x: number,
    y: number,
    pointerType?: string
  ) => void;
  paints: () => Array<[number, number, BrushTool]>;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function mount(brush: BrushTool, grid: CellData[][] = createEmptyGrid(GRID_ROWS, GRID_COLS)): Harness {
  const onPaintCell = vi.fn();
  const onMoveEndpoint = vi.fn();
  const onHoverCell = vi.fn();

  act(() => {
    root.render(
      <GridBoard
        grid={grid}
        start={START}
        target={TARGET}
        trace={null}
        frame={0}
        brush={brush}
        terrainWeight={5}
        algorithm="bfs"
        showCosts={false}
        onPaintCell={onPaintCell}
        onMoveEndpoint={onMoveEndpoint}
        onHoverCell={onHoverCell}
      />
    );
  });

  const gridEl = container.querySelector<HTMLElement>('[role="grid"]')!;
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
  const setPointerCapture = vi.fn();
  gridEl.setPointerCapture = setPointerCapture as unknown as typeof gridEl.setPointerCapture;

  return {
    gridEl,
    onPaintCell,
    onMoveEndpoint,
    onHoverCell,
    setPointerCapture,
    cell: (row, col) =>
      container.querySelector<HTMLElement>(`[aria-label^="Row ${row + 1}, Column ${col + 1}"]`)!,
    fire: (target, type, x, y, pointerType = 'touch') => {
      act(() => {
        target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            pointerId: 7,
            pointerType,
          })
        );
      });
    },
    paints: () => onPaintCell.mock.calls as Array<[number, number, BrushTool]>,
  };
}

describe('GridBoard touch drawing', () => {
  it('paints every cell the finger crosses, even though only the first cell sees the events', () => {
    const h = mount('wall');
    const first = h.cell(3, 2);

    h.fire(first, 'pointerdown', px(2), px(3));
    // With implicit touch capture every later event is dispatched on the first cell.
    for (let col = 3; col <= 8; col++) h.fire(first, 'pointermove', px(col), px(3));

    expect(h.paints()).toEqual(
      [2, 3, 4, 5, 6, 7, 8].map((col) => [3, col, 'wall'])
    );
  });

  it('also works when the grid itself receives the moves (explicit capture target)', () => {
    const h = mount('wall');
    h.fire(h.cell(3, 2), 'pointerdown', px(2), px(3));
    for (let col = 3; col <= 6; col++) h.fire(h.gridEl, 'pointermove', px(col), px(3));
    expect(h.paints().map(([, col]) => col)).toEqual([2, 3, 4, 5, 6]);
  });

  it('captures the touch pointer on the grid element', () => {
    const h = mount('wall');
    h.fire(h.cell(3, 2), 'pointerdown', px(2), px(3), 'touch');
    expect(h.setPointerCapture).toHaveBeenCalledTimes(1);
    expect(h.setPointerCapture).toHaveBeenCalledWith(7);
  });

  it('does not throw if pointer capture is refused', () => {
    const h = mount('wall');
    h.setPointerCapture.mockImplementation(() => {
      throw new DOMException('No active pointer', 'NotFoundError');
    });
    expect(() => h.fire(h.cell(3, 2), 'pointerdown', px(2), px(3))).not.toThrow();
    expect(h.paints()).toEqual([[3, 2, 'wall']]);
  });

  it('fills the gap when one move event jumps across many cells', () => {
    const h = mount('wall');
    h.fire(h.cell(3, 2), 'pointerdown', px(2), px(3));
    h.fire(h.gridEl, 'pointermove', px(20), px(3));

    expect(h.paints().map(([, col]) => col)).toEqual(
      Array.from({ length: 19 }, (_, i) => 2 + i)
    );
  });

  it('draws a continuous diagonal line across a big jump', () => {
    const h = mount('wall');
    h.fire(h.cell(1, 1), 'pointerdown', px(1), px(1));
    h.fire(h.gridEl, 'pointermove', px(9), px(5));

    const cells = h.paints().map(([row, col]) => ({ row, col }));
    expect(cells[0]).toEqual({ row: 1, col: 1 });
    expect(cells[cells.length - 1]).toEqual({ row: 5, col: 9 });
    for (let i = 1; i < cells.length; i++) {
      expect(Math.abs(cells[i].row - cells[i - 1].row)).toBeLessThanOrEqual(1);
      expect(Math.abs(cells[i].col - cells[i - 1].col)).toBeLessThanOrEqual(1);
    }
  });

  it('keeps the inspector in step with the finger on touch', () => {
    const h = mount('wall');
    h.fire(h.cell(3, 2), 'pointerdown', px(2), px(3));
    h.fire(h.gridEl, 'pointermove', px(5), px(3));
    expect(h.onHoverCell).toHaveBeenLastCalledWith({ row: 3, col: 5 });
  });

  it('ignores moves outside the grid and does not draw a line across it on re-entry', () => {
    const h = mount('wall');
    h.fire(h.cell(3, 2), 'pointerdown', px(2), px(3));
    h.fire(h.gridEl, 'pointermove', px(4), px(3)); // paints cols 3-4
    h.onPaintCell.mockClear();

    h.fire(h.gridEl, 'pointermove', px(4), -40); // above the grid
    h.fire(h.gridEl, 'pointermove', px(30), -40); // still outside
    expect(h.paints()).toEqual([]);

    h.fire(h.gridEl, 'pointermove', px(30), px(15)); // re-enter far away
    expect(h.paints()).toEqual([[15, 30, 'wall']]);
  });

  it('stops drawing after pointerup and after pointercancel', () => {
    const h = mount('wall');
    h.fire(h.cell(3, 2), 'pointerdown', px(2), px(3));
    h.fire(h.gridEl, 'pointerup', px(2), px(3));
    h.onPaintCell.mockClear();
    h.fire(h.gridEl, 'pointermove', px(8), px(3));
    expect(h.paints()).toEqual([]);

    h.fire(h.cell(5, 2), 'pointerdown', px(2), px(5));
    h.fire(h.gridEl, 'pointercancel', px(2), px(5));
    h.onPaintCell.mockClear();
    h.fire(h.gridEl, 'pointermove', px(8), px(5));
    expect(h.paints()).toEqual([]);
  });
});

describe('GridBoard existing interaction modes', () => {
  it('mouse drawing still works and never takes pointer capture', () => {
    const h = mount('wall');
    h.fire(h.cell(3, 2), 'pointerdown', px(2), px(3), 'mouse');
    // A mouse is not captured, so each move is dispatched on the cell under it.
    for (let col = 3; col <= 5; col++) {
      h.fire(h.cell(3, col), 'pointermove', px(col), px(3), 'mouse');
    }
    expect(h.paints().map(([, col]) => col)).toEqual([2, 3, 4, 5]);
    expect(h.setPointerCapture).not.toHaveBeenCalled();
  });

  it('mouse hover still comes from pointerenter, not pointermove', () => {
    const h = mount('wall');
    h.fire(h.cell(3, 2), 'pointerover', px(2), px(3), 'mouse');
    h.onHoverCell.mockClear();
    h.fire(h.cell(3, 2), 'pointerdown', px(2), px(3), 'mouse');
    h.fire(h.cell(3, 3), 'pointermove', px(3), px(3), 'mouse');
    expect(h.onHoverCell).not.toHaveBeenCalled();
  });

  it('does nothing in default mode (so the page can scroll)', () => {
    const h = mount('default');
    h.fire(h.cell(3, 2), 'pointerdown', px(2), px(3));
    h.fire(h.gridEl, 'pointermove', px(10), px(3));
    expect(h.onPaintCell).not.toHaveBeenCalled();
    expect(h.onMoveEndpoint).not.toHaveBeenCalled();
    expect(h.setPointerCapture).not.toHaveBeenCalled();
  });

  it('starting on a wall erases while dragging (wall brush toggle)', () => {
    const grid = createEmptyGrid(GRID_ROWS, GRID_COLS);
    grid[3][2].isWall = true;
    const h = mount('wall', grid);
    h.fire(h.cell(3, 2), 'pointerdown', px(2), px(3));
    h.fire(h.gridEl, 'pointermove', px(4), px(3));
    expect(h.paints()).toEqual([
      [3, 2, 'erase'],
      [3, 3, 'erase'],
      [3, 4, 'erase'],
    ]);
  });

  it('terrain brush paints terrain, and the erase brush erases', () => {
    const terrain = mount('weight');
    terrain.fire(terrain.cell(3, 2), 'pointerdown', px(2), px(3));
    terrain.fire(terrain.gridEl, 'pointermove', px(4), px(3));
    expect(terrain.paints().every(([, , tool]) => tool === 'weight')).toBe(true);
    expect(terrain.paints()).toHaveLength(3);
    act(() => root.unmount());
    root = createRoot(container);

    const erase = mount('erase');
    erase.fire(erase.cell(3, 2), 'pointerdown', px(2), px(3));
    erase.fire(erase.gridEl, 'pointermove', px(4), px(3));
    expect(erase.paints().every(([, , tool]) => tool === 'erase')).toBe(true);
    expect(erase.paints()).toHaveLength(3);
  });

  it('dragging the start node by touch moves it and paints nothing', () => {
    const h = mount('wall');
    h.fire(h.cell(START.row, START.col), 'pointerdown', px(START.col), px(START.row));
    h.fire(h.gridEl, 'pointermove', px(6), px(START.row));
    h.fire(h.gridEl, 'pointermove', px(8), px(11));

    expect(h.onMoveEndpoint.mock.calls).toEqual([
      ['start', START.row, 6],
      ['start', 11, 8],
    ]);
    expect(h.onPaintCell).not.toHaveBeenCalled();
  });

  it('dragging the target node by touch moves it and paints nothing', () => {
    const h = mount('weight');
    h.fire(h.cell(TARGET.row, TARGET.col), 'pointerdown', px(TARGET.col), px(TARGET.row));
    h.fire(h.gridEl, 'pointermove', px(33), px(TARGET.row));
    expect(h.onMoveEndpoint.mock.calls).toEqual([['target', TARGET.row, 33]]);
    expect(h.onPaintCell).not.toHaveBeenCalled();
  });

  it('endpoint moves are not interpolated (the parent validates each destination)', () => {
    const h = mount('wall');
    h.fire(h.cell(START.row, START.col), 'pointerdown', px(START.col), px(START.row));
    h.fire(h.gridEl, 'pointermove', px(20), px(START.row));
    expect(h.onMoveEndpoint).toHaveBeenCalledTimes(1);
    expect(h.onMoveEndpoint).toHaveBeenCalledWith('start', START.row, 20);
  });
});
