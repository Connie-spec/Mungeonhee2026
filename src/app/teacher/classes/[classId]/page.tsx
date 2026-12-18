import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { issueText, LESSON_LABEL, SLOT_LABEL } from "@/lib/labels";
import * as data from "@/lib/teacher/data";
import { Loading } from "@/components/Loading";
import { StatusBadge } from "@/components/StatusBadge";
import { TeacherHeader } from "@/components/TeacherHeader";
import { card } from "@/components/ui";
import { AddSlotButtons, SlotControls } from "./SlotControls";
import { StudentsPanel } from "./StudentsPanel";
import { PublishPanel } from "./PublishPanel";

type Props = {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ tab?: string }>;
};

const TABS = [
  { id: "questions", label: "문항" },
  { id: "students", label: "학생" },
  { id: "publish", label: "공개" },
] as const;

export default function ClassPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: Props) {
  const uid = await requireTeacher();
  const { classId } = await params;
  const { tab: rawTab } = await searchParams;
  const tab = TABS.some((t) => t.id === rawTab) ? rawTab! : "questions";
  if (!/^[0-9a-f-]{36}$/i.test(classId)) notFound();

  const db = await getDatabase();
  const page = await db.run({ role: "authenticated", uid }, async (tx) => {
    const cls = await data.getClass(tx, classId);
    if (!cls) return null;
    return {
      cls,
      slots: await data.listSlots(tx, classId),
      students: tab === "students" ? await data.listStudents(tx, classId) : [],
      issues: tab === "publish" ? await data.publishIssues(tx, classId) : [],
    };
  });
  if (!page) notFound();
  const { cls, slots, students, issues } = page;

  return (
    <>
      <TeacherHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 p-4">
        <div>
          <Link href="/teacher" className="text-sm text-zinc-500 hover:underline">
            ← 내 수업
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">{cls.title}</h1>
            <StatusBadge status={cls.status} />
            <span className="text-sm text-zinc-500">
              수업 코드 <b className="font-mono text-zinc-800">{cls.code}</b>
            </span>
          </div>
        </div>

        <nav className="flex gap-1 border-b border-zinc-200" aria-label="수업 편집">
          {TABS.map((t) => (
            <Link
              key={t.id}
              href={`?tab=${t.id}`}
              aria-current={tab === t.id ? "page" : undefined}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
                tab === t.id ? "border-amber-500 text-amber-700" : "border-transparent text-zinc-500 hover:text-zinc-800"
              }`}
            >
              {t.label}
              {t.id === "students" && ` (${cls.student_count})`}
            </Link>
          ))}
        </nav>

        {tab === "questions" && <QuestionsTab classId={classId} slots={slots} />}
        {tab === "students" && <StudentsPanel classId={classId} students={students} />}
        {tab === "publish" && (
          <PublishPanel
            classId={classId}
            code={cls.code}
            status={cls.status}
            issues={issues.map(issueText)}
            emptyChallenges={slots.filter((s) => s.kind === "challenge" && !s.prompt).length}
          />
        )}
      </main>
    </>
  );
}

function QuestionsTab({ classId, slots }: { classId: string; slots: data.Slot[] }) {
  const groups = [
    { key: "r1", title: `${LESSON_LABEL[1]} · 필수`, lesson: 1 as const, kind: "required" as const },
    { key: "r2", title: `${LESSON_LABEL[2]} · 필수`, lesson: 2 as const, kind: "required" as const },
    { key: "c", title: "완주 후 도전 · 선택", lesson: null, kind: "challenge" as const },
  ];

  return (
    <div className="space-y-6">
      {groups.map((g) => {
        const items = slots.filter((s) => s.kind === g.kind && (g.lesson === null || s.lesson === g.lesson));
        return (
          <section key={g.key}>
            <h2 className="mb-2 font-semibold">
              {g.title} <span className="text-sm font-normal text-zinc-500">{items.length}칸</span>
            </h2>
            <ul className="space-y-2">
              {items.map((s, i) => {
                const sameGroup = items.filter((x) => x.lesson === s.lesson);
                const idx = sameGroup.indexOf(s);
                return (
                  <li key={s.id} className={`${card} flex flex-wrap items-center gap-3`}>
                    <span className="w-8 text-center text-lg font-semibold text-zinc-400">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        {g.lesson === null && (
                          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs">{s.lesson}차시</span>
                        )}
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900">
                          {SLOT_LABEL[s.slot_type]}
                        </span>
                        <SlotState slot={s} />
                      </div>
                      <p className="mt-1 truncate text-zinc-700">{s.prompt ?? "아직 내용이 없습니다."}</p>
                    </div>
                    <SlotControls
                      classId={classId}
                      slot={{ id: s.id, submissionCount: s.submission_count }}
                      canUp={idx > 0}
                      canDown={idx < sameGroup.length - 1}
                    />
                  </li>
                );
              })}
            </ul>
            <AddSlotButtons classId={classId} lesson={g.lesson} kind={g.kind} />
          </section>
        );
      })}
    </div>
  );
}

function SlotState({ slot }: { slot: data.Slot }) {
  if (!slot.prompt) return <span className="text-xs text-red-600">● 내용 없음</span>;
  if (slot.example_count === 0) return <span className="text-xs text-orange-600">● 예시 답변 없음</span>;
  return (
    <span className="text-xs text-green-700">
      ● 완성 · 예시 {slot.example_count}개{slot.submission_count > 0 && ` · 제출 ${slot.submission_count}명`}
    </span>
  );
}
