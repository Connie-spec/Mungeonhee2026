"use client";
// 의상 색 문항의 무대: 팝콘 캐릭터 5명. 대형은 고정하고 의상 색만 바뀐다.
// 그림 좌표는 400 × 250 기준이고, 화면 너비에 맞춰 늘어난다.

export const STAGE_W = 400;
export const STAGE_H = 250;

// 왼쪽부터 인물 1~5. 가운데 인물이 조금 앞(아래)에 선다.
const SPOTS = [
  { x: 62, y: 178 },
  { x: 131, y: 168 },
  { x: 200, y: 186 },
  { x: 269, y: 168 },
  { x: 338, y: 178 },
];

/** 밝은 색 의상에는 진한 테두리, 어두운 의상에는 옅은 테두리 */
function edge(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 150 ? "#6b5a4a" : "#2a1d14";
}

const HEAD = [
  { cx: 0, cy: -46, r: 15 },
  { cx: -13, cy: -40, r: 11 },
  { cx: 13, cy: -40, r: 11 },
  { cx: -8, cy: -57, r: 10 },
  { cx: 8, cy: -57, r: 10 },
  { cx: 0, cy: -35, r: 12 },
];

function Figure({ color, selected }: { color: string; selected: boolean }) {
  const line = edge(color);
  return (
    <g>
      {/* 바닥 그림자 */}
      <ellipse cx={0} cy={44} rx={24} ry={5} fill="#000" opacity={0.18} />
      {/* 다리 */}
      <rect x={-11} y={24} width={8} height={18} rx={3} fill="#3b2a20" />
      <rect x={3} y={24} width={8} height={18} rx={3} fill="#3b2a20" />
      {/* 팔 */}
      <path d="M -14 -10 L -27 12" stroke={color} strokeWidth={9} strokeLinecap="round" />
      <path d="M 14 -10 L 27 12" stroke={color} strokeWidth={9} strokeLinecap="round" />
      <path d="M -14 -10 L -27 12 M 14 -10 L 27 12" stroke={line} strokeWidth={1} strokeLinecap="round" opacity={0.4} fill="none" />
      {/* 의상 */}
      <path d="M -15 -18 Q 0 -24 15 -18 L 23 26 Q 0 32 -23 26 Z" fill={color} stroke={line} strokeWidth={2} strokeLinejoin="round" />
      <path d="M -6 -21 L 0 -12 L 6 -21" fill="none" stroke={line} strokeWidth={1.5} opacity={0.5} />
      {/* 팝콘 머리: 테두리를 먼저 그리고 그 위에 흰 면을 덮어 한 덩어리로 보이게 한다 */}
      {HEAD.map((c, i) => (
        <circle key={`o${i}`} {...c} r={c.r + 2} fill="#7a4a2a" />
      ))}
      {HEAD.map((c, i) => (
        <circle key={`f${i}`} {...c} fill="#fff8e6" />
      ))}
      {/* 얼굴 */}
      <circle cx={-6} cy={-42} r={2.2} fill="#3b2a20" />
      <circle cx={6} cy={-42} r={2.2} fill="#3b2a20" />
      <ellipse cx={-11} cy={-36} rx={3.5} ry={2} fill="#f9a8b8" opacity={0.8} />
      <ellipse cx={11} cy={-36} rx={3.5} ry={2} fill="#f9a8b8" opacity={0.8} />
      <path d="M -3 -36 Q 0 -33 3 -36" fill="none" stroke="#3b2a20" strokeWidth={1.4} strokeLinecap="round" />
      {selected && (
        <path d="M 0 -78 l -7 -9 h 14 Z" fill="#f59e0b" stroke="#fff" strokeWidth={1.5} />
      )}
    </g>
  );
}

export function Stage({
  colors,
  selected = null,
  onSelect,
  label = "무대",
}: {
  colors: string[];
  selected?: number | null;
  onSelect?: (index: number) => void;
  label?: string;
}) {
  return (
    <svg viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} className="block h-auto w-full" role="img" aria-label={label}>
      <defs>
        <linearGradient id="stage-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b1d5e" />
          <stop offset="1" stopColor="#6d3fa0" />
        </linearGradient>
        <linearGradient id="stage-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c08a52" />
          <stop offset="1" stopColor="#8a5a2e" />
        </linearGradient>
        <radialGradient id="stage-light" cx="0.5" cy="0" r="1">
          <stop offset="0" stopColor="#fff7d6" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff7d6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={STAGE_W} height={STAGE_H} fill="url(#stage-back)" />
      {/* 조명 */}
      <path d="M 120 0 L 60 200 L 200 200 Z" fill="url(#stage-light)" />
      <path d="M 280 0 L 200 200 L 340 200 Z" fill="url(#stage-light)" />
      {/* 바닥 */}
      <path d={`M 0 150 L ${STAGE_W} 150 L ${STAGE_W} ${STAGE_H} L 0 ${STAGE_H} Z`} fill="url(#stage-floor)" />
      <path d={`M 0 150 L ${STAGE_W} 150`} stroke="#5c3a1c" strokeWidth={2} />
      {/* 막 */}
      <path d="M 0 0 L 34 0 Q 22 80 30 150 L 0 150 Z" fill="#b91c1c" />
      <path d={`M ${STAGE_W} 0 L ${STAGE_W - 34} 0 Q ${STAGE_W - 22} 80 ${STAGE_W - 30} 150 L ${STAGE_W} 150 Z`} fill="#b91c1c" />
      <rect width={STAGE_W} height={12} fill="#991b1b" />

      {SPOTS.map((p, i) => {
        const color = colors[i] ?? "#2563eb";
        const g = (
          <g transform={`translate(${p.x} ${p.y})`}>
            <Figure color={color} selected={selected === i} />
          </g>
        );
        return onSelect ? (
          <g
            key={i}
            role="button"
            tabIndex={0}
            aria-label={`인물 ${i + 1}`}
            aria-pressed={selected === i}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(i);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(i);
              }
            }}
            className="cursor-pointer outline-none [&:focus-visible_circle]:stroke-amber-400"
          >
            {/* 누르기 쉬운 넓은 영역 */}
            <rect x={p.x - 32} y={p.y - 90} width={64} height={140} fill="transparent" />
            {g}
          </g>
        ) : (
          <g key={i}>{g}</g>
        );
      })}
    </svg>
  );
}
