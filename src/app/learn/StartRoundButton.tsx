"use client";
import { useActionState } from "react";
import { btn } from "@/components/ui";
import { startRoundAction } from "./actions";

/** 새 판(무작위 10문항)을 받아 첫 문항으로 가는 버튼 */
export function StartRoundButton({ label }: { label: string }) {
  const [state, action, pending] = useActionState(startRoundAction, null);
  return (
    <form action={action} className="space-y-2">
      <button className={`${btn.primary} px-8 py-3 text-lg`} disabled={pending}>
        {pending ? "문항 고르는 중…" : label}
      </button>
      {state && !state.ok && (
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      )}
    </form>
  );
}
