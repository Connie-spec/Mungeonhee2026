import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loadStudent } from "@/lib/student/session";
import { Loading } from "@/components/Loading";
import { EnterForm } from "./learn/EnterForm";

// 학생 입장 화면. 이 기기에 입장 정보가 기억되어 있으면 바로 학습 화면으로 간다.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-amber-50 p-6">
      <Suspense fallback={<Loading />}>
        <Content />
      </Suspense>
      <Link href="/teacher" className="mt-8 text-xs text-zinc-400 hover:underline">
        교사 화면
      </Link>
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
