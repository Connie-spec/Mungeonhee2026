"use client";
// 사진(또는 무대 그림) 위 근거 위치 표시.
// 위치는 그림 크기에 대한 비율(0~1)로 다루므로, 화면 크기가 바뀌어도 그림의 같은 곳을 가리킨다.
import type { MouseEvent, ReactNode } from "react";
import { PencilCircle, pencilTilt } from "./PencilCircle";

export type Mark = { x: number; y: number };

const round = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 10000) / 10000;

export function MarkCanvas({
  src,
  children,
  alt,
  marks,
  onChange,
  max = 30,
  variant = "number",
  overlay = [],
}: {
  /** 사진 주소. 사진 대신 그림(children)을 줄 수도 있다. */
  src?: string;
  children?: ReactNode;
  alt: string;
  marks: Mark[];
  onChange?: (marks: Mark[]) => void;
  max?: number;
  /** number: 번호가 적힌 주황 원(교사 예시 편집) / circle: 빨간 펜으로 그린 동그라미(학생) */
  variant?: "number" | "circle";
  /** 비교용으로 겹쳐 보여 줄 다른 표시(예: 선생님 예시). 누를 수 없다. */
  overlay?: Mark[];
}) {
  const editable = !!onChange;

  function add(e: MouseEvent<HTMLElement>) {
    if (!onChange || marks.length >= max) return;
    const r = e.currentTarget.getBoundingClientRect();
    onChange([...marks, { x: round((e.clientX - r.left) / r.width), y: round((e.clientY - r.top) / r.height) }]);
  }

  const base = "absolute -translate-x-1/2 -translate-y-1/2";
  const look =
    variant === "circle"
      ? "flex h-11 w-[72px] items-center justify-center rounded-full bg-transparent"
      : "flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-sm font-bold text-white shadow ring-2 ring-white";

  return (
    <div className="relative select-none overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- 업로드한 사진을 원래 비율 그대로 보여 준다
        <img
          src={src}
          alt={alt}
          onClick={add}
          draggable={false}
          className={`block h-auto w-full ${editable ? "cursor-crosshair" : ""}`}
        />
      ) : (
        <div onClick={add} className={editable ? "cursor-crosshair" : ""} aria-label={alt}>
          {children}
        </div>
      )}
      {marks.map((m, i) => {
        const style = { left: `${m.x * 100}%`, top: `${m.y * 100}%` };
        const label = variant === "number" ? i + 1 : <PencilCircle size={72} rotate={pencilTilt(i)} />;
        return editable ? (
          <button
            key={i}
            type="button"
            style={style}
            className={`${base} ${look} ${variant === "circle" ? "hover:bg-red-600/15" : "hover:bg-red-500"}`}
            aria-label={`표시 ${i + 1} 지우기`}
            title="눌러서 지우기"
            onClick={() => onChange!(marks.filter((_, j) => j !== i))}
          >
            {label}
          </button>
        ) : (
          <span key={i} style={style} className={`${base} ${look} pointer-events-none`} aria-label={`표시 ${i + 1}`}>
            {label}
          </span>
        );
      })}
      {/* 예시 표시는 내 표시 위에 그려서, 같은 곳을 짚었을 때 동그라미 안에 보이게 한다 */}
      {overlay.map((m, i) => (
        <span
          key={`o${i}`}
          style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
          className={`${base} pointer-events-none flex h-6 w-6 items-center justify-center rounded-md bg-sky-600 text-xs font-bold text-white shadow ring-2 ring-white`}
          aria-label={`예시 표시 ${i + 1}`}
        >
          예
        </span>
      ))}
    </div>
  );
}
