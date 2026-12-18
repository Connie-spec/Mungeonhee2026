import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentTeacherId } from "@/lib/auth";
import { appMode } from "@/lib/config";
import { Loading } from "@/components/Loading";
import { btn } from "@/components/ui";
import { practiceLogin } from "../actions";
import { GoogleLoginButton } from "./GoogleLoginButton";

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-amber-50 p-6">
      <Suspense fallback={<Loading />}>
        <LoginContent />
      </Suspense>
    </main>
  );
}

async function LoginContent() {
  if (await currentTeacherId()) redirect("/teacher");
  const practice = appMode() === "practice";
  return (
    <div className="w-full max-w-sm rounded-2xl bg-white p-8 text-center shadow">
      <h1 className="text-xl font-semibold">교사 로그인</h1>
      <p className="mt-2 text-sm text-zinc-600">일상과 예술에서 만나는 조형 요소와 원리</p>
      <div className="mt-6">
        {practice ? (
          <form action={practiceLogin} className="space-y-3">
            <button className={`${btn.primary} w-full`}>연습용 교사로 들어가기</button>
            <p className="text-xs text-zinc-500">
              지금은 연습 모드입니다. 이 PC 안에만 저장되고, Supabase를 연결하면 구글 로그인으로 바뀝니다.
            </p>
          </form>
        ) : (
          <GoogleLoginButton />
        )}
      </div>
    </div>
  );
}
