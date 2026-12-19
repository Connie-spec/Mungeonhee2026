import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loadStudent } from "@/lib/student/session";
import { Loading } from "@/components/Loading";
import { EnterForm } from "./learn/EnterForm";

// 학생 입장 화면: 학번 + 이름만 쓰면 바로 시작한다.
// 이 기기에 입장 정보가 기억되어 있으면 바로 학습 화면으로 간다.
export default function Home() {
  return (
    <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-sky-200 via-pink-100 to-amber-100 p-6 max-md:justify-start max-md:pt-[calc(47vw+1rem)]">
      {/* 배경: 큰 화면은 화면 가득, 세로 휴대폰은 두 캐릭터가 잘리지 않게 위쪽에 그림 전체를 띄운다 */}
      <Image
        src="/backgrounds/start.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="pointer-events-none select-none object-cover object-center max-md:object-contain max-md:object-top"
      />
      <Link
        href="/teacher"
        className="absolute right-4 top-4 z-10 rounded-full border border-amber-300 bg-white/90 px-4 py-1.5 text-sm font-medium text-amber-800 shadow-sm hover:bg-amber-100"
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
    <div className="relative w-full max-w-sm rounded-2xl bg-white/90 p-6 shadow-xl ring-1 ring-white/60 backdrop-blur-sm">
      <h1 className="text-center text-xl font-bold leading-snug">
        일상과 예술에서 만나는
        <br />
        조형 요소와 원리
      </h1>
      <EnterForm />
    </div>
  );
}
