# AlgoMaze

Interactive pathfinding algorithm visualizer built with React, TypeScript, Vite, and Tailwind CSS for exploring **Breadth-First Search (BFS)**, **Depth-First Search (DFS)**, and **Dijkstra's Algorithm** on customizable weighted grids and procedural mazes.

## Algorithms

| Algorithm | Data Structure | Weighted | Optimality | Time Complexity |
| --- | --- | --- | --- | --- |
| **Breadth-First Search (BFS)** | FIFO Queue | No | Minimum-move path (unweighted) | `O(V + E)` |
| **Depth-First Search (DFS)** | LIFO Stack | No | Suboptimal | `O(V + E)` |
| **Dijkstra's Algorithm** | Min-Heap Priority Queue | Yes | Optimal (weighted) | `O((V + E) log V)` |

* **BFS** explores level by level and ignores terrain weights. It guarantees a **minimum-move path** (fewest steps/edges), though not necessarily a minimum geometric-distance path when 8-way diagonal movement is enabled, because orthogonal (`1`) and diagonal (`√2`) steps both count as a single move in unweighted traversal.
* **DFS** explores deeply along a branch before backtracking (marking cells visited when popped from the stack) and ignores terrain weights.
* **Dijkstra's Algorithm** expands nodes in order of lowest cumulative cost, multiplying each step's base length (`1` orthogonal, `√2` diagonal) by the destination cell's terrain weight.

## Features

* **Interactive `19 × 35` Grid & Editing Brushes**:
  * **Default** mode locks grid editing for scroll-safe navigation.
  * **Wall**, **Terrain** (customizable weight `2`–`999`, default `5×`), and **Erase** brushes support clicking, dragging, and continuous touch/pen drawing (with pointer capture and Bresenham stroke interpolation).
  * Drag **Start** and **Target** nodes to any non-wall cell while an editing brush is active; open traces recompute automatically.
* **Movement Topology**: Switch between **4-Directional** and **8-Way Diagonal** movement (`√2` diagonal step cost, with corner cutting blocked between adjacent orthogonal walls).
* **Procedural Maze Presets**: Generate **Recursive Maze** (recursive division), **Spiral Corridor**, or **Random Scatter** (walls and weighted terrain) layouts.
* **Step-by-Step Playback & Telemetry**:
  * Play, Pause, Replay, Step Forward/Backward, timeline step scrubber, and adjustable animation speed (`1×`–`10×` via slider or click-to-edit).
  * Live **Search Telemetry** showing status (`Ready`, `Exploring`, `Paused`, `Path Found`, `No Path Found`), `Explored Nodes`, `Open Frontier`, and `Path Steps`:
    * **Dijkstra** reports `Total Path Cost` (weighted cumulative cost).
    * **BFS** and **DFS** report both `Geometric Path Distance` (unweighted step/diagonal distance) and `Terrain-Adjusted Cost` (the actual weighted cost of the chosen path using Dijkstra's step and cell-weight convention).
  * Optional **Display cell scores** overlay (`g`) and live hover/touch cell inspector (`(row, col)`, wall/weight state, and `g`/`h`/`f` values).
* **Educational Tools & UI**:
  * **Algorithm Notes (C++)** modal with syntax-highlighted C++ reference implementations for BFS, DFS, and Dijkstra and one-click copy.
  * **Interactive Guided Tour** with spotlight callouts.
  * **Dark / Light Theme** persisted in `localStorage`, alongside Welcome, About, and Contact views.

## Tech Stack

* **Frontend**: React 19, TypeScript 5.8, Tailwind CSS 4 (`@tailwindcss/vite`), `lucide-react`
* **Build Tool**: Vite 6
* **Testing**: Vitest 5, `jsdom`

## Getting Started

**Prerequisites**: Node.js `>=22.22.2` (required by Vitest 5 and `jsdom` 31) and npm.

```bash
npm install
npm run dev
```

The dev server listens on port `3000` (`http://localhost:3000`).

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server on port `3000` |
| `npm test` | Run the Vitest test suite (`vitest run`) |
| `npm run lint` | Type-check the codebase (`tsc --noEmit`) |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally on port `3000` |

## Project Structure

```text
src/
├── algorithms/
│   ├── pathfinding.ts                      # BFS, DFS, and priority-queue search implementations
│   ├── mazes.ts                            # Empty grid & procedural maze preset generators
│   ├── dfs.test.ts                         # Textbook DFS traversal & trace invariant tests
│   └── pathCost.test.ts                    # 4-way, 8-way, and weighted path cost regression tests
├── components/
│   ├── PathfinderVisualizer.tsx            # Main visualizer workspace, brushes, and playback loop
│   ├── GridBoard.tsx                       # Interactive 19x35 grid canvas and pointer/touch handling
│   ├── gridPointer.ts                      # Coordinate-to-cell mapping & Bresenham interpolation
│   ├── ControlDeck.tsx                     # Search telemetry, movement parameters, and guide
│   ├── TopBar.tsx                          # Navigation, algorithm switcher, notes, tour, and theme
│   ├── AlgorithmNotesModal.tsx             # C++ reference implementations modal
│   ├── GuidedTour.tsx                      # Interactive spotlight walkthrough
│   ├── WelcomePage.tsx                     # Landing page & algorithm selector modal
│   ├── AnimatedGridBackground.tsx          # Welcome HTML5 canvas animation
│   ├── AboutPage.tsx                       # Author & project overview page
│   ├── ContactPage.tsx                     # Contact channels page
│   ├── NamasteBlocksIcon.tsx               # Pixel-block brand icon
│   ├── ControlDeck.test.tsx                # Telemetry label and cost display tests
│   ├── GridBoard.pointer.test.tsx          # Touch/mouse drawing & endpoint drag tests
│   ├── gridPointer.test.ts                 # Pointer mapping & interpolation unit tests
│   └── PathfinderVisualizer.updaters.test.tsx # React state-updater purity & playback tests
├── App.tsx                                 # Top-level view routing and theme persistence
├── types.ts                                # Shared grid, trace, and algorithm metadata types
├── index.css                               # Tailwind v4 setup, grid layout, and animations
└── main.tsx                                # Application entry point
```
