import { Suspense } from "react";
import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { MEDIA_LABEL, questionLabel } from "@/lib/labels";
import { isImageScene } from "@/lib/scene";
import { imageUrl } from "@/lib/storage";
import { listBank, type BankQuestion } from "@/lib/teacher/data";
import { Loading } from "@/components/Loading";
import { Stage } from "@/components/Stage";
import { TeacherHeader } from "@/components/TeacherHeader";
import { card } from "@/components/ui";
import { BankToolbar } from "./BankToolbar";

export default function TeacherHome() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const uid = await requireTeacher();
  const db = await getDatabase();
  const bank = await db.run({ role: "authenticated", uid }, listBank);
  const live = bank.filter((q) => q.ready && !q.hidden).length;
  const drafts = bank.filter((q) => !q.ready).length;

  return (
    <>
      <TeacherHeader tab="bank" />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 p-4">
        <section className={card}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-lg font-semibold">문항 은행</h1>
              <p className="mt-1 text-sm text-zinc-600">
                학생은 들어올 때마다 이 중 <b>무작위 10문항</b>을 받습니다. 아직 안 푼 문항이 먼저 나옵니다.
              </p>
            </div>
            <p className="text-sm text-zinc-700">
              학생에게 나가는 문항 <b className="text-lg text-amber-700">{live}</b>개
              {drafts > 0 && <span className="text-zinc-500"> · 작성 중 {drafts}개</span>}
            </p>
          </div>
          <BankToolbar />
        </section>

        {bank.length === 0 ? (
          <p className="rounded-xl bg-zinc-50 p-6 text-center text-zinc-500">
            아직 문항이 없습니다. 위에서 문항을 만들거나 사진·GIF·MP4를 여러 개 한꺼번에 올려 보세요.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {bank.map((q) => (
              <li key={q.id}>
                <QuestionCard q={q} />
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}

function QuestionCard({ q }: { q: BankQuestion }) {
  const status = q.hidden
    ? { text: "숨김", cls: "bg-zinc-200 text-zinc-700" }
    : q.ready
      ? { text: "준비됨", cls: "bg-green-100 text-green-800" }
      : { text: "작성 중", cls: "bg-amber-100 text-amber-800" };
  return (
    <Link
      href={`/teacher/questions/${q.id}`}
      className={`block overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm hover:border-amber-400 ${q.hidden ? "opacity-60" : ""}`}
    >
      <div className="relative aspect-[8/5] overflow-hidden bg-zinc-100">
        {q.media && (
          <span className="absolute left-2 top-2 z-10 rounded-full bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">
            ▶ {MEDIA_LABEL[q.media.kind]}
          </span>
        )}
        {q.type === "color" && q.scene && isImageScene(q.scene) ? (
          // eslint-disable-next-line @next/next/no-img-element -- 이미지 무대 미리보기
          <img src={imageUrl(q.scene.image_path)!} alt={`${q.no}번 무대`} className="h-full w-full object-cover" loading="lazy" />
        ) : q.type === "color" ? (
          <Stage colors={q.scene && !isImageScene(q.scene) ? q.scene.colors : []} label={`${q.no}번 무대`} />
        ) : q.image_path ? (
          // eslint-disable-next-line @next/next/no-img-element -- 문항 사진 미리보기
          <img src={imageUrl(q.image_path)!} alt={`${q.no}번 사진`} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-zinc-400">{q.media ? "대표 장면 없음" : "사진 없음"}</div>
        )}
      </div>
      <div className="space-y-1 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold">{q.no}번</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${status.cls}`}>{status.text}</span>
        </div>
        <p className="text-xs text-zinc-500">
          {questionLabel(q)}
          {q.answer_count > 0 && ` · 답 ${q.answer_count}개`}
        </p>
        <p className="line-clamp-2 text-sm text-zinc-700">{q.prompt || <span className="text-zinc-400">질문 없음</span>}</p>
      </div>
    </Link>
  );
}
