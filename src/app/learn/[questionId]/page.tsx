import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDatabase } from "@/lib/db";
import { SLOT_LABEL } from "@/lib/labels";
import { imageUrl } from "@/lib/storage";
import { nextRequired } from "@/lib/student/data";
import { loadStudent } from "@/lib/student/session";
import { listConcepts } from "@/lib/teacher/data";
import { Loading } from "@/components/Loading";
import { StudentHeader } from "@/components/StudentHeader";
import { AnswerForm } from "./AnswerForm";
import { Review } from "./Review";

type Props = { params: Promise<{ questionId: string }> };

export default function QuestionPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ params }: Props) {
  const loaded = await loadStudent();
  if (!loaded) redirect("/");
  const { state } = loaded;
  const { questionId } = await params;

  const index = state.questions.findIndex((q) => q.id === questionId);
  if (index < 0) notFound();
  const q = state.questions[index];
  if (q.kind === "challenge" && !state.progress.completed) redirect("/learn");
  if (!state.student.character) redirect("/learn");

  const db = await getDatabase();
  const concepts = await db.run({ role: "anon" }, listConcepts);

  const group = state.questions.filter((x) => x.kind === q.kind);
  const no = group.indexOf(q) + 1;
  const title = `${q.kind === "challenge" ? "도전 " : ""}${no}번 · ${q.lesson}차시 · ${SLOT_LABEL[q.slot_type]}`;
  const next = nextRequired(state, q.id);
  const nextHref = next ? `/learn/${next.id}` : "/learn";

  return (
    <>
      <StudentHeader state={state} />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <Link href="/learn" className="text-sm text-zinc-500 hover:underline">
            ← 처음 화면
          </Link>
          <span className="text-sm font-medium text-amber-700">{title}</span>
        </div>
        <h1 className="text-lg font-semibold leading-relaxed">{q.version.prompt}</h1>

        {q.lesson === 2 ? (
          <section className="rounded-2xl bg-zinc-50 p-6 text-center text-zinc-600">
            <p className="font-medium">2차시 무대는 준비 중입니다.</p>
            <p className="mt-1 text-sm">선생님 안내를 기다려 주세요.</p>
          </section>
        ) : q.submission ? (
          <Review
            questionId={q.id}
            imageUrl={imageUrl(q.version.image_path)!}
            concepts={concepts}
            submission={q.submission}
            examples={q.examples}
            nextHref={nextHref}
            nextLabel={next ? "다음 문항" : "처음 화면으로"}
          />
        ) : (
          <AnswerForm
            draftKey={`draft:${state.student.id}:${q.id}`}
            questionId={q.id}
            versionId={q.version.id}
            imageUrl={imageUrl(q.version.image_path)!}
            concepts={concepts}
          />
        )}
      </main>
    </>
  );
}
