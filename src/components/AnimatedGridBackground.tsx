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
  glow: string;
}

type TerrainKind = 'grass' | 'dirt' | 'snow' | 'rock' | 'emerald' | 'gold';

interface PathRun {
  cols: number;
  rows: number;
  groundRow: number;
  start: GridCoord;
  target: GridCoord;
  targetIsDiamondOre: boolean;
  steveBlocks: Map<string, SteveBlock>;
  terrainBlocks: Map<string, TerrainKind>;
  mountainCells: Set<string>;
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
// H=hair, S=skin, W=eye white, E=eye indigo, G=goatee/smile, T=teal shirt, P=denim pants, K=shoes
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
// N=snow peak, R=rocky mountain body (eligible for random emerald & gold ores)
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
  H: { fill: 'rgba(92, 58, 38, 0.80)', stroke: 'rgba(180, 130, 96, 0.42)', glow: 'rgba(92, 58, 38, 0.35)' },
  S: { fill: 'rgba(214, 162, 126, 0.78)', stroke: 'rgba(255, 226, 200, 0.42)', glow: 'rgba(214, 162, 126, 0.30)' },
  W: { fill: 'rgba(248, 250, 252, 0.90)', stroke: 'rgba(255, 255, 255, 0.55)', glow: 'rgba(248, 250, 252, 0.45)' },
  E: { fill: 'rgba(99, 102, 241, 0.92)', stroke: 'rgba(199, 210, 254, 0.60)', glow: 'rgba(99, 102, 241, 0.65)' },
  G: { fill: 'rgba(112, 72, 48, 0.80)', stroke: 'rgba(186, 136, 104, 0.40)', glow: 'rgba(112, 72, 48, 0.35)' },
  T: { fill: 'rgba(20, 184, 166, 0.78)', stroke: 'rgba(153, 246, 228, 0.48)', glow: 'rgba(20, 184, 166, 0.55)' },
  P: { fill: 'rgba(67, 56, 202, 0.78)', stroke: 'rgba(165, 180, 252, 0.44)', glow: 'rgba(79, 70, 229, 0.45)' },
  K: { fill: 'rgba(100, 116, 139, 0.82)', stroke: 'rgba(203, 213, 225, 0.44)', glow: 'rgba(148, 163, 184, 0.35)' },
};

// 8x8 pixel-art Minecraft Diamond Pickaxe
// B=wooden handle, D=diamond head, L=bright diamond edge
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
// C=dark crust, M=golden bread body, H=warm top highlight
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

function buildScene(cols: number, rows: number): {
  groundRow: number;
  steveBlocks: Map<string, SteveBlock>;
  terrainBlocks: Map<string, TerrainKind>;
  mountainCells: Set<string>;
} {
  const steveBlocks = new Map<string, SteveBlock>();
  const terrainBlocks = new Map<string, TerrainKind>();
  const mountainCells = new Set<string>();

  // Grass ground level near bottom, with 2 dirt rows underneath so Steve stands firmly on grass
  const groundRow = Math.max(12, rows - 3);

  // Fill grass top layer and dirt subterranean layers across the full width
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

  // Place Mountain on the right side resting directly on groundRow, with random emerald & gold ore
  const mtnRows = MOUNTAIN_PATTERN.length;
  const mtnCols = MOUNTAIN_PATTERN[0].length;
  const mtnTopR = Math.max(0, groundRow - mtnRows);
  const mtnLeftC = Math.max(
    steveLeftC + steveCols + 2,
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
        // Seed random emerald ore (~11%) and gold ore (~13%) inside the rocky mountain body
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

  return { groundRow, steveBlocks, terrainBlocks, mountainCells };
}

function createPathRun(
  cols: number,
  rows: number,
  scene: {
    groundRow: number;
    steveBlocks: Map<string, SteveBlock>;
    terrainBlocks: Map<string, TerrainKind>;
    mountainCells: Set<string>;
  },
  runIndex: number
): PathRun {
  const { groundRow, steveBlocks, terrainBlocks, mountainCells } = scene;
  const obstacles = new Set<string>();

  // ONLY Steve blocks (and light open-air floating obstacles) block the path.
  // Mountain & underground blocks remain passable so the path mines straight inside the mountain!
  steveBlocks.forEach((_v, k) => obstacles.add(k));

  const isOpen = (r: number, c: number) =>
    r >= 0 && r < rows && c >= 0 && c < cols && !obstacles.has(keyOf(r, c));

  // Pick a random start position on the left/mid-left side (not inside Steve)
  const startCandidates: GridCoord[] = [];
  const startMaxC = Math.max(2, Math.floor(cols * 0.42));
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c <= startMaxC; c++) {
      if (isOpen(r, c)) startCandidates.push({ r, c });
    }
  }
  const start =
    startCandidates.length > 0
      ? startCandidates[Math.floor(Math.random() * startCandidates.length)]
      : { r: Math.max(1, groundRow - 2), c: Math.min(cols - 2, Math.floor(cols * 0.35)) };

  // Alternate / randomize destination between:
  // (A) Inside mountain or below grass ground line -> Minecraft Diamond Ore
  // (B) Above/outside mountain in open air -> Minecraft Bread
  const wantDiamondSpot = runIndex % 2 === 0 ? true : Math.random() < 0.55;

  const diamondCandidates: GridCoord[] = [];
  const breadCandidates: GridCoord[] = [];

  for (let r = 1; r < rows; r++) {
    for (let c = Math.max(2, Math.floor(cols * 0.48)); c < cols - 1; c++) {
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
    target = { r: Math.max(1, groundRow - 4), c: Math.max(2, cols - 3) };
  }

  const targetKey = keyOf(target.r, target.c);
  // Diamond ore if destination is below last grass level line OR inside mountain; Bread otherwise
  const targetIsDiamondOre = target.r > groundRow || mountainCells.has(targetKey);

  // Add subtle scattered open-sky obstacles (never blocking Steve's boundary or inside mountain)
  const scatterBudget = Math.floor(cols * rows * 0.03);
  for (let i = 0; i < scatterBudget; i++) {
    const r = 1 + Math.floor(Math.random() * Math.max(1, groundRow - 2));
    const c = 1 + Math.floor(Math.random() * Math.max(1, cols - 2));
    const k = keyOf(r, c);
    if (
      steveBlocks.has(k) ||
      mountainCells.has(k) ||
      (Math.abs(r - start.r) <= 1 && Math.abs(c - start.c) <= 1) ||
      (Math.abs(r - target.r) <= 1 && Math.abs(c - target.c) <= 1)
    ) {
      continue;
    }
    obstacles.add(k);
  }

  // Run A* to trace an authentic exploring wave and optimal path
  const dirs: ReadonlyArray<[number, number]> = [
    [-1, 0],
    [0, 1],
    [1, 0],
    [0, -1],
  ];

  const open: Array<{ coord: GridCoord; f: number; g: number }> = [
    {
      coord: start,
      g: 0,
      f: Math.abs(start.r - target.r) + Math.abs(start.c - target.c),
    },
  ];
  const gScore = new Map<string, number>([[keyOf(start.r, start.c), 0]]);
  const cameFrom = new Map<string, GridCoord>();
  const closed = new Set<string>();
  const exploredOrder: GridCoord[] = [];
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
    exploredOrder.push(current.coord);

    if (current.coord.r === target.r && current.coord.c === target.c) {
      found = true;
      break;
    }

    for (const [dr, dc] of dirs) {
      const nr = current.coord.r + dr;
      const nc = current.coord.c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nKey = keyOf(nr, nc);
      if (closed.has(nKey) || obstacles.has(nKey)) continue;

      const tentativeG = current.g + 1;
      const prevG = gScore.get(nKey);
      if (prevG === undefined || tentativeG < prevG) {
        gScore.set(nKey, tentativeG);
        cameFrom.set(nKey, current.coord);
        const h = Math.abs(nr - target.r) + Math.abs(nc - target.c);
        open.push({ coord: { r: nr, c: nc }, g: tentativeG, f: tentativeG + h * 1.1 });
      }
    }
  }

  const path: GridCoord[] = [];
  if (found) {
    let cur: GridCoord | undefined = target;
    while (cur) {
      path.push(cur);
      if (cur.r === start.r && cur.c === start.c) break;
      cur = cameFrom.get(keyOf(cur.r, cur.c));
    }
    path.reverse();
  }

  return {
    cols,
    rows,
    groundRow,
    start,
    target,
    targetIsDiamondOre,
    steveBlocks,
    terrainBlocks,
    mountainCells,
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
    // Dirt base
    ctx.fillStyle = 'rgba(120, 74, 42, 0.56)';
    ctx.fillRect(bx, by, bw, bh);
    // Lush Minecraft grass top strip + pixel overhang
    const grassH = Math.max(3, Math.floor(bh * 0.34));
    ctx.fillStyle = 'rgba(34, 197, 94, 0.68)';
    ctx.fillRect(bx, by, bw, grassH);
    ctx.fillStyle = 'rgba(22, 163, 74, 0.62)';
    const tooth = Math.max(2, Math.floor(bw / 4));
    ctx.fillRect(bx + tooth, by + grassH, tooth, Math.max(2, Math.floor(grassH * 0.45)));
    ctx.fillRect(bx + tooth * 3, by + grassH, Math.max(2, bw - tooth * 3), Math.max(2, Math.floor(grassH * 0.4)));
    ctx.strokeStyle = 'rgba(134, 239, 172, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  } else if (kind === 'dirt') {
    ctx.fillStyle = 'rgba(104, 62, 34, 0.50)';
    ctx.fillRect(bx, by, bw, bh);
    // Subtle pixel dirt speckles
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
    ctx.fillStyle = 'rgba(226, 232, 240, 0.62)';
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
    // Stone base with glowing Minecraft Emerald or Gold ore crystal flecks
    ctx.fillStyle = 'rgba(84, 98, 118, 0.56)';
    ctx.fillRect(bx, by, bw, bh);

    const p = bw / 6;
    const orePrimary = kind === 'emerald' ? 'rgba(16, 185, 129, 0.92)' : 'rgba(250, 204, 21, 0.92)';
    const oreHighlight = kind === 'emerald' ? 'rgba(110, 231, 183, 0.95)' : 'rgba(254, 240, 138, 0.95)';
    const oreGlow = kind === 'emerald' ? 'rgba(16, 185, 129, 0.75)' : 'rgba(250, 204, 21, 0.75)';

    ctx.save();
    ctx.shadowColor = oreGlow;
    ctx.shadowBlur = 7;
    ctx.fillStyle = orePrimary;
    ctx.fillRect(bx + p * 1, by + p * 1, p * 1.6, p * 1.4);
    ctx.fillRect(bx + p * 3.5, by + p * 2, p * 1.5, p * 1.6);
    ctx.fillRect(bx + p * 1.6, by + p * 3.8, p * 1.8, p * 1.3);
    ctx.fillStyle = oreHighlight;
    ctx.fillRect(bx + p * 1.2, by + p * 1.1, p * 0.7, p * 0.7);
    ctx.fillRect(bx + p * 3.8, by + p * 2.2, p * 0.7, p * 0.7);
    ctx.restore();

    ctx.strokeStyle = kind === 'emerald' ? 'rgba(110, 231, 183, 0.42)' : 'rgba(253, 224, 71, 0.42)';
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

  // Subtle glowing cell backdrop so the path reads clearly as a continuous trail
  ctx.fillStyle = isHead ? 'rgba(56, 189, 248, 0.34)' : 'rgba(99, 102, 241, 0.24)';
  ctx.fillRect(x + 1.5, y + 1.5, size - 3, size - 3);
  ctx.strokeStyle = isHead ? 'rgba(186, 230, 253, 0.85)' : 'rgba(199, 210, 254, 0.48)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);

  ctx.shadowColor = isHead ? 'rgba(56, 189, 248, 0.95)' : 'rgba(34, 211, 238, 0.65)';
  ctx.shadowBlur = isHead ? 10 : 5;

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
  ctx.shadowColor = 'rgba(34, 211, 238, 0.92)';
  ctx.shadowBlur = 14;

  // Classic Minecraft stone block base
  ctx.fillStyle = '#475569';
  ctx.fillRect(bx, by, bw, bw);

  // Sparkling cyan diamond ore flecks
  ctx.fillStyle = '#22D3EE';
  ctx.fillRect(bx + p * 0.8, by + p * 1.1, p * 1.6, p * 1.3);
  ctx.fillRect(bx + p * 3.4, by + p * 0.9, p * 1.7, p * 1.5);
  ctx.fillRect(bx + p * 2.1, by + p * 3.3, p * 1.9, p * 1.6);
  ctx.fillRect(bx + p * 4.2, by + p * 3.8, p * 1.1, p * 1.2);

  // Bright crystalline highlights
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
  ctx.shadowColor = 'rgba(245, 158, 11, 0.85)';
  ctx.shadowBlur = 14;

  // Subtle warm highlight frame
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.75)';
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
 * Full-page (or inline responsive stage) dark translucent square grid featuring:
 * - Subtle slightly opaque white-outlined square cells
 * - Smaller running Minecraft Steve standing on Minecraft grass/dirt on the left
 * - Passable snow-capped Mountains with random emerald & gold ores on the right
 * - Continuous random animated pathfinding where every path block shows a Minecraft pickaxe
 * - Destination rendered as Minecraft Diamond Ore (in mountain / below grass) or Bread (above/outside mountain)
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
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let cellSize = 25;
    let cols = 52;
    let rows = 30;
    let originX = 0;
    let originY = 0;

    let particles: Particle[] = [];
    let scene: ReturnType<typeof buildScene>;
    let run: PathRun;
    let runCount = 0;
    let animId = 0;
    let lastTime = performance.now();

    const configure = () => {
      if (mode === 'inline' && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        width = Math.max(260, Math.floor(rect.width));
        height = Math.max(190, Math.floor(rect.height));
      } else {
        width = window.innerWidth;
        height = window.innerHeight;
      }

      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      if (mode === 'inline') {
        // Fit Steve (8w x 11h) + gap + Mountains (15w x 10h) + grass/dirt comfortably inside mobile stage
        const maxCellByW = Math.floor(width / 26);
        const maxCellByH = Math.floor(height / 15);
        cellSize = Math.max(12, Math.min(20, maxCellByW, maxCellByH));
      } else if (width < 640) {
        cellSize = 18;
      } else if (width < 1024) {
        cellSize = 22;
      } else {
        cellSize = 25;
      }

      cols = Math.max(24, Math.ceil(width / cellSize));
      rows = Math.max(14, Math.ceil(height / cellSize));
      originX = Math.floor((width - cols * cellSize) / 2);
      originY = Math.floor((height - rows * cellSize) / 2);

      const particleCount = mode === 'inline' ? 14 : width < 640 ? 18 : 34;
      particles = Array.from({ length: particleCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 14,
        radius: 1 + Math.random() * 1.5,
        alpha: 0.12 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
      }));

      scene = buildScene(cols, rows);
      run = createPathRun(cols, rows, scene, runCount++);
      if (reducedMotion) {
        run.exploreProgress = run.exploredOrder.length;
        run.pathProgress = run.path.length;
        run.phase = 'holding';
      }
    };

    configure();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Deep dark obsidian canvas
      ctx.fillStyle = '#060A14';
      ctx.fillRect(0, 0, width, height);

      // 2. Subtle atmospheric radial glows
      const topGlow = ctx.createRadialGradient(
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
      ctx.fillStyle = topGlow;
      ctx.fillRect(0, 0, width, height);

      const centerGlow = ctx.createRadialGradient(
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
      ctx.fillStyle = centerGlow;
      ctx.fillRect(0, 0, width, height);

      // 3. Full-stage subtle translucent white-outlined square grid
      ctx.strokeStyle = mode === 'inline' ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.085)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const x = originX + c * cellSize + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let r = 0; r <= rows; r++) {
        const y = originY + r * cellSize + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // 4. Draw terrain: grass, dirt below Steve, and passable Mountains with emerald & gold ores
      run.terrainBlocks.forEach((kind, k) => {
        const [rStr, cStr] = k.split(',');
        const x = originX + Number(cStr) * cellSize;
        const y = originY + Number(rStr) * cellSize;
        drawTerrainCell(ctx, x, y, cellSize, kind);
      });

      // 5. Advance random pathfinding traversal state
      if (!reducedMotion) {
        if (run.phase === 'exploring') {
          run.exploreProgress += dt * 72;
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
          if (run.holdTimer >= 1.9) {
            run.phase = 'fading';
          }
        } else if (run.phase === 'fading') {
          run.fadeAlpha = Math.max(0, run.fadeAlpha - dt * 1.1);
          if (run.fadeAlpha <= 0) {
            run = createPathRun(cols, rows, scene, runCount++);
          }
        }
      }

      // 6. Draw subtle open-air scattered obstacles (never Steve)
      run.obstacles.forEach((k) => {
        if (run.steveBlocks.has(k)) return;
        const [rStr, cStr] = k.split(',');
        const x = originX + Number(cStr) * cellSize;
        const y = originY + Number(rStr) * cellSize;
        ctx.fillStyle = `rgba(148, 163, 184, ${(0.08 * run.fadeAlpha).toFixed(3)})`;
        ctx.fillRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
      });

      // 7. Highlight explored wave cells (can explore right through mountains & underground!)
      const exploredCount = Math.floor(run.exploreProgress);
      for (let i = 0; i < exploredCount; i++) {
        const cell = run.exploredOrder[i];
        const k = keyOf(cell.r, cell.c);
        if (run.steveBlocks.has(k)) continue;
        const age = run.exploreProgress - i;
        const fresh = Math.max(0, 1 - age / 10);
        const x = originX + cell.c * cellSize;
        const y = originY + cell.r * cellSize;

        ctx.fillStyle = `rgba(56, 189, 248, ${((0.08 + fresh * 0.20) * run.fadeAlpha).toFixed(3)})`;
        ctx.fillRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);

        ctx.strokeStyle = `rgba(125, 211, 252, ${((0.18 + fresh * 0.36) * run.fadeAlpha).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
      }

      // 8. Draw animated path with a Minecraft Pickaxe appearing in EVERY path block!
      const pathCount = Math.min(run.path.length, Math.ceil(run.pathProgress));
      if (pathCount > 0) {
        if (pathCount > 1) {
          ctx.save();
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
          ctx.restore();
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

      // 9. Draw Start node (emerald glow) and Destination (Diamond Ore or Bread)
      {
        const sx = originX + run.start.c * cellSize;
        const sy = originY + run.start.r * cellSize;
        ctx.save();
        ctx.shadowColor = 'rgba(16, 185, 129, 0.85)';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#10B981';
        ctx.globalAlpha = 0.88 * run.fadeAlpha;
        ctx.fillRect(sx + 3, sy + 3, cellSize - 6, cellSize - 6);
        ctx.restore();

        const tx = originX + run.target.c * cellSize;
        const ty = originY + run.target.r * cellSize;
        if (run.targetIsDiamondOre) {
          drawDiamondOreDestination(ctx, tx, ty, cellSize, 0.96 * run.fadeAlpha);
        } else {
          drawBreadDestination(ctx, tx, ty, cellSize, 0.96 * run.fadeAlpha);
        }
      }

      // 10. Draw Running Minecraft Steve standing firmly on the grass layer on the left
      const breath = reducedMotion ? 0.96 : 0.92 + 0.08 * Math.sin(now * 0.0024);
      run.steveBlocks.forEach((block, k) => {
        const [rStr, cStr] = k.split(',');
        const x = originX + Number(cStr) * cellSize;
        const y = originY + Number(rStr) * cellSize;

        ctx.save();
        ctx.globalAlpha = breath;
        ctx.shadowColor = block.glow;
        ctx.shadowBlur = 7;
        ctx.fillStyle = block.fill;
        ctx.fillRect(x + 1.2, y + 1.2, cellSize - 2.4, cellSize - 2.4);
        ctx.strokeStyle = block.stroke;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
        ctx.restore();
      });

      // 11. Faint drifting ambient particles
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

    let observer: ResizeObserver | null = null;
    if (mode === 'inline' && containerRef.current) {
      observer = new ResizeObserver(handleResize);
      observer.observe(containerRef.current);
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
      } else if (!reducedMotion) {
        lastTime = performance.now();
        animId = window.requestAnimationFrame(draw);
      }
    };

    motionQuery.addEventListener('change', handleMotionChange);
    document.addEventListener('visibilitychange', handleVisibility);

    draw(lastTime);

    return () => {
      window.cancelAnimationFrame(animId);
      observer?.disconnect();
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
        className={`relative w-full overflow-hidden rounded-2xl border border-white/15 bg-[#060A14] shadow-[0_0_40px_rgba(79,70,229,0.2)] ${className}`}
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
