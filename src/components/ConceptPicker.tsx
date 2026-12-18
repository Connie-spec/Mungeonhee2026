"use client";
import type { Concept } from "@/lib/teacher/data";

export function ConceptPicker({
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
  const groups = [
    { kind: "element" as const, title: "조형 요소" },
    { kind: "principle" as const, title: "조형 원리" },
  ].filter((g) => !principlesOnly || g.kind === "principle");

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <div className="space-y-2">
      {groups.map((g) => (
        <fieldset key={g.kind}>
          <legend className="mb-1 text-xs font-medium text-zinc-500">{g.title}</legend>
          <div className="flex flex-wrap gap-1.5">
            {concepts
              .filter((c) => c.kind === g.kind)
              .map((c) => {
                const on = selected.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    aria-label={c.name}
                    title={c.description}
                    onClick={() => toggle(c.id)}
                    className={`rounded-full border px-3 py-1 text-sm ${
                      on
                        ? "border-amber-500 bg-amber-500 text-white"
                        : "border-zinc-300 bg-white text-zinc-700 hover:border-amber-400"
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
