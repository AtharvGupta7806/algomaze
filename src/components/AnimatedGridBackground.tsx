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

interface ArtBlock {
  fill: string;
  stroke: string;
  glow: string;
  solid: boolean;
}

interface PathRun {
  cols: number;
  rows: number;
  start: GridCoord;
  target: GridCoord;
  artBlocks: Map<string, ArtBlock>;
  obstacles: Set<string>;
  exploredOrder: GridCoord[];
  path: GridCoord[];
  exploreProgress: number;
  pathProgress: number;
  holdTimer: number;
  fadeAlpha: number;
  phase: 'exploring' | 'tracing' | 'holding' | 'fading';
}

// Iconic 10x15 Minecraft Steve pixel-block pattern
// H=hair, S=skin, W=eye white, E=eye indigo, M=nose, G=beard, T=teal shirt, P=denim pants, K=shoes
const STEVE_PATTERN: ReadonlyArray<string> = [
  '..HHHHHH..',
  '..HHHHHH..',
  '..HSSSSH..',
  '..WESSEW..',
  '..SSMMSS..',
  '..SGGGGS..',
  '.TTTTTTTT.',
  '.TTTTTTTT.',
  '.SSTTTTSS.',
  '.SSTTTTSS.',
  '.SSTTTTSS.',
  '..PPPPPP..',
  '..PP..PP..',
  '..PP..PP..',
  '..KK..KK..',
];

// 15x10 Twin-peak snow-capped Mountain range pixel-block pattern
// N=snow peak, R=alpine rock, D=shaded slope, F=pine foothills
const MOUNTAIN_PATTERN: ReadonlyArray<string> = [
  '..........N....',
  '.........NNN...',
  '....N...NNNNN..',
  '...NNN..RRNRR..',
  '...RNR.RRRDRRR.',
  '..RRRRRRRRDRRR.',
  '.RRRRDRRRRDRRRR',
  '.RRFRRRDRRRDFRR',
  'RFFFRRFFFFRFFFR',
  'FFFFFFFFFFFFFFF',
];

const STEVE_PALETTE: Record<string, ArtBlock> = {
  H: { fill: 'rgba(92, 58, 38, 0.72)', stroke: 'rgba(180, 130, 96, 0.35)', glow: 'rgba(92, 58, 38, 0.35)', solid: true },
  S: { fill: 'rgba(210, 158, 124, 0.68)', stroke: 'rgba(255, 224, 198, 0.35)', glow: 'rgba(210, 158, 124, 0.3)', solid: true },
  W: { fill: 'rgba(248, 250, 252, 0.82)', stroke: 'rgba(255, 255, 255, 0.5)', glow: 'rgba(248, 250, 252, 0.45)', solid: true },
  E: { fill: 'rgba(99, 102, 241, 0.88)', stroke: 'rgba(199, 210, 254, 0.55)', glow: 'rgba(99, 102, 241, 0.6)', solid: true },
  M: { fill: 'rgba(176, 120, 88, 0.72)', stroke: 'rgba(232, 184, 152, 0.35)', glow: 'rgba(176, 120, 88, 0.3)', solid: true },
  G: { fill: 'rgba(110, 70, 48, 0.74)', stroke: 'rgba(186, 136, 104, 0.35)', glow: 'rgba(110, 70, 48, 0.35)', solid: true },
  T: { fill: 'rgba(20, 184, 166, 0.66)', stroke: 'rgba(153, 246, 228, 0.42)', glow: 'rgba(20, 184, 166, 0.5)', solid: true },
  P: { fill: 'rgba(67, 56, 202, 0.68)', stroke: 'rgba(165, 180, 252, 0.38)', glow: 'rgba(79, 70, 229, 0.45)', solid: true },
  K: { fill: 'rgba(100, 116, 139, 0.72)', stroke: 'rgba(203, 213, 225, 0.38)', glow: 'rgba(148, 163, 184, 0.3)', solid: true },
};

const MOUNTAIN_PALETTE: Record<string, ArtBlock> = {
  N: { fill: 'rgba(226, 232, 240, 0.68)', stroke: 'rgba(255, 255, 255, 0.48)', glow: 'rgba(226, 232, 240, 0.45)', solid: true },
  R: { fill: 'rgba(100, 116, 139, 0.55)', stroke: 'rgba(203, 213, 225, 0.30)', glow: 'rgba(148, 163, 184, 0.25)', solid: true },
  D: { fill: 'rgba(71, 85, 105, 0.60)', stroke: 'rgba(148, 163, 184, 0.28)', glow: 'rgba(71, 85, 105, 0.25)', solid: true },
  F: { fill: 'rgba(16, 185, 129, 0.46)', stroke: 'rgba(110, 231, 183, 0.34)', glow: 'rgba(16, 185, 129, 0.35)', solid: true },
};

function keyOf(r: number, c: number): string {
  return `${r},${c}`;
}

function buildSceneArt(cols: number, rows: number): Map<string, ArtBlock> {
  const map = new Map<string, ArtBlock>();

  // Place Minecraft Steve on the left side, vertically centered
  const steveRows = STEVE_PATTERN.length;
  const steveCols = STEVE_PATTERN[0].length;
  const steveOffsetR = Math.max(1, Math.floor((rows - steveRows) / 2));
  const steveOffsetC = Math.max(1, Math.floor(cols * 0.05));

  for (let pr = 0; pr < steveRows; pr++) {
    const line = STEVE_PATTERN[pr];
    for (let pc = 0; pc < steveCols; pc++) {
      const ch = line[pc];
      const style = STEVE_PALETTE[ch];
      if (!style) continue;
      const gr = steveOffsetR + pr;
      const gc = steveOffsetC + pc;
      if (gr >= 0 && gr < rows && gc >= 0 && gc < cols) {
        map.set(keyOf(gr, gc), style);
      }
    }
  }

  // Place Snow-Capped Mountains on the right side, vertically aligned toward lower-middle
  const mtnRows = MOUNTAIN_PATTERN.length;
  const mtnCols = MOUNTAIN_PATTERN[0].length;
  const mtnOffsetR = Math.max(2, Math.floor((rows - mtnRows) / 2) + 2);
  const mtnOffsetC = Math.max(
    steveOffsetC + steveCols + 2,
    cols - mtnCols - Math.max(1, Math.floor(cols * 0.04))
  );

  for (let pr = 0; pr < mtnRows; pr++) {
    const line = MOUNTAIN_PATTERN[pr];
    for (let pc = 0; pc < mtnCols; pc++) {
      const ch = line[pc];
      const style = MOUNTAIN_PALETTE[ch];
      if (!style) continue;
      const gr = mtnOffsetR + pr;
      const gc = mtnOffsetC + pc;
      if (gr >= 0 && gr < rows && gc >= 0 && gc < cols) {
        map.set(keyOf(gr, gc), style);
      }
    }
  }

  return map;
}

function createPathRun(cols: number, rows: number, prevEnd?: GridCoord): PathRun {
  const artBlocks = buildSceneArt(cols, rows);
  const obstacles = new Set<string>();

  artBlocks.forEach((block, k) => {
    if (block.solid) obstacles.add(k);
  });

  const pickRandomOpen = (minC: number, maxC: number): GridCoord => {
    const candidates: GridCoord[] = [];
    for (let r = 1; r < rows - 1; r++) {
      for (let c = minC; c <= maxC; c++) {
        const k = keyOf(r, c);
        if (!obstacles.has(k)) candidates.push({ r, c });
      }
    }
    if (candidates.length === 0) return { r: 0, c: Math.max(0, Math.min(cols - 1, minC)) };
    return candidates[Math.floor(Math.random() * candidates.length)];
  };

  const leftToRight = !prevEnd ? true : prevEnd.c > cols / 2;
  const start = leftToRight
    ? pickRandomOpen(0, Math.max(1, Math.floor(cols * 0.35)))
    : pickRandomOpen(Math.min(cols - 2, Math.floor(cols * 0.65)), cols - 1);
  const target = leftToRight
    ? pickRandomOpen(Math.min(cols - 2, Math.floor(cols * 0.65)), cols - 1)
    : pickRandomOpen(0, Math.max(1, Math.floor(cols * 0.35)));

  // Subtle random scattered obstacles in open areas to create varied routes
  const scatterBudget = Math.floor(cols * rows * 0.045);
  for (let i = 0; i < scatterBudget; i++) {
    const r = 1 + Math.floor(Math.random() * Math.max(1, rows - 2));
    const c = 1 + Math.floor(Math.random() * Math.max(1, cols - 2));
    const k = keyOf(r, c);
    if (
      artBlocks.has(k) ||
      (Math.abs(r - start.r) <= 1 && Math.abs(c - start.c) <= 1) ||
      (Math.abs(r - target.r) <= 1 && Math.abs(c - target.c) <= 1)
    ) {
      continue;
    }
    obstacles.add(k);
  }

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
    start,
    target,
    artBlocks,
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

/**
 * Full-page dark translucent square grid background featuring:
 * - Subtle slightly opaque white-outlined square cells spanning the entire screen
 * - Block-built Minecraft Steve on the left side & snow-capped Mountains on the right side
 * - Continuous random animated pathfinding exploration & glowing path trails
 * - Faint drifting ambient particles and atmospheric gradients
 */
export function AnimatedGridBackground() {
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
    let cellSize = 30;
    let cols = 48;
    let rows = 26;
    let originX = 0;
    let originY = 0;

    let particles: Particle[] = [];
    let run: PathRun;
    let animId = 0;
    let lastTime = performance.now();

    const configure = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      // Adapt square cell size so Steve (left) + center space + Mountains (right) fit smoothly
      if (width < 640) {
        cellSize = 18;
      } else if (width < 1024) {
        cellSize = 24;
      } else {
        cellSize = 28;
      }

      cols = Math.ceil(width / cellSize);
      rows = Math.ceil(height / cellSize);
      originX = Math.floor((width - cols * cellSize) / 2);
      originY = Math.floor((height - rows * cellSize) / 2);

      const particleCount = width < 640 ? 20 : 38;
      particles = Array.from({ length: particleCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 14,
        radius: 1 + Math.random() * 1.6,
        alpha: 0.12 + Math.random() * 0.24,
        phase: Math.random() * Math.PI * 2,
      }));

      run = createPathRun(cols, rows);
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
        Math.max(width * 0.36, 260)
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
      centerGlow.addColorStop(0, 'rgba(79, 70, 229, 0.16)');
      centerGlow.addColorStop(0.55, 'rgba(14, 165, 233, 0.06)');
      centerGlow.addColorStop(1, 'rgba(6, 10, 20, 0)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(0, 0, width, height);

      // 3. Full-page subtle translucent square grid lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.085)';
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

      // 4. Advance random pathfinding traversal state
      if (!reducedMotion) {
        if (run.phase === 'exploring') {
          run.exploreProgress += dt * 65;
          if (run.exploreProgress >= run.exploredOrder.length) {
            run.exploreProgress = run.exploredOrder.length;
            run.phase = 'tracing';
          }
        } else if (run.phase === 'tracing') {
          run.pathProgress += dt * 24;
          if (run.pathProgress >= run.path.length) {
            run.pathProgress = run.path.length;
            run.phase = 'holding';
            run.holdTimer = 0;
          }
        } else if (run.phase === 'holding') {
          run.holdTimer += dt;
          if (run.holdTimer >= 1.6) {
            run.phase = 'fading';
          }
        } else if (run.phase === 'fading') {
          run.fadeAlpha = Math.max(0, run.fadeAlpha - dt * 1.1);
          if (run.fadeAlpha <= 0) {
            run = createPathRun(cols, rows, run.target);
          }
        }
      }

      // 5. Subtle scattered obstacles (outside art)
      run.obstacles.forEach((k) => {
        if (run.artBlocks.has(k)) return;
        const [rStr, cStr] = k.split(',');
        const x = originX + Number(cStr) * cellSize;
        const y = originY + Number(rStr) * cellSize;
        ctx.fillStyle = `rgba(148, 163, 184, ${(0.07 * run.fadeAlpha).toFixed(3)})`;
        ctx.fillRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
      });

      // 6. Highlight explored cells as search moves randomly across the full-page grid
      const exploredCount = Math.floor(run.exploreProgress);
      for (let i = 0; i < exploredCount; i++) {
        const cell = run.exploredOrder[i];
        const k = keyOf(cell.r, cell.c);
        if (run.artBlocks.has(k)) continue;
        const age = run.exploreProgress - i;
        const fresh = Math.max(0, 1 - age / 10);
        const x = originX + cell.c * cellSize;
        const y = originY + cell.r * cellSize;

        ctx.fillStyle = `rgba(56, 189, 248, ${((0.06 + fresh * 0.18) * run.fadeAlpha).toFixed(3)})`;
        ctx.fillRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);

        ctx.strokeStyle = `rgba(125, 211, 252, ${((0.14 + fresh * 0.34) * run.fadeAlpha).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
      }

      // 7. Highlight animated shortest path travelling through the cells
      const pathCount = Math.min(run.path.length, Math.ceil(run.pathProgress));
      if (pathCount > 0) {
        for (let i = 0; i < pathCount; i++) {
          const cell = run.path[i];
          const isHead = i === pathCount - 1 && run.phase === 'tracing';
          const x = originX + cell.c * cellSize;
          const y = originY + cell.r * cellSize;

          ctx.save();
          ctx.shadowColor = isHead
            ? 'rgba(255, 107, 43, 0.9)'
            : 'rgba(99, 102, 241, 0.65)';
          ctx.shadowBlur = isHead ? 16 : 10;

          ctx.fillStyle = isHead
            ? `rgba(255, 138, 76, ${(0.55 * run.fadeAlpha).toFixed(3)})`
            : `rgba(99, 102, 241, ${(0.34 * run.fadeAlpha).toFixed(3)})`;
          ctx.fillRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);

          ctx.strokeStyle = isHead
            ? `rgba(255, 237, 213, ${(0.85 * run.fadeAlpha).toFixed(3)})`
            : `rgba(224, 231, 255, ${(0.52 * run.fadeAlpha).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
          ctx.restore();
        }

        if (pathCount > 1) {
          ctx.save();
          ctx.beginPath();
          for (let i = 0; i < pathCount; i++) {
            const cx = originX + run.path[i].c * cellSize + cellSize / 2;
            const cy = originY + run.path[i].r * cellSize + cellSize / 2;
            if (i === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
          }
          ctx.strokeStyle = `rgba(199, 210, 254, ${(0.72 * run.fadeAlpha).toFixed(3)})`;
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowColor = 'rgba(129, 140, 248, 0.85)';
          ctx.shadowBlur = 10;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 8. Draw Start (emerald) and Target (cosmic orange) nodes
      const drawEndpoint = (coord: GridCoord, fill: string, glow: string) => {
        const x = originX + coord.c * cellSize;
        const y = originY + coord.r * cellSize;
        ctx.save();
        ctx.shadowColor = glow;
        ctx.shadowBlur = 14;
        ctx.fillStyle = fill;
        ctx.globalAlpha = 0.82 * run.fadeAlpha;
        ctx.fillRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
        ctx.restore();
      };
      drawEndpoint(run.start, '#10B981', 'rgba(16, 185, 129, 0.8)');
      drawEndpoint(run.target, '#FF6B2B', 'rgba(255, 107, 43, 0.8)');

      // 9. Draw Minecraft Steve (left side) and Snow-Capped Mountains (right side) built out of grid blocks
      const breath = reducedMotion ? 0.94 : 0.90 + 0.10 * Math.sin(now * 0.0018);
      run.artBlocks.forEach((block, k) => {
        const [rStr, cStr] = k.split(',');
        const x = originX + Number(cStr) * cellSize;
        const y = originY + Number(rStr) * cellSize;

        ctx.save();
        ctx.globalAlpha = breath;
        ctx.shadowColor = block.glow;
        ctx.shadowBlur = 8;
        ctx.fillStyle = block.fill;
        ctx.fillRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);
        ctx.strokeStyle = block.stroke;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
        ctx.restore();
      });

      // 10. Faint drifting background particles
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

    window.addEventListener('resize', handleResize);
    motionQuery.addEventListener('change', handleMotionChange);
    document.addEventListener('visibilitychange', handleVisibility);

    draw(lastTime);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      motionQuery.removeEventListener('change', handleMotionChange);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none"
    />
  );
}
