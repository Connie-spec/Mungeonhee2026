import { Suspense } from "react";
import Link from "next/link";
import { requireTeacher } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { listStudents } from "@/lib/teacher/data";
import { Loading } from "@/components/Loading";
import { TeacherHeader } from "@/components/TeacherHeader";
import { card } from "@/components/ui";
import { shortDate } from "@/lib/format";

export default function StudentsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const uid = await requireTeacher();
  const db = await getDatabase();
  const students = await db.run({ role: "authenticated", uid }, listStudents);

  return (
    <>
      <TeacherHeader tab="students" />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 p-4">
        <section className={card}>
          <h1 className="text-lg font-semibold">학생 답</h1>
          <p className="mt-1 text-sm text-zinc-600">
            학번과 이름으로 들어온 학생 {students.length}명. 학생을 누르면 쓴 답을 볼 수 있습니다.
          </p>
        </section>
        {students.length === 0 ? (
          <p className="rounded-xl bg-zinc-50 p-6 text-center text-zinc-500">아직 들어온 학생이 없습니다.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 text-zinc-600">
                <tr>
                  <th className="px-4 py-2 font-medium">학번</th>
                  <th className="px-4 py-2 font-medium">이름</th>
                  <th className="px-4 py-2 font-medium">푼 문항</th>
                  <th className="px-4 py-2 font-medium">완주</th>
                  <th className="px-4 py-2 font-medium">최근</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id} className="border-t border-zinc-100 hover:bg-amber-50">
                    <td className="px-4 py-2 font-mono">
                      <Link href={`/teacher/students/${s.id}`} className="block text-amber-800 underline-offset-2 hover:underline">
                        {s.student_no}
                      </Link>
                    </td>
                    <td className="px-4 py-2">
                      <Link href={`/teacher/students/${s.id}`} className="block">
                        {s.name}
                      </Link>
                    </td>
                    <td className="px-4 py-2">{s.answer_count}개</td>
                    <td className="px-4 py-2">{s.rounds_finished}번</td>
                    <td className="px-4 py-2 text-zinc-500">{shortDate(s.last_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  );
}
