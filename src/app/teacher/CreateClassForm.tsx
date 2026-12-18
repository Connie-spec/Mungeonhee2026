"use client";
import { useActionState } from "react";
import { btn, input } from "@/components/ui";
import { createClassAction } from "./actions";

export function CreateClassForm() {
  const [state, action, pending] = useActionState(createClassAction, null);
  return (
    <form action={action} className="mt-3 flex flex-col gap-2 sm:flex-row">
      <label className="sr-only" htmlFor="title">
        수업 이름
      </label>
      <input id="title" name="title" maxLength={100} placeholder="예: 1학년 3반 조형 수업" className={input} />
      <button className={`${btn.primary} shrink-0`} disabled={pending}>
        {pending ? "만드는 중…" : "만들기"}
      </button>
      {state && !state.ok && <p className="text-sm text-red-600 sm:self-center">{state.message}</p>}
    </form>
  );
}
