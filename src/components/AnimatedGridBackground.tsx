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

interface PathRun {
  cols: number;
  rows: number;
  start: GridCoord;
  target: GridCoord;
  obstacles: Set<string>;
  exploredOrder: GridCoord[];
  path: GridCoord[];
  exploreProgress: number;
  pathProgress: number;
  holdTimer: number;
  fadeAlpha: number;
  phase: 'exploring' | 'tracing' | 'holding' | 'fading';
}

function keyOf(r: number, c: number): string {
  return `${r},${c}`;
}

function createPathRun(cols: number, rows: number, prevEnd?: GridCoord): PathRun {
  const obstacles = new Set<string>();

  // Keep start and target on opposite halves for a scenic traversal across the grid
  const startLeft = !prevEnd ? true : prevEnd.c > cols / 2;
  const start: GridCoord = {
    r: 1 + Math.floor(Math.random() * Math.max(1, rows - 2)),
    c: startLeft
      ? 1 + Math.floor(Math.random() * Math.max(1, Math.floor(cols * 0.28)))
      : Math.floor(cols * 0.72) + Math.floor(Math.random() * Math.max(1, Math.floor(cols * 0.22))),
  };
  const target: GridCoord = {
    r: 1 + Math.floor(Math.random() * Math.max(1, rows - 2)),
    c: startLeft
      ? Math.floor(cols * 0.72) + Math.floor(Math.random() * Math.max(1, Math.floor(cols * 0.22)))
      : 1 + Math.floor(Math.random() * Math.max(1, Math.floor(cols * 0.28))),
  };

  // Add subtle scattered internal wall segments that steer the path around bends
  const wallBudget = Math.floor(cols * rows * 0.14);
  for (let i = 0; i < wallBudget; i++) {
    const r = Math.floor(Math.random() * rows);
    const c = Math.floor(Math.random() * cols);
    if (
      (Math.abs(r - start.r) <= 1 && Math.abs(c - start.c) <= 1) ||
      (Math.abs(r - target.r) <= 1 && Math.abs(c - target.c) <= 1)
    ) {
      continue;
    }
    obstacles.add(keyOf(r, c));
  }

  // Run lightweight A* search so the background animation mimics real pathfinding exploration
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
        open.push({ coord: { r: nr, c: nc }, g: tentativeG, f: tentativeG + h * 1.15 });
      }
    }
  }

  // Fallback if random obstacles sealed off the target: retry cleanly without obstacles
  if (!found) {
    obstacles.clear();
    const fallbackPath: GridCoord[] = [];
    let r = start.r;
    let c = start.c;
    fallbackPath.push({ r, c });
    while (c !== target.c) {
      c += c < target.c ? 1 : -1;
      fallbackPath.push({ r, c });
    }
    while (r !== target.r) {
      r += r < target.r ? 1 : -1;
      fallbackPath.push({ r, c });
    }
    return {
      cols,
      rows,
      start,
      target,
      obstacles,
      exploredOrder: fallbackPath,
      path: fallbackPath,
      exploreProgress: 0,
      pathProgress: 0,
      holdTimer: 0,
      fadeAlpha: 1,
      phase: 'exploring',
    };
  }

  const path: GridCoord[] = [];
  let cur: GridCoord | undefined = target;
  while (cur) {
    path.push(cur);
    if (cur.r === start.r && cur.c === start.c) break;
    cur = cameFrom.get(keyOf(cur.r, cur.c));
  }
  path.reverse();

  return {
    cols,
    rows,
    start,
    target,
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

    let cellSize = 40;
    let cols = 18;
    let rows = 12;
    let gridOriginX = 0;
    let gridOriginY = 0;
    let gridW = 0;
    let gridH = 0;

    let particles: Particle[] = [];
    let run: PathRun;
    let animId = 0;
    let lastTime = performance.now();

    const configureLayout = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      cellSize = width < 640 ? 32 : width < 1024 ? 38 : 44;

      // Prominent centered square grid covering ~76% of the viewport with crisp framing
      cols = Math.max(8, Math.min(22, Math.floor((width * 0.82) / cellSize)));
      rows = Math.max(8, Math.min(14, Math.floor((height * 0.78) / cellSize)));

      gridW = cols * cellSize;
      gridH = rows * cellSize;
      gridOriginX = Math.floor((width - gridW) / 2);
      gridOriginY = Math.floor((height - gridH) / 2);

      const particleCount = width < 640 ? 18 : 34;
      particles = Array.from({ length: particleCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 14,
        radius: 1 + Math.random() * 1.8,
        alpha: 0.14 + Math.random() * 0.28,
        phase: Math.random() * Math.PI * 2,
      }));

      run = createPathRun(cols, rows);
      if (reducedMotion) {
        run.exploreProgress = run.exploredOrder.length;
        run.pathProgress = run.path.length;
        run.phase = 'holding';
      }
    };

    configureLayout();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Deep obsidian-slate dark background
      ctx.fillStyle = '#060A14';
      ctx.fillRect(0, 0, width, height);

      // 2. Subtle atmospheric radial glows
      const glowCenter = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        20,
        width * 0.5,
        height * 0.48,
        Math.max(gridW, gridH) * 0.75
      );
      glowCenter.addColorStop(0, 'rgba(79, 70, 229, 0.20)');
      glowCenter.addColorStop(0.45, 'rgba(14, 165, 233, 0.08)');
      glowCenter.addColorStop(1, 'rgba(6, 10, 20, 0)');
      ctx.fillStyle = glowCenter;
      ctx.fillRect(0, 0, width, height);

      // Secondary drifting subtle halo
      const driftX = width * 0.5 + Math.cos(now * 0.00025) * (width * 0.16);
      const driftY = height * 0.45 + Math.sin(now * 0.0002) * (height * 0.12);
      const driftGlow = ctx.createRadialGradient(driftX, driftY, 10, driftX, driftY, 320);
      driftGlow.addColorStop(0, 'rgba(56, 189, 248, 0.10)');
      driftGlow.addColorStop(1, 'rgba(6, 10, 20, 0)');
      ctx.fillStyle = driftGlow;
      ctx.fillRect(0, 0, width, height);

      // 3. Faint drifting luminous particles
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

      // 4. Advance pathfinding animation state
      if (!reducedMotion) {
        if (run.phase === 'exploring') {
          run.exploreProgress += dt * 36;
          if (run.exploreProgress >= run.exploredOrder.length) {
            run.exploreProgress = run.exploredOrder.length;
            run.phase = 'tracing';
          }
        } else if (run.phase === 'tracing') {
          run.pathProgress += dt * 15;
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
          run.fadeAlpha = Math.max(0, run.fadeAlpha - dt * 1.1);
          if (run.fadeAlpha <= 0) {
            run = createPathRun(cols, rows, run.target);
          }
        }
      }

      // 5. Draw central square grid with soft glowing aura
      ctx.save();
      ctx.shadowColor = 'rgba(148, 163, 184, 0.22)';
      ctx.shadowBlur = 14;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(gridOriginX - 0.5, gridOriginY - 0.5, gridW + 1, gridH + 1);
      ctx.restore();

      const centerX = gridOriginX + gridW / 2;
      const centerY = gridOriginY + gridH / 2;
      const maxDist = Math.hypot(gridW / 2, gridH / 2);

      // Draw individual square cells with subtle white borders & radial luminous presence
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = gridOriginX + c * cellSize;
          const y = gridOriginY + r * cellSize;
          const cellCenterX = x + cellSize / 2;
          const cellCenterY = y + cellSize / 2;
          const distRatio = Math.hypot(cellCenterX - centerX, cellCenterY - centerY) / maxDist;
          const borderAlpha = Math.max(0.08, 0.24 - distRatio * 0.13);

          // Subtle obstacle shading
          if (run.obstacles.has(keyOf(r, c))) {
            ctx.fillStyle = `rgba(148, 163, 184, ${(0.08 * run.fadeAlpha).toFixed(3)})`;
            ctx.fillRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
          }

          ctx.strokeStyle = `rgba(255, 255, 255, ${borderAlpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, cellSize - 1, cellSize - 1);
        }
      }

      // 6. Highlight explored cells as the search wave expands
      const exploredCount = Math.floor(run.exploreProgress);
      for (let i = 0; i < exploredCount; i++) {
        const cell = run.exploredOrder[i];
        const age = run.exploreProgress - i;
        const freshBoost = Math.max(0, 1 - age / 8);
        const fillAlpha = (0.09 + freshBoost * 0.22) * run.fadeAlpha;
        const strokeAlpha = (0.22 + freshBoost * 0.45) * run.fadeAlpha;

        const x = gridOriginX + cell.c * cellSize;
        const y = gridOriginY + cell.r * cellSize;

        ctx.fillStyle = `rgba(56, 189, 248, ${fillAlpha.toFixed(3)})`;
        ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);

        ctx.strokeStyle = `rgba(125, 211, 252, ${strokeAlpha.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);
      }

      // 7. Highlight animated shortest path travelling through the cells
      const pathCount = Math.min(run.path.length, Math.ceil(run.pathProgress));
      if (pathCount > 0) {
        for (let i = 0; i < pathCount; i++) {
          const cell = run.path[i];
          const isHead = i === pathCount - 1 && run.phase === 'tracing';
          const x = gridOriginX + cell.c * cellSize;
          const y = gridOriginY + cell.r * cellSize;

          ctx.save();
          ctx.shadowColor = isHead
            ? 'rgba(129, 140, 248, 0.95)'
            : 'rgba(99, 102, 241, 0.65)';
          ctx.shadowBlur = isHead ? 20 : 12;

          ctx.fillStyle = isHead
            ? `rgba(165, 180, 252, ${(0.55 * run.fadeAlpha).toFixed(3)})`
            : `rgba(99, 102, 241, ${(0.36 * run.fadeAlpha).toFixed(3)})`;
          ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);

          ctx.strokeStyle = `rgba(224, 231, 255, ${((isHead ? 0.92 : 0.62) * run.fadeAlpha).toFixed(3)})`;
          ctx.lineWidth = 1.25;
          ctx.strokeRect(x + 1.5, y + 1.5, cellSize - 3, cellSize - 3);
          ctx.restore();
        }

        // Smooth glowing polyline connecting path centers
        if (pathCount > 1) {
          ctx.save();
          ctx.beginPath();
          for (let i = 0; i < pathCount; i++) {
            const cx = gridOriginX + run.path[i].c * cellSize + cellSize / 2;
            const cy = gridOriginY + run.path[i].r * cellSize + cellSize / 2;
            if (i === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
          }
          ctx.strokeStyle = `rgba(199, 210, 254, ${(0.85 * run.fadeAlpha).toFixed(3)})`;
          ctx.lineWidth = 2.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowColor = 'rgba(129, 140, 248, 0.9)';
          ctx.shadowBlur = 14;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 8. Draw Start (emerald) and Target (rose) endpoint nodes inside the grid
      const drawEndpoint = (coord: GridCoord, fill: string, glow: string) => {
        const x = gridOriginX + coord.c * cellSize;
        const y = gridOriginY + coord.r * cellSize;
        ctx.save();
        ctx.shadowColor = glow;
        ctx.shadowBlur = 16;
        ctx.fillStyle = fill;
        ctx.globalAlpha = 0.85 * run.fadeAlpha;
        ctx.fillRect(x + 4, y + 4, cellSize - 8, cellSize - 8);
        ctx.restore();
      };

      drawEndpoint(run.start, '#10B981', 'rgba(16, 185, 129, 0.8)');
      drawEndpoint(run.target, '#F43F5E', 'rgba(244, 63, 94, 0.8)');

      ctx.restore();

      if (!reducedMotion) {
        animId = window.requestAnimationFrame(drawFrame);
      }
    };

    const handleResize = () => {
      configureLayout();
      if (reducedMotion) {
        drawFrame(performance.now());
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      window.cancelAnimationFrame(animId);
      configureLayout();
      lastTime = performance.now();
      drawFrame(lastTime);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(animId);
      } else if (!reducedMotion) {
        lastTime = performance.now();
        animId = window.requestAnimationFrame(drawFrame);
      }
    };

    window.addEventListener('resize', handleResize);
    motionQuery.addEventListener('change', handleMotionChange);
    document.addEventListener('visibilitychange', handleVisibility);

    drawFrame(lastTime);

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
