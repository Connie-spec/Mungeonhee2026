"use client";
import { createBrowserClient } from "@supabase/ssr";

/** 브라우저에서 쓰는 Supabase 클라이언트 (구글 로그인 버튼용) */
export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  );
}
