"use client";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { btn } from "@/components/ui";

export function GoogleLoginButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signIn() {
    setBusy(true);
    setError("");
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=/teacher` },
    });
    if (error) {
      setError("구글 로그인을 시작하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button onClick={signIn} disabled={busy} className={`${btn.primary} w-full`}>
        {busy ? "구글로 이동하는 중…" : "구글 계정으로 로그인"}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
