"use client";
import { useState, useTransition } from "react";
import { btn, card } from "@/components/ui";
import { publishAction, unpublishAction } from "../../actions";

export function PublishPanel({
  classId,
  code,
  status,
  issues,
  emptyChallenges,
}: {
  classId: string;
  code: string;
  status: "draft" | "published";
  issues: string[];
  emptyChallenges: number;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const published = status === "published";

  return (
    <div className="space-y-4">
      <section className={`${card} text-center`}>
        <p className="text-sm text-zinc-500">학생에게 알려 줄 수업 코드</p>
        <p className="mt-1 font-mono text-5xl font-bold tracking-[0.2em] text-zinc-900">{code}</p>
        <p className="mt-2 text-sm text-zinc-600">
          {published ? "지금 학생이 이 코드로 들어올 수 있습니다." : "공개하기 전에는 학생이 들어올 수 없습니다."}
        </p>
      </section>

      {!published && (
        <section className={card}>
          <h2 className="font-semibold">공개 전 점검</h2>
          {issues.length === 0 ? (
            <p className="mt-2 text-green-700">✓ 필수 문항과 학생 등록이 모두 준비되었습니다.</p>
          ) : (
            <ul className="mt-2 list-inside list-disc space-y-1 text-red-700">
              {issues.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
          {emptyChallenges > 0 && (
            <p className="mt-2 text-sm text-zinc-500">
              내용이 없는 도전 칸 {emptyChallenges}개는 학생에게 보이지 않습니다.
            </p>
          )}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {published ? (
          <button
            className={btn.secondary}
            disabled={pending}
            onClick={() => {
              if (confirm("공개를 멈출까요? 학생이 더 이상 들어올 수 없습니다. 제출한 답은 그대로 남습니다.")) {
                start(async () => {
                  const r = await unpublishAction(classId);
                  setError(r.ok ? "" : r.message);
                });
              }
            }}
          >
            공개 멈추기
          </button>
        ) : (
          <button
            className={btn.primary}
            disabled={pending || issues.length > 0}
            onClick={() =>
              start(async () => {
                const r = await publishAction(classId);
                setError(r.ok ? "" : r.message);
              })
            }
          >
            {pending ? "공개하는 중…" : "수업 공개하기"}
          </button>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}
