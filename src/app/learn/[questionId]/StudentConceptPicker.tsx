"use client";
import type { Concept } from "@/lib/teacher/data";

export const MAX_CONCEPTS = 3;

/** 개념 버튼. 고르면 바로 아래에 풀이와 일상 예가 뜬다. 최대 3개. */
export function StudentConceptPicker({
  concepts,
  selected,
  onChange,
  principlesOnly = false,
}: {
  concepts: Concept[];
  selected: string[];
  onChange: (ids: string[]) => void;
  principlesOnly?: boolean;
}) {
  const full = selected.length >= MAX_CONCEPTS;
  const groups = [
    { kind: "element" as const, title: "조형 요소" },
    { kind: "principle" as const, title: "조형 원리" },
  ].filter((g) => !principlesOnly || g.kind === "principle");

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : full ? selected : [...selected, id]);

  const chosen = selected.map((id) => concepts.find((c) => c.id === id)).filter((c): c is Concept => !!c);

  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <fieldset key={g.kind}>
          <legend className="mb-1.5 text-xs font-semibold text-zinc-500">{g.title}</legend>
          <div className="flex flex-wrap gap-2">
            {concepts
              .filter((c) => c.kind === g.kind)
              .map((c) => {
                const on = selected.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    disabled={!on && full}
                    onClick={() => toggle(c.id)}
                    className={`min-h-10 rounded-full border px-4 py-1.5 text-base ${
                      on
                        ? "border-amber-500 bg-amber-500 font-semibold text-white"
                        : "border-zinc-300 bg-white text-zinc-700 hover:border-amber-400 disabled:opacity-40"
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
          </div>
        </fieldset>
      ))}
      <p className="text-xs text-zinc-500">
        {full ? "3개까지 고를 수 있습니다. 바꾸려면 고른 개념을 다시 눌러 빼세요." : "요소만, 원리만, 둘 다 골라도 돼요. (1~3개) 고르면 풀이가 나옵니다."}
      </p>
      {chosen.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {chosen.map((c) => (
            <li key={c.id} className="rounded-xl bg-amber-50 px-4 py-3 text-sm">
              <span className="font-semibold text-amber-900">{c.name}</span>
              <span className="text-zinc-700"> · {c.description}</span>
              <span className="mt-0.5 block text-xs text-zinc-500">일상 예: {c.example}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
