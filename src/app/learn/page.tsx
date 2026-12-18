import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { nextRequired } from "@/lib/student/data";
import { loadStudent } from "@/lib/student/session";
import { SLOT_LABEL } from "@/lib/labels";
import { Loading } from "@/components/Loading";
import { StudentHeader } from "@/components/StudentHeader";
import { CharacterPicker } from "./CharacterPicker";
import { StartSound } from "./StartSound";

// 학습 목표 두 문장 (PRD 1절 그대로)
const GOALS = [
  "예술 작품과 일상 장면에서 조형 요소와 원리를 찾아 서술할 수 있다.",
  "화면에서 보이는 근거를 들어 조형 요소와 원리의 효과를 설명할 수 있다.",
];

export default function LearnHome() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const loaded = await loadStudent();
  if (!loaded) redirect("/");
  const { state } = loaded;
  const next = nextRequired(state);
  const started = state.questions.some((q) => q.submission);
  const required = state.questions.filter((q) => q.kind === "required");
  const challenges = state.questions.filter((q) => q.kind === "challenge");

  return (
    <>
      <StartSound />
      <StudentHeader state={state} />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 p-4">
        {state.progress.completed && (
          <section className="rounded-2xl bg-green-50 p-5 text-center" role="status">
            <p className="text-2xl font-bold text-green-800">학습 완료</p>
            <p className="mt-1 text-sm text-green-700">필수 문항 {state.progress.required_total}개를 모두 마쳤습니다.</p>
          </section>
        )}

        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <h1 className="text-sm font-semibold text-amber-700">오늘의 학습 목표</h1>
          <ol className="mt-2 space-y-1.5">
            {GOALS.map((g, i) => (
              <li key={g} className="flex gap-2 text-zinc-800">
                <span className="font-bold text-amber-600">{i + 1}.</span>
                <span>{g}</span>
              </li>
            ))}
          </ol>
        </section>

        <CharacterPicker
          initial={state.student.character}
          startHref={next ? `/learn/${next.id}` : null}
          startLabel={started ? "이어서 학습하기" : "학습 시작"}
        />

        <section>
          <h2 className="mb-2 font-semibold">문항</h2>
          <ul className="space-y-2">
            {required.map((q, i) => (
              <QuestionRow key={q.id} q={q} label={`${i + 1}. ${q.lesson}차시 · ${SLOT_LABEL[q.slot_type]}`} />
            ))}
          </ul>
        </section>

        {challenges.length > 0 && (
          <section>
            <h2 className="mb-2 font-semibold">도전 · 선택</h2>
            {state.progress.completed ? (
              <ul className="space-y-2">
                {challenges.map((q, i) => (
                  <QuestionRow key={q.id} q={q} label={`도전 ${i + 1}. ${q.lesson}차시 · ${SLOT_LABEL[q.slot_type]}`} />
                ))}
              </ul>
            ) : (
              <p className="rounded-xl bg-zinc-50 p-4 text-sm text-zinc-500">필수 문항을 모두 마치면 도전 문항이 열립니다.</p>
            )}
          </section>
        )}
      </main>
    </>
  );
}

function QuestionRow({ q, label }: { q: { id: string; submission: unknown }; label: string }) {
  const done = !!q.submission;
  return (
    <li>
      <Link
        href={`/learn/${q.id}`}
        className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 hover:border-amber-400"
      >
        <span>{label}</span>
        <span className={`shrink-0 text-sm ${done ? "text-green-700" : "text-zinc-400"}`}>{done ? "✓ 제출함 · 다시 보기" : "아직"}</span>
      </Link>
    </li>
  );
}
