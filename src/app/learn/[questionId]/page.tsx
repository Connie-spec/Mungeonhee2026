import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDatabase } from "@/lib/db";
import { questionLabel } from "@/lib/labels";
import { sceneOriginal } from "@/lib/scene";
import { imageUrl } from "@/lib/storage";
import { nextItem } from "@/lib/student/data";
import { loadStudent } from "@/lib/student/session";
import { listConcepts } from "@/lib/teacher/data";
import { Loading } from "@/components/Loading";
import { MediaPlayer } from "@/components/MediaPlayer";
import { StudentHeader } from "@/components/StudentHeader";
import { RoundIntro } from "@/components/race/RoundIntro";
import { AnswerForm } from "./AnswerForm";
import { ColorAnswerForm } from "./ColorAnswerForm";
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

  // 지금(또는 마지막) 판에 든 문항만 연다
  const round = state.round;
  const item = round?.items.find((i) => i.question_id === questionId);
  if (!round || !item || !item.question) redirect("/learn");
  // 캐릭터는 처음 화면에서 고르게 한다. 여기서 되돌려 보내면, 캐릭터를 고르기 전에 미리 불러 둔
  // "처음 화면으로" 응답이 남아 '학습 시작'을 눌러도 문항이 열리지 않는다.
  const q = item.question;

  const db = await getDatabase();
  const concepts = await db.run({ role: "anon" }, listConcepts);

  const next = nextItem(state, questionId);
  const title = `${item.position}번 · ${questionLabel(q)}`;

  return (
    <>
      <StudentHeader state={state} />
      {/* 새 판의 첫 문항이면 출발 장면 (판마다 한 번) */}
      {!round.finished && round.items.every((i) => !i.answer) && state.student.character && (
        <RoundIntro roundId={round.id} character={state.student.character} />
      )}
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <Link href={round.finished ? "/learn?finish=1" : "/learn"} className="text-sm text-zinc-500 hover:underline">
            ← 처음 화면
          </Link>
          <span className="text-sm font-medium text-amber-700">{title}</span>
        </div>
        <h1 className="text-lg font-semibold leading-relaxed">{q.prompt}</h1>
        {q.media && (
          <section className="space-y-1">
            <MediaPlayer media={q.media} title="관찰할 자료" />
            <p className="text-sm text-zinc-500">자료를 충분히 본 뒤, 아래 대표 장면에 근거를 표시하세요.</p>
          </section>
        )}

        {item.answer ? (
          <Review
            roundId={round.id}
            questionId={questionId}
            visual={
              q.type === "color"
                ? { kind: "color", scene: q.scene!, final: item.answer.stage_state?.final ?? sceneOriginal(q.scene!) }
                : { kind: "photo", url: imageUrl(q.image_path)! }
            }
            concepts={concepts}
            submission={item.answer}
            examples={item.examples}
            // 마지막 문항이면 완주 장면을 보러 간다 (방금 완주했을 때만 장면이 나오게 표시를 붙인다)
            nextHref={next ? `/learn/${next.question_id}` : round.finished ? "/learn?finish=1" : "/learn"}
            nextLabel={next ? "다음 문항" : round.finished ? "완주 화면으로" : "처음 화면으로"}
          />
        ) : q.type === "color" ? (
          <ColorAnswerForm
            draftKey={`draft:${state.student.id}:${round.id}:${questionId}`}
            roundId={round.id}
            questionId={questionId}
            scene={q.scene!}
            concepts={concepts}
          />
        ) : (
          <AnswerForm
            draftKey={`draft:${state.student.id}:${round.id}:${questionId}`}
            roundId={round.id}
            questionId={questionId}
            imageUrl={imageUrl(q.image_path)!}
            hasMedia={!!q.media}
            concepts={concepts}
          />
        )}
      </main>
    </>
  );
}
