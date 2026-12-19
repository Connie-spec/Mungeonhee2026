"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { AnswerVisual, type Visual } from "@/components/AnswerVisual";
import { PencilCircle } from "@/components/PencilCircle";
import { Toast, useToast } from "@/components/Toast";
import { btn } from "@/components/ui";
import type { RoundItem, SelfCheck, SelfCheckValue } from "@/lib/student/data";
import type { Concept } from "@/lib/teacher/data";
import { selfCheckAction } from "../actions";

const CHECKS: Array<{ key: keyof SelfCheck; text: string }> = [
  { key: "concept", text: "개념을 알맞게 골랐나요?" },
  { key: "marks", text: "표시한 위치가 그 개념을 뒷받침하나요?" },
  { key: "effect", text: "어떤 시각적 효과가 나타났는지 구체적으로 썼나요?" },
];
const CHOICES: Array<{ v: SelfCheckValue; label: string }> = [
  { v: "yes", label: "그렇다" },
  { v: "some", label: "조금" },
  { v: "no", label: "아니다" },
];

export function Review({
  roundId,
  questionId,
  visual,
  concepts,
  submission,
  examples,
  nextHref,
  nextLabel,
}: {
  roundId: string;
  questionId: string;
  visual: Visual;
  concepts: Concept[];
  submission: NonNullable<RoundItem["answer"]>;
  examples: RoundItem["examples"];
  nextHref: string;
  nextLabel: string;
}) {
  const [exIndex, setExIndex] = useState(0);
  const [check, setCheck] = useState<Partial<SelfCheck>>(submission.self_check ?? {});
  const [saved, setSaved] = useState(!!submission.self_check);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const toast = useToast(2500);
  const ex = examples[exIndex];
  const name = (id: string) => concepts.find((c) => c.id === id)?.name ?? id;
  const complete = CHECKS.every((c) => check[c.key]);

  function saveCheck() {
    setError("");
    start(async () => {
      try {
        const r = await selfCheckAction(roundId, questionId, check as SelfCheck);
        if (r.ok) {
          setSaved(true);
          toast.show();
        }
        else setError(r.message);
      } catch {
        setError("저장하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.");
      }
    });
  }

  return (
    <div className="space-y-5">
      <p role="status" className="rounded-xl bg-green-50 px-4 py-3 text-center font-semibold text-green-800">
        ✓ 제출했습니다. 내 답과 선생님 예시를 비교해 보세요.
      </p>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center gap-3 text-sm">
          <span className="flex items-center gap-1.5">
            <PencilCircle size={24} />
            내 표시
          </span>
          {ex && ex.marks.length > 0 && <Legend className="rounded-md bg-sky-600" label="예시 표시" />}
        </div>
        <AnswerVisual visual={visual} marks={submission.marks} overlay={ex?.marks ?? []} />
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border-2 border-amber-300 bg-white p-4">
          <h2 className="font-semibold text-amber-800">내 답</h2>
          <Chips ids={submission.concept_ids} name={name} tone="amber" />
          <p className="mt-2 text-zinc-800">{submission.effect_text}</p>
        </section>

        <section className="rounded-2xl border-2 border-sky-300 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-sky-800">선생님 예시</h2>
            {examples.length > 1 && (
              <div className="flex gap-1" role="tablist" aria-label="예시 고르기">
                {examples.map((_, i) => (
                  <button
                    key={i}
                    role="tab"
                    aria-selected={i === exIndex}
                    onClick={() => setExIndex(i)}
                    className={`rounded-md px-2 py-0.5 text-sm ${i === exIndex ? "bg-sky-600 text-white" : "bg-sky-50 text-sky-800"}`}
                  >
                    예시 {i + 1}
                  </button>
                ))}
              </div>
            )}
          </div>
          {ex ? (
            <>
              <Chips ids={ex.concept_ids} name={name} tone="sky" />
              <p className="mt-2 text-zinc-800">{ex.explanation}</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-zinc-500">등록된 예시가 없습니다.</p>
          )}
        </section>
      </div>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-semibold">스스로 점검하기</h2>
        <div className="mt-3 space-y-3">
          {CHECKS.map((c) => (
            <fieldset key={c.key}>
              <legend className="mb-1.5 text-sm text-zinc-800">{c.text}</legend>
              <div className="grid grid-cols-3 gap-2">
                {CHOICES.map((o) => {
                  const on = check[c.key] === o.v;
                  return (
                    <label
                      key={o.v}
                      className={`cursor-pointer rounded-lg border py-2 text-center text-sm ${
                        on ? "border-amber-500 bg-amber-500 font-semibold text-white" : "border-zinc-300 bg-white"
                      }`}
                    >
                      <input
                        type="radio"
                        name={c.key}
                        value={o.v}
                        checked={on}
                        onChange={() => setCheck((v) => ({ ...v, [c.key]: o.v }))}
                        className="sr-only"
                      />
                      {o.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={saveCheck}
          disabled={!complete || pending}
          className="mt-3 inline-flex w-full items-center justify-center gap-1 rounded-lg bg-violet-200 px-3 py-2 font-semibold text-violet-900 hover:bg-violet-300 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "저장하는 중…" : complete ? "점검 저장" : "세 항목을 모두 골라 주세요"}
        </button>
        {saved && <p className="mt-1.5 text-center text-xs text-zinc-500">바꾸고 싶으면 다시 골라 저장해도 돼요.</p>}
      </section>

      <Toast visible={toast.visible} message="✓ 저장했어요" />

      <div className="sticky bottom-0 -mx-4 border-t border-zinc-200 bg-white/95 px-4 py-3">
        {saved ? (
          <Link href={nextHref} className={`${btn.primary} w-full py-3 text-lg`}>
            {nextLabel} →
          </Link>
        ) : (
          <p className="text-center text-sm text-zinc-500">스스로 점검을 저장하면 다음으로 갈 수 있어요.</p>
        )}
      </div>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block h-3.5 w-3.5 ${className}`} aria-hidden />
      {label}
    </span>
  );
}

function Chips({ ids, name, tone }: { ids: string[]; name: (id: string) => string; tone: "amber" | "sky" }) {
  const cls = tone === "amber" ? "bg-amber-100 text-amber-900" : "bg-sky-100 text-sky-900";
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {ids.map((id) => (
        <li key={id} className={`rounded-full px-3 py-0.5 text-sm font-medium ${cls}`}>
          {name(id)}
        </li>
      ))}
    </ul>
  );
}
