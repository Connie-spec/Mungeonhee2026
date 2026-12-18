import Link from "next/link";

// 3단계에서 학생 시작 화면(학습 목표와 캐릭터 선택)으로 바뀐다.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-semibold">일상과 예술에서 만나는 조형 요소와 원리</h1>
      <p className="text-zinc-600">학생 화면은 준비 중입니다.</p>
      <Link href="/teacher" className="text-amber-700 underline underline-offset-4">
        교사 화면으로
      </Link>
    </main>
  );
}
