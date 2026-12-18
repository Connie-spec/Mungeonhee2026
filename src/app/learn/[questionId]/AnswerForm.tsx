"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { MarkCanvas, type Mark } from "@/components/MarkCanvas";
import { btn, input } from "@/components/ui";
import type { Concept } from "@/lib/teacher/data";
import { submitAction } from "../actions";
import { StudentConceptPicker } from "./StudentConceptPicker";

type Draft = { conceptIds: string[]; marks: Mark[]; effectText: string };
type Field = "concepts" | "marks" | "effect";

const MISSING: Record<Field, string> = {
  concepts: "개념을 하나 이상 골라 주세요.",
  marks: "사진에서 근거가 보이는 곳을 하나 이상 눌러 표시해 주세요.",
  effect: "효과를 한 문장으로 써 주세요.",
};
// 서버 오류 코드 → 어느 칸 옆에 보여 줄지
const FIELD_OF: Record<string, Field> = {
  missing_concepts: "concepts",
  invalid_concepts: "concepts",
  missing_marks: "marks",
  invalid_marks: "marks",
  missing_effect: "effect",
  effect_too_long: "effect",
};

export function AnswerForm({
  draftKey,
  questionId,
  versionId,
  imageUrl,
  concepts,
}: {
  draftKey: string;
  questionId: string;
  versionId: string;
  imageUrl: string;
  concepts: Concept[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>({ conceptIds: [], marks: [], effectText: "" });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [sendError, setSendError] = useState("");
  const [pending, start] = useTransition();
  const loaded = useRef(false);

  // 쓰던 답을 이 기기에 임시 보관한다(새로고침해도 남도록)
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 브라우저에만 있는 임시 답을 처음 한 번 불러온다
      if (saved) setDraft({ conceptIds: saved.conceptIds ?? [], marks: saved.marks ?? [], effectText: saved.effectText ?? "" });
    } catch {
      /* 임시 답을 못 읽으면 빈 칸으로 시작 */
    }
  }, [draftKey]);

  function update(patch: Partial<Draft>) {
    setDraft((d) => {
      const next = { ...d, ...patch };
      try {
        localStorage.setItem(draftKey, JSON.stringify(next));
      } catch {
        /* 저장 공간이 없어도 화면 입력은 그대로 */
      }
      return next;
    });
    const cleared = { ...errors };
    if (patch.conceptIds) delete cleared.concepts;
    if (patch.marks) delete cleared.marks;
    if (patch.effectText !== undefined) delete cleared.effect;
    setErrors(cleared);
  }

  function submit() {
    const missing: Partial<Record<Field, string>> = {};
    if (draft.conceptIds.length === 0) missing.concepts = MISSING.concepts;
    if (draft.marks.length === 0) missing.marks = MISSING.marks;
    if (draft.effectText.trim() === "") missing.effect = MISSING.effect;
    setErrors(missing);
    setSendError("");
    if (Object.keys(missing).length) return;

    start(async () => {
      try {
        const r = await submitAction({ questionId, versionId, ...draft });
        if (r.ok) {
          localStorage.removeItem(draftKey);
          router.refresh();
          return;
        }
        const field = FIELD_OF[r.code];
        if (field) setErrors({ [field]: r.message });
        else setSendError(r.message);
      } catch {
        setSendError("저장하지 못했습니다. 인터넷 연결을 확인하고 다시 보내 주세요. 쓴 답은 그대로 있습니다.");
      }
    });
  }

  return (
    <div className="space-y-5">
      <Step no={1} title="보이는 조형 요소와 원리를 골라 보세요" error={errors.concepts}>
        <StudentConceptPicker concepts={concepts} selected={draft.conceptIds} onChange={(ids) => update({ conceptIds: ids })} />
      </Step>

      <Step no={2} title="근거가 보이는 곳을 사진에서 눌러 표시하세요" hint="여러 곳 표시할 수 있어요. 빨간 동그라미를 누르면 지워집니다." error={errors.marks}>
        <MarkCanvas src={imageUrl} alt="관찰할 사진" variant="circle" marks={draft.marks} onChange={(marks) => update({ marks })} />
      </Step>

      <Step no={3} title="어떤 효과가 나타나는지 한 문장으로 써 보세요" error={errors.effect}>
        <textarea
          aria-label="효과 설명"
          value={draft.effectText}
          onChange={(e) => update({ effectText: e.target.value })}
          rows={3}
          maxLength={300}
          placeholder="예: 같은 파란 의상이 반복되어 멤버들이 한 팀처럼 보인다."
          className={`${input} text-base`}
        />
        <p className="mt-1 text-right text-xs text-zinc-400">{draft.effectText.length} / 300</p>
      </Step>

      <div className="sticky bottom-0 -mx-4 border-t border-zinc-200 bg-white/95 px-4 py-3">
        {sendError && (
          <p role="alert" className="mb-2 text-sm text-red-600">
            {sendError}
          </p>
        )}
        <button type="button" onClick={submit} disabled={pending} className={`${btn.primary} w-full py-3 text-lg`}>
          {pending ? "보내는 중…" : sendError ? "다시 보내기" : "제출하기"}
        </button>
      </div>
    </div>
  );
}

function Step({
  no,
  title,
  hint,
  error,
  children,
}: {
  no: number;
  title: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`rounded-2xl bg-white p-4 shadow-sm ${error ? "ring-2 ring-red-400" : ""}`}>
      <h2 className="flex items-start gap-2 font-semibold">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500 text-sm text-white">{no}</span>
        <span>{title}</span>
      </h2>
      {hint && <p className="ml-8 mt-0.5 text-sm text-zinc-500">{hint}</p>}
      <div className="mt-3">{children}</div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-600">
          ⚠ {error}
        </p>
      )}
    </section>
  );
}
