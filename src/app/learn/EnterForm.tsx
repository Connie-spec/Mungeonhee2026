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
        <label htmlFor="no" className="mb-1 block text-sm font-medium">
          학번
        </label>
        <input
          id="no"
          name="no"
          autoComplete="off"
          inputMode="numeric"
          maxLength={20}
          placeholder="예: 10301"
          className={`${input} font-mono`}
        />
      </div>
      <div>
        <label htmlFor="name" className="mb-1 block text-sm font-medium">
          이름
        </label>
        <input id="name" name="name" autoComplete="off" maxLength={20} placeholder="예: 김민지" className={input} />
      </div>
      {state && !state.ok && (
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      )}
      <button className={`${btn.primary} w-full py-3`} disabled={pending}>
        {pending ? "들어가는 중…" : "들어가기"}
      </button>
      <p className="text-center text-xs text-zinc-500">다음에 같은 학번과 이름으로 들어오면 기록이 이어집니다.</p>
    </form>
  );
}
