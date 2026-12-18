"use client";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { ConceptPicker } from "@/components/ConceptPicker";
import { MarkCanvas } from "@/components/MarkCanvas";
import { btn, card, input } from "@/components/ui";
import { SLOT_LABEL, SLOT_TYPES_BY_LESSON, type SlotType } from "@/lib/labels";
import { MAX_ORIGINAL_BYTES, resizeImage } from "@/lib/resize-image";
import type { Concept, Example } from "@/lib/teacher/data";
import { saveQuestionAction, uploadImageAction } from "../../../../actions";

const DEFAULT_PROMPT: Record<SlotType, string> = {
  art: "작품에서 조형 요소와 원리를 찾아 근거가 보이는 곳에 표시하고, 그 효과를 한 문장으로 써 보세요.",
  daily: "장면에서 조형 요소와 원리를 찾아 근거가 보이는 곳에 표시하고, 그 효과를 한 문장으로 써 보세요.",
  color: "의상 색을 바꾸어 보고, 바꾸기 전과 비교해 달라진 조형 원리와 그 효과를 설명해 보세요.",
  layout: "인물 배치를 바꾸어 보고, 바꾸기 전과 비교해 달라진 조형 원리와 그 효과를 설명해 보세요.",
};

const emptyExample = (): Example => ({ concept_ids: [], marks: [], explanation: "" });

export function QuestionEditor({
  classId,
  questionId,
  lesson,
  submissionCount,
  concepts,
  initial,
}: {
  classId: string;
  questionId: string;
  lesson: 1 | 2;
  submissionCount: number;
  concepts: Concept[];
  initial: { slotType: SlotType; prompt: string; imagePath: string | null; imageUrl: string | null; examples: Example[] };
}) {
  const [slotType, setSlotType] = useState(initial.slotType);
  const [prompt, setPrompt] = useState(initial.prompt);
  const [image, setImage] = useState({ path: initial.imagePath, url: initial.imageUrl });
  const [examples, setExamples] = useState<Example[]>(initial.examples.length ? initial.examples : [emptyExample()]);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, startSave] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const updateExample = (i: number, patch: Partial<Example>) =>
    setExamples((list) => list.map((e, j) => (j === i ? { ...e, ...patch } : e)));

  async function onFile(file: File | undefined) {
    if (!file) return;
    setNotice(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return setNotice({ ok: false, text: "JPG, PNG, WEBP 사진만 올릴 수 있습니다." });
    }
    if (file.size > MAX_ORIGINAL_BYTES) {
      return setNotice({ ok: false, text: "10MB 이하의 사진을 골라 주세요." });
    }
    const hasMarks = examples.some((e) => e.marks.length > 0);
    if (image.path && hasMarks && !confirm("사진을 바꾸면 예시 답변의 근거 표시가 지워집니다. 바꿀까요?")) return;

    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", new File([await resizeImage(file)], "photo.jpg", { type: "image/jpeg" }));
      const r = await uploadImageAction(form);
      if (!r.ok) return setNotice({ ok: false, text: r.message });
      setImage({ path: r.path, url: r.url });
      setExamples((list) => list.map((e) => ({ ...e, marks: [] })));
    } catch {
      setNotice({ ok: false, text: "사진을 읽지 못했습니다. 다른 사진을 골라 주세요." });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function save() {
    if (
      submissionCount > 0 &&
      !confirm(`이미 제출한 학생 ${submissionCount}명의 답은 이전 질문에 연결된 채 보관됩니다. 저장할까요?`)
    ) {
      return;
    }
    startSave(async () => {
      setNotice(null);
      const r = await saveQuestionAction(classId, questionId, {
        slotType,
        prompt,
        imagePath: lesson === 1 ? image.path : null,
        examples: lesson === 1 ? examples : examples.map((e) => ({ ...e, marks: [] })),
      });
      setNotice(r.ok ? { ok: true, text: "저장했습니다." } : { ok: false, text: r.message });
    });
  }

  return (
    <div className="space-y-4">
      {/* 편 / 장면 종류 */}
      <section className={card}>
        <h2 className="font-semibold">{lesson === 1 ? "편" : "장면 종류"}</h2>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup">
          {SLOT_TYPES_BY_LESSON[lesson].map((t) => (
            <label
              key={t}
              className={`cursor-pointer rounded-lg border px-4 py-2 ${
                slotType === t ? "border-amber-500 bg-amber-50 font-semibold" : "border-zinc-300"
              }`}
            >
              <input type="radio" name="slotType" value={t} checked={slotType === t} onChange={() => setSlotType(t)} className="sr-only" />
              {SLOT_LABEL[t]}
            </label>
          ))}
        </div>
        {lesson === 2 && (
          <p className="mt-2 text-sm text-zinc-500">
            {slotType === "color"
              ? "학생은 인물 배치를 그대로 두고 의상 색만 바꿔 비교합니다."
              : "학생은 의상 색을 그대로 두고 인물 배치만 바꿔 비교합니다."}{" "}
            무대 장면은 4단계에서 완성되며, 그때 예시 답변에 근거 위치도 표시할 수 있습니다.
          </p>
        )}
      </section>

      {/* 사진 (1차시) */}
      {lesson === 1 && (
        <section className={card}>
          <h2 className="font-semibold">사진</h2>
          <p className="mt-1 text-sm text-zinc-500">JPG, PNG, WEBP · 10MB 이하. 큰 사진은 자동으로 줄여서 올립니다.</p>
          {image.url && (
            // eslint-disable-next-line @next/next/no-img-element -- 업로드한 사진 미리보기
            <img src={image.url} alt="문항 사진" className="mt-3 max-h-80 rounded-lg border border-zinc-200" />
          )}
          <label className={`${btn.secondary} mt-3 cursor-pointer`}>
            {uploading ? "올리는 중…" : image.url ? "사진 바꾸기" : "사진 올리기"}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={uploading}
              onChange={(e) => onFile(e.target.files?.[0])}
            />
          </label>
        </section>
      )}

      {/* 질문 */}
      <section className={card}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">질문</h2>
          <button type="button" className={btn.small} onClick={() => setPrompt(DEFAULT_PROMPT[slotType])}>
            기본 질문 넣기
          </button>
        </div>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="학생에게 보여 줄 관찰·비교 질문"
          className={`${input} mt-2`}
        />
      </section>

      {/* 예시 답변 */}
      <section className="space-y-3">
        <div>
          <h2 className="font-semibold">예시 답변</h2>
          <p className="text-sm text-zinc-500">
            학생이 제출한 뒤 자기 답과 비교해 보는 해석입니다. 한 사진에 여러 해석을 넣을 수 있습니다.
          </p>
        </div>
        {examples.map((ex, i) => (
          <div key={i} className={`${card} space-y-3`}>
            <div className="flex items-center justify-between">
              <h3 className="font-medium">예시 답변 {i + 1}</h3>
              {examples.length > 1 && (
                <button
                  type="button"
                  className="text-sm text-zinc-500 hover:text-red-600"
                  onClick={() => setExamples((list) => list.filter((_, j) => j !== i))}
                >
                  이 예시 지우기
                </button>
              )}
            </div>
            <div>
              <p className="mb-1 text-sm font-medium">개념 {lesson === 2 && <span className="font-normal text-zinc-500">(2차시는 조형 원리만)</span>}</p>
              <ConceptPicker
                concepts={concepts}
                selected={ex.concept_ids}
                principlesOnly={lesson === 2}
                onChange={(ids) => updateExample(i, { concept_ids: ids })}
              />
            </div>
            {lesson === 1 && (
              <div>
                <p className="mb-1 text-sm font-medium">
                  근거 위치 <span className="font-normal text-zinc-500">사진을 눌러 표시, 번호를 눌러 지우기</span>
                </p>
                {image.url ? (
                  <MarkCanvas
                    src={image.url}
                    alt={`예시 답변 ${i + 1}의 근거 표시`}
                    marks={ex.marks}
                    onChange={(marks) => updateExample(i, { marks })}
                  />
                ) : (
                  <p className="rounded-lg bg-zinc-50 p-4 text-center text-sm text-zinc-500">사진을 먼저 올려 주세요.</p>
                )}
              </div>
            )}
            <div>
              <label className="mb-1 block text-sm font-medium" htmlFor={`ex-${i}`}>
                효과 설명
              </label>
              <textarea
                id={`ex-${i}`}
                value={ex.explanation}
                onChange={(e) => updateExample(i, { explanation: e.target.value })}
                rows={2}
                maxLength={500}
                placeholder="예: 같은 파란 의상이 반복되어 멤버들이 한 팀처럼 보인다."
                className={input}
              />
            </div>
          </div>
        ))}
        {examples.length < 10 && (
          <button type="button" className={btn.secondary} onClick={() => setExamples((l) => [...l, emptyExample()])}>
            + 예시 답변 추가
          </button>
        )}
      </section>

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-zinc-200 bg-white/95 px-4 py-3">
        <button type="button" className={btn.primary} disabled={saving || uploading} onClick={save}>
          {saving ? "저장하는 중…" : "저장"}
        </button>
        <Link href={`/teacher/classes/${classId}`} className={btn.secondary}>
          목록으로
        </Link>
        {notice && (
          <p role="status" className={`text-sm ${notice.ok ? "text-green-700" : "text-red-600"}`}>
            {notice.text}
          </p>
        )}
      </div>
    </div>
  );
}
