import { CellData, Coord, GRID_COLS, GRID_ROWS, MazePreset, TERRAIN_WEIGHT } from '../types';

export function createEmptyGrid(rows = GRID_ROWS, cols = GRID_COLS): CellData[][] {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => ({
      row,
      col,
      isWall: false,
      weight: 1,
    }))
  );
}

function isProtected(row: number, col: number, start: Coord, target: Coord): boolean {
  return (
    (row === start.row && col === start.col) ||
    (row === target.row && col === target.col)
  );
}

function clearAroundEndpoints(grid: CellData[][], start: Coord, target: Coord): void {
  grid[start.row][start.col].isWall = false;
  grid[start.row][start.col].weight = 1;
  grid[target.row][target.col].isWall = false;
  grid[target.row][target.col].weight = 1;
}

function generateRecursiveDivision(start: Coord, target: Coord): CellData[][] {
  const grid = createEmptyGrid();
  const rows = grid.length;
  const cols = grid[0].length;

  // Perimeter border walls
  for (let r = 0; r < rows; r++) {
    grid[r][0].isWall = true;
    grid[r][cols - 1].isWall = true;
  }
  for (let c = 0; c < cols; c++) {
    grid[0][c].isWall = true;
    grid[rows - 1][c].isWall = true;
  }

  function divide(minR: number, maxR: number, minC: number, maxC: number): void {
    const height = maxR - minR + 1;
    const width = maxC - minC + 1;
    if (height < 3 || width < 3) return;

    const horizontal = height > width ? true : width > height ? false : Math.random() < 0.5;

    if (horizontal) {
      const possibleRows: number[] = [];
      for (let r = minR + 1; r <= maxR - 1; r += 2) possibleRows.push(r);
      if (possibleRows.length === 0) return;

      const wallRow = possibleRows[Math.floor(Math.random() * possibleRows.length)];
      const passageCols: number[] = [];
      for (let c = minC; c <= maxC; c += 2) passageCols.push(c);
      const passageCol = passageCols[Math.floor(Math.random() * passageCols.length)];

      for (let c = minC; c <= maxC; c++) {
        if (c !== passageCol && !isProtected(wallRow, c, start, target)) {
          grid[wallRow][c].isWall = true;
        }
      }

      divide(minR, wallRow - 1, minC, maxC);
      divide(wallRow + 1, maxR, minC, maxC);
    } else {
      const possibleCols: number[] = [];
      for (let c = minC + 1; c <= maxC - 1; c += 2) possibleCols.push(c);
      if (possibleCols.length === 0) return;

      const wallCol = possibleCols[Math.floor(Math.random() * possibleCols.length)];
      const passageRows: number[] = [];
      for (let r = minR; r <= maxR; r += 2) passageRows.push(r);
      const passageRow = passageRows[Math.floor(Math.random() * passageRows.length)];

      for (let r = minR; r <= maxR; r++) {
        if (r !== passageRow && !isProtected(r, wallCol, start, target)) {
          grid[r][wallCol].isWall = true;
        }
      }

      divide(minR, maxR, minC, wallCol - 1);
      divide(minR, maxR, wallCol + 1, maxC);
    }
  }

  divide(1, rows - 2, 1, cols - 2);
  clearAroundEndpoints(grid, start, target);
  return grid;
}

function generateSpiralCorridor(start: Coord, target: Coord): CellData[][] {
  const grid = createEmptyGrid();
  const rows = grid.length;
  const cols = grid[0].length;

  let top = 2;
  let bottom = rows - 3;
  let left = 3;
  let right = cols - 4;
  let layer = 0;

  while (top < bottom - 1 && left < right - 2) {
    for (let c = left; c <= right; c++) {
      if (layer % 2 === 0 && c === right - 1) continue;
      if (!isProtected(top, c, start, target)) grid[top][c].isWall = true;
    }
    for (let r = top; r <= bottom; r++) {
      if (layer % 2 === 1 && r === top + 1) continue;
      if (!isProtected(r, right, start, target)) grid[r][right].isWall = true;
    }
    for (let c = left; c <= right; c++) {
      if (layer % 2 === 1 && c === left + 1) continue;
      if (!isProtected(bottom, c, start, target)) grid[bottom][c].isWall = true;
    }
    for (let r = top + 2; r <= bottom; r++) {
      if (layer % 2 === 0 && r === bottom - 1) continue;
      if (!isProtected(r, left, start, target)) grid[r][left].isWall = true;
    }

    top += 2;
    bottom -= 2;
    left += 3;
    right -= 3;
    layer++;
  }

  clearAroundEndpoints(grid, start, target);
  return grid;
}

function generateRandomObstacles(
  start: Coord,
  target: Coord,
  terrainWeight = TERRAIN_WEIGHT
): CellData[][] {
  const grid = createEmptyGrid();
  const rows = grid.length;
  const cols = grid[0].length;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (isProtected(r, c, start, target)) continue;
      const roll = Math.random();
      if (roll < 0.26) {
        grid[r][c].isWall = true;
      } else if (roll < 0.36) {
        grid[r][c].weight = terrainWeight;
      }
    }
  }

  clearAroundEndpoints(grid, start, target);
  return grid;
}

export function generateMazePreset(
  preset: MazePreset,
  start: Coord,
  target: Coord,
  terrainWeight = TERRAIN_WEIGHT
): CellData[][] {
  switch (preset) {
    case 'recursive-division':
      return generateRecursiveDivision(start, target);
    case 'spiral-corridor':
      return generateSpiralCorridor(start, target);
    case 'random-obstacles':
      return generateRandomObstacles(start, target, terrainWeight);
  }
}
