"use client";
// 사진 위 근거 위치 표시.
// 위치는 사진 크기에 대한 비율(0~1)로 다루므로, 화면 크기가 바뀌어도 사진의 같은 곳을 가리킨다.
import type { MouseEvent } from "react";

export type Mark = { x: number; y: number };

const round = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 10000) / 10000;

export function MarkCanvas({
  src,
  alt,
  marks,
  onChange,
  max = 30,
  tone = "amber",
}: {
  src: string;
  alt: string;
  marks: Mark[];
  onChange?: (marks: Mark[]) => void;
  max?: number;
  tone?: "amber" | "sky";
}) {
  const editable = !!onChange;

  function add(e: MouseEvent<HTMLImageElement>) {
    if (!onChange || marks.length >= max) return;
    const r = e.currentTarget.getBoundingClientRect();
    onChange([...marks, { x: round((e.clientX - r.left) / r.width), y: round((e.clientY - r.top) / r.height) }]);
  }

  const dot = tone === "amber" ? "bg-amber-500 ring-white" : "bg-sky-600 ring-white";

  return (
    <div className="relative select-none overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100">
      {/* eslint-disable-next-line @next/next/no-img-element -- 업로드한 사진을 원래 비율 그대로 보여 준다 */}
      <img
        src={src}
        alt={alt}
        onClick={add}
        draggable={false}
        className={`block h-auto w-full ${editable ? "cursor-crosshair" : ""}`}
      />
      {marks.map((m, i) => {
        const style = { left: `${m.x * 100}%`, top: `${m.y * 100}%` };
        const cls = `absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-sm font-bold text-white shadow ring-2 ${dot}`;
        return editable ? (
          <button
            key={i}
            type="button"
            style={style}
            className={`${cls} hover:bg-red-500`}
            aria-label={`표시 ${i + 1} 지우기`}
            title="눌러서 지우기"
            onClick={() => onChange!(marks.filter((_, j) => j !== i))}
          >
            {i + 1}
          </button>
        ) : (
          <span key={i} style={style} className={cls} aria-label={`표시 ${i + 1}`}>
            {i + 1}
          </span>
        );
      })}
    </div>
  );
}
