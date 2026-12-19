"use client";
// 슬라이드 창문 비교: 세로 기준선 왼쪽은 '바꾸기 전', 오른쪽은 '바꾼 뒤'.
// 기준선을 손가락이나 마우스로 좌우로 밀고, 키보드 화살표로도 움직일 수 있다.
import { useRef, useState, type PointerEvent, type ReactNode } from "react";

export function CompareSlider({ before, after }: { before: ReactNode; after: ReactNode }) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  function moveTo(clientX: number) {
    const r = box.current!.getBoundingClientRect();
    setPos(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    moveTo(e.clientX);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (dragging.current) moveTo(e.clientX);
  }
  const up = () => {
    dragging.current = false;
  };

  return (
    <div
      ref={box}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      className="relative cursor-ew-resize touch-none select-none overflow-hidden rounded-lg border border-zinc-200"
    >
      <div>{before}</div>
      <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${pos}%)` }} aria-hidden>
        {after}
      </div>
      <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">
        바꾸기 전
      </span>
      <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-amber-500 px-2 py-0.5 text-xs font-semibold text-white">
        바꾼 뒤
      </span>
      <div className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.25)]" style={{ left: `${pos}%` }} />
      <div
        role="slider"
        tabIndex={0}
        aria-label="비교 기준선"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pos)}
        aria-valuetext={`왼쪽 ${Math.round(pos)}%는 바꾸기 전`}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setPos((p) => Math.max(0, p - 5));
          if (e.key === "ArrowRight") setPos((p) => Math.min(100, p + 5));
        }}
        className="absolute top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-amber-500 text-sm font-bold text-white shadow-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
        style={{ left: `${pos}%` }}
      >
        ◀▶
      </div>
    </div>
  );
}
