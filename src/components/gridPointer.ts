import { Coord } from '../types';

export interface PointerRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Map a viewport position to a grid cell using plain coordinate maths.
 *
 * Touch pointers are implicitly captured by the element that received `pointerdown`, so
 * `pointerenter`/`pointerover` never fire on the cells the finger later crosses. Reading
 * the position from `pointermove` and converting it here works for every pointer type.
 *
 * `rect` is the bounding box of the whole grid element. The 1px gutters and padding are
 * treated as part of the cells, which is accurate to well under a cell width.
 * Returns null when the point is outside the grid.
 */
export function getCellFromPoint(
  rect: PointerRect,
  rows: number,
  cols: number,
  clientX: number,
  clientY: number
): Coord | null {
  if (rows <= 0 || cols <= 0 || rect.width <= 0 || rect.height <= 0) return null;

  const x = clientX - rect.left;
  const y = clientY - rect.top;
  if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;

  return {
    row: Math.min(rows - 1, Math.floor((y / rect.height) * rows)),
    col: Math.min(cols - 1, Math.floor((x / rect.width) * cols)),
  };
}

/**
 * Cells on the straight line after `from`, up to and including `to` (Bresenham).
 * A finger or mouse can cross several cells between two pointermove events; filling the
 * line stops fast strokes from leaving gaps. Returns [] when both cells are the same.
 */
export function interpolateCells(from: Coord, to: Coord): Coord[] {
  const cells: Coord[] = [];
  let row = from.row;
  let col = from.col;
  const dRow = Math.abs(to.row - row);
  const dCol = Math.abs(to.col - col);
  const stepRow = row < to.row ? 1 : -1;
  const stepCol = col < to.col ? 1 : -1;
  let err = dCol - dRow;

  while (row !== to.row || col !== to.col) {
    const doubled = 2 * err;
    if (doubled > -dRow) {
      err -= dRow;
      col += stepCol;
    }
    if (doubled < dCol) {
      err += dCol;
      row += stepRow;
    }
    cells.push({ row, col });
  }
  return cells;
}
