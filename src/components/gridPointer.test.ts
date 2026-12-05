import { describe, expect, it } from 'vitest';
import { getCellFromPoint, interpolateCells } from './gridPointer';

// A 35x19 grid drawn at (100, 50), 10px per cell => 350 x 190.
const RECT = { left: 100, top: 50, width: 350, height: 190 };
const ROWS = 19;
const COLS = 35;

describe('getCellFromPoint', () => {
  it('maps cell centres to the right row and column', () => {
    for (const [row, col] of [[0, 0], [3, 2], [9, 4], [18, 34], [10, 17]]) {
      const x = RECT.left + col * 10 + 5;
      const y = RECT.top + row * 10 + 5;
      expect(getCellFromPoint(RECT, ROWS, COLS, x, y)).toEqual({ row, col });
    }
  });

  it('handles cell boundaries consistently', () => {
    expect(getCellFromPoint(RECT, ROWS, COLS, 100, 50)).toEqual({ row: 0, col: 0 });
    expect(getCellFromPoint(RECT, ROWS, COLS, 109.9, 59.9)).toEqual({ row: 0, col: 0 });
    expect(getCellFromPoint(RECT, ROWS, COLS, 110, 60)).toEqual({ row: 1, col: 1 });
  });

  it('keeps the far edges inside the last row and column', () => {
    expect(getCellFromPoint(RECT, ROWS, COLS, 450, 240)).toEqual({ row: 18, col: 34 });
  });

  it('returns null for points outside the grid', () => {
    expect(getCellFromPoint(RECT, ROWS, COLS, 99, 100)).toBeNull();
    expect(getCellFromPoint(RECT, ROWS, COLS, 451, 100)).toBeNull();
    expect(getCellFromPoint(RECT, ROWS, COLS, 200, 49)).toBeNull();
    expect(getCellFromPoint(RECT, ROWS, COLS, 200, 241)).toBeNull();
  });

  it('copes with a scaled, non-square cell grid and degenerate input', () => {
    const wide = { left: 0, top: 0, width: 700, height: 190 };
    expect(getCellFromPoint(wide, ROWS, COLS, 695, 5)).toEqual({ row: 0, col: 34 });
    expect(getCellFromPoint({ ...RECT, width: 0 }, ROWS, COLS, 100, 50)).toBeNull();
    expect(getCellFromPoint(RECT, 0, COLS, 120, 60)).toBeNull();
  });
});

describe('interpolateCells', () => {
  it('returns nothing when the cell has not changed', () => {
    expect(interpolateCells({ row: 4, col: 4 }, { row: 4, col: 4 })).toEqual([]);
  });

  it('excludes the start cell and includes the end cell', () => {
    expect(interpolateCells({ row: 3, col: 2 }, { row: 3, col: 5 })).toEqual([
      { row: 3, col: 3 },
      { row: 3, col: 4 },
      { row: 3, col: 5 },
    ]);
    expect(interpolateCells({ row: 5, col: 5 }, { row: 2, col: 5 })).toEqual([
      { row: 4, col: 5 },
      { row: 3, col: 5 },
      { row: 2, col: 5 },
    ]);
  });

  it('walks a pure diagonal one cell at a time', () => {
    expect(interpolateCells({ row: 0, col: 0 }, { row: 3, col: 3 })).toEqual([
      { row: 1, col: 1 },
      { row: 2, col: 2 },
      { row: 3, col: 3 },
    ]);
  });

  it('always produces a gap-free line that ends on the target (all directions)', () => {
    const from = { row: 9, col: 17 };
    for (let row = 0; row < ROWS; row += 3) {
      for (let col = 0; col < COLS; col += 4) {
        const to = { row, col };
        const cells = interpolateCells(from, to);
        const steps = Math.max(Math.abs(row - from.row), Math.abs(col - from.col));

        expect(cells).toHaveLength(steps);
        if (steps > 0) expect(cells[cells.length - 1]).toEqual(to);

        let prev = from;
        for (const cell of cells) {
          expect(Math.abs(cell.row - prev.row)).toBeLessThanOrEqual(1);
          expect(Math.abs(cell.col - prev.col)).toBeLessThanOrEqual(1);
          expect(cell.row === prev.row && cell.col === prev.col).toBe(false);
          prev = cell;
        }
      }
    }
  });

  it('is symmetric in length for steep and shallow lines', () => {
    expect(interpolateCells({ row: 0, col: 0 }, { row: 2, col: 10 })).toHaveLength(10);
    expect(interpolateCells({ row: 0, col: 0 }, { row: 10, col: 2 })).toHaveLength(10);
  });
});
