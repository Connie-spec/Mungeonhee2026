"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { btn } from "@/components/ui";
import { SLOT_LABEL, SLOT_TYPES_BY_LESSON, type SlotType } from "@/lib/labels";
import { addSlotAction, deleteSlotAction, moveSlotAction } from "../../actions";

export function SlotControls({
  classId,
  slot,
  canUp,
  canDown,
}: {
  classId: string;
  slot: { id: string; submissionCount: number };
  canUp: boolean;
  canDown: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      setError("");
      const r = await fn();
      if (!r.ok) setError(r.message ?? "");
    });

  return (
    <div className="flex flex-wrap items-center gap-1">
      <button
        className={btn.small}
        disabled={!canUp || pending}
        onClick={() => run(() => moveSlotAction(classId, slot.id, -1))}
        aria-label="위로"
      >
        ↑
      </button>
      <button
        className={btn.small}
        disabled={!canDown || pending}
        onClick={() => run(() => moveSlotAction(classId, slot.id, 1))}
        aria-label="아래로"
      >
        ↓
      </button>
      <Link href={`/teacher/classes/${classId}/questions/${slot.id}`} className={btn.small}>
        편집
      </Link>
      <button
        className={btn.small}
        disabled={pending || slot.submissionCount > 0}
        title={slot.submissionCount > 0 ? "학생이 제출한 문항은 지울 수 없습니다" : undefined}
        onClick={() => {
          if (confirm("이 칸을 지울까요? 저장한 질문과 예시 답변도 함께 지워집니다.")) {
            run(() => deleteSlotAction(classId, slot.id));
          }
        }}
      >
        지우기
      </button>
      {error && <p className="w-full text-sm text-red-600">{error}</p>}
    </div>
  );
}

export function AddSlotButtons({
  classId,
  lesson,
  kind,
}: {
  classId: string;
  lesson: 1 | 2 | null;
  kind: "required" | "challenge";
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const options: Array<{ lesson: 1 | 2; type: SlotType }> = (lesson ? [lesson] : ([1, 2] as const)).flatMap((l) =>
    SLOT_TYPES_BY_LESSON[l].map((type) => ({ lesson: l, type })),
  );

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
      <span className="text-zinc-500">칸 추가:</span>
      {options.map((o) => (
        <button
          key={`${o.lesson}-${o.type}`}
          className={btn.small}
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError("");
              const r = await addSlotAction(classId, o.lesson, kind, o.type);
              if (!r.ok) setError(r.message);
            })
          }
        >
          + {lesson === null && `${o.lesson}차시 `}
          {SLOT_LABEL[o.type]}
        </button>
      ))}
      {error && <p className="w-full text-red-600">{error}</p>}
    </div>
  );
}
