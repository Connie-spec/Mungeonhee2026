"use client";
import { PALETTE } from "@/lib/labels";

/** 12색 판. 고른 색에 테두리가 생긴다. */
export function ColorPalette({
  value,
  onPick,
  disabled = false,
}: {
  value: string | null;
  onPick: (hex: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid grid-cols-6 gap-2 sm:grid-cols-12" role="radiogroup" aria-label="의상 색">
      {PALETTE.map((c) => {
        const on = value === c.hex;
        return (
          <button
            key={c.hex}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={c.name}
            title={c.name}
            disabled={disabled}
            onClick={() => onPick(c.hex)}
            className={`aspect-square w-full rounded-full border-2 transition disabled:cursor-not-allowed disabled:opacity-40 ${
              on ? "scale-110 border-amber-500 ring-2 ring-amber-300" : "border-zinc-300 hover:scale-105"
            }`}
            style={{ backgroundColor: c.hex }}
          />
        );
      })}
    </div>
  );
}
