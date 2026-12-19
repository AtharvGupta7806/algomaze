# AlgoMaze

An interactive pathfinding algorithm visualizer built with **React, TypeScript, Vite, and Tailwind CSS**.

Explore BFS, DFS, and Dijkstra's Algorithm on an interactive grid with customizable terrain, obstacles, and procedural mazes.

**[Live Demo →](https://tryalgomaze.vercel.app/)**

## Algorithms

| Algorithm | Data Structure | Weighted | Time Complexity |
|---|---|---|---|
| BFS | FIFO Queue | No | O(V + E) |
| DFS | LIFO Stack | No | O(V + E) |
| Dijkstra | Min-Heap Priority Queue | Yes | O((V + E) log V) |

- **BFS:** Explores level by level and finds a minimum-move path in an unweighted grid.
- **DFS:** Explores one branch deeply before backtracking. It does not guarantee a shortest path.
- **Dijkstra:** Expands nodes based on cumulative path cost and accounts for terrain weights.

The visualizer supports both 4-directional and 8-directional movement. Diagonal movement uses a cost of √2, while orthogonal movement costs 1.

## Features

- **Interactive Grid:** A 19 × 35 grid with draggable start and target nodes.
- **Grid Editing:** Draw walls, weighted terrain and erase cells using mouse or touch.
- **Maze Generation:** Generate recursive mazes, spiral corridors and random scatter layouts.
- **Movement Options:** Switch between 4-directional and 8-directional movement.
- **Visualization Controls:** Play, pause, replay, step forward/backward and adjust animation speed.
- **Search Telemetry:** View explored nodes, frontier size, path steps and path costs.
- **Educational Tools:** C++ algorithm reference implementations and an interactive guided tour.
- **Interface Options:** Dark/light themes and separate welcome, about and contact views.

## Tech Stack

- **Frontend:** React 19, TypeScript 5.8
- **Styling:** Tailwind CSS 4
- **Build Tool:** Vite 6
- **Testing:** Vitest 5, jsdom

## Getting Started

### Prerequisites

- Node.js (compatible with Vite 6)
- npm
  
### Installation

Clone the repository:

```bash
git clone https://github.com/AtharvGupta7806/algomaze.git
cd algomaze
```

Install dependencies and start the development server:

```bash
npm install
npm run dev
```

Open the local URL shown in your terminal (the default is `http://localhost:3000`).

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm test` | Run the test suite |
| `npm run lint` | Type-check the codebase |
| `npm run build` | Build the production bundle |
| `npm run preview` | Preview the production build |

## Project Structure

```text
src/
├── algorithms/
│   ├── pathfinding.ts
│   ├── mazes.ts
│   └── *.test.ts
├── components/
│   ├── PathfinderVisualizer.tsx
│   ├── GridBoard.tsx
│   ├── ControlDeck.tsx
│   ├── TopBar.tsx
│   └── ...
├── App.tsx
├── types.ts
├── index.css
└── main.tsx
```

## Testing

The project includes tests for algorithm traversal, path costs, grid interactions, pointer handling and state updates.

Run the test suite with:

```bash
npm test
```

## License

This project is licensed under the [MIT License](LICENSE).

