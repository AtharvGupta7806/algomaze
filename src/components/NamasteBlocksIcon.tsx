interface NamasteBlocksIconProps {
  className?: string;
}

// 13x11 block-art Namaste pattern:
// '*' = golden radiance ray, '#' = cosmic orange palm, '|' = center palm seam, '=' = indigo cuff
const NAMASTE_PATTERN: ReadonlyArray<string> = [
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

export function NamasteBlocksIcon({ className = 'w-11 h-9' }: NamasteBlocksIconProps) {
  const blocks: Array<{ r: number; c: number; ch: string }> = [];
  NAMASTE_PATTERN.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch !== '.') {
        blocks.push({ r, c, ch });
      }
    }
  });

  const cell = 10;
  const gap = 1.5;
  const width = 13 * cell;
  const height = 11 * cell;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Namaste made of blocks"
      className={className}
    >
      {blocks.map(({ r, c, ch }) => {
        const fill =
          ch === '*'
            ? '#FDBA74'
            : ch === '|'
              ? '#FF9458'
              : ch === '='
                ? '#818CF8'
                : '#FF6B2B';
        const stroke =
          ch === '='
            ? 'rgba(224, 231, 255, 0.55)'
            : 'rgba(255, 237, 213, 0.5)';

        return (
          <rect
            key={`${r}-${c}`}
            x={c * cell + gap / 2}
            y={r * cell + gap / 2}
            width={cell - gap}
            height={cell - gap}
            rx={1.4}
            fill={fill}
            stroke={stroke}
            strokeWidth={0.75}
          />
        );
      })}
    </svg>
  );
}
