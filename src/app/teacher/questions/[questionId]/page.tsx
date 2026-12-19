import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { TYPE_LABEL } from "@/lib/labels";
import { imageUrl } from "@/lib/storage";
import { isImageScene } from "@/lib/scene";
import * as data from "@/lib/teacher/data";
import { Loading } from "@/components/Loading";
import { TeacherHeader } from "@/components/TeacherHeader";
import { QuestionEditor } from "./QuestionEditor";

type Props = { params: Promise<{ questionId: string }> };

export default function QuestionPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ params }: Props) {
  const uid = await requireTeacher();
  const { questionId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(questionId)) notFound();

  const db = await getDatabase();
  const page = await db.run({ role: "authenticated", uid }, async (tx) => {
    const q = await data.getQuestion(tx, questionId);
    return q ? { q, concepts: await data.listConcepts(tx) } : null;
  });
  if (!page) notFound();
  const { q, concepts } = page;

  return (
    <>
      <TeacherHeader tab="bank" />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4">
        <div>
          <Link href="/teacher" className="text-sm text-zinc-500 hover:underline">
            ← 문항 은행
          </Link>
          <h1 className="mt-1 text-xl font-semibold">
            {q.no}번 · {TYPE_LABEL[q.type]}
          </h1>
        </div>
        <QuestionEditor
          questionId={q.id}
          type={q.type}
          ready={q.ready}
          hidden={q.hidden}
          answerCount={q.answer_count}
          concepts={concepts}
          initial={{
            category: q.category ?? "art",
            prompt: q.prompt,
            imagePath: q.image_path,
            imageUrl: imageUrl(q.image_path),
            colors: q.scene && !isImageScene(q.scene) ? q.scene.colors : data.DEFAULT_SCENE.colors,
            imageScene: q.scene && isImageScene(q.scene) ? q.scene : null,
            media: q.media,
            examples: q.examples,
          }}
        />
      </main>
    </>
  );
}
