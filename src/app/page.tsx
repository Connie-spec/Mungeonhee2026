import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loadStudent } from "@/lib/student/session";
import { Loading } from "@/components/Loading";
import { EnterForm } from "./learn/EnterForm";

// 학생 입장 화면: 학번 + 이름만 쓰면 바로 시작한다.
// 이 기기에 입장 정보가 기억되어 있으면 바로 학습 화면으로 간다.
export default function Home() {
  return (
    <main className="relative flex flex-1 flex-col items-center justify-center bg-amber-50 p-6">
      <Link
        href="/teacher"
        className="absolute right-4 top-4 rounded-full border border-amber-300 bg-white px-4 py-1.5 text-sm font-medium text-amber-800 shadow-sm hover:bg-amber-100"
      >
        교사
      </Link>
      <Suspense fallback={<Loading />}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  if (await loadStudent()) redirect("/learn");
  return (
    <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow">
      <h1 className="text-center text-xl font-bold leading-snug">
        일상과 예술에서 만나는
        <br />
        조형 요소와 원리
      </h1>
      <EnterForm />
    </div>
  );
}
