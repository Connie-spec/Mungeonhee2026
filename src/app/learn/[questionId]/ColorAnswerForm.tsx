"use client";
// 의상 색 문항: 색 바꾸기 → 후보 저장(3개까지) → 슬라이드 창문으로 비교 → 최종 선택 → 원리·근거·효과
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ColorPalette } from "@/components/ColorPalette";
import { CompareSlider } from "@/components/CompareSlider";
import { MarkCanvas, type Mark } from "@/components/MarkCanvas";
import { SceneView } from "@/components/SceneView";
import { btn, input } from "@/components/ui";
import { colorName } from "@/lib/labels";
import { isImageScene, sceneOriginal, slotName, type Scene, type SceneColors } from "@/lib/scene";
import type { Concept } from "@/lib/teacher/data";
import { submitAction } from "../actions";
import { Step } from "./Step";
import { StudentConceptPicker } from "./StudentConceptPicker";

const MAX_CANDIDATES = 3;

type Draft = {
  colors: SceneColors;
  candidates: SceneColors[];
  view: number;
  final: SceneColors | null;
  conceptIds: string[];
  marks: Mark[];
  effectText: string;
};
type Field = "final" | "concepts" | "marks" | "effect";

const MISSING: Record<Field, string> = {
  final: "후보를 저장하고 비교한 뒤 '최종 선택'을 눌러 주세요.",
  concepts: "조형 요소나 원리를 하나 이상 골라 주세요.",
  marks: "최종 그림에서 근거가 보이는 곳을 하나 이상 눌러 표시해 주세요.",
  effect: "효과를 한 문장으로 써 주세요.",
};
const FIELD_OF: Record<string, Field> = {
  missing_final: "final",
  invalid_stage_state: "final",
  missing_concepts: "concepts",
  invalid_concepts: "concepts",
  missing_marks: "marks",
  invalid_marks: "marks",
  missing_effect: "effect",
  effect_too_long: "effect",
};

const same = (a: SceneColors | null, b: SceneColors | null) => !!a && !!b && a.join() === b.join();

export function ColorAnswerForm({
  draftKey,
  roundId,
  questionId,
  scene,
  concepts,
}: {
  draftKey: string;
  roundId: string;
  questionId: string;
  scene: Scene;
  concepts: Concept[];
}) {
  const router = useRouter();
  const original = sceneOriginal(scene);
  const image = isImageScene(scene);
  const empty: Draft = { colors: original, candidates: [], view: 0, final: null, conceptIds: [], marks: [], effectText: "" };
  const [draft, setDraft] = useState<Draft>(empty);
  const [figure, setFigure] = useState<number | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [sendError, setSendError] = useState("");
  const [pending, start] = useTransition();
  const loaded = useRef(false);

  // 하던 것을 이 기기에 임시 보관한다(새로고침해도 남도록)
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 브라우저에만 있는 임시 답을 처음 한 번 불러온다
      if (saved?.colors?.length === original.length) setDraft({ ...empty, ...saved });
    } catch {
      /* 임시 답을 못 읽으면 처음부터 */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 한 번만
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
    if (patch.final !== undefined) delete cleared.final;
    if (patch.conceptIds) delete cleared.concepts;
    if (patch.marks) delete cleared.marks;
    if (patch.effectText !== undefined) delete cleared.effect;
    setErrors(cleared);
  }

  const paint = (hex: string) => figure !== null && update({ colors: draft.colors.map((c, i) => (i === figure ? hex : c)) });
  const changed = !same(draft.colors, original);
  const alreadySaved = draft.candidates.some((c) => same(c, draft.colors));
  const viewing = draft.candidates[Math.min(draft.view, draft.candidates.length - 1)] ?? null;

  function saveCandidate() {
    if (draft.candidates.length >= MAX_CANDIDATES || alreadySaved || !changed) return;
    const candidates = [...draft.candidates, draft.colors];
    update({ candidates, view: candidates.length - 1 });
  }

  function removeCandidate(i: number) {
    const target = draft.candidates[i];
    if (same(target, draft.final) && !confirm("최종 선택한 후보입니다. 지우면 최종 선택과 근거 표시도 지워집니다. 지울까요?")) return;
    const candidates = draft.candidates.filter((_, j) => j !== i);
    update({
      candidates,
      view: Math.max(0, Math.min(draft.view, candidates.length - 1)),
      ...(same(target, draft.final) ? { final: null, marks: [] } : {}),
    });
  }

  function choose() {
    if (!viewing || same(viewing, draft.final)) return;
    if (draft.marks.length > 0 && !confirm("최종 그림을 바꾸면 근거 표시가 지워집니다. 바꿀까요?")) return;
    update({ final: viewing, marks: [] });
  }

  function submit() {
    const missing: Partial<Record<Field, string>> = {};
    if (!draft.final) missing.final = MISSING.final;
    if (draft.conceptIds.length === 0) missing.concepts = MISSING.concepts;
    if (draft.final && draft.marks.length === 0) missing.marks = MISSING.marks;
    if (draft.effectText.trim() === "") missing.effect = MISSING.effect;
    setErrors(missing);
    setSendError("");
    if (Object.keys(missing).length) return;

    start(async () => {
      try {
        const r = await submitAction({
          roundId,
          questionId,
          conceptIds: draft.conceptIds,
          marks: draft.marks,
          stageState: { final: draft.final!, candidates: draft.candidates },
          effectText: draft.effectText,
        });
        if (r.ok) {
          localStorage.removeItem(draftKey);
          router.refresh();
          window.scrollTo({ top: 0 });
          return;
        }
        const field = FIELD_OF[r.code];
        if (field) setErrors({ [field]: r.message });
        else setSendError(r.message);
      } catch {
        setSendError("저장하지 못했습니다. 인터넷 연결을 확인하고 다시 보내 주세요. 하던 것은 그대로 있습니다.");
      }
    });
  }

  return (
    <div className="space-y-5">
      <Step
        no={1}
        title={image ? "옷을 눌러 색을 바꿔 보세요" : "인물을 눌러 의상 색을 바꿔 보세요"}
        hint="마음에 드는 결과는 '후보로 저장'을 눌러 3개까지 모아 두세요."
      >
        <div className="overflow-hidden rounded-lg border border-zinc-200">
          <SceneView scene={scene} colors={draft.colors} selected={figure} onSelect={setFigure} label="색을 바꾸는 무대" />
        </div>
        {image && (
          <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="색을 바꿀 옷">
            {scene.regions.map((r, i) => (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={figure === i}
                onClick={() => setFigure(i)}
                className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${
                  figure === i ? "border-amber-500 bg-amber-50 font-semibold" : "border-zinc-300 bg-white"
                }`}
              >
                <Swatch hex={draft.colors[i]} />
                {r.name}
              </button>
            ))}
          </div>
        )}
        <p className="mt-2 text-sm text-zinc-600">
          {figure === null
            ? image
              ? "먼저 그림에서 옷을 누르거나 위 이름을 눌러 고르세요."
              : "먼저 인물을 눌러 고르세요."
            : `${slotName(scene, figure)} · 지금 색: ${draft.colors[figure] ? colorName(draft.colors[figure]!) : "원래 색"}`}
        </p>
        <div className="mt-2">
          <ColorPalette value={figure === null ? null : draft.colors[figure]} disabled={figure === null} onPick={paint} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className={btn.small}
            disabled={figure === null}
            onClick={() => figure !== null && update({ colors: draft.colors.map(() => draft.colors[figure]) })}
          >
            모두 이 색으로
          </button>
          <button type="button" className={btn.small} disabled={!changed} onClick={() => update({ colors: original })}>
            원래대로
          </button>
          <span className="flex-1" />
          <button
            type="button"
            className={btn.primary}
            disabled={draft.candidates.length >= MAX_CANDIDATES || alreadySaved || !changed}
            onClick={saveCandidate}
          >
            {!changed ? "색을 바꾸면 저장할 수 있어요" : alreadySaved ? "저장한 후보예요" : `후보로 저장 (${draft.candidates.length}/${MAX_CANDIDATES})`}
          </button>
        </div>
      </Step>

      <Step
        no={2}
        title="바꾸기 전과 비교하고, 하나를 최종 선택하세요"
        hint="가운데 기준선을 좌우로 밀면 바꾸기 전과 바꾼 뒤를 견줄 수 있어요."
        error={errors.final}
      >
        {draft.candidates.length === 0 ? (
          <p className="rounded-lg bg-zinc-50 p-4 text-center text-sm text-zinc-500">1단계에서 후보를 하나 이상 저장해 주세요.</p>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="비교할 후보">
              {draft.candidates.map((c, i) => {
                const on = i === Math.min(draft.view, draft.candidates.length - 1);
                const isFinal = same(c, draft.final);
                return (
                  <span key={i} className="inline-flex items-center">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={on}
                      onClick={() => update({ view: i })}
                      className={`flex items-center gap-1.5 rounded-l-lg border px-3 py-1.5 text-sm ${
                        on ? "border-amber-500 bg-amber-500 font-semibold text-white" : "border-zinc-300 bg-white"
                      }`}
                    >
                      <span className="flex gap-0.5" aria-hidden>
                        {c.slice(0, 15).map((hex, k) => (
                          <Swatch key={k} hex={hex} small />
                        ))}
                      </span>
                      후보 {i + 1}
                      {isFinal && " ★"}
                    </button>
                    <button
                      type="button"
                      aria-label={`후보 ${i + 1} 지우기`}
                      onClick={() => removeCandidate(i)}
                      className="rounded-r-lg border border-l-0 border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-500 hover:text-red-600"
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
            {viewing && (
              <CompareSlider
                before={<SceneView scene={scene} colors={original} label="바꾸기 전" />}
                after={<SceneView scene={scene} colors={viewing} label="바꾼 뒤" />}
              />
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" className={btn.primary} disabled={!viewing || same(viewing, draft.final)} onClick={choose}>
                {same(viewing, draft.final) ? "★ 최종 선택한 후보예요" : "이 후보를 최종 선택"}
              </button>
            </div>
          </>
        )}
      </Step>

      <Step no={3} title="달라진 조형 요소나 원리를 골라 보세요" error={errors.concepts}>
        <StudentConceptPicker
          concepts={concepts}
          selected={draft.conceptIds}
          onChange={(ids) => update({ conceptIds: ids })}
        />
      </Step>

      <Step
        no={4}
        title="최종 그림에서 근거가 보이는 곳을 눌러 표시하세요"
        hint="여러 곳 표시할 수 있어요. 빨간 동그라미를 누르면 지워집니다."
        error={errors.marks}
      >
        {draft.final ? (
          <MarkCanvas alt="최종 선택한 무대" variant="circle" marks={draft.marks} onChange={(marks) => update({ marks })}>
            <SceneView scene={scene} colors={draft.final} label="최종 선택한 무대" />
          </MarkCanvas>
        ) : (
          <p className="rounded-lg bg-zinc-50 p-4 text-center text-sm text-zinc-500">2단계에서 최종 선택을 하면 여기에 표시할 수 있어요.</p>
        )}
      </Step>

      <Step no={5} title="어떤 효과가 나타나는지 한 문장으로 써 보세요" error={errors.effect}>
        <textarea
          aria-label="효과 설명"
          value={draft.effectText}
          onChange={(e) => update({ effectText: e.target.value })}
          rows={3}
          maxLength={300}
          placeholder={image ? "예: 한 사람만 빨간 옷이라 그 사람에게 시선이 먼저 간다." : "예: 가운데 인물만 노란 의상이라 그 인물에게 시선이 먼저 간다."}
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

/** 색 조각. null 이면 원래 색(빗금) */
function Swatch({ hex, small = false }: { hex: string | null; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-block rounded-sm border border-black/20 ${small ? "h-3 w-2" : "h-3 w-3"}`}
      style={
        hex
          ? { backgroundColor: hex }
          : { background: "repeating-linear-gradient(45deg,#e4e4e7 0 2px,#fff 2px 4px)" }
      }
    />
  );
}
