// 학생 답 단계 상자 (사진 문항·의상 색 문항이 함께 쓴다)

export function Step({
  no,
  title,
  hint,
  error,
  children,
}: {
  no: number;
  title: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`rounded-2xl bg-white p-4 shadow-sm ${error ? "ring-2 ring-red-400" : ""}`}>
      <h2 className="flex items-start gap-2 font-semibold">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500 text-sm text-white">{no}</span>
        <span>{title}</span>
      </h2>
      {hint && <p className="ml-8 mt-0.5 text-sm text-zinc-500">{hint}</p>}
      <div className="mt-3">{children}</div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-600">
          ⚠ {error}
        </p>
      )}
    </section>
  );
}
