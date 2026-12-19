import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { questionLabel } from "@/lib/labels";
import { nextItem, roundProgress, ROUND_SIZE } from "@/lib/student/data";
import { loadStudent } from "@/lib/student/session";
import { Loading } from "@/components/Loading";
import { StudentHeader } from "@/components/StudentHeader";
import { btn } from "@/components/ui";
import { CharacterPicker } from "./CharacterPicker";
import { StartRoundButton } from "./StartRoundButton";
import { StartSound } from "./StartSound";
import { FinishCelebration } from "@/components/race/FinishCelebration";

// 학습 목표 두 문장 (PRD 1절 그대로)
const GOALS = [
  "예술 작품과 일상 장면에서 조형 요소와 원리를 찾아 서술할 수 있다.",
  "화면에서 보이는 근거를 들어 조형 요소와 원리의 효과를 설명할 수 있다.",
];

type Props = { searchParams: Promise<{ finish?: string }> };

export default function LearnHome(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: Props) {
  // 완주 장면은 마지막 문항에서 '완주 화면으로'를 눌러 막 들어왔을 때만 보여 준다.
  // (예전에 끝낸 판이 있는 학생이 다시 들어왔을 때, 문제도 안 풀었는데 장면이 뜨지 않게)
  const justFinished = (await searchParams).finish === "1";
  const loaded = await loadStudent();
  if (!loaded) redirect("/");
  const { state } = loaded;
  const round = state.round;
  const open = round && !round.finished;
  const next = nextItem(state);
  const { done, total } = roundProgress(state);

  let start;
  if (open && next) {
    start = (
      <Link href={`/learn/${next.question_id}`} className={`${btn.primary} px-8 py-3 text-lg`}>
        {done === 0 ? "학습 시작" : `이어서 하기 (${done} / ${total})`}
      </Link>
    );
  } else if (state.bank_size === 0) {
    start = <p className="text-sm text-zinc-500">선생님이 아직 문항을 준비하지 않았어요. 잠시 뒤 다시 들어와 주세요.</p>;
  } else {
    // '한 번 더'는 막 완주했을 때 완주 장면에서만 묻는다. 처음 화면은 늘 '학습 시작'.
    start = <StartRoundButton label="학습 시작" />;
  }

  return (
    <>
      <StartSound />
      <StudentHeader state={state} />
      {/* 판을 완주했으면 골인 장면 (판마다 한 번) */}
      {round?.finished && justFinished && (
        <FinishCelebration
          roundId={round.id}
          character={state.student.character ?? "boy"}
          goals={GOALS}
          again={<StartRoundButton label="한 번 더!" />}
        />
      )}
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 p-4">
        {round?.finished && justFinished && (
          <section className="rounded-2xl bg-gradient-to-br from-amber-100 to-pink-100 p-6 text-center" role="status">
            <p className="text-4xl" aria-hidden>
              🏁
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-900">완주!</p>
            <p className="mt-1 text-sm text-amber-800">
              이번 판 {total}문항을 모두 마쳤어요. 지금까지 {state.rounds_finished}번 완주, 모두 {state.answered_total}문항을 풀었어요.
            </p>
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
          <p className="mt-3 text-sm text-zinc-500">
            한 판에 무작위 {ROUND_SIZE}문항이 나와요. 아직 안 푼 문항이 먼저 나옵니다.
          </p>
        </section>

        <CharacterPicker initial={state.student.character} start={start} />

        {open && (
          <section>
            <h2 className="mb-2 font-semibold">이번 판 문항</h2>
            <ul className="space-y-2">
              {round.items.map((item, i) => {
                const answered = !!item.answer;
                const label = item.question ? questionLabel(item.question) : "지워진 문항";
                return (
                  <li key={item.question_id}>
                    {item.question ? (
                      <Link
                        href={`/learn/${item.question_id}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 hover:border-amber-400"
                      >
                        <span>
                          {i + 1}. {label}
                        </span>
                        <span className={`shrink-0 text-sm ${answered ? "text-green-700" : "text-zinc-400"}`}>
                          {answered ? "✓ 제출함 · 다시 보기" : "아직"}
                        </span>
                      </Link>
                    ) : (
                      <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-zinc-400">
                        {i + 1}. {label}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
