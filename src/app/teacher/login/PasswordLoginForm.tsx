"use client";
import { useActionState } from "react";
import { btn, input } from "@/components/ui";
import { passwordLogin } from "../actions";

export function PasswordLoginForm() {
  const [state, action, pending] = useActionState(passwordLogin, null);
  return (
    <form action={action} className="space-y-3 text-left">
      <label htmlFor="password" className="block text-sm font-medium">
        교사 비밀번호
      </label>
      <input id="password" name="password" type="password" autoComplete="current-password" required className={input} />
      {state && !state.ok && (
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      )}
      <button className={`${btn.primary} w-full`} disabled={pending}>
        {pending ? "확인하는 중…" : "들어가기"}
      </button>
    </form>
  );
}
