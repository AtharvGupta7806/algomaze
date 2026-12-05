import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Code2, Copy, X } from 'lucide-react';

interface AlgorithmNotesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface AlgorithmCodeSection {
  id: 'bfs' | 'dfs' | 'dijkstra';
  title: string;
  code: string;
}

const ALGORITHM_SECTIONS: ReadonlyArray<AlgorithmCodeSection> = [
  {
    id: 'bfs',
    title: 'BFS',
    code: `#include <algorithm>
#include <queue>
#include <utility>
#include <vector>

using namespace std;

// Returns the shortest unweighted path from start to target on a 2D grid.
// grid[r][c] == 1 represents a wall; 0 represents an open cell.
vector<pair<int, int>> bfs(
    const vector<vector<int>>& grid,
    pair<int, int> start,
    pair<int, int> target
) {
    int rows = static_cast<int>(grid.size());
    int cols = static_cast<int>(grid[0].size());

    // Track visited cells and each cell's parent to reconstruct the path.
    vector<vector<bool>> visited(rows, vector<bool>(cols, false));
    vector<vector<pair<int, int>>> parent(rows, vector<pair<int, int>>(cols, {-1, -1}));

    // FIFO queue ensures the grid is explored level by level.
    queue<pair<int, int>> q;
    q.push(start);
    visited[start.first][start.second] = true;

    // 4-directional movement offsets: up, right, down, left.
    const int dr[4] = {-1, 0, 1, 0};
    const int dc[4] = {0, 1, 0, -1};

    while (!q.empty()) {
        auto [r, c] = q.front();
        q.pop();

        // Stop as soon as the target cell is reached.
        if (r == target.first && c == target.second) {
            break;
        }

        // Inspect all valid, unvisited, non-wall neighbors.
        for (int i = 0; i < 4; ++i) {
            int nr = r + dr[i];
            int nc = c + dc[i];

            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            if (grid[nr][nc] == 1 || visited[nr][nc]) continue;

            visited[nr][nc] = true;
            parent[nr][nc] = {r, c};
            q.push({nr, nc});
        }
    }

    // Reconstruct the path by walking backward from target to start.
    vector<pair<int, int>> path;
    if (!visited[target.first][target.second]) return path;

    for (pair<int, int> cur = target; cur.first != -1; cur = parent[cur.first][cur.second]) {
        path.push_back(cur);
    }
    reverse(path.begin(), path.end());
    return path;
}`,
  },
  {
    id: 'dfs',
    title: 'DFS',
    code: `#include <algorithm>
#include <stack>
#include <utility>
#include <vector>

using namespace std;

// Explores one branch deeply before backtracking to find a path from start to target.
// grid[r][c] == 1 represents a wall; 0 represents an open cell.
vector<pair<int, int>> dfs(
    const vector<vector<int>>& grid,
    pair<int, int> start,
    pair<int, int> target
) {
    int rows = static_cast<int>(grid.size());
    int cols = static_cast<int>(grid[0].size());

    // Track visited cells and store parent pointers for path reconstruction.
    vector<vector<bool>> visited(rows, vector<bool>(cols, false));
    vector<vector<pair<int, int>>> parent(rows, vector<pair<int, int>>(cols, {-1, -1}));

    // LIFO stack drives depth-first exploration.
    stack<pair<int, int>> st;
    st.push(start);

    // 4-directional movement offsets: up, right, down, left.
    const int dr[4] = {-1, 0, 1, 0};
    const int dc[4] = {0, 1, 0, -1};

    while (!st.empty()) {
        auto [r, c] = st.top();
        st.pop();

        // Skip cells that were already expanded along an earlier branch.
        if (visited[r][c]) continue;
        visited[r][c] = true;

        // Stop immediately when the target cell is reached.
        if (r == target.first && c == target.second) {
            break;
        }

        // Push valid unvisited neighbors onto the stack.
        for (int i = 0; i < 4; ++i) {
            int nr = r + dr[i];
            int nc = c + dc[i];

            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            if (grid[nr][nc] == 1 || visited[nr][nc]) continue;

            if (parent[nr][nc].first == -1 && make_pair(nr, nc) != start) {
                parent[nr][nc] = {r, c};
            }
            st.push({nr, nc});
        }
    }

    // Reconstruct the discovered path from target back to start.
    vector<pair<int, int>> path;
    if (!visited[target.first][target.second]) return path;

    for (pair<int, int> cur = target; cur.first != -1; cur = parent[cur.first][cur.second]) {
        path.push_back(cur);
    }
    reverse(path.begin(), path.end());
    return path;
}`,
  },
  {
    id: 'dijkstra',
    title: 'Dijkstra',
    code: `#include <algorithm>
#include <limits>
#include <queue>
#include <tuple>
#include <utility>
#include <vector>

using namespace std;

// Finds the minimum-cost path from start to target on a weighted 2D grid.
// weight[r][c] == -1 represents a wall; positive values are cell traversal costs.
vector<pair<int, int>> dijkstra(
    const vector<vector<int>>& weight,
    pair<int, int> start,
    pair<int, int> target
) {
    int rows = static_cast<int>(weight.size());
    int cols = static_cast<int>(weight[0].size());
    const int INF = numeric_limits<int>::max();

    // Store the shortest known distance to each cell and its predecessor.
    vector<vector<int>> dist(rows, vector<int>(cols, INF));
    vector<vector<pair<int, int>>> parent(rows, vector<pair<int, int>>(cols, {-1, -1}));

    // Min-heap ordered by cumulative path cost: {cost, row, col}.
    using State = tuple<int, int, int>;
    priority_queue<State, vector<State>, greater<State>> pq;

    dist[start.first][start.second] = 0;
    pq.push({0, start.first, start.second});

    // 4-directional movement offsets: up, right, down, left.
    const int dr[4] = {-1, 0, 1, 0};
    const int dc[4] = {0, 1, 0, -1};

    while (!pq.empty()) {
        auto [cost, r, c] = pq.top();
        pq.pop();

        // Ignore outdated entries that already have a better recorded distance.
        if (cost > dist[r][c]) continue;

        // The first time target is popped, its minimum cost is guaranteed.
        if (r == target.first && c == target.second) {
            break;
        }

        // Relax edges to all valid neighboring cells.
        for (int i = 0; i < 4; ++i) {
            int nr = r + dr[i];
            int nc = c + dc[i];

            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            if (weight[nr][nc] < 0) continue;

            int nextCost = cost + weight[nr][nc];
            if (nextCost < dist[nr][nc]) {
                dist[nr][nc] = nextCost;
                parent[nr][nc] = {r, c};
                pq.push({nextCost, nr, nc});
            }
        }
    }

    // Reconstruct the lowest-cost path from target back to start.
    vector<pair<int, int>> path;
    if (dist[target.first][target.second] == INF) return path;

    for (pair<int, int> cur = target; cur.first != -1; cur = parent[cur.first][cur.second]) {
        path.push_back(cur);
    }
    reverse(path.begin(), path.end());
    return path;
}`,
  },
];

type TokenKind =
  | 'plain'
  | 'comment'
  | 'preprocessor'
  | 'header'
  | 'keyword'
  | 'type'
  | 'number'
  | 'func';

interface CodeToken {
  text: string;
  kind: TokenKind;
}

const CPP_KEYWORDS = new Set([
  'using',
  'namespace',
  'const',
  'auto',
  'for',
  'while',
  'if',
  'else',
  'continue',
  'break',
  'return',
  'true',
  'false',
  'static_cast',
]);

const CPP_TYPES = new Set([
  'int',
  'bool',
  'void',
  'vector',
  'queue',
  'stack',
  'priority_queue',
  'pair',
  'tuple',
  'greater',
  'numeric_limits',
  'State',
  'std',
]);

function tokenizeCppLine(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  const trimmed = line.trimStart();

  // Preprocessor directive line (e.g. #include <vector>)
  if (trimmed.startsWith('#')) {
    const match = line.match(/^(\s*)(#\w+)(\s*)(<[^>]+>|"[^"]+")?(.*)$/);
    if (match) {
      if (match[1]) tokens.push({ text: match[1], kind: 'plain' });
      tokens.push({ text: match[2], kind: 'preprocessor' });
      if (match[3]) tokens.push({ text: match[3], kind: 'plain' });
      if (match[4]) tokens.push({ text: match[4], kind: 'header' });
      if (match[5]) tokens.push({ text: match[5], kind: 'plain' });
      return tokens;
    }
  }

  let i = 0;
  const len = line.length;

  while (i < len) {
    // Line comment
    if (line[i] === '/' && line[i + 1] === '/') {
      tokens.push({ text: line.slice(i), kind: 'comment' });
      break;
    }

    // Numeric literal
    if (
      /[0-9]/.test(line[i]) &&
      (i === 0 || !/[A-Za-z0-9_]/.test(line[i - 1]))
    ) {
      let j = i + 1;
      while (j < len && /[0-9.]/.test(line[j])) j++;
      tokens.push({ text: line.slice(i, j), kind: 'number' });
      i = j;
      continue;
    }

    // Identifier / keyword / type / function call
    if (/[A-Za-z_]/.test(line[i])) {
      let j = i + 1;
      while (j < len && /[A-Za-z0-9_]/.test(line[j])) j++;
      const word = line.slice(i, j);

      if (CPP_KEYWORDS.has(word)) {
        tokens.push({ text: word, kind: 'keyword' });
      } else if (CPP_TYPES.has(word)) {
        tokens.push({ text: word, kind: 'type' });
      } else if (line[j] === '(') {
        tokens.push({ text: word, kind: 'func' });
      } else {
        tokens.push({ text: word, kind: 'plain' });
      }
      i = j;
      continue;
    }

    // Plain punctuation / whitespace
    let j = i + 1;
    while (
      j < len &&
      !(line[j] === '/' && line[j + 1] === '/') &&
      !/[A-Za-z_0-9]/.test(line[j])
    ) {
      j++;
    }
    tokens.push({ text: line.slice(i, j), kind: 'plain' });
    i = j;
  }

  return tokens;
}

const TOKEN_CLASSES: Record<TokenKind, string> = {
  plain: 'text-slate-200',
  comment: 'text-emerald-400/80 italic',
  preprocessor: 'text-fuchsia-400',
  header: 'text-amber-300',
  keyword: 'text-violet-400 font-medium',
  type: 'text-cyan-300',
  number: 'text-amber-300',
  func: 'text-sky-300',
};

function HighlightedCppCode({ code }: { code: string }) {
  const lines = code.split('\n');

  return (
    <pre className="overflow-x-auto p-4 text-xs sm:text-[13px] leading-6 font-mono bg-[#0A101E] text-slate-200">
      <code>
        {lines.map((line, lineIdx) => {
          const tokens = tokenizeCppLine(line);
          return (
            <div key={lineIdx} className="table-row">
              <span
                aria-hidden="true"
                className="table-cell pr-4 text-right text-slate-600 select-none w-8"
              >
                {lineIdx + 1}
              </span>
              <span className="table-cell whitespace-pre">
                {tokens.length === 0 ? (
                  '\n'
                ) : (
                  tokens.map((tok, tokIdx) => (
                    <span key={tokIdx} className={TOKEN_CLASSES[tok.kind]}>
                      {tok.text}
                    </span>
                  ))
                )}
              </span>
            </div>
          );
        })}
      </code>
    </pre>
  );
}

export function AlgorithmNotesModal({ isOpen, onClose }: AlgorithmNotesModalProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleCopy = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = code;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedId(id);
        window.setTimeout(() => {
          setCopiedId((prev) => (prev === id ? null : prev));
        }, 1800);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="algorithm-notes-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-2xl bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 shadow-[0_24px_64px_rgba(0,0,0,0.6)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Code2
              className="w-5 h-5 text-indigo-600 dark:text-[#FF6B2B] shrink-0"
              aria-hidden="true"
            />
            <h2
              id="algorithm-notes-title"
              className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white truncate"
            >
              Algorithm Notes (C++)
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close algorithm notes"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Separate C++ Code Sections */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {ALGORITHM_SECTIONS.map((section) => {
            const isCopied = copiedId === section.id;
            return (
              <section
                key={section.id}
                aria-labelledby={`notes-section-${section.id}`}
                className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-[#0A101E]"
              >
                <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-3">
                  <h3
                    id={`notes-section-${section.id}`}
                    className="font-display text-sm font-semibold text-white tracking-wide"
                  >
                    {section.title}
                  </h3>

                  <button
                    type="button"
                    onClick={() => handleCopy(section.id, section.code)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-xs font-medium text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                        <span className="text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>

                <HighlightedCppCode code={section.code} />
              </section>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}
