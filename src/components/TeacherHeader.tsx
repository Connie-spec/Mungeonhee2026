import Link from "next/link";
import { appMode } from "@/lib/config";
import { logout } from "@/app/teacher/actions";

const TABS = [
  { key: "bank", href: "/teacher", label: "문항 은행" },
  { key: "students", href: "/teacher/students", label: "학생 답" },
] as const;

export function TeacherHeader({ tab }: { tab?: "bank" | "students" }) {
  const practice = appMode() === "practice";
  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 pt-3">
        <Link href="/teacher" className="font-semibold text-zinc-900">
          조형 요소와 원리 · 교사
        </Link>
        <div className="flex items-center gap-3">
          {practice && (
            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">연습 모드</span>
          )}
          <Link href="/" className="text-sm text-zinc-600 hover:underline">
            학생 화면
          </Link>
          <form action={logout}>
            <button className="text-sm text-zinc-600 underline-offset-2 hover:underline">로그아웃</button>
          </form>
        </div>
      </div>
      <nav className="mx-auto mt-2 flex max-w-5xl gap-1 px-4" aria-label="교사 메뉴">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-current={tab === t.key ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${
              tab === t.key ? "border-amber-500 font-semibold text-amber-700" : "border-transparent text-zinc-600 hover:text-zinc-900"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
