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

type NamasteCellKind = 'ray' | 'hand' | 'seam' | 'cuff';

interface PathRun {
  cols: number;
  rows: number;
  start: GridCoord;
  target: GridCoord;
  namasteCells: Map<string, NamasteCellKind>;
  obstacles: Set<string>;
  exploredOrder: GridCoord[];
  path: GridCoord[];
  exploreProgress: number;
  pathProgress: number;
  holdTimer: number;
  fadeAlpha: number;
  phase: 'exploring' | 'tracing' | 'holding' | 'fading';
}

// 13x11 symmetrical block-art Namaste built directly into the square grid
const NAMASTE_GRID_PATTERN: ReadonlyArray<string> = [
  '..*...*...*..',
  '...*..*..*...',
  '.............',
  '......#......',
  '.....#|#.....',
  '....##|##....',
  '...###|###...',
  '...###|###...',
  '....##|##....',
  '..===#.#===..',
  '.====...====.',
];

function keyOf(r: number, c: number): string {
  return `${r},${c}`;
}

function buildNamasteMap(cols: number, rows: number): Map<string, NamasteCellKind> {
  const map = new Map<string, NamasteCellKind>();
  const patRows = NAMASTE_GRID_PATTERN.length;
  const patCols = NAMASTE_GRID_PATTERN[0].length;
  const offsetR = Math.floor((rows - patRows) / 2);
  const offsetC = Math.floor((cols - patCols) / 2);

  for (let pr = 0; pr < patRows; pr++) {
    const rowStr = NAMASTE_GRID_PATTERN[pr];
    for (let pc = 0; pc < patCols; pc++) {
      const ch = rowStr[pc];
      if (ch === '.') continue;
      const gr = offsetR + pr;
      const gc = offsetC + pc;
      if (gr < 0 || gr >= rows || gc < 0 || gc >= cols) continue;
      const kind: NamasteCellKind =
        ch === '*' ? 'ray' : ch === '|' ? 'seam' : ch === '=' ? 'cuff' : 'hand';
      map.set(keyOf(gr, gc), kind);
    }
  }
  return map;
}

function createPathRun(cols: number, rows: number, prevEnd?: GridCoord): PathRun {
  const namasteCells = buildNamasteMap(cols, rows);
  const obstacles = new Set<string>();

  // Treat the solid Namaste hands/cuffs as central landmark blocks the path navigates gracefully around
  namasteCells.forEach((kind, k) => {
    if (kind !== 'ray') {
      obstacles.add(k);
    }
  });

  // Pick open start and target on opposite sides of the grid
  const startLeft = !prevEnd ? true : prevEnd.c > cols / 2;

  const pickOpenCoord = (minC: number, maxC: number): GridCoord => {
    const candidates: GridCoord[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = minC; c <= maxC; c++) {
        const k = keyOf(r, c);
        if (!namasteCells.has(k) && !obstacles.has(k)) {
          candidates.push({ r, c });
        }
      }
    }
    if (candidates.length === 0) return { r: 0, c: startLeft ? 0 : cols - 1 };
    return candidates[Math.floor(Math.random() * candidates.length)];
  };

  const leftMax = Math.max(0, Math.min(cols - 1, Math.floor(cols * 0.22)));
  const rightMin = Math.max(0, Math.min(cols - 1, Math.floor(cols * 0.78)));

  const start = startLeft ? pickOpenCoord(0, leftMax) : pickOpenCoord(rightMin, cols - 1);
  const target = startLeft ? pickOpenCoord(rightMin, cols - 1) : pickOpenCoord(0, leftMax);

  // Add a few subtle peripheral obstacle cells outside the Namaste centerpiece
  const extraWalls = Math.floor(cols * rows * 0.05);
  for (let i = 0; i < extraWalls; i++) {
    const r = Math.floor(Math.random() * rows);
    const c = Math.floor(Math.random() * cols);
    const k = keyOf(r, c);
    if (
      namasteCells.has(k) ||
      (Math.abs(r - start.r) <= 1 && Math.abs(c - start.c) <= 1) ||
      (Math.abs(r - target.r) <= 1 && Math.abs(c - target.c) <= 1)
    ) {
      continue;
    }
    // Keep top and bottom perimeter corridors open so a route around Namaste always exists
    if (r === 0 || r === rows - 1) continue;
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
    namasteCells,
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
 * Full-screen dark ambient cosmic backdrop with subtle moving particles and soft radial gradients.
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
    let particles: Particle[] = [];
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

      const count = width < 640 ? 22 : 42;
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 14,
        radius: 1 + Math.random() * 1.8,
        alpha: 0.14 + Math.random() * 0.28,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    configure();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      ctx.save();
      ctx.scale(dpr, dpr);

      ctx.fillStyle = '#060A14';
      ctx.fillRect(0, 0, width, height);

      // Warm cosmic orange aura at top behind header
      const topGlow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.12,
        10,
        width * 0.5,
        height * 0.12,
        Math.max(width * 0.36, 260)
      );
      topGlow.addColorStop(0, 'rgba(255, 107, 43, 0.14)');
      topGlow.addColorStop(0.55, 'rgba(255, 107, 43, 0.04)');
      topGlow.addColorStop(1, 'rgba(6, 10, 20, 0)');
      ctx.fillStyle = topGlow;
      ctx.fillRect(0, 0, width, height);

      // Centered indigo & warm solar glow behind the animated grid
      const centerGlow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        24,
        width * 0.5,
        height * 0.48,
        Math.max(width, height) * 0.52
      );
      centerGlow.addColorStop(0, 'rgba(79, 70, 229, 0.20)');
      centerGlow.addColorStop(0.5, 'rgba(14, 165, 233, 0.08)');
      centerGlow.addColorStop(1, 'rgba(6, 10, 20, 0)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(0, 0, width, height);

      // Subtle drifting highlight
      const driftX = width * 0.5 + Math.cos(now * 0.00025) * (width * 0.18);
      const driftY = height * 0.48 + Math.sin(now * 0.00022) * (height * 0.12);
      const driftGlow = ctx.createRadialGradient(driftX, driftY, 10, driftX, driftY, 300);
      driftGlow.addColorStop(0, 'rgba(56, 189, 248, 0.09)');
      driftGlow.addColorStop(1, 'rgba(6, 10, 20, 0)');
      ctx.fillStyle = driftGlow;
      ctx.fillRect(0, 0, width, height);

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

/**
 * Centered white-outlined square grid featuring a block-built Namaste centerpiece
 * surrounded by a continuous live pathfinding traversal.
 */
export function AnimatedPathGrid() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

    let width = 820;
    let height = 340;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let cellSize = 24;
    let cols = 29;
    let rows = 13;
    let originX = 0;
    let originY = 0;
    let gridW = 0;
    let gridH = 0;

    let run: PathRun;
    let animId = 0;
    let lastTime = performance.now();

    const configure = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(280, Math.floor(rect.width));
      height = Math.max(230, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const pad = 14;
      // Always fit all 13 rows (11-row Namaste + 1-row top & bottom corridor) cleanly
      rows = 13;
      const maxCellByHeight = Math.floor((height - pad * 2) / rows);
      const maxCellByWidth = Math.floor((width - pad * 2) / 15);
      cellSize = Math.max(14, Math.min(26, maxCellByHeight, maxCellByWidth));

      // Compute odd column count so the 13-col Namaste sits perfectly centered
      let computedCols = Math.floor((width - pad * 2) / cellSize);
      if (computedCols < 15) computedCols = 15;
      if (computedCols % 2 === 0) computedCols -= 1;
      cols = Math.min(31, computedCols);

      gridW = cols * cellSize;
      gridH = rows * cellSize;
      originX = Math.floor((width - gridW) / 2);
      originY = Math.floor((height - gridH) / 2);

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
      ctx.clearRect(0, 0, width, height);

      // Advance simulation phase
      if (!reducedMotion) {
        if (run.phase === 'exploring') {
          run.exploreProgress += dt * 44;
          if (run.exploreProgress >= run.exploredOrder.length) {
            run.exploreProgress = run.exploredOrder.length;
            run.phase = 'tracing';
          }
        } else if (run.phase === 'tracing') {
          run.pathProgress += dt * 18;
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
            run = createPathRun(cols, rows, run.target);
          }
        }
      }

      // Soft ambient glow behind the central Namaste blocks
      const centerGlow = ctx.createRadialGradient(
        originX + gridW / 2,
        originY + gridH / 2,
        cellSize * 0.5,
        originX + gridW / 2,
        originY + gridH / 2,
        cellSize * 7.5
      );
      centerGlow.addColorStop(0, 'rgba(255, 107, 43, 0.22)');
      centerGlow.addColorStop(0.55, 'rgba(99, 102, 241, 0.08)');
      centerGlow.addColorStop(1, 'rgba(6, 10, 20, 0)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(originX, originY, gridW, gridH);

      // Soft outer border glow around the square grid
      ctx.save();
      ctx.shadowColor = 'rgba(148, 163, 184, 0.28)';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1;
      ctx.strokeRect(originX - 0.5, originY - 0.5, gridW + 1, gridH + 1);
      ctx.restore();

      // Base white-outlined square grid cells & peripheral obstacle shading
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = originX + c * cellSize;
          const y = originY + r * cellSize;
          const k = keyOf(r, c);

          if (run.obstacles.has(k) && !run.namasteCells.has(k)) {
            ctx.fillStyle = `rgba(148, 163, 184, ${(0.15 * run.fadeAlpha).toFixed(3)})`;
            ctx.fillRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
          }

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, cellSize - 1, cellSize - 1);
        }
      }

      // Explored search wave cells
      const exploredCount = Math.floor(run.exploreProgress);
      for (let i = 0; i < exploredCount; i++) {
        const cell = run.exploredOrder[i];
        const k = keyOf(cell.r, cell.c);
        if (run.namasteCells.has(k)) continue;
        const age = run.exploreProgress - i;
        const fresh = Math.max(0, 1 - age / 8);
        const x = originX + cell.c * cellSize;
        const y = originY + cell.r * cellSize;

        ctx.fillStyle = `rgba(56, 189, 248, ${((0.10 + fresh * 0.24) * run.fadeAlpha).toFixed(3)})`;
        ctx.fillRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);

        ctx.strokeStyle = `rgba(125, 211, 252, ${((0.26 + fresh * 0.45) * run.fadeAlpha).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
      }

      // Glowing shortest path travelling around the Namaste blocks
      const pathCount = Math.min(run.path.length, Math.ceil(run.pathProgress));
      if (pathCount > 0) {
        for (let i = 0; i < pathCount; i++) {
          const cell = run.path[i];
          const isHead = i === pathCount - 1 && run.phase === 'tracing';
          const x = originX + cell.c * cellSize;
          const y = originY + cell.r * cellSize;

          ctx.save();
          ctx.shadowColor = isHead
            ? 'rgba(56, 189, 248, 0.95)'
            : 'rgba(99, 102, 241, 0.72)';
          ctx.shadowBlur = isHead ? 16 : 10;

          ctx.fillStyle = isHead
            ? `rgba(125, 211, 252, ${(0.72 * run.fadeAlpha).toFixed(3)})`
            : `rgba(99, 102, 241, ${(0.44 * run.fadeAlpha).toFixed(3)})`;
          ctx.fillRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);

          ctx.strokeStyle = `rgba(224, 231, 255, ${((isHead ? 0.95 : 0.68) * run.fadeAlpha).toFixed(3)})`;
          ctx.lineWidth = 1.1;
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
          ctx.strokeStyle = `rgba(224, 231, 255, ${(0.88 * run.fadeAlpha).toFixed(3)})`;
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowColor = 'rgba(129, 140, 248, 0.9)';
          ctx.shadowBlur = 10;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Draw Start (emerald) and Target (sky-white) endpoints
      const drawEndpoint = (coord: GridCoord, fill: string, glow: string) => {
        const x = originX + coord.c * cellSize;
        const y = originY + coord.r * cellSize;
        ctx.save();
        ctx.shadowColor = glow;
        ctx.shadowBlur = 14;
        ctx.fillStyle = fill;
        ctx.globalAlpha = 0.92 * run.fadeAlpha;
        ctx.fillRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
        ctx.restore();
      };

      drawEndpoint(run.start, '#10B981', 'rgba(16, 185, 129, 0.85)');
      drawEndpoint(run.target, '#38BDF8', 'rgba(56, 189, 248, 0.85)');

      // Draw the glowing block-built Namaste centerpiece directly on the square grid cells
      const pulse = reducedMotion ? 0.92 : 0.86 + 0.14 * Math.sin(now * 0.0022);
      run.namasteCells.forEach((kind, k) => {
        const [rStr, cStr] = k.split(',');
        const r = Number(rStr);
        const c = Number(cStr);
        const x = originX + c * cellSize;
        const y = originY + r * cellSize;

        ctx.save();
        if (kind === 'ray') {
          const rayPulse = reducedMotion ? 0.78 : 0.55 + 0.35 * Math.sin(now * 0.003 + c * 0.6);
          ctx.shadowColor = 'rgba(253, 186, 116, 0.85)';
          ctx.shadowBlur = 12;
          ctx.fillStyle = `rgba(253, 186, 116, ${rayPulse.toFixed(3)})`;
          ctx.fillRect(x + 2.5, y + 2.5, cellSize - 5, cellSize - 5);
          ctx.strokeStyle = 'rgba(255, 247, 237, 0.75)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
        } else if (kind === 'cuff') {
          ctx.shadowColor = 'rgba(129, 140, 248, 0.65)';
          ctx.shadowBlur = 10;
          ctx.fillStyle = `rgba(99, 102, 241, ${(0.82 * pulse).toFixed(3)})`;
          ctx.fillRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);
          ctx.strokeStyle = 'rgba(224, 231, 255, 0.72)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
        } else if (kind === 'seam') {
          ctx.shadowColor = 'rgba(255, 148, 88, 0.85)';
          ctx.shadowBlur = 12;
          ctx.fillStyle = `rgba(255, 148, 88, ${(0.95 * pulse).toFixed(3)})`;
          ctx.fillRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);
          ctx.strokeStyle = 'rgba(255, 247, 237, 0.88)';
          ctx.lineWidth = 1.1;
          ctx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
        } else {
          ctx.shadowColor = 'rgba(255, 107, 43, 0.82)';
          ctx.shadowBlur = 14;
          ctx.fillStyle = `rgba(255, 107, 43, ${(0.88 * pulse).toFixed(3)})`;
          ctx.fillRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);
          ctx.strokeStyle = 'rgba(255, 237, 213, 0.78)';
          ctx.lineWidth = 1.1;
          ctx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
        }
        ctx.restore();
      });

      ctx.restore();

      if (!reducedMotion) {
        animId = window.requestAnimationFrame(draw);
      }
    };

    const observer = new ResizeObserver(() => {
      configure();
      if (reducedMotion) draw(performance.now());
    });
    observer.observe(container);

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
      observer.disconnect();
      motionQuery.removeEventListener('change', handleMotionChange);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-label="Animated pathfinding grid with block-built Namaste centerpiece"
      className="w-full max-w-4xl h-[250px] sm:h-[310px] md:h-[350px] rounded-2xl bg-slate-950/55 border border-white/15 shadow-[0_0_56px_rgba(79,70,229,0.18)] backdrop-blur-xs flex items-center justify-center overflow-hidden"
    >
      <canvas ref={canvasRef} className="block" />
    </div>
  );
}
