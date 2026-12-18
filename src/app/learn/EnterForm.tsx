"use client";
import { useActionState, useEffect } from "react";
import { btn, input } from "@/components/ui";
import { cancelStartSound, primeStartSound } from "@/lib/start-sound";
import { enterAction } from "./actions";

export function EnterForm() {
  const [state, action, pending] = useActionState(enterAction, null);

  // 들어가지 못했으면 시작 음성을 틀지 않는다
  useEffect(() => {
    if (state && !state.ok) cancelStartSound();
  }, [state]);

  return (
    <form action={action} onSubmit={primeStartSound} className="mt-6 space-y-3">
      <div>
        <label htmlFor="code" className="mb-1 block text-sm font-medium">
          수업 코드
        </label>
        <input
          id="code"
          name="code"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={12}
          placeholder="선생님이 알려 준 6자리"
          className={`${input} font-mono uppercase tracking-widest`}
        />
      </div>
      <div>
        <label htmlFor="key" className="mb-1 block text-sm font-medium">
          내 식별값
        </label>
        <input id="key" name="key" autoComplete="off" maxLength={40} placeholder="예: 10301" className={`${input} font-mono`} />
      </div>
      {state && !state.ok && (
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      )}
      <button className={`${btn.primary} w-full py-3`} disabled={pending}>
        {pending ? "들어가는 중…" : "들어가기"}
      </button>
    </form>
  );
}
