import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { LESSON_LABEL } from "@/lib/labels";
import { imageUrl } from "@/lib/storage";
import * as data from "@/lib/teacher/data";
import { Loading } from "@/components/Loading";
import { TeacherHeader } from "@/components/TeacherHeader";
import { QuestionEditor } from "./QuestionEditor";

type Props = { params: Promise<{ classId: string; questionId: string }> };

export default function QuestionPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ params }: Props) {
  const uid = await requireTeacher();
  const { classId, questionId } = await params;
  if (![classId, questionId].every((id) => /^[0-9a-f-]{36}$/i.test(id))) notFound();

  const db = await getDatabase();
  const page = await db.run({ role: "authenticated", uid }, async (tx) => {
    const [cls, slot, concepts] = [
      await data.getClass(tx, classId),
      await data.getSlot(tx, questionId),
      await data.listConcepts(tx),
    ];
    return cls && slot && slot.class_id === classId ? { cls, slot, concepts } : null;
  });
  if (!page) notFound();
  const { cls, slot, concepts } = page;
  const group = slot.kind === "challenge" ? "도전" : "필수";

  return (
    <>
      <TeacherHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4">
        <div>
          <Link href={`/teacher/classes/${classId}`} className="text-sm text-zinc-500 hover:underline">
            ← {cls.title}
          </Link>
          <h1 className="mt-1 text-xl font-semibold">
            {LESSON_LABEL[slot.lesson]} · {group} {slot.no}번
          </h1>
        </div>
        <QuestionEditor
          classId={classId}
          questionId={questionId}
          lesson={slot.lesson}
          submissionCount={slot.submission_count}
          concepts={concepts}
          initial={{
            slotType: slot.slot_type,
            prompt: slot.prompt ?? "",
            imagePath: slot.image_path,
            imageUrl: imageUrl(slot.image_path),
            examples: slot.examples,
          }}
        />
      </main>
    </>
  );
}
