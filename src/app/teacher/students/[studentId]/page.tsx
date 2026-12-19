import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { questionLabel } from "@/lib/labels";
import { imageUrl } from "@/lib/storage";
import * as data from "@/lib/teacher/data";
import { AnswerVisual } from "@/components/AnswerVisual";
import { Loading } from "@/components/Loading";
import { TeacherHeader } from "@/components/TeacherHeader";
import { card } from "@/components/ui";
import { shortDate } from "@/lib/format";
import { sceneOriginal } from "@/lib/scene";

type Props = { params: Promise<{ studentId: string }> };

const CHECK_LABEL = { yes: "그렇다", some: "조금", no: "아니다" } as const;

export default function StudentAnswersPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ params }: Props) {
  const uid = await requireTeacher();
  const { studentId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(studentId)) notFound();

  const db = await getDatabase();
  const page = await db.run({ role: "authenticated", uid }, async (tx) => {
    const s = await data.getStudent(tx, studentId);
    if (!s) return null;
    return { s, answers: await data.listAnswers(tx, studentId), concepts: await data.listConcepts(tx) };
  });
  if (!page) notFound();
  const { s, answers, concepts } = page;
  const name = (id: string) => concepts.find((c) => c.id === id)?.name ?? id;

  // 판별로 묶는다 (최근 판 먼저)
  const rounds: Array<{ id: string; started: string; items: data.AnswerRow[] }> = [];
  for (const a of answers) {
    const last = rounds[rounds.length - 1];
    if (last?.id === a.round_id) last.items.push(a);
    else rounds.push({ id: a.round_id, started: a.round_started, items: [a] });
  }

  return (
    <>
      <TeacherHeader tab="students" />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4">
        <div>
          <Link href="/teacher/students" className="text-sm text-zinc-500 hover:underline">
            ← 학생 목록
          </Link>
          <h1 className="mt-1 text-xl font-semibold">
            <span className="font-mono">{s.student_no}</span> {s.name}
          </h1>
          <p className="text-sm text-zinc-600">
            푼 문항 {s.answer_count}개 · 완주 {s.rounds_finished}번
          </p>
        </div>

        {rounds.length === 0 && <p className="rounded-xl bg-zinc-50 p-6 text-center text-zinc-500">아직 제출한 답이 없습니다.</p>}

        {rounds.map((r, ri) => (
          <section key={r.id} className="space-y-3">
            <h2 className="font-semibold text-amber-800">
              {rounds.length - ri}번째 판 <span className="text-sm font-normal text-zinc-500">· {shortDate(r.started)} 시작 · {r.items.length}문항</span>
            </h2>
            {r.items.map((a) => (
              <article key={a.id} className={`${card} space-y-3`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-medium">
                    {a.question_no ? `${a.question_no}번` : "지운 문항"} · {questionLabel(a.snapshot)}
                  </h3>
                  <span className="text-xs text-zinc-500">{shortDate(a.created_at)}</span>
                </div>
                <p className="text-sm text-zinc-700">{a.snapshot.prompt}</p>
                <AnswerVisual
                  visual={
                    a.snapshot.type === "color"
                      ? { kind: "color", scene: a.snapshot.scene!, final: a.stage_state?.final ?? sceneOriginal(a.snapshot.scene!) }
                      : { kind: "photo", url: imageUrl(a.snapshot.image_path)!, media: a.snapshot.media }
                  }
                  marks={a.marks}
                />
                {a.snapshot.type === "color" && (a.stage_state?.candidates.length ?? 0) > 0 && (
                  <p className="text-xs text-zinc-500">저장한 후보 {a.stage_state!.candidates.length}개 중 하나를 최종으로 골랐습니다.</p>
                )}
                <ul className="flex flex-wrap gap-1.5">
                  {a.concept_ids.map((id) => (
                    <li key={id} className="rounded-full bg-amber-100 px-3 py-0.5 text-sm font-medium text-amber-900">
                      {name(id)}
                    </li>
                  ))}
                </ul>
                <p className="text-zinc-800">{a.effect_text}</p>
                {a.self_check && (
                  <p className="text-xs text-zinc-500">
                    스스로 점검 · 개념 {CHECK_LABEL[a.self_check.concept]} · 근거 {CHECK_LABEL[a.self_check.marks]} · 효과{" "}
                    {CHECK_LABEL[a.self_check.effect]}
                  </p>
                )}
              </article>
            ))}
          </section>
        ))}
      </main>
    </>
  );
}
