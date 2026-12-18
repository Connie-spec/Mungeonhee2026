"use client";
// 채점할 때 빨간 펜으로 쓱 그린 듯한 동그라미(선생님이 보여 준 그림을 따름).
//  - 굵고 매끈한 빨간 선, 가로로 넓은 타원
//  - 아래 가운데에서 시작해 한 바퀴 돈 뒤, 시작점을 살짝 지나 아래로 삐친다

// 아래 가운데 → 왼쪽 → 위 → 오른쪽 → 다시 아래, 끝은 시작점 아래로 살짝 내려간다
const LOOP =
  "M50 41 C 30 43, 8 38, 6 26 C 4 13, 24 6, 44 6 C 64 6, 78 13, 77 24 C 76 35, 62 40, 46 41 C 44 41.5, 42 43, 43 45";

/** width 기준 크기. 높이는 width의 0.6 */
export function PencilCircle({ size = 56, rotate = 0, className = "" }: { size?: number; rotate?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size * 0.6}
      viewBox="0 0 84 50"
      aria-hidden
      className={className}
      style={{ transform: `rotate(${rotate}deg)`, overflow: "visible" }}
    >
      <path d={LOOP} fill="none" stroke="#f0302a" strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 표시마다 아주 조금씩 기울여 손으로 그린 느낌을 준다(화면마다 같은 값이 나오도록 순서로 정함) */
export const pencilTilt = (i: number) => ((i * 7) % 13) - 6;
