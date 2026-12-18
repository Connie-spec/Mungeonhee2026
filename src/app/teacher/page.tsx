import { Suspense } from "react";
import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { listClasses } from "@/lib/teacher/data";
import { Loading } from "@/components/Loading";
import { TeacherHeader } from "@/components/TeacherHeader";
import { card } from "@/components/ui";
import { CreateClassForm } from "./CreateClassForm";
import { StatusBadge } from "@/components/StatusBadge";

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
  const classes = await db.run({ role: "authenticated", uid }, listClasses);

  return (
    <>
      <TeacherHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 p-4">
        <section className={card}>
          <h1 className="text-lg font-semibold">새 수업 만들기</h1>
          <p className="mt-1 text-sm text-zinc-600">
            1차시 4칸(예술 작품편 2, 일상생활편 2), 2차시 4칸(의상 색 2, 인물 배치 2), 도전 2칸이 함께 만들어집니다.
          </p>
          <CreateClassForm />
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">내 수업</h2>
          {classes.length === 0 ? (
            <p className="text-zinc-500">아직 만든 수업이 없습니다.</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {classes.map((c) => (
                <li key={c.id}>
                  <Link href={`/teacher/classes/${c.id}`} className={`${card} block hover:border-amber-400`}>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold">{c.title}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <dl className="mt-2 grid grid-cols-3 gap-2 text-sm text-zinc-600">
                      <div>
                        <dt className="text-xs text-zinc-400">수업 코드</dt>
                        <dd className="font-mono font-semibold text-zinc-800">{c.code}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-zinc-400">필수 문항</dt>
                        <dd>
                          {c.required_saved} / {c.required_total} 완성
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-zinc-400">학생</dt>
                        <dd>{c.student_count}명</dd>
                      </div>
                    </dl>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
