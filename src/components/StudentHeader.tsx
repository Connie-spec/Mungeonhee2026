import Image from "next/image";
import { leaveAction } from "@/app/learn/actions";
import type { StudentState } from "@/lib/student/data";

const CHAR_SRC = { girl: "/characters/girl.png", boy: "/characters/boy.png" } as const;

export function StudentHeader({ state }: { state: StudentState }) {
  const { progress, student } = state;
  const pct = progress.required_total ? Math.round((progress.required_done / progress.required_total) * 100) : 0;
  return (
    <header className="sticky top-0 z-10 border-b border-amber-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2">
        {student.character && (
          <Image src={CHAR_SRC[student.character]} alt="" width={36} height={36} className="shrink-0 rounded-full bg-amber-50" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate font-medium">{state.class.title}</span>
            <span className="shrink-0 text-zinc-500">
              {progress.required_done} / {progress.required_total}
            </span>
          </div>
          <div
            className="mt-1 h-2 overflow-hidden rounded-full bg-amber-100"
            role="progressbar"
            aria-label="필수 문항 진행"
            aria-valuemin={0}
            aria-valuemax={progress.required_total}
            aria-valuenow={progress.required_done}
          >
            <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <form action={leaveAction}>
          <button className="shrink-0 text-xs text-zinc-500 hover:underline">나가기</button>
        </form>
      </div>
    </header>
  );
}
