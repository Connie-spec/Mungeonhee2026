"use client";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { ColorPalette } from "@/components/ColorPalette";
import { ConceptPicker } from "@/components/ConceptPicker";
import { MarkCanvas } from "@/components/MarkCanvas";
import { Stage } from "@/components/Stage";
import { btn, card, input } from "@/components/ui";
import { CATEGORY_LABEL, colorName } from "@/lib/labels";
import { MAX_ORIGINAL_BYTES, resizeImage } from "@/lib/resize-image";
import type { Category, Concept, Example, QuestionType } from "@/lib/teacher/data";
import { deleteQuestionAction, saveQuestionAction, setHiddenAction, uploadImageAction } from "../../actions";

const DEFAULT_PROMPT = {
  art: "작품에서 조형 요소와 원리를 찾아 근거가 보이는 곳에 표시하고, 그 효과를 한 문장으로 써 보세요.",
  daily: "장면에서 조형 요소와 원리를 찾아 근거가 보이는 곳에 표시하고, 그 효과를 한 문장으로 써 보세요.",
  color: "인물의 의상 색을 바꾸어 보고, 바꾸기 전과 비교해 달라진 조형 원리와 그 효과를 설명해 보세요.",
};

const emptyExample = (): Example => ({ concept_ids: [], marks: [], explanation: "" });

export function QuestionEditor({
  questionId,
  type,
  ready,
  hidden,
  answerCount,
  concepts,
  initial,
}: {
  questionId: string;
  type: QuestionType;
  ready: boolean;
  hidden: boolean;
  answerCount: number;
  concepts: Concept[];
  initial: {
    category: Category;
    prompt: string;
    imagePath: string | null;
    imageUrl: string | null;
    colors: string[];
    examples: Example[];
  };
}) {
  const photo = type === "photo";
  const [category, setCategory] = useState<Category>(initial.category);
  const [prompt, setPrompt] = useState(initial.prompt);
  const [image, setImage] = useState({ path: initial.imagePath, url: initial.imageUrl });
  const [colors, setColors] = useState(initial.colors);
  const [figure, setFigure] = useState<number | null>(null);
  const [examples, setExamples] = useState<Example[]>(initial.examples.length ? initial.examples : [emptyExample()]);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, startSave] = useTransition();
  const [busy, startBusy] = useTransition();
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
    startSave(async () => {
      setNotice(null);
      const r = await saveQuestionAction(questionId, {
        category: photo ? category : null,
        prompt,
        imagePath: photo ? image.path : null,
        scene: photo ? null : { colors },
        examples: photo ? examples : examples.map((e) => ({ ...e, marks: [] })),
      });
      setNotice(
        r.ok
          ? { ok: true, text: hidden ? "저장했습니다. (숨김 상태라 학생에게는 나가지 않습니다)" : "저장했습니다. 이제 학생에게 나갑니다." }
          : { ok: false, text: r.message },
      );
    });
  }

  function toggleHidden() {
    startBusy(async () => {
      const r = await setHiddenAction(questionId, !hidden);
      if (!r.ok) setNotice({ ok: false, text: r.message });
    });
  }

  function remove() {
    if (!confirm("이 문항을 지울까요? 지운 문항은 되살릴 수 없습니다.")) return;
    startBusy(async () => {
      const r = await deleteQuestionAction(questionId);
      if (r && !r.ok) setNotice({ ok: false, text: r.message });
    });
  }

  return (
    <div className="space-y-4">
      <p className={`rounded-lg px-3 py-2 text-sm ${hidden ? "bg-zinc-100 text-zinc-700" : ready ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"}`}>
        {hidden
          ? "숨긴 문항입니다. 학생에게 나가지 않습니다."
          : ready
            ? "준비된 문항입니다. 학생에게 나갑니다."
            : "작성 중인 문항입니다. 모든 칸을 채워 저장하면 학생에게 나갑니다."}
        {answerCount > 0 && ` 지금까지 학생 답 ${answerCount}개 (고쳐도 학생 답에는 그때 본 문항이 남습니다).`}
      </p>

      {photo ? (
        <>
          <section className={card}>
            <h2 className="font-semibold">편</h2>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup">
              {(["art", "daily"] as const).map((t) => (
                <label
                  key={t}
                  className={`cursor-pointer rounded-lg border px-4 py-2 ${
                    category === t ? "border-amber-500 bg-amber-50 font-semibold" : "border-zinc-300"
                  }`}
                >
                  <input type="radio" name="category" value={t} checked={category === t} onChange={() => setCategory(t)} className="sr-only" />
                  {CATEGORY_LABEL[t]}
                </label>
              ))}
            </div>
          </section>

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
        </>
      ) : (
        <section className={card}>
          <h2 className="font-semibold">처음 의상 색</h2>
          <p className="mt-1 text-sm text-zinc-500">
            인물을 눌러 고른 뒤 아래 색을 누르세요. 학생은 이 무대에서 출발해 색을 바꾸고 비교합니다.
          </p>
          <div className="mt-3 overflow-hidden rounded-lg border border-zinc-200">
            <Stage colors={colors} selected={figure} onSelect={setFigure} label="처음 무대" />
          </div>
          <p className="mt-2 text-sm text-zinc-600">
            {figure === null
              ? "인물을 눌러 고르세요."
              : `인물 ${figure + 1}을 골랐습니다. 지금 색: ${colorName(colors[figure])}`}
          </p>
          <div className="mt-2">
            <ColorPalette
              value={figure === null ? null : colors[figure]}
              disabled={figure === null}
              onPick={(hex) => setColors((c) => c.map((x, i) => (i === figure ? hex : x)))}
            />
          </div>
          <button
            type="button"
            className={`${btn.small} mt-3`}
            disabled={figure === null}
            onClick={() => figure !== null && setColors(colors.map(() => colors[figure]))}
          >
            모두 이 색으로
          </button>
        </section>
      )}

      <section className={card}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">질문</h2>
          <button type="button" className={btn.small} onClick={() => setPrompt(DEFAULT_PROMPT[photo ? category : "color"])}>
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

      <section className="space-y-3">
        <div>
          <h2 className="font-semibold">예시 답변</h2>
          <p className="text-sm text-zinc-500">학생이 제출한 뒤 자기 답과 비교해 보는 해석입니다. 여러 해석을 넣을 수 있습니다.</p>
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
              <p className="mb-1 text-sm font-medium">
                개념 {!photo && <span className="font-normal text-zinc-500">(의상 색 문항은 조형 원리만)</span>}
              </p>
              <ConceptPicker
                concepts={concepts}
                selected={ex.concept_ids}
                principlesOnly={!photo}
                onChange={(ids) => updateExample(i, { concept_ids: ids })}
              />
            </div>
            {photo && (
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
                placeholder={
                  photo
                    ? "예: 같은 파란 의상이 반복되어 멤버들이 한 팀처럼 보인다."
                    : "예: 가운데 인물만 노란 의상으로 바꾸면 그 인물에게 시선이 먼저 간다(강조)."
                }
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

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-2 border-t border-zinc-200 bg-white/95 px-4 py-3">
        <button type="button" className={btn.primary} disabled={saving || uploading || busy} onClick={save}>
          {saving ? "저장하는 중…" : "저장"}
        </button>
        <Link href="/teacher" className={btn.secondary}>
          목록으로
        </Link>
        <span className="flex-1" />
        <button type="button" className={btn.secondary} disabled={busy} onClick={toggleHidden}>
          {hidden ? "다시 보이기" : "숨기기"}
        </button>
        {answerCount === 0 && (
          <button type="button" className={btn.danger} disabled={busy} onClick={remove}>
            지우기
          </button>
        )}
        {notice && (
          <p role="status" className={`w-full text-sm ${notice.ok ? "text-green-700" : "text-red-600"}`}>
            {notice.text}
          </p>
        )}
      </div>
    </div>
  );
}
