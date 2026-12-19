import Image from "next/image";
import { leaveAction } from "@/app/learn/actions";
import { roundProgress, type StudentState } from "@/lib/student/data";
import { BgmToggle } from "@/components/race/BgmControl";

const CHAR_SRC = { girl: "/characters/girl.png", boy: "/characters/boy.png" } as const;

export function StudentHeader({ state }: { state: StudentState }) {
  const { student } = state;
  const { done, total } = roundProgress(state);
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <header className="sticky top-0 z-10 border-b border-amber-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2">
        {student.character && (
          <Image src={CHAR_SRC[student.character]} alt="" width={36} height={36} className="shrink-0 rounded-full bg-amber-50" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate font-medium">
              <span className="font-mono">{student.no}</span> {student.name}
            </span>
            {total > 0 && (
              <span className="shrink-0 text-zinc-500">
                이번 판 {done} / {total}
              </span>
            )}
          </div>
          <div
            className="mt-1 h-2 overflow-hidden rounded-full bg-amber-100"
            role="progressbar"
            aria-label="이번 판 진행"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
          >
            <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <BgmToggle />
        <form action={leaveAction}>
          <button className="shrink-0 text-xs text-zinc-500 hover:underline">나가기</button>
        </form>
      </div>
    </header>
  );
}
