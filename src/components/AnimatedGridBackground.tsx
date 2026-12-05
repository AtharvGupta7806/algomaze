import { useEffect, useRef } from 'react';

interface GridCoord {
  r: number;
  c: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  phase: number;
}

interface SteveBlock {
  fill: string;
  stroke: string;
}

type TerrainKind = 'grass' | 'dirt' | 'snow' | 'rock' | 'emerald' | 'gold';

interface SceneData {
  groundRow: number;
  steveTopR: number;
  steveLeftC: number;
  steveRightC: number;
  steveBlocks: Map<string, SteveBlock>;
  terrainBlocks: Map<string, TerrainKind>;
  mountainCells: Set<string>;
  excludedCells: Set<string>;
}

interface PathRun {
  cols: number;
  rows: number;
  groundRow: number;
  start: GridCoord;
  target: GridCoord;
  targetIsDiamondOre: boolean;
  obstacles: Set<string>;
  exploredOrder: GridCoord[];
  path: GridCoord[];
  exploreProgress: number;
  pathProgress: number;
  holdTimer: number;
  fadeAlpha: number;
  phase: 'exploring' | 'tracing' | 'holding' | 'fading';
}

// Compact 8x11 Minecraft Steve in dynamic running stride (facing right toward the mountains)
const RUNNING_STEVE_PATTERN: ReadonlyArray<string> = [
  '...HHHH.',
  '...HSSS.',
  '...HSWE.',
  '...SSGG.',
  '..TTTT..',
  '.STTTTS.',
  'S..TTT.S',
  '...PPP..',
  '..PP.PP.',
  '.PP...PP',
  '.K.....K',
];

// 15x10 Twin-peak snow-capped Mountain silhouette (rests directly on grass groundRow)
const MOUNTAIN_PATTERN: ReadonlyArray<string> = [
  '..........N....',
  '.........NNN...',
  '....N...NNNNN..',
  '...NNN..RRNRR..',
  '...RNR.RRRRRRR.',
  '..RRRRRRRRRRRR.',
  '.RRRRRRRRRRRRRR',
  '.RRRRRRRRRRRRRR',
  'RRRRRRRRRRRRRRR',
  'RRRRRRRRRRRRRRR',
];

const STEVE_PALETTE: Record<string, SteveBlock> = {
  H: { fill: 'rgba(92, 58, 38, 0.84)', stroke: 'rgba(180, 130, 96, 0.44)' },
  S: { fill: 'rgba(214, 162, 126, 0.82)', stroke: 'rgba(255, 226, 200, 0.44)' },
  W: { fill: 'rgba(248, 250, 252, 0.92)', stroke: 'rgba(255, 255, 255, 0.58)' },
  E: { fill: 'rgba(99, 102, 241, 0.94)', stroke: 'rgba(199, 210, 254, 0.62)' },
  G: { fill: 'rgba(112, 72, 48, 0.84)', stroke: 'rgba(186, 136, 104, 0.42)' },
  T: { fill: 'rgba(20, 184, 166, 0.82)', stroke: 'rgba(153, 246, 228, 0.50)' },
  P: { fill: 'rgba(67, 56, 202, 0.82)', stroke: 'rgba(165, 180, 252, 0.46)' },
  K: { fill: 'rgba(100, 116, 139, 0.84)', stroke: 'rgba(203, 213, 225, 0.46)' },
};

// 8x8 pixel-art Minecraft Diamond Pickaxe
const PICKAXE_PIXELS: ReadonlyArray<string> = [
  '..LLLL..',
  '.LD..DL.',
  '....BDL.',
  '...B..DL',
  '..B....D',
  '.B......',
  'B.......',
  '........',
];

// 8x8 pixel-art Minecraft Bread
const BREAD_PIXELS: ReadonlyArray<string> = [
  '........',
  '..CCCC..',
  '.CHHHMC.',
  'CHHMMMMC',
  'CMMMMMMC',
  'CMMMMMC.',
  '.CCCCC..',
  '........',
];

function keyOf(r: number, c: number): string {
  return `${r},${c}`;
}

function buildScene(
  cols: number,
  rows: number,
  width: number,
  cellSize: number,
  originX: number,
  originY: number,
  mode: 'fullscreen' | 'inline'
): SceneData {
  const steveBlocks = new Map<string, SteveBlock>();
  const terrainBlocks = new Map<string, TerrainKind>();
  const mountainCells = new Set<string>();
  const excludedCells = new Set<string>();

  const groundRow = Math.max(12, rows - 3);

  for (let c = 0; c < cols; c++) {
    if (groundRow < rows) {
      terrainBlocks.set(keyOf(groundRow, c), 'grass');
    }
    for (let r = groundRow + 1; r < rows; r++) {
      terrainBlocks.set(keyOf(r, c), 'dirt');
    }
  }

  // Place smaller Running Steve on the left side standing directly on groundRow
  const steveRows = RUNNING_STEVE_PATTERN.length;
  const steveCols = RUNNING_STEVE_PATTERN[0].length;
  const steveTopR = Math.max(0, groundRow - steveRows);
  const steveLeftC = Math.max(1, Math.floor(cols * 0.06));
  const steveRightC = steveLeftC + steveCols - 1;

  for (let pr = 0; pr < steveRows; pr++) {
    const line = RUNNING_STEVE_PATTERN[pr];
    for (let pc = 0; pc < steveCols; pc++) {
      const ch = line[pc];
      const style = STEVE_PALETTE[ch];
      if (!style) continue;
      const gr = steveTopR + pr;
      const gc = steveLeftC + pc;
      if (gr >= 0 && gr < rows && gc >= 0 && gc < cols) {
        steveBlocks.set(keyOf(gr, gc), style);
      }
    }
  }

  // Exclusion Zone 1: Everything behind Steve, covering Steve, and a 1-cell visual margin around him
  // This guarantees the pickaxe trail never originates behind Steve or touches/overlaps any Steve block.
  const steveSafeMinR = Math.max(0, steveTopR - 1);
  const steveSafeMaxR = Math.min(rows - 1, groundRow);
  const steveSafeMaxC = Math.min(cols - 1, steveRightC + 1);
  for (let r = steveSafeMinR; r <= steveSafeMaxR; r++) {
    for (let c = 0; c <= steveSafeMaxC; c++) {
      excludedCells.add(keyOf(r, c));
    }
  }

  // Exclusion Zone 2 (Desktop Fullscreen): Keep a generous clear gap around the top AlgoMaze logo & title
  if (mode === 'fullscreen') {
    const logoHalfW = Math.min(width * 0.32, 310);
    const logoMinX = width * 0.5 - logoHalfW;
    const logoMaxX = width * 0.5 + logoHalfW;
    const logoMaxY = 185; // Covers AlgoMaze logo + subtitle + clean breathing buffer below

    for (let r = 0; r < rows; r++) {
      const cellTop = originY + r * cellSize;
      if (cellTop > logoMaxY) break;
      for (let c = 0; c < cols; c++) {
        const cellRight = originX + (c + 1) * cellSize;
        const cellLeft = originX + c * cellSize;
        if (cellRight >= logoMinX && cellLeft <= logoMaxX) {
          excludedCells.add(keyOf(r, c));
        }
      }
    }
  }

  // Place Mountain on the right side resting directly on groundRow, with random emerald & gold ore
  const mtnRows = MOUNTAIN_PATTERN.length;
  const mtnCols = MOUNTAIN_PATTERN[0].length;
  const mtnTopR = Math.max(0, groundRow - mtnRows);
  const mtnLeftC = Math.max(
    steveRightC + 4,
    cols - mtnCols - Math.max(1, Math.floor(cols * 0.03))
  );

  for (let pr = 0; pr < mtnRows; pr++) {
    const line = MOUNTAIN_PATTERN[pr];
    for (let pc = 0; pc < mtnCols; pc++) {
      const ch = line[pc];
      if (ch === '.') continue;
      const gr = mtnTopR + pr;
      const gc = mtnLeftC + pc;
      if (gr < 0 || gr >= rows || gc < 0 || gc >= cols) continue;

      const k = keyOf(gr, gc);
      mountainCells.add(k);

      if (ch === 'N') {
        terrainBlocks.set(k, 'snow');
      } else {
        const roll = Math.random();
        if (roll < 0.11) {
          terrainBlocks.set(k, 'emerald');
        } else if (roll < 0.24) {
          terrainBlocks.set(k, 'gold');
        } else {
          terrainBlocks.set(k, 'rock');
        }
      }
    }
  }

  return {
    groundRow,
    steveTopR,
    steveLeftC,
    steveRightC,
    steveBlocks,
    terrainBlocks,
    mountainCells,
    excludedCells,
  };
}

function runWeightedSegment(
  cols: number,
  rows: number,
  from: GridCoord,
  to: GridCoord,
  obstacles: Set<string>,
  costFn: (r: number, c: number) => number
): { explored: GridCoord[]; path: GridCoord[] } {
  const dirs: ReadonlyArray<[number, number]> = [
    [-1, 0],
    [0, 1],
    [1, 0],
    [0, -1],
  ];

  const open: Array<{ coord: GridCoord; f: number; g: number }> = [
    {
      coord: from,
      g: 0,
      f: Math.abs(from.r - to.r) + Math.abs(from.c - to.c),
    },
  ];
  const gScore = new Map<string, number>([[keyOf(from.r, from.c), 0]]);
  const cameFrom = new Map<string, GridCoord>();
  const closed = new Set<string>();
  const explored: GridCoord[] = [];
  let found = false;

  while (open.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const current = open.splice(bestIdx, 1)[0];
    const curKey = keyOf(current.coord.r, current.coord.c);
    if (closed.has(curKey)) continue;
    closed.add(curKey);
    explored.push(current.coord);

    if (current.coord.r === to.r && current.coord.c === to.c) {
      found = true;
      break;
    }

    for (const [dr, dc] of dirs) {
      const nr = current.coord.r + dr;
      const nc = current.coord.c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nKey = keyOf(nr, nc);
      if (closed.has(nKey) || obstacles.has(nKey)) continue;

      const tentativeG = current.g + costFn(nr, nc);
      const prevG = gScore.get(nKey);
      if (prevG === undefined || tentativeG < prevG) {
        gScore.set(nKey, tentativeG);
        cameFrom.set(nKey, current.coord);
        const h = Math.abs(nr - to.r) + Math.abs(nc - to.c);
        open.push({ coord: { r: nr, c: nc }, g: tentativeG, f: tentativeG + h * 1.1 });
      }
    }
  }

  const path: GridCoord[] = [];
  if (found) {
    let cur: GridCoord | undefined = to;
    while (cur) {
      path.push(cur);
      if (cur.r === from.r && cur.c === from.c) break;
      cur = cameFrom.get(keyOf(cur.r, cur.c));
    }
    path.reverse();
  }

  return { explored, path };
}

function createPathRun(cols: number, rows: number, scene: SceneData, runIndex: number): PathRun {
  const { groundRow, steveRightC, mountainCells, excludedCells } = scene;
  const obstacles = new Set<string>(excludedCells);

  const isOpen = (r: number, c: number) =>
    r >= 0 && r < rows && c >= 0 && c < cols && !obstacles.has(keyOf(r, c));

  // Always start cleanly IN FRONT OF Steve (at least 2 cells right of Steve's front hand/foot)
  const startMinC = Math.min(cols - 3, steveRightC + 2);
  const startMaxC = Math.max(startMinC + 1, Math.floor(cols * 0.44));
  const startCandidates: GridCoord[] = [];

  for (let r = 1; r < rows - 1; r++) {
    for (let c = startMinC; c <= startMaxC; c++) {
      if (isOpen(r, c) && !mountainCells.has(keyOf(r, c))) {
        startCandidates.push({ r, c });
      }
    }
  }

  const start =
    startCandidates.length > 0
      ? startCandidates[Math.floor(Math.random() * startCandidates.length)]
      : { r: Math.max(1, groundRow - 2), c: Math.min(cols - 2, startMinC + 1) };

  // Alternate destination between Diamond Ore (in mountain / below grass line) and Bread (above/outside mountain)
  const wantDiamondSpot = runIndex % 2 === 0 ? true : Math.random() < 0.55;
  const diamondCandidates: GridCoord[] = [];
  const breadCandidates: GridCoord[] = [];

  const targetMinC = Math.max(startMinC + 4, Math.floor(cols * 0.52));
  for (let r = 1; r < rows; r++) {
    for (let c = targetMinC; c < cols - 1; c++) {
      if (!isOpen(r, c)) continue;
      const k = keyOf(r, c);
      const isBelowGrassOrInMountain = r > groundRow || mountainCells.has(k);
      if (isBelowGrassOrInMountain) {
        diamondCandidates.push({ r, c });
      } else if (r < groundRow && !mountainCells.has(k)) {
        breadCandidates.push({ r, c });
      }
    }
  }

  let target: GridCoord;
  if (wantDiamondSpot && diamondCandidates.length > 0) {
    target = diamondCandidates[Math.floor(Math.random() * diamondCandidates.length)];
  } else if (!wantDiamondSpot && breadCandidates.length > 0) {
    target = breadCandidates[Math.floor(Math.random() * breadCandidates.length)];
  } else if (diamondCandidates.length > 0) {
    target = diamondCandidates[Math.floor(Math.random() * diamondCandidates.length)];
  } else {
    target = { r: Math.max(1, groundRow - 3), c: Math.max(startMinC + 2, cols - 3) };
  }

  const targetKey = keyOf(target.r, target.c);
  const targetIsDiamondOre = target.r > groundRow || mountainCells.has(targetKey);

  // Pick a distinct winding archetype + randomized harmonic cost field so every run takes an interesting multi-turn path
  const archetype = (runIndex + Math.floor(Math.random() * 3)) % 4;
  const phaseA = Math.random() * Math.PI * 2;
  const phaseB = Math.random() * Math.PI * 2;
  const freqR = 0.45 + Math.random() * 0.45;
  const freqC = 0.35 + Math.random() * 0.4;

  const costFn = (r: number, c: number) =>
    1 + 3.2 * Math.abs(Math.sin(r * freqR + phaseA) * Math.cos(c * freqC + phaseB));

  // Select 1 or 2 open intermediate waypoints to produce dramatic turns, loops, S-curves, or underground dives
  const pickOpenNear = (targetR: number, targetC: number, radius = 4): GridCoord | null => {
    const pool: GridCoord[] = [];
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        const rr = targetR + dr;
        const cc = targetC + dc;
        if (rr < 1 || rr >= rows || cc < startMinC || cc >= cols - 1) continue;
        if (isOpen(rr, cc)) pool.push({ r: rr, c: cc });
      }
    }
    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const midC1 = Math.floor(start.c + (target.c - start.c) * 0.36);
  const midC2 = Math.floor(start.c + (target.c - start.c) * 0.72);
  const waypoints: GridCoord[] = [start];

  if (archetype === 0) {
    // S-curve: swoop down near grass, then swing upward before entering target
    const wp1 = pickOpenNear(Math.min(rows - 1, groundRow - 1), midC1, 3);
    const wp2 = pickOpenNear(Math.max(2, Math.floor(groundRow * 0.45)), midC2, 3);
    if (wp1) waypoints.push(wp1);
    if (wp2) waypoints.push(wp2);
  } else if (archetype === 1) {
    // Underground dive: dip below the grass line, zigzag, and climb into the target
    const wp1 = pickOpenNear(Math.min(rows - 1, groundRow + 1), midC1, 2);
    const wp2 = pickOpenNear(Math.min(rows - 1, groundRow + 1), midC2, 2);
    if (wp1) waypoints.push(wp1);
    if (wp2) waypoints.push(wp2);
  } else if (archetype === 2) {
    // High arc detour over center-right, then drop diagonally downward
    const wp1 = pickOpenNear(Math.max(2, Math.floor(groundRow * 0.35)), midC1, 3);
    const wp2 = pickOpenNear(Math.min(rows - 2, groundRow - 2), midC2, 3);
    if (wp1) waypoints.push(wp1);
    if (wp2) waypoints.push(wp2);
  } else {
    // Wide wandering single-detour curve with sharp turns
    const swingUp = start.r > groundRow * 0.55;
    const wp = pickOpenNear(
      swingUp ? Math.max(2, Math.floor(groundRow * 0.32)) : Math.min(rows - 1, groundRow + 1),
      Math.floor((start.c + target.c) / 2),
      4
    );
    if (wp) waypoints.push(wp);
  }
  waypoints.push(target);

  // Stitch multi-segment weighted A* exploration & deduplicated winding path
  const exploredOrder: GridCoord[] = [];
  const exploredSeen = new Set<string>();
  const path: GridCoord[] = [];
  const pathUsed = new Set<string>();

  for (let i = 0; i < waypoints.length - 1; i++) {
    const segFrom = waypoints[i];
    const segTo = waypoints[i + 1];
    // Discourage backtracking over already-laid path segments so the combined path looks crisp and intentional
    const segObstacles = new Set<string>(obstacles);
    pathUsed.forEach((k) => {
      if (k !== keyOf(segFrom.r, segFrom.c) && k !== keyOf(segTo.r, segTo.c)) {
        segObstacles.add(k);
      }
    });

    let seg = runWeightedSegment(cols, rows, segFrom, segTo, segObstacles, costFn);
    // Fallback without self-avoidance if a tight corner gets pinched
    if (seg.path.length === 0) {
      seg = runWeightedSegment(cols, rows, segFrom, segTo, obstacles, costFn);
    }

    for (const c of seg.explored) {
      const k = keyOf(c.r, c.c);
      if (!exploredSeen.has(k)) {
        exploredSeen.add(k);
        exploredOrder.push(c);
      }
    }

    for (let j = 0; j < seg.path.length; j++) {
      if (i > 0 && j === 0) continue; // Avoid duplicating junction cell
      const cell = seg.path[j];
      path.push(cell);
      pathUsed.add(keyOf(cell.r, cell.c));
    }
  }

  return {
    cols,
    rows,
    groundRow,
    start,
    target,
    targetIsDiamondOre,
    obstacles,
    exploredOrder,
    path,
    exploreProgress: 0,
    pathProgress: 0,
    holdTimer: 0,
    fadeAlpha: 1,
    phase: 'exploring',
  };
}

function drawTerrainCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  kind: TerrainKind
) {
  const pad = 1;
  const bx = x + pad;
  const by = y + pad;
  const bw = size - pad * 2;
  const bh = size - pad * 2;

  if (kind === 'grass') {
    ctx.fillStyle = 'rgba(120, 74, 42, 0.56)';
    ctx.fillRect(bx, by, bw, bh);
    const grassH = Math.max(3, Math.floor(bh * 0.34));
    ctx.fillStyle = 'rgba(34, 197, 94, 0.70)';
    ctx.fillRect(bx, by, bw, grassH);
    ctx.fillStyle = 'rgba(22, 163, 74, 0.64)';
    const tooth = Math.max(2, Math.floor(bw / 4));
    ctx.fillRect(bx + tooth, by + grassH, tooth, Math.max(2, Math.floor(grassH * 0.45)));
    ctx.fillRect(bx + tooth * 3, by + grassH, Math.max(2, bw - tooth * 3), Math.max(2, Math.floor(grassH * 0.4)));
    ctx.strokeStyle = 'rgba(134, 239, 172, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  } else if (kind === 'dirt') {
    ctx.fillStyle = 'rgba(104, 62, 34, 0.50)';
    ctx.fillRect(bx, by, bw, bh);
    const p = Math.max(2, Math.floor(bw / 5));
    ctx.fillStyle = 'rgba(72, 42, 22, 0.45)';
    ctx.fillRect(bx + p, by + p, p, p);
    ctx.fillRect(bx + p * 3, by + p * 2.5, p, p);
    ctx.fillStyle = 'rgba(146, 94, 56, 0.35)';
    ctx.fillRect(bx + p * 2, by + p * 3.2, p, p);
    ctx.strokeStyle = 'rgba(161, 108, 70, 0.20)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  } else if (kind === 'snow') {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.64)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  } else if (kind === 'rock') {
    ctx.fillStyle = 'rgba(90, 104, 124, 0.48)';
    ctx.fillRect(bx, by, bw, bh);
    const p = Math.max(2, Math.floor(bw / 5));
    ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.fillRect(bx + p, by + p, p * 2, p);
    ctx.fillStyle = 'rgba(51, 65, 85, 0.35)';
    ctx.fillRect(bx + p * 2.5, by + p * 3, p * 1.5, p);
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.24)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  } else if (kind === 'emerald' || kind === 'gold') {
    ctx.fillStyle = 'rgba(84, 98, 118, 0.58)';
    ctx.fillRect(bx, by, bw, bh);

    const p = bw / 6;
    const orePrimary = kind === 'emerald' ? 'rgba(16, 185, 129, 0.94)' : 'rgba(250, 204, 21, 0.94)';
    const oreHighlight = kind === 'emerald' ? 'rgba(110, 231, 183, 0.96)' : 'rgba(254, 240, 138, 0.96)';

    ctx.fillStyle = orePrimary;
    ctx.fillRect(bx + p * 1, by + p * 1, p * 1.6, p * 1.4);
    ctx.fillRect(bx + p * 3.5, by + p * 2, p * 1.5, p * 1.6);
    ctx.fillRect(bx + p * 1.6, by + p * 3.8, p * 1.8, p * 1.3);
    ctx.fillStyle = oreHighlight;
    ctx.fillRect(bx + p * 1.2, by + p * 1.1, p * 0.7, p * 0.7);
    ctx.fillRect(bx + p * 3.8, by + p * 2.2, p * 0.7, p * 0.7);

    ctx.strokeStyle = kind === 'emerald' ? 'rgba(110, 231, 183, 0.46)' : 'rgba(253, 224, 71, 0.46)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  }
}

function drawMinecraftPickaxe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  alpha: number,
  isHead: boolean
) {
  const pad = 2;
  const inner = size - pad * 2;
  const px = inner / 8;

  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.fillStyle = isHead ? 'rgba(56, 189, 248, 0.36)' : 'rgba(99, 102, 241, 0.24)';
  ctx.fillRect(x + 1.5, y + 1.5, size - 3, size - 3);
  ctx.strokeStyle = isHead ? 'rgba(186, 230, 253, 0.90)' : 'rgba(199, 210, 254, 0.48)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);

  for (let r = 0; r < 8; r++) {
    const row = PICKAXE_PIXELS[r];
    for (let c = 0; c < 8; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      if (ch === 'B') ctx.fillStyle = '#B45309';
      else if (ch === 'D') ctx.fillStyle = '#06B6D4';
      else ctx.fillStyle = '#67E8F9';
      ctx.fillRect(x + pad + c * px, y + pad + r * px, Math.ceil(px), Math.ceil(px));
    }
  }
  ctx.restore();
}

function drawDiamondOreDestination(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  alpha: number
) {
  const pad = 1.5;
  const bx = x + pad;
  const by = y + pad;
  const bw = size - pad * 2;
  const p = bw / 6;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Lightweight halo ring (avoids expensive Gaussian shadowBlur)
  ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
  ctx.fillRect(bx - 2, by - 2, bw + 4, bw + 4);

  ctx.fillStyle = '#475569';
  ctx.fillRect(bx, by, bw, bw);

  ctx.fillStyle = '#22D3EE';
  ctx.fillRect(bx + p * 0.8, by + p * 1.1, p * 1.6, p * 1.3);
  ctx.fillRect(bx + p * 3.4, by + p * 0.9, p * 1.7, p * 1.5);
  ctx.fillRect(bx + p * 2.1, by + p * 3.3, p * 1.9, p * 1.6);
  ctx.fillRect(bx + p * 4.2, by + p * 3.8, p * 1.1, p * 1.2);

  ctx.fillStyle = '#CFFAFE';
  ctx.fillRect(bx + p * 1.1, by + p * 1.3, p * 0.7, p * 0.6);
  ctx.fillRect(bx + p * 3.7, by + p * 1.2, p * 0.7, p * 0.6);
  ctx.fillRect(bx + p * 2.5, by + p * 3.6, p * 0.8, p * 0.7);

  ctx.strokeStyle = '#67E8F9';
  ctx.lineWidth = 1.3;
  ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bw - 1);
  ctx.restore();
}

function drawBreadDestination(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  alpha: number
) {
  const pad = 2;
  const inner = size - pad * 2;
  const px = inner / 8;

  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.fillStyle = 'rgba(245, 158, 11, 0.20)';
  ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.78)';
  ctx.lineWidth = 1.1;
  ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);

  for (let r = 0; r < 8; r++) {
    const row = BREAD_PIXELS[r];
    for (let c = 0; c < 8; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      if (ch === 'C') ctx.fillStyle = '#78350F';
      else if (ch === 'M') ctx.fillStyle = '#D97706';
      else ctx.fillStyle = '#FDE68A';
      ctx.fillRect(x + pad + c * px, y + pad + r * px, Math.ceil(px), Math.ceil(px));
    }
  }
  ctx.restore();
}

interface AnimatedGridBackgroundProps {
  mode?: 'fullscreen' | 'inline';
  className?: string;
}

/**
 * Hardware-friendly animated grid canvas:
 * - Static layers (backdrop, grid lines, grass, dirt, mountains, ores, running Steve) are pre-rendered
 *   onto an offscreen canvas so each frame performs a single fast drawImage blit.
 * - Eliminates per-cell shadowBlur and pauses automatically when off-screen for silky mobile scrolling.
 * - Enforces exclusion zones around the PathFinder logo/title and around/behind Steve.
 */
export function AnimatedGridBackground({
  mode = 'fullscreen',
  className = '',
}: AnimatedGridBackgroundProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, mode === 'inline' ? 1.5 : 2);
    let cellSize = 25;
    let cols = 52;
    let rows = 30;
    let originX = 0;
    let originY = 0;

    // Offscreen static canvas caches background, grid lines, terrain, mountains, ores, and Steve
    const staticCanvas = document.createElement('canvas');
    const staticCtx = staticCanvas.getContext('2d', { alpha: false });

    let particles: Particle[] = [];
    let scene: SceneData;
    let run: PathRun;
    let runCount = 0;
    let animId = 0;
    let isVisible = true;
    let lastTime = performance.now();
    let lastRenderTime = 0;

    // Throttle inline mobile canvas to ~30fps for zero scroll jank; full 60fps on desktop
    const minFrameIntervalMs = mode === 'inline' ? 32 : 0;

    const bakeStaticLayer = () => {
      if (!staticCtx) return;
      staticCanvas.width = canvas.width;
      staticCanvas.height = canvas.height;

      staticCtx.save();
      staticCtx.scale(dpr, dpr);

      // 1. Deep obsidian backdrop
      staticCtx.fillStyle = '#060A14';
      staticCtx.fillRect(0, 0, width, height);

      // 2. Subtle atmospheric radial glows
      const topGlow = staticCtx.createRadialGradient(
        width * 0.5,
        height * 0.12,
        10,
        width * 0.5,
        height * 0.12,
        Math.max(width * 0.36, 200)
      );
      topGlow.addColorStop(0, 'rgba(255, 107, 43, 0.13)');
      topGlow.addColorStop(0.6, 'rgba(255, 107, 43, 0.03)');
      topGlow.addColorStop(1, 'rgba(6, 10, 20, 0)');
      staticCtx.fillStyle = topGlow;
      staticCtx.fillRect(0, 0, width, height);

      const centerGlow = staticCtx.createRadialGradient(
        width * 0.5,
        height * 0.52,
        24,
        width * 0.5,
        height * 0.52,
        Math.max(width, height) * 0.58
      );
      centerGlow.addColorStop(0, 'rgba(79, 70, 229, 0.15)');
      centerGlow.addColorStop(0.55, 'rgba(14, 165, 233, 0.06)');
      centerGlow.addColorStop(1, 'rgba(6, 10, 20, 0)');
      staticCtx.fillStyle = centerGlow;
      staticCtx.fillRect(0, 0, width, height);

      // 3. Crisp translucent white-outlined square grid lines
      staticCtx.strokeStyle =
        mode === 'inline' ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.085)';
      staticCtx.lineWidth = 1;
      staticCtx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const x = originX + c * cellSize + 0.5;
        staticCtx.moveTo(x, 0);
        staticCtx.lineTo(x, height);
      }
      for (let r = 0; r <= rows; r++) {
        const y = originY + r * cellSize + 0.5;
        staticCtx.moveTo(0, y);
        staticCtx.lineTo(width, y);
      }
      staticCtx.stroke();

      // 4. Grass, dirt, and passable Mountains with emerald & gold ores
      scene.terrainBlocks.forEach((kind, k) => {
        const [rStr, cStr] = k.split(',');
        const x = originX + Number(cStr) * cellSize;
        const y = originY + Number(rStr) * cellSize;
        drawTerrainCell(staticCtx, x, y, cellSize, kind);
      });

      // 5. Running Minecraft Steve standing firmly on grass on the left
      scene.steveBlocks.forEach((block, k) => {
        const [rStr, cStr] = k.split(',');
        const x = originX + Number(cStr) * cellSize;
        const y = originY + Number(rStr) * cellSize;
        staticCtx.fillStyle = block.fill;
        staticCtx.fillRect(x + 1.2, y + 1.2, cellSize - 2.4, cellSize - 2.4);
        staticCtx.strokeStyle = block.stroke;
        staticCtx.lineWidth = 1;
        staticCtx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
      });

      staticCtx.restore();
    };

    const configure = () => {
      if (mode === 'inline' && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        width = Math.max(260, Math.floor(rect.width));
        height = Math.max(190, Math.floor(rect.height));
      } else {
        width = window.innerWidth;
        height = window.innerHeight;
      }

      dpr = Math.min(window.devicePixelRatio || 1, mode === 'inline' ? 1.5 : 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      if (mode === 'inline') {
        const maxCellByW = Math.floor(width / 27);
        const maxCellByH = Math.floor(height / 15);
        cellSize = Math.max(12, Math.min(19, maxCellByW, maxCellByH));
      } else if (width < 1024) {
        cellSize = 22;
      } else {
        cellSize = 25;
      }

      cols = Math.max(26, Math.ceil(width / cellSize));
      rows = Math.max(14, Math.ceil(height / cellSize));
      originX = Math.floor((width - cols * cellSize) / 2);
      originY = Math.floor((height - rows * cellSize) / 2);

      const particleCount = mode === 'inline' ? 0 : 28;
      particles = Array.from({ length: particleCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 14,
        radius: 1 + Math.random() * 1.4,
        alpha: 0.12 + Math.random() * 0.20,
        phase: Math.random() * Math.PI * 2,
      }));

      scene = buildScene(cols, rows, width, cellSize, originX, originY, mode);
      bakeStaticLayer();

      run = createPathRun(cols, rows, scene, runCount++);
      if (reducedMotion) {
        run.exploreProgress = run.exploredOrder.length;
        run.pathProgress = run.path.length;
        run.phase = 'holding';
      }
    };

    configure();

    const draw = (now: number) => {
      if (!isVisible) return;

      if (!reducedMotion && minFrameIntervalMs > 0 && now - lastRenderTime < minFrameIntervalMs) {
        animId = window.requestAnimationFrame(draw);
        return;
      }
      lastRenderTime = now;

      const dt = Math.min(0.06, (now - lastTime) / 1000);
      lastTime = now;

      // 1. Single fast blit of the pre-rendered static background + grid + terrain + mountains + ores + Steve
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(staticCanvas, 0, 0);

      ctx.save();
      ctx.scale(dpr, dpr);

      // 2. Advance random pathfinding traversal state
      if (!reducedMotion) {
        if (run.phase === 'exploring') {
          run.exploreProgress += dt * 70;
          if (run.exploreProgress >= run.exploredOrder.length) {
            run.exploreProgress = run.exploredOrder.length;
            run.phase = 'tracing';
          }
        } else if (run.phase === 'tracing') {
          run.pathProgress += dt * 20;
          if (run.pathProgress >= run.path.length) {
            run.pathProgress = run.path.length;
            run.phase = 'holding';
            run.holdTimer = 0;
          }
        } else if (run.phase === 'holding') {
          run.holdTimer += dt;
          if (run.holdTimer >= 1.8) {
            run.phase = 'fading';
          }
        } else if (run.phase === 'fading') {
          run.fadeAlpha = Math.max(0, run.fadeAlpha - dt * 1.15);
          if (run.fadeAlpha <= 0) {
            run = createPathRun(cols, rows, scene, runCount++);
          }
        }
      }

      // 3. Draw explored wave cells (strictly outside logo & Steve exclusion zones)
      const exploredCount = Math.floor(run.exploreProgress);
      for (let i = 0; i < exploredCount; i++) {
        const cell = run.exploredOrder[i];
        const age = run.exploreProgress - i;
        const fresh = Math.max(0, 1 - age / 10);
        const x = originX + cell.c * cellSize;
        const y = originY + cell.r * cellSize;

        ctx.fillStyle = `rgba(56, 189, 248, ${((0.08 + fresh * 0.20) * run.fadeAlpha).toFixed(3)})`;
        ctx.fillRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);

        ctx.strokeStyle = `rgba(125, 211, 252, ${((0.18 + fresh * 0.34) * run.fadeAlpha).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
      }

      // 4. Draw animated path with a Minecraft Pickaxe in every path block
      const pathCount = Math.min(run.path.length, Math.ceil(run.pathProgress));
      if (pathCount > 0) {
        if (pathCount > 1) {
          ctx.beginPath();
          for (let i = 0; i < pathCount; i++) {
            const cx = originX + run.path[i].c * cellSize + cellSize / 2;
            const cy = originY + run.path[i].r * cellSize + cellSize / 2;
            if (i === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
          }
          ctx.strokeStyle = `rgba(103, 232, 249, ${(0.45 * run.fadeAlpha).toFixed(3)})`;
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
        }

        for (let i = 0; i < pathCount; i++) {
          const cell = run.path[i];
          if (cell.r === run.target.r && cell.c === run.target.c) continue;
          const isHead = i === pathCount - 1 && run.phase === 'tracing';
          const x = originX + cell.c * cellSize;
          const y = originY + cell.r * cellSize;
          drawMinecraftPickaxe(ctx, x, y, cellSize, 0.92 * run.fadeAlpha, isHead);
        }
      }

      // 5. Draw Start node (emerald) and Destination (Diamond Ore or Bread)
      {
        const sx = originX + run.start.c * cellSize;
        const sy = originY + run.start.r * cellSize;
        ctx.fillStyle = `rgba(16, 185, 129, ${(0.24 * run.fadeAlpha).toFixed(3)})`;
        ctx.fillRect(sx, sy, cellSize, cellSize);
        ctx.fillStyle = `rgba(16, 185, 129, ${(0.92 * run.fadeAlpha).toFixed(3)})`;
        ctx.fillRect(sx + 3, sy + 3, cellSize - 6, cellSize - 6);

        const tx = originX + run.target.c * cellSize;
        const ty = originY + run.target.r * cellSize;
        if (run.targetIsDiamondOre) {
          drawDiamondOreDestination(ctx, tx, ty, cellSize, 0.96 * run.fadeAlpha);
        } else {
          drawBreadDestination(ctx, tx, ty, cellSize, 0.96 * run.fadeAlpha);
        }
      }

      // 6. Subtle drifting ambient particles (desktop fullscreen only to keep mobile scrolling ultra-light)
      for (const p of particles) {
        if (!reducedMotion) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;
          if (p.y < -10) p.y = height + 10;
          if (p.y > height + 10) p.y = -10;
        }
        const twinkle = reducedMotion ? 0.8 : 0.65 + 0.35 * Math.sin(now * 0.0014 + p.phase);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(186, 230, 253, ${(p.alpha * twinkle).toFixed(3)})`;
        ctx.fill();
      }

      ctx.restore();

      if (!reducedMotion) {
        animId = window.requestAnimationFrame(draw);
      }
    };

    const handleResize = () => {
      configure();
      if (reducedMotion) draw(performance.now());
    };

    let resizeObserver: ResizeObserver | null = null;
    let intersectionObserver: IntersectionObserver | null = null;

    if (mode === 'inline' && containerRef.current) {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(containerRef.current);

      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const visibleNow = entries[0]?.isIntersecting ?? true;
          if (visibleNow && !isVisible) {
            isVisible = true;
            if (!reducedMotion) {
              lastTime = performance.now();
              animId = window.requestAnimationFrame(draw);
            }
          } else if (!visibleNow && isVisible) {
            isVisible = false;
            window.cancelAnimationFrame(animId);
          }
        },
        { threshold: 0.05 }
      );
      intersectionObserver.observe(containerRef.current);
    } else {
      window.addEventListener('resize', handleResize);
    }

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      window.cancelAnimationFrame(animId);
      configure();
      lastTime = performance.now();
      draw(lastTime);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(animId);
      } else if (!reducedMotion && isVisible) {
        lastTime = performance.now();
        animId = window.requestAnimationFrame(draw);
      }
    };

    motionQuery.addEventListener('change', handleMotionChange);
    document.addEventListener('visibilitychange', handleVisibility);

    draw(lastTime);

    return () => {
      window.cancelAnimationFrame(animId);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      motionQuery.removeEventListener('change', handleMotionChange);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [mode]);

  if (mode === 'inline') {
    return (
      <div
        ref={containerRef}
        aria-label="Interactive pathfinding scene with running Steve, grass, mountains, ores, and animated pickaxe path"
        className={`relative w-full overflow-hidden rounded-2xl border border-white/15 bg-[#060A14] ${className}`}
      >
        <canvas ref={canvasRef} className="block w-full h-full" />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`fixed inset-0 w-full h-full pointer-events-none ${className}`}
    />
  );
}
