import Link from "next/link";
import { appMode } from "@/lib/config";
import { logout } from "@/app/teacher/actions";

export function TeacherHeader() {
  const practice = appMode() === "practice";
  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/teacher" className="font-semibold text-zinc-900">
          조형 요소와 원리 · 교사
        </Link>
        <div className="flex items-center gap-2">
          {practice && (
            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">연습 모드</span>
          )}
          <form action={logout}>
            <button className="text-sm text-zinc-600 underline-offset-2 hover:underline">로그아웃</button>
          </form>
        </div>
      </div>
    </header>
  );
}
